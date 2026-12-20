// Las cuentas para todos: pertenencia (rama, vinculo, club) e ingreso con
// Google, en una transaccion.
//
// Es el SQL que imprime
//
//   prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
//
// escrito para poder correrlo dos veces, igual que los demas migrar-*.mjs.
//
// **Es aditivo, con una salvedad que conviene leer.** Agrega columnas
// nuevas a "Usuario" (todas opcionales o con valor por omision), crea dos
// tipos y una tabla nueva. Lo unico que no es agregar es aflojar dos
// columnas que hoy son obligatorias:
//
//   "Usuario"."usuario"   -> deja de ser obligatoria
//   "Usuario"."claveHash" -> deja de ser obligatoria
//
// Eso **no borra ni cambia un solo dato**: las cuentas que ya existen
// siguen con su usuario y su clave. Hace falta porque el que entra con
// Google no elige nombre de usuario ni tiene contraseña que guardar.
// Aflojar una restriccion no puede romper una fila existente, y volver a
// ponerla es una linea si algun dia se quiere.
//
// Nada de esto toca "Order" ni "Ticket", asi que se puede correr con el
// sorteo del 19 de diciembre en curso.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-cuentas.mjs
import { readFileSync } from "node:fs";
import pg from "pg";

for (const linea of readFileSync("./.env.local", "utf8").split(/\r?\n/)) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

// La conexion directa, no la pooleada: Neon recomienda no hacer DDL por el
// pooler (es lo mismo que usa prisma.config.ts).
const cadena = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!cadena) {
  console.error("Falta DATABASE_URL_UNPOOLED en .env.local.");
  process.exit(1);
}

// Los tipos nuevos. CREATE TYPE no tiene IF NOT EXISTS, asi que se
// pregunta antes: en la segunda corrida no se crea nada.
const TIPOS = [
  { nombre: "Vinculo", valores: ["SOCIO", "ASPIRANTE"] },
  {
    nombre: "EstadoVinculo",
    valores: ["SIN_DECLARAR", "DECLARADO", "VERIFICADO", "RECHAZADO"],
  },
];

const SENTENCIAS = [
  `ALTER TABLE "Usuario"
     ADD COLUMN IF NOT EXISTS "rama" "Rama",
     ADD COLUMN IF NOT EXISTS "vinculo" "Vinculo",
     ADD COLUMN IF NOT EXISTS "club" TEXT,
     ADD COLUMN IF NOT EXISTS "vinculoEstado" "EstadoVinculo" NOT NULL DEFAULT 'SIN_DECLARAR',
     ADD COLUMN IF NOT EXISTS "socioId" INTEGER,
     ADD COLUMN IF NOT EXISTS "verificadoAt" TIMESTAMP(3),
     ADD COLUMN IF NOT EXISTS "verificadoPor" TEXT,
     ADD COLUMN IF NOT EXISTS "telefono" TEXT,
     ADD COLUMN IF NOT EXISTS "documento" TEXT`,
  `ALTER TABLE "Usuario" ALTER COLUMN "usuario" DROP NOT NULL`,
  `ALTER TABLE "Usuario" ALTER COLUMN "claveHash" DROP NOT NULL`,
  `CREATE INDEX IF NOT EXISTS "Usuario_rama_vinculoEstado_idx" ON "Usuario"("rama", "vinculoEstado")`,
  `CREATE INDEX IF NOT EXISTS "Usuario_club_idx" ON "Usuario"("club")`,
  `CREATE TABLE IF NOT EXISTS "CuentaExterna" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "proveedor" TEXT NOT NULL,
    "sujeto" TEXT NOT NULL,
    "email" TEXT,
    "nombre" TEXT,
    "foto" TEXT,
    "creadaAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimoIngresoAt" TIMESTAMP(3),
    CONSTRAINT "CuentaExterna_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "CuentaExterna_usuarioId_idx" ON "CuentaExterna"("usuarioId")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "CuentaExterna_proveedor_sujeto_key" ON "CuentaExterna"("proveedor", "sujeto")`,
  // ADD CONSTRAINT no tiene IF NOT EXISTS: se suelta antes, que sobre una
  // tabla recien creada no suelta nada, y en la segunda corrida la deja igual.
  `ALTER TABLE "CuentaExterna" DROP CONSTRAINT IF EXISTS "CuentaExterna_usuarioId_fkey"`,
  `ALTER TABLE "CuentaExterna" ADD CONSTRAINT "CuentaExterna_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
];

const cliente = new pg.Client({ connectionString: cadena });

async function existe(tabla) {
  const { rows } = await cliente.query("SELECT to_regclass($1) AS t", [`public."${tabla}"`]);
  return rows[0].t !== null;
}

async function existeTipo(nombre) {
  const { rows } = await cliente.query("SELECT to_regtype($1) AS t", [`public."${nombre}"`]);
  return rows[0].t !== null;
}

async function contar(tabla) {
  const { rows } = await cliente.query(`SELECT count(*)::int AS n FROM "${tabla}"`);
  return rows[0].n;
}

async function main() {
  await cliente.connect();

  for (const tabla of ["Usuario", "ClubSocio"]) {
    if (!(await existe(tabla))) {
      console.error(`Falta la tabla ${tabla}.`);
      console.error("Corre antes: node ./scripts/migrar-usuarios.mjs");
      await cliente.end();
      process.exit(1);
    }
  }
  if (!(await existeTipo("Rama"))) {
    console.error('Falta el tipo "Rama" (Rotary, Rotaract, Interact).');
    console.error("Corre antes: node ./scripts/migrar-tienda.mjs");
    await cliente.end();
    process.exit(1);
  }

  // Lo que tiene que quedar igual: son los datos de gente que pago y las
  // cuentas con las que hoy se entra al panel.
  const antes = {
    ordenes: await contar("Order"),
    numeros: await contar("Ticket"),
    cuentas: await contar("Usuario"),
    permisos: await contar("UsuarioPermiso"),
  };

  await cliente.query("BEGIN");
  try {
    for (const tipo of TIPOS) {
      if (await existeTipo(tipo.nombre)) {
        console.log(`  --  ${tipo.nombre} ya existia`);
        continue;
      }
      const valores = tipo.valores.map((v) => `'${v}'`).join(", ");
      await cliente.query(`CREATE TYPE "${tipo.nombre}" AS ENUM (${valores})`);
      console.log(`  ok  CREATE TYPE "${tipo.nombre}"`);
    }

    for (const sentencia of SENTENCIAS) {
      await cliente.query(sentencia);
      console.log(`  ok  ${sentencia.trim().split("\n")[0].slice(0, 78)}`);
    }

    // --- controles antes de confirmar ---
    if (!(await existe("CuentaExterna"))) {
      throw new Error("la tabla CuentaExterna no quedo creada");
    }
    // Ninguna cuenta se puede haber quedado sin con que entrar.
    const { rows: huerfanas } = await cliente.query(
      `SELECT count(*)::int AS n FROM "Usuario" WHERE "claveHash" IS NULL OR "usuario" IS NULL`
    );
    if (huerfanas[0].n > 0) {
      throw new Error(
        `${huerfanas[0].n} cuentas quedaron sin usuario o sin clave: tendrian que haber quedado intactas`
      );
    }
    const despues = {
      ordenes: await contar("Order"),
      numeros: await contar("Ticket"),
      cuentas: await contar("Usuario"),
      permisos: await contar("UsuarioPermiso"),
    };
    for (const clave of Object.keys(antes)) {
      if (antes[clave] !== despues[clave]) {
        throw new Error(
          `cambiaron las filas de ${clave}: ${antes[clave]} -> ${despues[clave]}`
        );
      }
    }

    await cliente.query("COMMIT");
    console.log("\nListo. Ninguna orden, numero, cuenta ni permiso se toco.");
    console.log("Las cuentas que ya existian siguen con su usuario y su clave.");
  } catch (err) {
    await cliente.query("ROLLBACK");
    console.error("\nROLLBACK. La base quedo como estaba.");
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    await cliente.end();
  }
}

main();

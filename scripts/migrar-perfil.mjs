// El perfil de cada persona: foto, cumpleaños, cargo, domicilio y el id
// de My Rotary.
//
// Es el SQL que imprime
//
//   prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
//
// escrito para poder correrlo dos veces, igual que los demas migrar-*.mjs.
//
// **Es aditivo y nada mas**: siete columnas opcionales en "Usuario" y un
// indice. No toca "Order" ni "Ticket", asi que se puede correr con el
// sorteo del 19 de diciembre en curso.
//
// El indice de "rotaryId" no es unico a proposito: dos cuentas con el
// mismo id de My Rotary es una persona que se creo la cuenta dos veces, y
// eso se arregla juntando las dos, no rechazando el alta de la segunda,
// que deja a alguien afuera sin saber por que.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-perfil.mjs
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

const SENTENCIAS = [
  `ALTER TABLE "Usuario"
     ADD COLUMN IF NOT EXISTS "rotaryId" TEXT,
     ADD COLUMN IF NOT EXISTS "nacimientoAt" TIMESTAMP(3),
     ADD COLUMN IF NOT EXISTS "cargo" TEXT,
     ADD COLUMN IF NOT EXISTS "foto" TEXT,
     ADD COLUMN IF NOT EXISTS "domicilio" TEXT,
     ADD COLUMN IF NOT EXISTS "localidad" TEXT,
     ADD COLUMN IF NOT EXISTS "provincia" TEXT`,
  `CREATE INDEX IF NOT EXISTS "Usuario_rotaryId_idx" ON "Usuario"("rotaryId")`,
];

/** Las que ya tenian que estar: si falta una, falto una migracion antes. */
const QUE_YA_ESTEN = ["rama", "vinculo", "club", "vinculoEstado", "telefono", "documento"];

const cliente = new pg.Client({ connectionString: cadena });

async function existe(tabla) {
  const { rows } = await cliente.query("SELECT to_regclass($1) AS t", [`public."${tabla}"`]);
  return rows[0].t !== null;
}

async function columnas(tabla) {
  const { rows } = await cliente.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1`,
    [tabla]
  );
  return new Set(rows.map((r) => r.column_name));
}

async function contar(tabla) {
  const { rows } = await cliente.query(`SELECT count(*)::int AS n FROM "${tabla}"`);
  return rows[0].n;
}

async function main() {
  await cliente.connect();

  if (!(await existe("Usuario"))) {
    console.error("Falta la tabla Usuario.");
    console.error("Corre antes: node ./scripts/migrar-usuarios.mjs");
    await cliente.end();
    process.exit(1);
  }

  const hay = await columnas("Usuario");
  const faltan = QUE_YA_ESTEN.filter((c) => !hay.has(c));
  if (faltan.length > 0) {
    console.error(`Faltan columnas de la migracion anterior: ${faltan.join(", ")}`);
    console.error("Corre antes: node ./scripts/migrar-cuentas.mjs");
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
    socios: await contar("ClubSocio"),
  };

  await cliente.query("BEGIN");
  try {
    for (const sentencia of SENTENCIAS) {
      await cliente.query(sentencia);
      console.log(`  ok  ${sentencia.trim().split("\n")[0].slice(0, 78)}`);
    }

    // --- controles antes de confirmar ---
    const ahora = await columnas("Usuario");
    const nuevas = [
      "rotaryId",
      "nacimientoAt",
      "cargo",
      "foto",
      "domicilio",
      "localidad",
      "provincia",
    ];
    const sinCrear = nuevas.filter((c) => !ahora.has(c));
    if (sinCrear.length > 0) {
      throw new Error(`no quedaron creadas: ${sinCrear.join(", ")}`);
    }
    /*
     * Que las columnas sean opcionales no es un detalle de estilo: una
     * sola NOT NULL sobre una tabla con cuentas adentro voltea la
     * migracion, y peor, podria voltearla a medias si alguien la corre
     * sin transaccion.
     */
    const { rows: obligatorias } = await cliente.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'Usuario'
         AND column_name = ANY($1) AND is_nullable = 'NO'`,
      [nuevas]
    );
    if (obligatorias.length > 0) {
      throw new Error(
        `quedaron obligatorias: ${obligatorias.map((r) => r.column_name).join(", ")}`
      );
    }

    const despues = {
      ordenes: await contar("Order"),
      numeros: await contar("Ticket"),
      cuentas: await contar("Usuario"),
      permisos: await contar("UsuarioPermiso"),
      socios: await contar("ClubSocio"),
    };
    for (const clave of Object.keys(antes)) {
      if (antes[clave] !== despues[clave]) {
        throw new Error(
          `cambiaron las filas de ${clave}: ${antes[clave]} -> ${despues[clave]}`
        );
      }
    }

    await cliente.query("COMMIT");
    console.log("\nListo. Ninguna orden, numero, cuenta, permiso ni socio se toco.");
    console.log("Las siete columnas nuevas quedaron vacias: las completa cada persona.");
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

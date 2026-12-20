// Crea la tabla donde se configura y se publica el sorteo de cada campaña.
//
// Es el SQL que imprime
//
//   prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
//
// con IF NOT EXISTS agregado para poder correrlo dos veces, por lo mismo
// que los otros migradores: "prisma db push" solo ofrece pasar por arriba
// de sus advertencias con --accept-data-loss.
//
// **No hay una sola sentencia que toque una tabla que ya existe.** Es un
// CREATE TABLE y dos CREATE INDEX, sin claves foraneas: el sorteo se
// cuelga de la campaña por el slug y de la orden ganadora por el id, que
// es un entero suelto. Por eso se puede correr con el sorteo del 19 de
// diciembre en curso: la version que esta en la web no conoce esta tabla.
//
// Lo que **no** hace: no configura ningun sorteo. Que loteria, que
// quiniela y que dia se carga desde /admin/sorteos, y publicar el ganador
// lo sigue haciendo una persona.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-sorteos.mjs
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
  `CREATE TABLE IF NOT EXISTS "SorteoCampania" (
    "id" SERIAL NOT NULL,
    "campania" TEXT NOT NULL,
    "loteria" TEXT NOT NULL DEFAULT 'ciudad',
    "modalidad" TEXT NOT NULL,
    "fecha" TEXT NOT NULL,
    "cifras" INTEGER NOT NULL DEFAULT 3,
    "buscadoAt" TIMESTAMP(3),
    "sorteoNumero" INTEGER,
    "cabeza" TEXT,
    "numero" TEXT,
    "ganadorMostrado" TEXT,
    "ordenId" INTEGER,
    "publicadoAt" TIMESTAMP(3),
    "publicadoPor" TEXT,
    "creadoPor" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editadoPor" TEXT,
    "editadoAt" TIMESTAMP(3),
    CONSTRAINT "SorteoCampania_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "SorteoCampania_campania_key" ON "SorteoCampania"("campania")`,
  `CREATE INDEX IF NOT EXISTS "SorteoCampania_publicadoAt_idx" ON "SorteoCampania"("publicadoAt")`,
];

const cliente = new pg.Client({ connectionString: cadena });

async function existe(tabla) {
  const { rows } = await cliente.query("SELECT to_regclass($1) AS t", [`public."${tabla}"`]);
  return rows[0].t !== null;
}

async function contar(tabla) {
  const { rows } = await cliente.query(`SELECT count(*)::int AS n FROM "${tabla}"`);
  return rows[0].n;
}

async function main() {
  await cliente.connect();

  if (await existe("SorteoCampania")) {
    console.log("La tabla SorteoCampania ya existia: se deja como esta.");
  }

  // Lo que tiene que quedar igual: son los datos de gente que pago.
  const antes = { ordenes: await contar("Order"), numeros: await contar("Ticket") };

  await cliente.query("BEGIN");
  try {
    for (const sentencia of SENTENCIAS) {
      await cliente.query(sentencia);
      console.log(`  ok  ${sentencia.trim().split("\n")[0].slice(0, 78)}`);
    }

    // --- controles antes de confirmar ---
    if (!(await existe("SorteoCampania"))) {
      throw new Error("la tabla SorteoCampania no quedo creada");
    }
    const despues = { ordenes: await contar("Order"), numeros: await contar("Ticket") };
    if (despues.ordenes !== antes.ordenes || despues.numeros !== antes.numeros) {
      throw new Error(
        `cambiaron las filas de las tablas de siempre: ` +
          `${antes.ordenes}->${despues.ordenes} ordenes, ` +
          `${antes.numeros}->${despues.numeros} numeros`
      );
    }

    await cliente.query("COMMIT");
    console.log("\nListo. Ninguna orden ni ningun numero se toco.");
    console.log("El sorteo de cada campaña se configura en /admin/sorteos.");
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

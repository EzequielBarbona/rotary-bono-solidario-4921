// Crea la tabla donde queda la foto de cada importacion del padron.
//
// Solo crea una tabla nueva: no toca ninguna de las que existen y no
// reescribe una sola fila. Se puede correr con el sorteo del 19 de
// diciembre en curso, porque la version que esta en la web no conoce
// PadronCarga.
//
// La tabla arranca vacia y eso no se puede arreglar: las cargas
// anteriores no dejaron rastro, asi que las altas y las bajas se empiezan
// a contar desde la primera importacion que se haga despues de esto.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-padron-cargas.mjs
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
  `CREATE TABLE IF NOT EXISTS "PadronCarga" (
     "id" SERIAL NOT NULL,
     "club" TEXT NOT NULL,
     "socios" INTEGER NOT NULL,
     "altas" INTEGER NOT NULL,
     "bajas" INTEGER NOT NULL,
     "cargadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT "PadronCarga_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE INDEX IF NOT EXISTS "PadronCarga_club_cargadoAt_idx" ON "PadronCarga"("club", "cargadoAt")`,
  `CREATE INDEX IF NOT EXISTS "PadronCarga_cargadoAt_idx" ON "PadronCarga"("cargadoAt")`,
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

  if (await existe("PadronCarga")) {
    console.log("PadronCarga ya existia: se deja como esta.");
  }

  // Lo que tiene que quedar igual: los datos de gente que pago y el
  // padron ya cargado.
  const antes = {
    ordenes: await contar("Order"),
    numeros: await contar("Ticket"),
    socios: await contar("ClubSocio"),
  };

  await cliente.query("BEGIN");
  try {
    for (const sentencia of SENTENCIAS) {
      await cliente.query(sentencia);
      console.log(`  ok  ${sentencia.trim().split("\n")[0].slice(0, 78)}`);
    }

    // --- controles antes de confirmar ---
    if (!(await existe("PadronCarga"))) {
      throw new Error("la tabla PadronCarga no quedo creada");
    }
    const despues = {
      ordenes: await contar("Order"),
      numeros: await contar("Ticket"),
      socios: await contar("ClubSocio"),
    };
    for (const k of Object.keys(antes)) {
      if (antes[k] !== despues[k]) {
        throw new Error(`cambiaron las filas de ${k}: ${antes[k]} -> ${despues[k]}`);
      }
    }

    await cliente.query("COMMIT");
    console.log("\nListo. No cambio ninguna fila de las tablas que ya estaban.");
    console.log("Las altas y bajas se empiezan a contar en la proxima importacion del padron.");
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

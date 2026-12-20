// Agrega la columna donde se guarda que paginas lleva cada edicion del
// Informativo y en que orden.
//
// Es una sola sentencia: ADD COLUMN IF NOT EXISTS de una columna que
// admite nulos y no tiene valor por omision. No reescribe la tabla, no
// toca ninguna fila y las ediciones que ya existen quedan en NULL, que
// para lib/informativo-secciones.ts quiere decir "la revista entera", que
// es exactamente como se ven hoy.
//
// Se puede correr con el sorteo del 19 de diciembre en curso: la version
// que esta en la web no conoce esta columna, e InformativoEdicion no la
// toca ni de casualidad.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-informativo-secciones.mjs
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
  `ALTER TABLE "InformativoEdicion" ADD COLUMN IF NOT EXISTS "secciones" TEXT`,
];

const cliente = new pg.Client({ connectionString: cadena });

async function existe(tabla) {
  const { rows } = await cliente.query("SELECT to_regclass($1) AS t", [`public."${tabla}"`]);
  return rows[0].t !== null;
}

async function tieneColumna(tabla, columna) {
  const { rows } = await cliente.query(
    `SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [tabla, columna]
  );
  return rows.length > 0;
}

async function contar(tabla) {
  const { rows } = await cliente.query(`SELECT count(*)::int AS n FROM "${tabla}"`);
  return rows[0].n;
}

async function main() {
  await cliente.connect();

  if (!(await existe("InformativoEdicion"))) {
    console.error("No existe InformativoEdicion: corre antes migrar-informativo.mjs.");
    process.exitCode = 1;
    await cliente.end();
    return;
  }
  if (await tieneColumna("InformativoEdicion", "secciones")) {
    console.log("La columna secciones ya existia: se deja como esta.");
  }

  // Lo que tiene que quedar igual: son los datos de gente que pago, mas
  // las ediciones que ya estan cargadas.
  const antes = {
    ordenes: await contar("Order"),
    numeros: await contar("Ticket"),
    ediciones: await contar("InformativoEdicion"),
  };

  await cliente.query("BEGIN");
  try {
    for (const sentencia of SENTENCIAS) {
      await cliente.query(sentencia);
      console.log(`  ok  ${sentencia.trim().split("\n")[0].slice(0, 78)}`);
    }

    // --- controles antes de confirmar ---
    if (!(await tieneColumna("InformativoEdicion", "secciones"))) {
      throw new Error("la columna secciones no quedo creada");
    }
    const despues = {
      ordenes: await contar("Order"),
      numeros: await contar("Ticket"),
      ediciones: await contar("InformativoEdicion"),
    };
    for (const k of Object.keys(antes)) {
      if (antes[k] !== despues[k]) {
        throw new Error(`cambiaron las filas de ${k}: ${antes[k]} -> ${despues[k]}`);
      }
    }
    const { rows } = await cliente.query(
      `SELECT count(*)::int AS n FROM "InformativoEdicion" WHERE "secciones" IS NOT NULL`
    );
    if (rows[0].n > 0 && antes.ediciones > 0) {
      console.log(`  (${rows[0].n} edición(es) ya tenían secciones elegidas)`);
    }

    await cliente.query("COMMIT");
    console.log("\nListo. Ninguna edición cambió: las que ya estaban llevan la revista entera.");
    console.log("Qué páginas lleva cada edición se elige en /admin/informativo.");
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

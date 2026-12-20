// Crea la tabla de las publicidades de la portada.
//
// Solo crea una tabla nueva: no toca ninguna de las que existen y no
// reescribe una sola fila. La version que esta en la web no conoce
// Banner, asi que se puede correr con una venta en curso.
//
// La tabla arranca vacia y la portada no se rompe por eso: sin
// publicidades cargadas, esa franja no se dibuja.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-banners.mjs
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
  `CREATE TABLE IF NOT EXISTS "Banner" (
     "id" SERIAL NOT NULL,
     "titulo" TEXT NOT NULL,
     "bajada" TEXT,
     "imagen" TEXT,
     "imagenAlt" TEXT,
     "destino" TEXT,
     "boton" TEXT,
     "publicado" BOOLEAN NOT NULL DEFAULT false,
     "orden" INTEGER NOT NULL DEFAULT 0,
     "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "creadoPor" TEXT,
     CONSTRAINT "Banner_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE INDEX IF NOT EXISTS "Banner_publicado_orden_idx" ON "Banner"("publicado", "orden")`,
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

  if (await existe("Banner")) {
    console.log("Banner ya existia: se deja como esta.");
  }

  // Lo que tiene que quedar igual: los datos de gente que pago.
  const antes = {
    ordenes: await contar("Order"),
    numeros: await contar("Ticket"),
    pedidos: await contar("PedidoTienda"),
  };

  await cliente.query("BEGIN");
  try {
    for (const sentencia of SENTENCIAS) {
      await cliente.query(sentencia);
      console.log(`  ok  ${sentencia.trim().split("\n")[0].slice(0, 78)}`);
    }

    // --- controles antes de confirmar ---
    if (!(await existe("Banner"))) {
      throw new Error("la tabla Banner no quedo creada");
    }
    const despues = {
      ordenes: await contar("Order"),
      numeros: await contar("Ticket"),
      pedidos: await contar("PedidoTienda"),
    };
    for (const k of Object.keys(antes)) {
      if (antes[k] !== despues[k]) {
        throw new Error(`cambiaron las filas de ${k}: ${antes[k]} -> ${despues[k]}`);
      }
    }

    await cliente.query("COMMIT");
    console.log("\nListo. No cambio ninguna fila de las tablas que ya estaban.");
    console.log("Las publicidades se cargan en /admin/banners.");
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

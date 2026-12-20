// Crea la tabla de los avisos al celular, en una transaccion.
//
// Es el SQL que imprime
//
//   prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
//
// con IF NOT EXISTS agregado para poder correrlo dos veces, igual que los
// demas migrar-*.mjs y por el mismo motivo: "prisma db push" solo ofrece
// pasar por arriba de sus advertencias con --accept-data-loss.
//
// **No hay una sola sentencia que toque una tabla que ya existe.** Es una
// tabla nueva y su clave foranea contra "Usuario". Por eso se puede
// correr con el sorteo del 19 de diciembre en curso.
//
// Necesita las tablas de usuarios: un aviso se le manda a una cuenta del
// panel, no a cualquiera.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-push.mjs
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
  `CREATE TABLE IF NOT EXISTS "SuscripcionPush" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "aparato" TEXT,
    "creadaAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimoEnvio" TIMESTAMP(3),
    "fallos" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "SuscripcionPush_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "SuscripcionPush_endpoint_key" ON "SuscripcionPush"("endpoint")`,
  `CREATE INDEX IF NOT EXISTS "SuscripcionPush_usuarioId_idx" ON "SuscripcionPush"("usuarioId")`,
  // ADD CONSTRAINT no tiene IF NOT EXISTS: se suelta antes, que sobre una
  // tabla recien creada no suelta nada, y en la segunda corrida la deja igual.
  `ALTER TABLE "SuscripcionPush" DROP CONSTRAINT IF EXISTS "SuscripcionPush_usuarioId_fkey"`,
  `ALTER TABLE "SuscripcionPush" ADD CONSTRAINT "SuscripcionPush_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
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

  if (!(await existe("Usuario"))) {
    console.error("Falta la tabla Usuario: un aviso se le manda a una cuenta del panel.");
    console.error("Corre antes: node ./scripts/migrar-usuarios.mjs");
    await cliente.end();
    process.exit(1);
  }

  // Lo que tiene que quedar igual: son los datos de gente que pago.
  const antes = {
    ordenes: await contar("Order"),
    numeros: await contar("Ticket"),
    cuentas: await contar("Usuario"),
  };

  if (await existe("SuscripcionPush")) {
    console.log("Ya existia SuscripcionPush (se deja como esta).");
  }

  await cliente.query("BEGIN");
  try {
    for (const sentencia of SENTENCIAS) {
      await cliente.query(sentencia);
      console.log(`  ok  ${sentencia.trim().split("\n")[0].slice(0, 78)}`);
    }

    // --- controles antes de confirmar ---
    if (!(await existe("SuscripcionPush"))) {
      throw new Error("la tabla SuscripcionPush no quedo creada");
    }
    const despues = {
      ordenes: await contar("Order"),
      numeros: await contar("Ticket"),
      cuentas: await contar("Usuario"),
    };
    for (const clave of Object.keys(antes)) {
      if (antes[clave] !== despues[clave]) {
        throw new Error(
          `cambiaron las filas de ${clave}: ${antes[clave]} -> ${despues[clave]}`
        );
      }
    }

    await cliente.query("COMMIT");
    console.log("\nListo. Ninguna orden, numero ni cuenta se toco.");
    console.log("Falta cargar PUSH_VAPID_PUBLICA y PUSH_VAPID_PRIVADA en Vercel:");
    console.log("  npx web-push generate-vapid-keys");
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

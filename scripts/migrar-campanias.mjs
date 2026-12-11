// Crea la tabla de las campañas que se dan de alta desde el panel.
//
// Es el SQL que imprime
//
//   prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
//
// con IF NOT EXISTS agregado para poder correrlo dos veces, igual que los
// otros migradores y por el mismo motivo: "prisma db push" solo ofrece
// pasar por arriba de sus advertencias con --accept-data-loss, que
// habilita cualquier cambio destructivo que el esquema llegue a pedir.
//
// **No hay una sola sentencia que toque una tabla que ya existe.** Es un
// CREATE TABLE y tres CREATE INDEX, sin una sola clave foranea: la
// campaña se relaciona con los numeros y las ordenes por el slug, que es
// texto, como ya lo hacian las dos campañas escritas en el codigo. Por eso
// se puede correr con el sorteo del 19 de diciembre en curso: la version
// que esta en la web no conoce esta tabla y no la mira.
//
// Lo que **no** hace: no mueve el PolioPlus ni la camiseta a la base. Esas
// dos siguen en src/lib/campanias.ts con sus paginas escritas a mano, y se
// leen junto con las de aca. Mover una campaña que esta vendiendo hoy no
// tiene ningun beneficio y tiene todo el riesgo.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-campanias.mjs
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
  `CREATE TABLE IF NOT EXISTS "CampaniaBono" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "nombreCorto" TEXT NOT NULL,
    "bajada" TEXT NOT NULL,
    "titular" TEXT NOT NULL,
    "premio" TEXT NOT NULL,
    "premioDetalle" TEXT,
    "precioArs" INTEGER NOT NULL,
    "documento" TEXT NOT NULL DEFAULT 'dni',
    "pideClub" BOOLEAN NOT NULL DEFAULT false,
    "totalNumeros" INTEGER NOT NULL,
    "primerNumero" INTEGER NOT NULL DEFAULT 0,
    "digitos" INTEGER NOT NULL DEFAULT 3,
    "cierreAt" TIMESTAMP(3),
    "sorteo" TEXT,
    "cuentaTitular" TEXT NOT NULL,
    "cuentaCbu" TEXT NOT NULL,
    "cuentaAlias" TEXT NOT NULL,
    "cuentaCuit" TEXT,
    "cuentaNumero" TEXT,
    "soporte" JSONB NOT NULL,
    "fotos" JSONB NOT NULL,
    "logos" JSONB NOT NULL,
    "paletaFondo" TEXT NOT NULL,
    "paletaTexto" TEXT NOT NULL,
    "paletaAcento" TEXT NOT NULL,
    "paletaAcentoTexto" TEXT NOT NULL,
    "publicada" BOOLEAN NOT NULL DEFAULT false,
    "creadoPor" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editadoPor" TEXT,
    "editadoAt" TIMESTAMP(3),
    CONSTRAINT "CampaniaBono_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "CampaniaBono_slug_key" ON "CampaniaBono"("slug")`,
  `CREATE INDEX IF NOT EXISTS "CampaniaBono_publicada_idx" ON "CampaniaBono"("publicada")`,
  `CREATE INDEX IF NOT EXISTS "CampaniaBono_titular_idx" ON "CampaniaBono"("titular")`,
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

  if (await existe("CampaniaBono")) {
    console.log("La tabla CampaniaBono ya existia: se deja como esta.");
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
    if (!(await existe("CampaniaBono"))) {
      throw new Error("la tabla CampaniaBono no quedo creada");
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
    console.log("Las campañas nuevas se dan de alta en /admin/campanias.");
    console.log("El PolioPlus y la camiseta siguen en src/lib/campanias.ts.");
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

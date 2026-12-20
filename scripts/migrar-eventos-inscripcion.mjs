// La inscripcion a un evento del distrito y el cobro de entradas.
//
// Crea una tabla nueva (InscripcionEvento), dos enums
// (ModoInscripcion, EstadoInscripcion) y siete columnas en
// EventoDistrito: inscripcion, inscripcionUrl, inscripcionDesdeAt,
// inscripcionHastaAt, cupo, precioArs, titularCobro y preguntaExtra.
//
// Todas las columnas tienen valor por omision o admiten nulos, asi que
// ningun evento cargado cambia de sentido: los que estan quedan en
// "NINGUNA", que es como se comportan hoy.
//
// Se puede correr con el sorteo del 19 de diciembre en curso: la version
// que esta en la web no conoce ninguna de estas columnas.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-eventos-inscripcion.mjs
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

const TABLAS = ["InscripcionEvento"];

const COLUMNAS = [
  ["EventoDistrito", "inscripcion", `"ModoInscripcion" NOT NULL DEFAULT 'NINGUNA'`],
  ["EventoDistrito", "inscripcionUrl", "TEXT"],
  ["EventoDistrito", "inscripcionDesdeAt", "TIMESTAMP(3)"],
  ["EventoDistrito", "inscripcionHastaAt", "TIMESTAMP(3)"],
  ["EventoDistrito", "cupo", "INTEGER"],
  ["EventoDistrito", "precioArs", "INTEGER NOT NULL DEFAULT 0"],
  ["EventoDistrito", "titularCobro", "TEXT"],
  ["EventoDistrito", "preguntaExtra", "TEXT"],
];

const SENTENCIAS = [
  `DO $$ BEGIN
     CREATE TYPE "ModoInscripcion" AS ENUM ('NINGUNA', 'EXTERNA', 'PROPIA');
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  `DO $$ BEGIN
     CREATE TYPE "EstadoInscripcion" AS ENUM ('PENDIENTE', 'CONFIRMADA', 'CANCELADA', 'EXPIRADA');
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  `CREATE TABLE IF NOT EXISTS "InscripcionEvento" (
     "id" SERIAL NOT NULL,
     "eventoId" INTEGER NOT NULL,
     "nombre" TEXT NOT NULL,
     "email" TEXT NOT NULL,
     "telefono" TEXT NOT NULL,
     "documento" TEXT NOT NULL,
     "club" TEXT,
     "respuesta" TEXT,
     "cantidad" INTEGER NOT NULL DEFAULT 1,
     "precioUnitarioArs" INTEGER NOT NULL DEFAULT 0,
     "recargoArs" INTEGER NOT NULL DEFAULT 0,
     "totalArs" INTEGER NOT NULL DEFAULT 0,
     "estado" "EstadoInscripcion" NOT NULL DEFAULT 'PENDIENTE',
     "medioPago" "MedioPago" NOT NULL DEFAULT 'TRANSFERENCIA',
     "codigo" TEXT NOT NULL,
     "acreditadaAt" TIMESTAMP(3),
     "acreditadaPor" TEXT,
     "receiptImage" BYTEA,
     "receiptMimeType" TEXT,
     "receiptHash" TEXT,
     "mpPagoId" TEXT,
     "mpPreferenciaId" TEXT,
     "mpEstado" TEXT,
     "expiresAt" TIMESTAMP(3),
     "notasInternas" TEXT,
     "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "confirmadaAt" TIMESTAMP(3),
     "canceladaAt" TIMESTAMP(3),
     CONSTRAINT "InscripcionEvento_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "InscripcionEvento_codigo_key" ON "InscripcionEvento"("codigo")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "InscripcionEvento_mpPagoId_key" ON "InscripcionEvento"("mpPagoId")`,
  `CREATE INDEX IF NOT EXISTS "InscripcionEvento_eventoId_estado_creadoAt_idx" ON "InscripcionEvento"("eventoId", "estado", "creadoAt")`,
  `CREATE INDEX IF NOT EXISTS "InscripcionEvento_email_idx" ON "InscripcionEvento"("email")`,
  `CREATE INDEX IF NOT EXISTS "InscripcionEvento_estado_medioPago_expiresAt_idx" ON "InscripcionEvento"("estado", "medioPago", "expiresAt")`,
];

// Las claves foraneas van aparte: si el script se corrio a medias antes,
// crear una que ya existe tira, y Postgres no tiene IF NOT EXISTS para
// esto.
const FORANEAS = [
  [
    "InscripcionEvento_eventoId_fkey",
    `ALTER TABLE "InscripcionEvento" ADD CONSTRAINT "InscripcionEvento_eventoId_fkey"
       FOREIGN KEY ("eventoId") REFERENCES "EventoDistrito"("id") ON DELETE RESTRICT ON UPDATE CASCADE`,
  ],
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

async function tieneForanea(nombre) {
  const { rows } = await cliente.query(`SELECT 1 FROM pg_constraint WHERE conname = $1`, [nombre]);
  return rows.length > 0;
}

async function contar(tabla) {
  const { rows } = await cliente.query(`SELECT count(*)::int AS n FROM "${tabla}"`);
  return rows[0].n;
}

async function main() {
  await cliente.connect();

  if (!(await existe("EventoDistrito"))) {
    console.error("No existe EventoDistrito: corre antes migrar-tienda.mjs.");
    process.exitCode = 1;
    await cliente.end();
    return;
  }
  for (const t of TABLAS) {
    if (await existe(t)) console.log(`La tabla ${t} ya existia: se deja como esta.`);
  }

  // Lo que tiene que quedar igual: son los datos de gente que pago.
  const antes = {
    ordenes: await contar("Order"),
    numeros: await contar("Ticket"),
    usuarios: await contar("Usuario"),
    eventos: await contar("EventoDistrito"),
    pedidos: await contar("PedidoTienda"),
  };

  await cliente.query("BEGIN");
  try {
    for (const sentencia of SENTENCIAS) {
      await cliente.query(sentencia);
      console.log(`  ok  ${sentencia.trim().split("\n")[0].slice(0, 76)}`);
    }
    for (const [tabla, columna, tipo] of COLUMNAS) {
      await cliente.query(`ALTER TABLE "${tabla}" ADD COLUMN IF NOT EXISTS "${columna}" ${tipo}`);
      console.log(`  ok  ${tabla}.${columna}`);
    }
    for (const [nombre, sentencia] of FORANEAS) {
      if (await tieneForanea(nombre)) {
        console.log(`  --  ${nombre} ya estaba`);
        continue;
      }
      await cliente.query(sentencia);
      console.log(`  ok  ${nombre}`);
    }

    // --- controles antes de confirmar ---
    for (const t of TABLAS) {
      if (!(await existe(t))) throw new Error(`la tabla ${t} no quedo creada`);
    }
    for (const [tabla, columna] of COLUMNAS) {
      if (!(await tieneColumna(tabla, columna))) {
        throw new Error(`la columna ${tabla}.${columna} no quedo creada`);
      }
    }

    /*
     * Ningun evento cargado puede haber quedado pidiendo inscripcion: el
     * que ya estaba se avisaba y se iba, y un evento que de golpe pide
     * anotarse manda a la gente a un formulario que nadie configuro.
     */
    const { rows: pidiendo } = await cliente.query(
      `SELECT count(*)::int AS n FROM "EventoDistrito" WHERE "inscripcion" <> 'NINGUNA'`
    );
    if (pidiendo[0].n !== 0) {
      throw new Error(`${pidiendo[0].n} eventos quedaron pidiendo inscripcion`);
    }

    const despues = {
      ordenes: await contar("Order"),
      numeros: await contar("Ticket"),
      usuarios: await contar("Usuario"),
      eventos: await contar("EventoDistrito"),
      pedidos: await contar("PedidoTienda"),
    };
    for (const k of Object.keys(antes)) {
      if (antes[k] !== despues[k]) {
        throw new Error(`cambiaron las filas de ${k}: ${antes[k]} -> ${despues[k]}`);
      }
    }

    await cliente.query("COMMIT");
    console.log("\nListo. Los eventos que ya estaban siguen sin pedir inscripcion:");
    console.log("se prende uno por uno desde /admin/calendario.");
  } catch (error) {
    await cliente.query("ROLLBACK");
    console.error("\nNo se aplico nada:", error.message);
    process.exitCode = 1;
  } finally {
    await cliente.end();
  }
}

main();

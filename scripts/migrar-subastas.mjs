// Crea las tres tablas de las subastas, en una transaccion.
//
// Es el SQL que imprime
//
//   prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
//
// con IF NOT EXISTS agregado para poder correrlo dos veces, igual que
// migrar-tienda.mjs y por el mismo motivo: "prisma db push" solo ofrece
// pasar por arriba de sus advertencias con --accept-data-loss, que
// habilita cualquier cambio destructivo que el esquema llegue a pedir.
// Aca las sentencias estan a la vista y van todas juntas o ninguna.
//
// **No hay una sola sentencia que toque una tabla que ya existe.** Son
// CREATE TYPE, CREATE TABLE, CREATE INDEX y claves foraneas entre las
// tablas nuevas y "TiendaVendedor". Por eso se puede correr con el sorteo
// del 19 de diciembre en curso: la version que esta en la web no conoce
// estas tablas y no las mira.
//
// Necesita que las tablas de la tienda ya existan: una subasta la hace un
// club que esta cargado como vendedor. Si falta "TiendaVendedor", avisa y
// no hace nada.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-subastas.mjs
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
  `DO $$ BEGIN
    CREATE TYPE "ModalidadSubasta" AS ENUM ('ABIERTA', 'CERRADA', 'SEGUNDO_PRECIO', 'HOLANDESA', 'MULTIPLE');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  `DO $$ BEGIN
    CREATE TYPE "EstadoSubasta" AS ENUM ('BORRADOR', 'PUBLICADA', 'CERRADA', 'ADJUDICADA', 'CANCELADA');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  `CREATE TABLE IF NOT EXISTS "Subasta" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "titular" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT,
    "destino" TEXT,
    "modalidad" "ModalidadSubasta" NOT NULL DEFAULT 'ABIERTA',
    "estado" "EstadoSubasta" NOT NULL DEFAULT 'BORRADOR',
    "baseArs" INTEGER NOT NULL,
    "reservaArs" INTEGER,
    "compraYaArs" INTEGER,
    "incrementoArs" INTEGER NOT NULL DEFAULT 0,
    "pisoArs" INTEGER,
    "bajaCadaMin" INTEGER,
    "bajaArs" INTEGER,
    "unidades" INTEGER NOT NULL DEFAULT 1,
    "abreAt" TIMESTAMP(3) NOT NULL,
    "cierraAt" TIMESTAMP(3) NOT NULL,
    "comoSeEntrega" TEXT,
    "creadoPor" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editadoPor" TEXT,
    "editadoAt" TIMESTAMP(3),
    "cerradaAt" TIMESTAMP(3),
    "adjudicadaPor" TEXT,
    CONSTRAINT "Subasta_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "SubastaFoto" (
    "id" SERIAL NOT NULL,
    "subastaId" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "alt" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "subidaPor" TEXT NOT NULL,
    "subidaAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SubastaFoto_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "OfertaSubasta" (
    "id" SERIAL NOT NULL,
    "subastaId" INTEGER NOT NULL,
    "montoArs" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "documento" TEXT NOT NULL,
    "mensaje" TEXT,
    "anulada" BOOLEAN NOT NULL DEFAULT false,
    "anuladaPor" TEXT,
    "motivoAnulada" TEXT,
    "ganadora" BOOLEAN NOT NULL DEFAULT false,
    "aPagarArs" INTEGER,
    "creadaAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT,
    CONSTRAINT "OfertaSubasta_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Subasta_slug_key" ON "Subasta"("slug")`,
  `CREATE INDEX IF NOT EXISTS "Subasta_estado_cierraAt_idx" ON "Subasta"("estado", "cierraAt")`,
  `CREATE INDEX IF NOT EXISTS "Subasta_titular_idx" ON "Subasta"("titular")`,
  `CREATE INDEX IF NOT EXISTS "SubastaFoto_subastaId_orden_idx" ON "SubastaFoto"("subastaId", "orden")`,
  `CREATE INDEX IF NOT EXISTS "OfertaSubasta_subastaId_montoArs_idx" ON "OfertaSubasta"("subastaId", "montoArs")`,
  `CREATE INDEX IF NOT EXISTS "OfertaSubasta_subastaId_creadaAt_idx" ON "OfertaSubasta"("subastaId", "creadaAt")`,
  // ADD CONSTRAINT no tiene IF NOT EXISTS: se suelta antes, que sobre una
  // tabla recien creada no suelta nada, y en la segunda corrida la deja igual.
  `ALTER TABLE "Subasta" DROP CONSTRAINT IF EXISTS "Subasta_titular_fkey"`,
  `ALTER TABLE "Subasta" ADD CONSTRAINT "Subasta_titular_fkey" FOREIGN KEY ("titular") REFERENCES "TiendaVendedor"("titular") ON DELETE RESTRICT ON UPDATE CASCADE`,
  `ALTER TABLE "SubastaFoto" DROP CONSTRAINT IF EXISTS "SubastaFoto_subastaId_fkey"`,
  `ALTER TABLE "SubastaFoto" ADD CONSTRAINT "SubastaFoto_subastaId_fkey" FOREIGN KEY ("subastaId") REFERENCES "Subasta"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "OfertaSubasta" DROP CONSTRAINT IF EXISTS "OfertaSubasta_subastaId_fkey"`,
  `ALTER TABLE "OfertaSubasta" ADD CONSTRAINT "OfertaSubasta_subastaId_fkey" FOREIGN KEY ("subastaId") REFERENCES "Subasta"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
];

const NUEVAS = ["Subasta", "SubastaFoto", "OfertaSubasta"];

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

  if (!(await existe("TiendaVendedor"))) {
    console.error(
      "Falta la tabla TiendaVendedor: una subasta la hace un club cargado como vendedor."
    );
    console.error("Corre antes: node ./scripts/migrar-tienda.mjs");
    await cliente.end();
    process.exit(1);
  }

  // Lo que tiene que quedar igual: son los datos de gente que pago.
  const antes = { ordenes: await contar("Order"), numeros: await contar("Ticket") };

  const yaEstaban = [];
  for (const t of NUEVAS) if (await existe(t)) yaEstaban.push(t);
  if (yaEstaban.length > 0) {
    console.log(`Ya existian (se dejan como estan): ${yaEstaban.join(", ")}`);
  }

  await cliente.query("BEGIN");
  try {
    for (const sentencia of SENTENCIAS) {
      await cliente.query(sentencia);
      console.log(`  ok  ${sentencia.trim().split("\n")[0].slice(0, 78)}`);
    }

    // --- controles antes de confirmar ---
    for (const tabla of NUEVAS) {
      if (!(await existe(tabla))) throw new Error(`la tabla ${tabla} no quedo creada`);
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
    console.log("Las subastas se cargan en /admin/tienda/subastas.");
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

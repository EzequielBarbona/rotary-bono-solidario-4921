// Agrega lo que hace falta para cobrar con Mercado Pago, en una transaccion.
//
// Es el SQL que imprime
//
//   prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
//
// con IF NOT EXISTS agregado para poder correrlo dos veces.
//
// **Este si toca una tabla que ya existe**, al contrario de
// migrar-informativo.mjs, asi que conviene saber exactamente que le hace
// a "Order" y por que se puede correr con el sorteo del 19 de diciembre
// en curso:
//
//   - Le agrega cuatro columnas. Agregar una columna con DEFAULT no
//     reescribe la tabla desde Postgres 11, y la version que esta en la
//     web no las nombra: Prisma pide las columnas por nombre, no con
//     SELECT *, asi que una columna que no conoce no la molesta.
//   - Le saca el NOT NULL a receiptImage y receiptMimeType, porque una
//     orden pagada por Mercado Pago no tiene captura que subir. Sacar un
//     NOT NULL no toca ni una fila y la version vieja sigue mandando el
//     comprobante igual, asi que nada cambia para la venta en curso.
//   - Crea un indice unico sobre mpPagoId. "Order" tiene cientos de
//     filas, no millones: el indice se construye en un parpadeo.
//
// Nada de esto borra ni modifica un dato existente. Antes de confirmar
// controla que las ordenes y los numeros sigan siendo los mismos y, sobre
// todo, que ninguna orden haya perdido su comprobante.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-pagos.mjs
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
  // CREATE TYPE no tiene IF NOT EXISTS, de ahi el bloque.
  `DO $$ BEGIN
    CREATE TYPE "MedioPago" AS ENUM ('TRANSFERENCIA', 'MERCADO_PAGO');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,

  `ALTER TABLE "Order"
    ADD COLUMN IF NOT EXISTS "medioPago" "MedioPago" NOT NULL DEFAULT 'TRANSFERENCIA',
    ADD COLUMN IF NOT EXISTS "mpEstado" TEXT,
    ADD COLUMN IF NOT EXISTS "mpPagoId" TEXT,
    ADD COLUMN IF NOT EXISTS "mpPreferenciaId" TEXT`,

  `ALTER TABLE "Order" ALTER COLUMN "receiptImage" DROP NOT NULL`,
  `ALTER TABLE "Order" ALTER COLUMN "receiptMimeType" DROP NOT NULL`,

  `CREATE TABLE IF NOT EXISTS "CuentaMercadoPago" (
    "id" SERIAL NOT NULL,
    "campania" TEXT NOT NULL,
    "mpUserId" TEXT NOT NULL,
    "apodo" TEXT,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "vencimientoToken" TIMESTAMP(3) NOT NULL,
    "recargoPorciento" DECIMAL(5,2) NOT NULL DEFAULT 0.97,
    "conectadaPor" TEXT NOT NULL,
    "conectadaAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editadaPor" TEXT,
    "editadaAt" TIMESTAMP(3),
    CONSTRAINT "CuentaMercadoPago_pkey" PRIMARY KEY ("id")
  )`,

  `CREATE UNIQUE INDEX IF NOT EXISTS "CuentaMercadoPago_campania_key"
    ON "CuentaMercadoPago"("campania")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Order_mpPagoId_key" ON "Order"("mpPagoId")`,
  `CREATE INDEX IF NOT EXISTS "Order_status_medioPago_expiresAt_idx"
    ON "Order"("status", "medioPago", "expiresAt")`,
];

const COLUMNAS_NUEVAS = ["medioPago", "mpEstado", "mpPagoId", "mpPreferenciaId"];

const cliente = new pg.Client({ connectionString: cadena });

const unDato = async (sql, valores = []) => (await cliente.query(sql, valores)).rows[0];

const contar = async (tabla) =>
  Number((await unDato(`SELECT COUNT(*)::int AS n FROM "${tabla}"`)).n);

const existe = async (tabla) =>
  (await unDato(`SELECT to_regclass($1) IS NOT NULL AS hay`, [`public."${tabla}"`])).hay;

const columna = async (tabla, nombre) =>
  (
    await cliente.query(
      `SELECT is_nullable FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
      [tabla, nombre]
    )
  ).rows[0];

async function main() {
  await cliente.connect();

  // Lo que tiene que quedar igual: son los datos de gente que pago.
  const antes = {
    ordenes: await contar("Order"),
    numeros: await contar("Ticket"),
    comprobantes: Number(
      (await unDato(`SELECT COUNT("receiptImage")::int AS n FROM "Order"`)).n
    ),
  };
  console.log(
    `Antes: ${antes.ordenes} ordenes, ${antes.numeros} numeros, ` +
      `${antes.comprobantes} con comprobante.`
  );

  await cliente.query("BEGIN");
  try {
    for (const sentencia of SENTENCIAS) {
      await cliente.query(sentencia);
      console.log(`  ok  ${sentencia.trim().split("\n")[0].slice(0, 78)}`);
    }

    // --- controles antes de confirmar ---
    for (const nombre of COLUMNAS_NUEVAS) {
      if (!(await columna("Order", nombre))) {
        throw new Error(`la columna Order.${nombre} no quedo creada`);
      }
    }
    for (const nombre of ["receiptImage", "receiptMimeType"]) {
      const c = await columna("Order", nombre);
      if (c?.is_nullable !== "YES") {
        throw new Error(`Order.${nombre} sigue siendo NOT NULL`);
      }
    }
    if (!(await existe("CuentaMercadoPago"))) {
      throw new Error("la tabla CuentaMercadoPago no quedo creada");
    }

    const despues = {
      ordenes: await contar("Order"),
      numeros: await contar("Ticket"),
      comprobantes: Number(
        (await unDato(`SELECT COUNT("receiptImage")::int AS n FROM "Order"`)).n
      ),
    };
    for (const clave of ["ordenes", "numeros", "comprobantes"]) {
      if (despues[clave] !== antes[clave]) {
        throw new Error(
          `cambio la cuenta de ${clave}: ${antes[clave]} -> ${despues[clave]}`
        );
      }
    }

    await cliente.query("COMMIT");
    console.log("\nListo. Ninguna orden ni ningun comprobante se toco.");
    console.log("Las cuentas de Mercado Pago se conectan desde /admin/pagos.");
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

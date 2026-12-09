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
//   - Renombra CuentaMercadoPago.campania a titular, si la version
//     anterior de este script ya la habia creado. Esa tabla no tiene
//     datos de nadie: la escribe un club cuando conecta su cuenta.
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
  /*
   * La columna se llamo "campania" en la primera version de este script.
   * Paso a llamarse "titular" cuando la misma tabla empezo a guardar
   * tambien la cuenta de un club para la tienda, que no es una campaña.
   * El bloque esta para las bases donde la version vieja ya corrio: si la
   * tabla todavia no existe, no hace nada y la crea el CREATE de abajo con
   * el nombre nuevo.
   */
  `DO $$ BEGIN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'CuentaMercadoPago'
         AND column_name = 'campania'
    ) THEN
      ALTER TABLE "CuentaMercadoPago" RENAME COLUMN "campania" TO "titular";
      ALTER INDEX IF EXISTS "CuentaMercadoPago_campania_key"
        RENAME TO "CuentaMercadoPago_titular_key";
      -- Lo que antes era un slug suelto ahora se escribe "campania:<slug>",
      -- porque el mismo campo tiene que poder decir "club:<nombre>".
      UPDATE "CuentaMercadoPago" SET "titular" = 'campania:' || "titular"
       WHERE "titular" NOT LIKE '%:%' AND "titular" <> 'distrito';
    END IF;
  END $$`,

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
    "titular" TEXT NOT NULL,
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

  `CREATE UNIQUE INDEX IF NOT EXISTS "CuentaMercadoPago_titular_key"
    ON "CuentaMercadoPago"("titular")`,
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
    if (!(await columna("CuentaMercadoPago", "titular"))) {
      throw new Error("CuentaMercadoPago.titular no quedo creada");
    }
    if (await columna("CuentaMercadoPago", "campania")) {
      throw new Error("CuentaMercadoPago.campania sigue ahi: el renombre no paso");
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

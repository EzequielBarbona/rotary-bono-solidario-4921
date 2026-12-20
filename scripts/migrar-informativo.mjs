// Crea las nueve tablas del Informativo, en una transaccion.
//
// Es el SQL que imprime
//
//   prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
//
// con IF NOT EXISTS agregado para poder correrlo dos veces, por el mismo
// motivo que migrar-usuarios.mjs: "prisma db push" solo ofrece pasar por
// arriba de sus advertencias con --accept-data-loss, que habilita
// cualquier cambio destructivo que el esquema llegue a pedir. Aca las
// sentencias estan a la vista y van todas juntas o ninguna.
//
// **No hay una sola sentencia que toque una tabla que ya existe.** Son
// CREATE TABLE, CREATE INDEX y claves foraneas entre las tablas nuevas.
// Eso es lo que permite correrlo con el sorteo del 19 de diciembre en
// curso: la version que esta en la web no conoce estas tablas y no las
// mira.
//
// Antes de confirmar controla que las nueve tablas existan y que las
// ordenes y los numeros sigan siendo los mismos. Si algo no cuadra hace
// ROLLBACK y la base queda como estaba.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-informativo.mjs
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
  `CREATE TABLE IF NOT EXISTS "InformativoEdicion" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "periodo" TEXT NOT NULL,
    "lapso" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "bajada" TEXT NOT NULL,
    "fotoTapa" TEXT,
    "fotoTapaPie" TEXT,
    "enEstaEdicion" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'borrador',
    "publicadaAt" TIMESTAMP(3),
    "publicadaPor" TEXT,
    "anioRotario" INTEGER NOT NULL,
    "corte" TIMESTAMP(3) NOT NULL,
    "archivo" TEXT,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadoPor" TEXT,
    "editadoAt" TIMESTAMP(3) NOT NULL,
    "editadoPor" TEXT,
    CONSTRAINT "InformativoEdicion_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "InformativoFila" (
    "id" SERIAL NOT NULL,
    "edicionId" INTEGER NOT NULL,
    "club" TEXT NOT NULL,
    "numeroRotary" TEXT,
    "socios" INTEGER,
    "anual" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "polioPlus" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "dotacion" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "otros" DECIMAL(14,2) NOT NULL DEFAULT 0,
    CONSTRAINT "InformativoFila_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "InformativoNota" (
    "id" SERIAL NOT NULL,
    "edicionId" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "titulo" TEXT NOT NULL,
    "bajada" TEXT,
    "cuerpo" TEXT NOT NULL,
    CONSTRAINT "InformativoNota_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "InformativoFirma" (
    "id" SERIAL NOT NULL,
    "notaId" INTEGER NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "nombre" TEXT NOT NULL,
    "cargo" TEXT,
    CONSTRAINT "InformativoFirma_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "InformativoProyecto" (
    "id" SERIAL NOT NULL,
    "edicionId" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "titulo" TEXT NOT NULL,
    "bajada" TEXT,
    "subvencion" TEXT,
    "montoUsd" DECIMAL(14,2),
    "tipo" TEXT,
    "club" TEXT NOT NULL,
    "localidad" TEXT,
    "socios" TEXT,
    "donante" TEXT,
    "comision" TEXT,
    "cuerpo" TEXT NOT NULL,
    "contacto" TEXT,
    CONSTRAINT "InformativoProyecto_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "InformativoFoto" (
    "id" SERIAL NOT NULL,
    "proyectoId" INTEGER NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "url" TEXT NOT NULL,
    "pie" TEXT,
    CONSTRAINT "InformativoFoto_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "InformativoSubvencion" (
    "id" SERIAL NOT NULL,
    "edicionId" INTEGER NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "numero" TEXT NOT NULL,
    "club" TEXT NOT NULL,
    "montoUsd" DECIMAL(14,2),
    CONSTRAINT "InformativoSubvencion_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "InformativoPlaca" (
    "id" SERIAL NOT NULL,
    "edicionId" INTEGER NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "imagen" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "enlace" TEXT,
    CONSTRAINT "InformativoPlaca_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "ComiteIntegrante" (
    "id" SERIAL NOT NULL,
    "anioRotario" INTEGER NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "nombre" TEXT NOT NULL,
    "cargo" TEXT NOT NULL,
    "club" TEXT,
    "foto" TEXT,
    "detalle" TEXT,
    CONSTRAINT "ComiteIntegrante_pkey" PRIMARY KEY ("id")
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "InformativoEdicion_slug_key" ON "InformativoEdicion"("slug")`,
  `CREATE INDEX IF NOT EXISTS "InformativoEdicion_estado_idx" ON "InformativoEdicion"("estado")`,
  `CREATE INDEX IF NOT EXISTS "InformativoFila_edicionId_idx" ON "InformativoFila"("edicionId")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "InformativoFila_edicionId_club_key" ON "InformativoFila"("edicionId", "club")`,
  `CREATE INDEX IF NOT EXISTS "InformativoNota_edicionId_idx" ON "InformativoNota"("edicionId")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "InformativoNota_edicionId_slug_key" ON "InformativoNota"("edicionId", "slug")`,
  `CREATE INDEX IF NOT EXISTS "InformativoFirma_notaId_idx" ON "InformativoFirma"("notaId")`,
  `CREATE INDEX IF NOT EXISTS "InformativoProyecto_edicionId_idx" ON "InformativoProyecto"("edicionId")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "InformativoProyecto_edicionId_slug_key" ON "InformativoProyecto"("edicionId", "slug")`,
  `CREATE INDEX IF NOT EXISTS "InformativoFoto_proyectoId_idx" ON "InformativoFoto"("proyectoId")`,
  `CREATE INDEX IF NOT EXISTS "InformativoSubvencion_edicionId_idx" ON "InformativoSubvencion"("edicionId")`,
  `CREATE INDEX IF NOT EXISTS "InformativoPlaca_edicionId_idx" ON "InformativoPlaca"("edicionId")`,
  `CREATE INDEX IF NOT EXISTS "ComiteIntegrante_anioRotario_idx" ON "ComiteIntegrante"("anioRotario")`,
  `ALTER TABLE "InformativoFila" DROP CONSTRAINT IF EXISTS "InformativoFila_edicionId_fkey"`,
  `ALTER TABLE "InformativoFila" ADD CONSTRAINT "InformativoFila_edicionId_fkey" FOREIGN KEY ("edicionId") REFERENCES "InformativoEdicion"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "InformativoNota" DROP CONSTRAINT IF EXISTS "InformativoNota_edicionId_fkey"`,
  `ALTER TABLE "InformativoNota" ADD CONSTRAINT "InformativoNota_edicionId_fkey" FOREIGN KEY ("edicionId") REFERENCES "InformativoEdicion"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "InformativoFirma" DROP CONSTRAINT IF EXISTS "InformativoFirma_notaId_fkey"`,
  `ALTER TABLE "InformativoFirma" ADD CONSTRAINT "InformativoFirma_notaId_fkey" FOREIGN KEY ("notaId") REFERENCES "InformativoNota"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "InformativoProyecto" DROP CONSTRAINT IF EXISTS "InformativoProyecto_edicionId_fkey"`,
  `ALTER TABLE "InformativoProyecto" ADD CONSTRAINT "InformativoProyecto_edicionId_fkey" FOREIGN KEY ("edicionId") REFERENCES "InformativoEdicion"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "InformativoFoto" DROP CONSTRAINT IF EXISTS "InformativoFoto_proyectoId_fkey"`,
  `ALTER TABLE "InformativoFoto" ADD CONSTRAINT "InformativoFoto_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "InformativoProyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "InformativoSubvencion" DROP CONSTRAINT IF EXISTS "InformativoSubvencion_edicionId_fkey"`,
  `ALTER TABLE "InformativoSubvencion" ADD CONSTRAINT "InformativoSubvencion_edicionId_fkey" FOREIGN KEY ("edicionId") REFERENCES "InformativoEdicion"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "InformativoPlaca" DROP CONSTRAINT IF EXISTS "InformativoPlaca_edicionId_fkey"`,
  `ALTER TABLE "InformativoPlaca" ADD CONSTRAINT "InformativoPlaca_edicionId_fkey" FOREIGN KEY ("edicionId") REFERENCES "InformativoEdicion"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
];

const NUEVAS = [
  "InformativoEdicion",
  "InformativoFila",
  "InformativoNota",
  "InformativoFirma",
  "InformativoProyecto",
  "InformativoFoto",
  "InformativoSubvencion",
  "InformativoPlaca",
  "ComiteIntegrante",
];

const cliente = new pg.Client({ connectionString: cadena });

const contar = async (tabla) =>
  Number((await cliente.query(`SELECT COUNT(*)::int AS n FROM "${tabla}"`)).rows[0].n);

const existe = async (tabla) =>
  (await cliente.query(`SELECT to_regclass($1) IS NOT NULL AS hay`, [`public."${tabla}"`]))
    .rows[0].hay;

async function main() {
  await cliente.connect();

  // Lo que tiene que quedar igual: son los datos de gente que pago.
  const antes = { ordenes: await contar("Order"), numeros: await contar("Ticket") };
  console.log(`Antes: ${antes.ordenes} ordenes, ${antes.numeros} numeros.`);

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
    console.log("\nListo. Las nueve tablas estan creadas y no se toco nada mas.");
    console.log("El Informativo se carga desde /admin/informativo.");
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

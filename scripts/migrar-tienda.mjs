// Crea las diez tablas de la tienda y del calendario, en una transaccion.
//
// Es el SQL que imprime
//
//   prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
//
// con IF NOT EXISTS agregado para poder correrlo dos veces, por el mismo
// motivo que migrar-informativo.mjs: "prisma db push" solo ofrece pasar
// por arriba de sus advertencias con --accept-data-loss, que habilita
// cualquier cambio destructivo que el esquema llegue a pedir. Aca las
// sentencias estan a la vista y van todas juntas o ninguna.
//
// **No hay una sola sentencia que toque una tabla que ya existe.** Son
// CREATE TYPE, CREATE TABLE, CREATE INDEX y claves foraneas entre las
// tablas nuevas. Eso es lo que permite correrlo con el sorteo del 19 de
// diciembre en curso: la version que esta en la web no conoce estas tablas
// y no las mira.
//
// Las claves foraneas van con DROP CONSTRAINT IF EXISTS adelante porque
// ADD CONSTRAINT no tiene IF NOT EXISTS. Sobre una tabla recien creada no
// hay nada que soltar, y en la segunda corrida la vuelve a poner igual.
//
// Antes de confirmar controla que las nueve tablas existan y que las
// ordenes y los numeros sigan siendo los mismos. Si algo no cuadra hace
// ROLLBACK y la base queda como estaba.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-tienda.mjs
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
    CREATE TYPE "EstadoProducto" AS ENUM ('BORRADOR', 'PUBLICADO', 'PAUSADO');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  `DO $$ BEGIN
    CREATE TYPE "ModoEntrega" AS ENUM ('ENVIO_DOMICILIO', 'RETIRO_EVENTO', 'RETIRO_ACORDADO');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  `DO $$ BEGIN
    CREATE TYPE "EstadoPedido" AS ENUM ('PENDIENTE', 'PAGADO', 'EN_PREPARACION', 'ENVIADO', 'ENTREGADO', 'CANCELADO', 'EXPIRADO', 'DEVUELTO');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  `CREATE TABLE IF NOT EXISTS "EventoDistrito" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT,
    "inicioAt" TIMESTAMP(3) NOT NULL,
    "finAt" TIMESTAMP(3),
    "todoElDia" BOOLEAN NOT NULL DEFAULT false,
    "lugar" TEXT,
    "direccion" TEXT,
    "localidad" TEXT,
    "provincia" TEXT,
    "habilitaRetiro" BOOLEAN NOT NULL DEFAULT false,
    "retiroHastaAt" TIMESTAMP(3),
    "publicado" BOOLEAN NOT NULL DEFAULT false,
    "creadoPor" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editadoPor" TEXT,
    "editadoAt" TIMESTAMP(3),

    CONSTRAINT "EventoDistrito_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "TiendaVendedor" (
    "id" SERIAL NOT NULL,
    "titular" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "razonSocial" TEXT,
    "cuit" TEXT,
    "domicilio" TEXT,
    "localidad" TEXT NOT NULL,
    "provincia" TEXT NOT NULL,
    "codigoPostal" TEXT NOT NULL,
    "contactoEmail" TEXT NOT NULL,
    "contactoTelefono" TEXT NOT NULL,
    "politicaCambios" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoPor" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editadoPor" TEXT,
    "editadoAt" TIMESTAMP(3),

    CONSTRAINT "TiendaVendedor_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "Producto" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "titular" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "precioArs" INTEGER NOT NULL,
    "estado" "EstadoProducto" NOT NULL DEFAULT 'BORRADOR',
    "esFisico" BOOLEAN NOT NULL DEFAULT true,
    "pesoGramos" INTEGER,
    "largoCm" INTEGER,
    "anchoCm" INTEGER,
    "altoCm" INTEGER,
    "localidadOrigen" TEXT,
    "provinciaOrigen" TEXT,
    "codigoPostalOrigen" TEXT,
    "aceptaEnvio" BOOLEAN NOT NULL DEFAULT true,
    "aceptaRetiroEnEventos" BOOLEAN NOT NULL DEFAULT false,
    "aceptaRetiroAcordado" BOOLEAN NOT NULL DEFAULT false,
    "detalleRetiro" TEXT,
    "envioFijoArs" INTEGER,
    "envioGratisDesdeArs" INTEGER,
    "creadoPor" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editadoPor" TEXT,
    "editadoAt" TIMESTAMP(3),

    CONSTRAINT "Producto_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "ProductoFoto" (
    "id" SERIAL NOT NULL,
    "productoId" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "alt" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "subidaPor" TEXT NOT NULL,
    "subidaAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductoFoto_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "ProductoVariante" (
    "id" SERIAL NOT NULL,
    "productoId" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "codigo" TEXT,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "reservado" INTEGER NOT NULL DEFAULT 0,
    "precioArs" INTEGER,
    "pesoGramos" INTEGER,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "activa" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ProductoVariante_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "ProductoEvento" (
    "productoId" INTEGER NOT NULL,
    "eventoId" INTEGER NOT NULL,

    CONSTRAINT "ProductoEvento_pkey" PRIMARY KEY ("productoId","eventoId")
)`,
  `CREATE TABLE IF NOT EXISTS "PedidoTienda" (
    "id" SERIAL NOT NULL,
    "titular" TEXT NOT NULL,
    "compradorNombre" TEXT NOT NULL,
    "compradorEmail" TEXT NOT NULL,
    "compradorTelefono" TEXT NOT NULL,
    "compradorDocumento" TEXT NOT NULL,
    "modoEntrega" "ModoEntrega" NOT NULL,
    "eventoId" INTEGER,
    "envioCalle" TEXT,
    "envioNumero" TEXT,
    "envioPisoDepto" TEXT,
    "envioLocalidad" TEXT,
    "envioProvincia" TEXT,
    "envioCodigoPostal" TEXT,
    "envioNotas" TEXT,
    "envioMetodo" TEXT,
    "subtotalArs" INTEGER NOT NULL,
    "envioArs" INTEGER NOT NULL DEFAULT 0,
    "recargoArs" INTEGER NOT NULL DEFAULT 0,
    "totalArs" INTEGER NOT NULL,
    "estado" "EstadoPedido" NOT NULL DEFAULT 'PENDIENTE',
    "medioPago" "MedioPago" NOT NULL DEFAULT 'TRANSFERENCIA',
    "receiptImage" BYTEA,
    "receiptMimeType" TEXT,
    "receiptHash" TEXT,
    "mpPagoId" TEXT,
    "mpPreferenciaId" TEXT,
    "mpEstado" TEXT,
    "expiresAt" TIMESTAMP(3),
    "aceptoTerminosAt" TIMESTAMP(3),
    "seguimiento" TEXT,
    "transportista" TEXT,
    "notasInternas" TEXT,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pagadoAt" TIMESTAMP(3),
    "enviadoAt" TIMESTAMP(3),
    "entregadoAt" TIMESTAMP(3),

    CONSTRAINT "PedidoTienda_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "PedidoItem" (
    "id" SERIAL NOT NULL,
    "pedidoId" INTEGER NOT NULL,
    "productoId" INTEGER NOT NULL,
    "varianteId" INTEGER NOT NULL,
    "nombreProducto" TEXT NOT NULL,
    "nombreVariante" TEXT NOT NULL,
    "precioUnitarioArs" INTEGER NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "pesoGramos" INTEGER,

    CONSTRAINT "PedidoItem_pkey" PRIMARY KEY ("id")
)`,
  `CREATE TABLE IF NOT EXISTS "Arrepentimiento" (
    "id" SERIAL NOT NULL,
    "pedidoId" INTEGER NOT NULL,
    "pedidoPorEmail" TEXT NOT NULL,
    "motivo" TEXT,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atendidoPor" TEXT,
    "atendidoAt" TIMESTAMP(3),
    "resolucion" TEXT,

    CONSTRAINT "Arrepentimiento_pkey" PRIMARY KEY ("id")
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "EventoDistrito_slug_key" ON "EventoDistrito"("slug")`,
  `CREATE INDEX IF NOT EXISTS "EventoDistrito_publicado_inicioAt_idx" ON "EventoDistrito"("publicado", "inicioAt")`,
  `CREATE INDEX IF NOT EXISTS "EventoDistrito_habilitaRetiro_inicioAt_idx" ON "EventoDistrito"("habilitaRetiro", "inicioAt")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "TiendaVendedor_titular_key" ON "TiendaVendedor"("titular")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Producto_slug_key" ON "Producto"("slug")`,
  `CREATE INDEX IF NOT EXISTS "Producto_estado_titular_idx" ON "Producto"("estado", "titular")`,
  `CREATE INDEX IF NOT EXISTS "Producto_titular_idx" ON "Producto"("titular")`,
  `CREATE INDEX IF NOT EXISTS "ProductoFoto_productoId_orden_idx" ON "ProductoFoto"("productoId", "orden")`,
  `CREATE INDEX IF NOT EXISTS "ProductoVariante_productoId_orden_idx" ON "ProductoVariante"("productoId", "orden")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ProductoVariante_productoId_nombre_key" ON "ProductoVariante"("productoId", "nombre")`,
  `CREATE INDEX IF NOT EXISTS "ProductoEvento_eventoId_idx" ON "ProductoEvento"("eventoId")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "PedidoTienda_mpPagoId_key" ON "PedidoTienda"("mpPagoId")`,
  `CREATE INDEX IF NOT EXISTS "PedidoTienda_titular_estado_creadoAt_idx" ON "PedidoTienda"("titular", "estado", "creadoAt")`,
  `CREATE INDEX IF NOT EXISTS "PedidoTienda_estado_medioPago_expiresAt_idx" ON "PedidoTienda"("estado", "medioPago", "expiresAt")`,
  `CREATE INDEX IF NOT EXISTS "PedidoTienda_compradorEmail_idx" ON "PedidoTienda"("compradorEmail")`,
  `CREATE INDEX IF NOT EXISTS "PedidoTienda_eventoId_idx" ON "PedidoTienda"("eventoId")`,
  `CREATE INDEX IF NOT EXISTS "PedidoItem_pedidoId_idx" ON "PedidoItem"("pedidoId")`,
  `CREATE INDEX IF NOT EXISTS "PedidoItem_productoId_idx" ON "PedidoItem"("productoId")`,
  `CREATE INDEX IF NOT EXISTS "Arrepentimiento_pedidoId_idx" ON "Arrepentimiento"("pedidoId")`,
  `CREATE INDEX IF NOT EXISTS "Arrepentimiento_atendidoAt_idx" ON "Arrepentimiento"("atendidoAt")`,
  `ALTER TABLE "Producto" DROP CONSTRAINT IF EXISTS "Producto_titular_fkey"`,
  `ALTER TABLE "Producto" ADD CONSTRAINT "Producto_titular_fkey" FOREIGN KEY ("titular") REFERENCES "TiendaVendedor"("titular") ON DELETE RESTRICT ON UPDATE CASCADE`,
  `ALTER TABLE "ProductoFoto" DROP CONSTRAINT IF EXISTS "ProductoFoto_productoId_fkey"`,
  `ALTER TABLE "ProductoFoto" ADD CONSTRAINT "ProductoFoto_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "ProductoVariante" DROP CONSTRAINT IF EXISTS "ProductoVariante_productoId_fkey"`,
  `ALTER TABLE "ProductoVariante" ADD CONSTRAINT "ProductoVariante_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "ProductoEvento" DROP CONSTRAINT IF EXISTS "ProductoEvento_productoId_fkey"`,
  `ALTER TABLE "ProductoEvento" ADD CONSTRAINT "ProductoEvento_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "ProductoEvento" DROP CONSTRAINT IF EXISTS "ProductoEvento_eventoId_fkey"`,
  `ALTER TABLE "ProductoEvento" ADD CONSTRAINT "ProductoEvento_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "EventoDistrito"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "PedidoTienda" DROP CONSTRAINT IF EXISTS "PedidoTienda_titular_fkey"`,
  `ALTER TABLE "PedidoTienda" ADD CONSTRAINT "PedidoTienda_titular_fkey" FOREIGN KEY ("titular") REFERENCES "TiendaVendedor"("titular") ON DELETE RESTRICT ON UPDATE CASCADE`,
  `ALTER TABLE "PedidoTienda" DROP CONSTRAINT IF EXISTS "PedidoTienda_eventoId_fkey"`,
  `ALTER TABLE "PedidoTienda" ADD CONSTRAINT "PedidoTienda_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "EventoDistrito"("id") ON DELETE RESTRICT ON UPDATE CASCADE`,
  `ALTER TABLE "PedidoItem" DROP CONSTRAINT IF EXISTS "PedidoItem_pedidoId_fkey"`,
  `ALTER TABLE "PedidoItem" ADD CONSTRAINT "PedidoItem_pedidoId_fkey" FOREIGN KEY ("pedidoId") REFERENCES "PedidoTienda"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "PedidoItem" DROP CONSTRAINT IF EXISTS "PedidoItem_productoId_fkey"`,
  `ALTER TABLE "PedidoItem" ADD CONSTRAINT "PedidoItem_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE RESTRICT ON UPDATE CASCADE`,
  `ALTER TABLE "PedidoItem" DROP CONSTRAINT IF EXISTS "PedidoItem_varianteId_fkey"`,
  `ALTER TABLE "PedidoItem" ADD CONSTRAINT "PedidoItem_varianteId_fkey" FOREIGN KEY ("varianteId") REFERENCES "ProductoVariante"("id") ON DELETE RESTRICT ON UPDATE CASCADE`,
  `ALTER TABLE "Arrepentimiento" DROP CONSTRAINT IF EXISTS "Arrepentimiento_pedidoId_fkey"`,
  `ALTER TABLE "Arrepentimiento" ADD CONSTRAINT "Arrepentimiento_pedidoId_fkey" FOREIGN KEY ("pedidoId") REFERENCES "PedidoTienda"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  /*
   * Lo que se agrego despues de la primera version de este script: a que
   * rama apunta un evento y su cronograma. Van al final para que este
   * archivo siga siendo el mismo SQL que imprime prisma migrate diff mas
   * los IF NOT EXISTS, y no una lista reordenada a mano.
   */
  `DO $$ BEGIN
    CREATE TYPE "Rama" AS ENUM ('ROTARY', 'ROTARACT', 'INTERACT');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  /*
   * Con DEFAULT para que las filas que ya estan queden con la lista
   * vacia y no en NULL, y despues sin DEFAULT porque Prisma no lo espera
   * en una lista: dejarlo hace que cada migrate diff siguiente pida
   * sacarlo, y un diff que nunca esta limpio deja de servir para avisar.
   */
  `ALTER TABLE "EventoDistrito"
    ADD COLUMN IF NOT EXISTS "ramas" "Rama"[] DEFAULT ARRAY[]::"Rama"[]`,
  `UPDATE "EventoDistrito" SET "ramas" = ARRAY[]::"Rama"[] WHERE "ramas" IS NULL`,
  `ALTER TABLE "EventoDistrito" ALTER COLUMN "ramas" DROP DEFAULT`,

  `DO $$ BEGIN
    CREATE TYPE "Modalidad" AS ENUM ('PRESENCIAL', 'VIRTUAL', 'MIXTA');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  `DO $$ BEGIN
    CREATE TYPE "TipoEvento" AS ENUM ('EVENTO', 'APERTURA', 'CIERRE');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  `ALTER TABLE "EventoDistrito"
    ADD COLUMN IF NOT EXISTS "enlace" TEXT,
    ADD COLUMN IF NOT EXISTS "modalidad" "Modalidad" NOT NULL DEFAULT 'PRESENCIAL',
    ADD COLUMN IF NOT EXISTS "tipo" "TipoEvento" NOT NULL DEFAULT 'EVENTO'`,
  `CREATE INDEX IF NOT EXISTS "EventoDistrito_publicado_tipo_inicioAt_idx"
    ON "EventoDistrito"("publicado", "tipo", "inicioAt")`,

  `CREATE TABLE IF NOT EXISTS "EventoCronograma" (
    "id" SERIAL NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "desdeAt" TIMESTAMP(3) NOT NULL,
    "hastaAt" TIMESTAMP(3),
    "titulo" TEXT NOT NULL,
    "detalle" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "EventoCronograma_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "EventoCronograma_eventoId_desdeAt_orden_idx"
    ON "EventoCronograma"("eventoId", "desdeAt", "orden")`,
  `ALTER TABLE "EventoCronograma" DROP CONSTRAINT IF EXISTS "EventoCronograma_eventoId_fkey"`,
  `ALTER TABLE "EventoCronograma" ADD CONSTRAINT "EventoCronograma_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "EventoDistrito"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
];

const NUEVAS = [
  "EventoDistrito",
  "TiendaVendedor",
  "Producto",
  "ProductoFoto",
  "ProductoVariante",
  "ProductoEvento",
  "PedidoTienda",
  "PedidoItem",
  "Arrepentimiento",
  "EventoCronograma",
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
    console.log("\nListo. Ninguna orden ni ningun numero se toco.");
    console.log("Los eventos se cargan en /admin/calendario y los productos en /admin/tienda.");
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

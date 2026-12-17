// Los distintivos del perfil y los socios PolioPlus.
//
// Crea cinco tablas nuevas (Distintivo, DistintivoUsuario,
// SocioPolioPlus, AportePolioPlus, EnvioPolioPlus) y agrega tres
// columnas: Producto.aceptaDescuentos, PedidoTienda.descuentoArs y
// PedidoTienda.descuentoMotivo. Las tres tienen valor por omision o
// admiten nulos, asi que ninguna fila cargada cambia de sentido.
//
// Tambien deja sembrado el distintivo "socio-polioplus" con 10% de
// descuento, porque es el que el alta de un socio otorga por slug: sin
// la fila, aprobar una solicitud no pondria ninguna chapita y nadie
// entenderia por que.
//
// Se puede correr con el sorteo del 19 de diciembre en curso: la version
// que esta en la web no conoce ninguna de estas tablas.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-distintivos.mjs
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

const TABLAS = [
  "Distintivo",
  "DistintivoUsuario",
  "SocioPolioPlus",
  "AportePolioPlus",
  "EnvioPolioPlus",
];

const COLUMNAS = [
  ["Producto", "aceptaDescuentos", 'BOOLEAN NOT NULL DEFAULT true'],
  ["PedidoTienda", "descuentoArs", "INTEGER NOT NULL DEFAULT 0"],
  ["PedidoTienda", "descuentoMotivo", "TEXT"],
];

const SENTENCIAS = [
  `DO $$ BEGIN
     CREATE TYPE "EstadoSocioPolio" AS ENUM ('PENDIENTE', 'ACTIVO', 'RECHAZADO', 'BAJA');
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  `CREATE TABLE IF NOT EXISTS "Distintivo" (
     "id" SERIAL NOT NULL,
     "slug" TEXT NOT NULL,
     "nombre" TEXT NOT NULL,
     "detalle" TEXT,
     "color" TEXT NOT NULL DEFAULT 'azure',
     "icono" TEXT,
     "descuentoPorciento" INTEGER NOT NULL DEFAULT 0,
     "activo" BOOLEAN NOT NULL DEFAULT true,
     "orden" INTEGER NOT NULL DEFAULT 0,
     "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT "Distintivo_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Distintivo_slug_key" ON "Distintivo"("slug")`,
  `CREATE INDEX IF NOT EXISTS "Distintivo_activo_orden_idx" ON "Distintivo"("activo", "orden")`,

  `CREATE TABLE IF NOT EXISTS "DistintivoUsuario" (
     "id" SERIAL NOT NULL,
     "distintivoId" INTEGER NOT NULL,
     "usuarioId" INTEGER NOT NULL,
     "desdeAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "hastaAt" TIMESTAMP(3),
     "puestoPor" TEXT,
     "nota" TEXT,
     CONSTRAINT "DistintivoUsuario_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "DistintivoUsuario_distintivoId_usuarioId_key" ON "DistintivoUsuario"("distintivoId", "usuarioId")`,
  `CREATE INDEX IF NOT EXISTS "DistintivoUsuario_usuarioId_idx" ON "DistintivoUsuario"("usuarioId")`,

  `CREATE TABLE IF NOT EXISTS "SocioPolioPlus" (
     "id" SERIAL NOT NULL,
     "usuarioId" INTEGER,
     "nombre" TEXT NOT NULL,
     "email" TEXT,
     "telefono" TEXT,
     "documento" TEXT,
     "club" TEXT,
     "cartaTexto" TEXT NOT NULL,
     "cartaAceptadaAt" TIMESTAMP(3),
     "estado" "EstadoSocioPolio" NOT NULL DEFAULT 'PENDIENTE',
     "compromisoUsd" INTEGER NOT NULL DEFAULT 100,
     "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "decididoPor" TEXT,
     "decididoAt" TIMESTAMP(3),
     "titular" TEXT,
     "notas" TEXT,
     CONSTRAINT "SocioPolioPlus_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE INDEX IF NOT EXISTS "SocioPolioPlus_estado_idx" ON "SocioPolioPlus"("estado")`,
  `CREATE INDEX IF NOT EXISTS "SocioPolioPlus_usuarioId_idx" ON "SocioPolioPlus"("usuarioId")`,
  `CREATE INDEX IF NOT EXISTS "SocioPolioPlus_titular_idx" ON "SocioPolioPlus"("titular")`,

  `CREATE TABLE IF NOT EXISTS "AportePolioPlus" (
     "id" SERIAL NOT NULL,
     "socioId" INTEGER NOT NULL,
     "fecha" TIMESTAMP(3) NOT NULL,
     "montoArs" INTEGER NOT NULL,
     "montoUsd" INTEGER,
     "comprobanteImagen" BYTEA,
     "comprobanteMime" TEXT,
     "comprobanteHash" TEXT,
     "cargadoPor" TEXT,
     "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "aceptado" BOOLEAN NOT NULL DEFAULT false,
     "aceptadoAt" TIMESTAMP(3),
     "nota" TEXT,
     CONSTRAINT "AportePolioPlus_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE INDEX IF NOT EXISTS "AportePolioPlus_socioId_fecha_idx" ON "AportePolioPlus"("socioId", "fecha")`,
  `CREATE INDEX IF NOT EXISTS "AportePolioPlus_comprobanteHash_idx" ON "AportePolioPlus"("comprobanteHash")`,

  `CREATE TABLE IF NOT EXISTS "EnvioPolioPlus" (
     "id" SERIAL NOT NULL,
     "socioId" INTEGER NOT NULL,
     "anioRotario" TEXT NOT NULL,
     "montoUsd" INTEGER NOT NULL,
     "enviadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "enviadoPor" TEXT,
     "recibidoAt" TIMESTAMP(3),
     "entregadoAt" TIMESTAMP(3),
     "nota" TEXT,
     CONSTRAINT "EnvioPolioPlus_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "EnvioPolioPlus_socioId_anioRotario_key" ON "EnvioPolioPlus"("socioId", "anioRotario")`,
];

// Las claves foraneas van aparte: si el script se corrio a medias antes,
// crear una que ya existe tira, y Postgres no tiene IF NOT EXISTS para
// esto.
const FORANEAS = [
  [
    "DistintivoUsuario",
    "DistintivoUsuario_distintivoId_fkey",
    `ALTER TABLE "DistintivoUsuario" ADD CONSTRAINT "DistintivoUsuario_distintivoId_fkey"
       FOREIGN KEY ("distintivoId") REFERENCES "Distintivo"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  ],
  [
    "DistintivoUsuario",
    "DistintivoUsuario_usuarioId_fkey",
    `ALTER TABLE "DistintivoUsuario" ADD CONSTRAINT "DistintivoUsuario_usuarioId_fkey"
       FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  ],
  [
    "SocioPolioPlus",
    "SocioPolioPlus_usuarioId_fkey",
    `ALTER TABLE "SocioPolioPlus" ADD CONSTRAINT "SocioPolioPlus_usuarioId_fkey"
       FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE`,
  ],
  [
    "AportePolioPlus",
    "AportePolioPlus_socioId_fkey",
    `ALTER TABLE "AportePolioPlus" ADD CONSTRAINT "AportePolioPlus_socioId_fkey"
       FOREIGN KEY ("socioId") REFERENCES "SocioPolioPlus"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  ],
  [
    "EnvioPolioPlus",
    "EnvioPolioPlus_socioId_fkey",
    `ALTER TABLE "EnvioPolioPlus" ADD CONSTRAINT "EnvioPolioPlus_socioId_fkey"
       FOREIGN KEY ("socioId") REFERENCES "SocioPolioPlus"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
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
  const { rows } = await cliente.query(
    `SELECT 1 FROM pg_constraint WHERE conname = $1`,
    [nombre]
  );
  return rows.length > 0;
}

async function contar(tabla) {
  const { rows } = await cliente.query(`SELECT count(*)::int AS n FROM "${tabla}"`);
  return rows[0].n;
}

async function main() {
  await cliente.connect();

  for (const [tabla] of COLUMNAS) {
    if (!(await existe(tabla))) {
      console.error(`No existe ${tabla}: corre antes migrar-tienda.mjs.`);
      process.exitCode = 1;
      await cliente.end();
      return;
    }
  }
  for (const t of TABLAS) {
    if (await existe(t)) console.log(`La tabla ${t} ya existia: se deja como esta.`);
  }

  // Lo que tiene que quedar igual: son los datos de gente que pago.
  const antes = {
    ordenes: await contar("Order"),
    numeros: await contar("Ticket"),
    usuarios: await contar("Usuario"),
    productos: await contar("Producto"),
    pedidos: await contar("PedidoTienda"),
  };

  await cliente.query("BEGIN");
  try {
    for (const sentencia of SENTENCIAS) {
      await cliente.query(sentencia);
      console.log(`  ok  ${sentencia.trim().split("\n")[0].slice(0, 76)}`);
    }
    for (const [tabla, columna, tipo] of COLUMNAS) {
      await cliente.query(
        `ALTER TABLE "${tabla}" ADD COLUMN IF NOT EXISTS "${columna}" ${tipo}`
      );
      console.log(`  ok  ${tabla}.${columna}`);
    }
    for (const [, nombre, sentencia] of FORANEAS) {
      if (await tieneForanea(nombre)) {
        console.log(`  --  ${nombre} ya estaba`);
        continue;
      }
      await cliente.query(sentencia);
      console.log(`  ok  ${nombre}`);
    }

    /*
     * El distintivo que el alta de un socio PolioPlus otorga por slug.
     * Va con ON CONFLICT DO NOTHING y no con un UPDATE: si el distrito
     * ya le cambio el nombre o el porcentaje desde el panel, correr esto
     * de nuevo no puede pisarselo.
     */
    await cliente.query(
      `INSERT INTO "Distintivo" ("slug", "nombre", "detalle", "color", "descuentoPorciento", "orden")
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT ("slug") DO NOTHING`,
      [
        "socio-polioplus",
        "Socio PolioPlus",
        "Se comprometió a aportar 100 dólares por año hasta que la polio esté erradicada.",
        "gold",
        10,
        0,
      ]
    );

    // --- controles antes de confirmar ---
    for (const t of TABLAS) {
      if (!(await existe(t))) throw new Error(`la tabla ${t} no quedo creada`);
    }
    for (const [tabla, columna] of COLUMNAS) {
      if (!(await tieneColumna(tabla, columna))) {
        throw new Error(`la columna ${tabla}.${columna} no quedo creada`);
      }
    }
    const { rows: chapita } = await cliente.query(
      `SELECT count(*)::int AS n FROM "Distintivo" WHERE "slug" = 'socio-polioplus'`
    );
    if (chapita[0].n !== 1) throw new Error("no quedo el distintivo socio-polioplus");

    const despues = {
      ordenes: await contar("Order"),
      numeros: await contar("Ticket"),
      usuarios: await contar("Usuario"),
      productos: await contar("Producto"),
      pedidos: await contar("PedidoTienda"),
    };
    for (const k of Object.keys(antes)) {
      if (antes[k] !== despues[k]) {
        throw new Error(`cambiaron las filas de ${k}: ${antes[k]} -> ${despues[k]}`);
      }
    }

    await cliente.query("COMMIT");
    console.log("\nListo. Ningun producto ni pedido cambio de sentido:");
    console.log("todos los productos quedan aceptando el descuento (se destilda uno por uno");
    console.log("en /admin/tienda) y los pedidos viejos con descuento en cero.");
    console.log("El distintivo 'Socio PolioPlus' quedo con 10%: se edita en /admin/distintivos.");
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

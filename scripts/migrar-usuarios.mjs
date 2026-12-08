// Crea las cuatro tablas del sistema de usuarios, en una transaccion.
//
// Es exactamente el SQL que imprime
//
//   prisma migrate diff --from-schema <esquema viejo> --to-schema prisma/schema.prisma --script
//
// escrito a mano a proposito, por el mismo motivo que migrar-campania.mjs:
// "prisma db push" solo ofrece pasar por arriba de sus advertencias con
// --accept-data-loss, que habilita cualquier cambio destructivo que el
// esquema llegue a pedir. Aca las sentencias estan a la vista y van todas
// juntas o ninguna.
//
// **No hay una sola sentencia que toque una tabla que ya existe.** Son
// CREATE TABLE, CREATE INDEX y dos claves foraneas entre las tablas nuevas.
// Eso es lo que hace que se pueda correr con el sorteo del 19 de diciembre
// en curso y con la version de produccion andando: la rama vieja no conoce
// estas tablas y no las mira.
//
// Antes de confirmar controla dos cosas: que las cuatro tablas existan, y
// que las ordenes y los numeros sigan siendo los mismos que antes de
// empezar. Si algo no cuadra, hace ROLLBACK y la base queda como estaba.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-usuarios.mjs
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
  `CREATE TABLE IF NOT EXISTS "Usuario" (
     "id" SERIAL NOT NULL,
     "usuario" TEXT NOT NULL,
     "nombre" TEXT NOT NULL,
     "email" TEXT,
     "claveHash" TEXT NOT NULL,
     "debeCambiarClave" BOOLEAN NOT NULL DEFAULT false,
     "activo" BOOLEAN NOT NULL DEFAULT true,
     "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "creadoPor" TEXT,
     "ultimoIngresoAt" TIMESTAMP(3),
     "intentosFallidos" INTEGER NOT NULL DEFAULT 0,
     "bloqueadoHasta" TIMESTAMP(3),
     CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE TABLE IF NOT EXISTS "UsuarioPermiso" (
     "id" SERIAL NOT NULL,
     "usuarioId" INTEGER NOT NULL,
     "permiso" TEXT NOT NULL,
     "alcance" TEXT NOT NULL DEFAULT '*',
     "otorgadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "otorgadoPor" TEXT,
     CONSTRAINT "UsuarioPermiso_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE TABLE IF NOT EXISTS "SesionUsuario" (
     "id" SERIAL NOT NULL,
     "tokenHash" TEXT NOT NULL,
     "usuarioId" INTEGER NOT NULL,
     "creadaAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "expiraAt" TIMESTAMP(3) NOT NULL,
     "ultimoUsoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "agente" TEXT,
     "revocadaAt" TIMESTAMP(3),
     CONSTRAINT "SesionUsuario_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE TABLE IF NOT EXISTS "RegistroAuditoria" (
     "id" SERIAL NOT NULL,
     "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "usuarioId" INTEGER,
     "usuarioNombre" TEXT NOT NULL,
     "accion" TEXT NOT NULL,
     "objeto" TEXT,
     "objetoId" TEXT,
     "detalle" JSONB,
     "ip" TEXT,
     CONSTRAINT "RegistroAuditoria_pkey" PRIMARY KEY ("id")
   )`,

  `CREATE UNIQUE INDEX IF NOT EXISTS "Usuario_usuario_key" ON "Usuario"("usuario")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Usuario_email_key" ON "Usuario"("email")`,
  `CREATE INDEX IF NOT EXISTS "Usuario_activo_idx" ON "Usuario"("activo")`,
  `CREATE INDEX IF NOT EXISTS "UsuarioPermiso_usuarioId_idx" ON "UsuarioPermiso"("usuarioId")`,
  // El unico de (usuarioId, permiso, alcance) es lo que evita el permiso
  // repetido. Funciona porque "alcance" nunca es NULL —vale "*" cuando no
  // esta acotado—: en Postgres dos filas con NULL en una columna del indice
  // unico no chocan entre si.
  `CREATE UNIQUE INDEX IF NOT EXISTS "UsuarioPermiso_usuarioId_permiso_alcance_key" ON "UsuarioPermiso"("usuarioId", "permiso", "alcance")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "SesionUsuario_tokenHash_key" ON "SesionUsuario"("tokenHash")`,
  `CREATE INDEX IF NOT EXISTS "SesionUsuario_usuarioId_idx" ON "SesionUsuario"("usuarioId")`,
  `CREATE INDEX IF NOT EXISTS "SesionUsuario_expiraAt_idx" ON "SesionUsuario"("expiraAt")`,
  `CREATE INDEX IF NOT EXISTS "RegistroAuditoria_creadoAt_idx" ON "RegistroAuditoria"("creadoAt")`,
  `CREATE INDEX IF NOT EXISTS "RegistroAuditoria_objeto_objetoId_idx" ON "RegistroAuditoria"("objeto", "objetoId")`,
  `CREATE INDEX IF NOT EXISTS "RegistroAuditoria_usuarioId_idx" ON "RegistroAuditoria"("usuarioId")`,

  // Las claves foraneas van entre tablas nuevas: borrar una cuenta se lleva
  // sus permisos y sus sesiones, que sin ella no quieren decir nada. La
  // auditoria no tiene clave foranea a proposito: un registro que una baja
  // en cascada puede vaciar no es un registro.
  `ALTER TABLE "UsuarioPermiso" DROP CONSTRAINT IF EXISTS "UsuarioPermiso_usuarioId_fkey"`,
  `ALTER TABLE "UsuarioPermiso" ADD CONSTRAINT "UsuarioPermiso_usuarioId_fkey"
     FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE "SesionUsuario" DROP CONSTRAINT IF EXISTS "SesionUsuario_usuarioId_fkey"`,
  `ALTER TABLE "SesionUsuario" ADD CONSTRAINT "SesionUsuario_usuarioId_fkey"
     FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
];

const NUEVAS = ["Usuario", "UsuarioPermiso", "SesionUsuario", "RegistroAuditoria"];

const cliente = new pg.Client({ connectionString: cadena });

const contar = async (tabla) =>
  Number((await cliente.query(`SELECT COUNT(*)::int AS n FROM "${tabla}"`)).rows[0].n);

const existe = async (tabla) =>
  (
    await cliente.query(
      `SELECT to_regclass($1) IS NOT NULL AS hay`,
      [`public."${tabla}"`]
    )
  ).rows[0].hay;

async function main() {
  await cliente.connect();

  // Lo que tiene que quedar igual: son los datos de gente que pago.
  const antes = {
    ordenes: await contar("Order"),
    numeros: await contar("Ticket"),
  };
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
      if (!(await existe(tabla))) {
        throw new Error(`la tabla ${tabla} no quedo creada`);
      }
    }
    const despues = {
      ordenes: await contar("Order"),
      numeros: await contar("Ticket"),
    };
    if (despues.ordenes !== antes.ordenes || despues.numeros !== antes.numeros) {
      throw new Error(
        `cambiaron las filas de las tablas de siempre: ` +
          `${antes.ordenes}->${despues.ordenes} ordenes, ` +
          `${antes.numeros}->${despues.numeros} numeros`
      );
    }

    await cliente.query("COMMIT");
    console.log("\nListo. Las cuatro tablas estan creadas y no se toco nada mas.");
    console.log(
      "Ahora: npx tsx ./scripts/crear-usuario.ts --primero --usuario <usuario> --nombre \"<nombre>\""
    );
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

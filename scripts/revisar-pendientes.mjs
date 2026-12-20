// Dice que falta poner en marcha y que ya esta hecho.
//
// Existe porque la lista de PASOS-PENDIENTES.md no se puede contestar
// de memoria: que migracion corrio y que clave esta cargada solo lo
// sabe la base y el .env.local de la maquina. Este script mira las dos
// cosas y lo imprime como una lista con tildes.
//
// **No imprime ninguna clave.** De cada variable dice si esta cargada
// y cuantos caracteres tiene, nada mas. Tampoco imprime el nombre, el
// correo ni ningun dato de ninguna persona: solo cuenta filas.
//
// Es de solo lectura: no escribe nada en la base.
//
//   node ./scripts/revisar-pendientes.mjs
import { readFileSync } from "node:fs";
import pg from "pg";

for (const linea of readFileSync("./.env.local", "utf8").split(/\r?\n/)) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

const SI = "  [si]";
const NO = "  [NO]";
const hay = (n) => (process.env[n] ?? "").length > 0;

console.log("\n=== Las claves que tiene esta maquina ===");
console.log("(salen de `vercel env pull .env.local`; si falta una, falta en Vercel)\n");

const GRUPOS = [
  ["La base", ["DATABASE_URL", "DATABASE_URL_UNPOOLED"]],
  ["El panel", ["ADMIN_SECRET"]],
  ["Las fotos (Vercel Blob)", ["BLOB_READ_WRITE_TOKEN"]],
  ["Entrar con Google", ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]],
  ["Avisos al celular", ["PUSH_VAPID_PUBLICA", "PUSH_VAPID_PRIVADA"]],
  [
    "Mercado Pago",
    ["MP_CLIENT_ID", "MP_CLIENT_SECRET", "MP_WEBHOOK_SECRET", "PAGOS_CLAVE"],
  ],
];
for (const [titulo, nombres] of GRUPOS) {
  console.log(`${titulo}:`);
  for (const n of nombres) {
    const largo = (process.env[n] ?? "").length;
    console.log(`${hay(n) ? SI : NO}  ${n}${largo ? `  (${largo} caracteres)` : ""}`);
  }
}
if (hay("MP_API_BASE")) {
  console.log(
    "\n  OJO: MP_API_BASE esta cargada. Es solo para probar y apunta Mercado\n" +
      "  Pago a otro servidor. En produccion se ignora a proposito, pero en\n" +
      "  esta maquina no."
  );
}

// ---------------------------------------------------------------- la base
const cadena = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!cadena) {
  console.log("\nSin DATABASE_URL no se puede mirar la base. Fin.\n");
  process.exit(1);
}
const local = /127\.0\.0\.1|localhost/.test(cadena);
console.log(
  `\n=== La base ===\n${
    local
      ? "OJO: esta apuntando a una base LOCAL, no a Neon. Lo que sigue no\n" +
        "dice nada de produccion."
      : "Apunta a una base remota (Neon)."
  }`
);

const cliente = new pg.Client({
  connectionString: cadena,
  ssl: local ? false : { rejectUnauthorized: false },
});
await cliente.connect();

const tablas = new Set(
  (
    await cliente.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
    )
  ).rows.map((r) => r.tablename)
);
const columnas = new Set(
  (
    await cliente.query(
      `SELECT table_name || '.' || column_name AS c
         FROM information_schema.columns WHERE table_schema = 'public'`
    )
  ).rows.map((r) => r.c)
);
const esta = (x) => (x.includes(".") ? columnas.has(x) : tablas.has(x));

// Una migracion se da por corrida si estan las cosas que crea. Alcanza
// con una muestra de cada una: los scripts son transaccionales, asi que
// o entraron enteras o no entro nada.
const MIGRACIONES = [
  ["migrar-usuarios", ["Usuario", "UsuarioPermiso", "SesionUsuario", "RegistroAuditoria"]],
  ["migrar-informativo", ["InformativoEdicion", "InformativoFila", "ComiteIntegrante"]],
  ["migrar-pagos", ["CuentaMercadoPago", "Order.mpPagoId"]],
  ["migrar-tienda", ["TiendaVendedor", "Producto", "PedidoTienda", "EventoDistrito"]],
  ["migrar-subastas", ["Subasta", "SubastaFoto", "OfertaSubasta"]],
  ["migrar-push", ["SuscripcionPush"]],
  ["migrar-cuentas", ["CuentaExterna", "Usuario.rama", "Usuario.vinculoEstado"]],
  ["migrar-perfil", ["Usuario.rotaryId", "Usuario.nacimientoAt", "Usuario.foto"]],
  ["migrar-campanias", ["CampaniaBono"]],
  ["migrar-sorteos", ["SorteoCampania"]],
  ["migrar-informativo-secciones", ["InformativoEdicion.secciones"]],
  ["migrar-comite-subcomite", ["ComiteIntegrante.subcomite"]],
  ["migrar-tienda-cobro", ["TiendaVendedor.cbu", "TiendaVendedor.alias"]],
  [
    "migrar-distintivos",
    [
      "Distintivo",
      "DistintivoUsuario",
      "SocioPolioPlus",
      "AportePolioPlus",
      "EnvioPolioPlus",
      "Producto.aceptaDescuentos",
      "PedidoTienda.descuentoArs",
    ],
  ],
  [
    "migrar-eventos-inscripcion",
    ["InscripcionEvento", "EventoDistrito.inscripcion", "EventoDistrito.precioArs"],
  ],
  ["migrar-padron-cargas", ["PadronCarga"]],
];

console.log("\n=== Las migraciones ===\n");
let faltan = 0;
for (const [nombre, piezas] of MIGRACIONES) {
  const sin = piezas.filter((p) => !esta(p));
  if (sin.length === 0) {
    console.log(`${SI}  ${nombre}`);
  } else if (sin.length === piezas.length) {
    faltan++;
    console.log(`${NO}  ${nombre}  -> correr: node ./scripts/${nombre}.mjs`);
  } else {
    faltan++;
    console.log(
      `${NO}  ${nombre}  A MEDIAS, mirar a mano. Falta: ${sin.join(", ")}`
    );
  }
}
console.log(
  faltan === 0
    ? "\nNo falta ninguna. Igual conviene confirmarlo con migrate diff:\n" +
        "  node ./node_modules/prisma/build/index.js migrate diff \\\n" +
        "    --from-config-datasource ./prisma.config.ts \\\n" +
        "    --to-schema ./prisma/schema.prisma --script\n" +
        "Tiene que decir \"This is an empty migration.\""
    : `\nFaltan ${faltan}. Antes de correr ninguna: node ./scripts/respaldo.mjs`
);

// ------------------------------------------------- cuentas y permisos
if (tablas.has("Usuario")) {
  console.log("\n=== Las cuentas del panel ===\n");
  const cuentas = Number(
    (await cliente.query(`SELECT count(*) FROM "Usuario" WHERE activo = true`))
      .rows[0].count
  );
  const conUsuario = Number(
    (
      await cliente.query(
        `SELECT count(*) FROM "Usuario" WHERE activo = true AND usuario IS NOT NULL`
      )
    ).rows[0].count
  );
  console.log(`  Cuentas activas: ${cuentas} (con usuario de panel: ${conUsuario})`);
  if (conUsuario === 0) {
    console.log(
      "  No hay ninguna cuenta de panel todavia. La primera se crea con:\n" +
        '    npx tsx ./scripts/crear-usuario.ts --primero --usuario <u> --nombre "<nombre>"'
    );
  }

  if (tablas.has("UsuarioPermiso")) {
    const permisos = (
      await cliente.query(
        `SELECT permiso, count(*)::int AS cuantos
           FROM "UsuarioPermiso" GROUP BY permiso ORDER BY permiso`
      )
    ).rows;
    console.log(
      permisos.length
        ? `\n  Permisos repartidos:\n${permisos
            .map((p) => `    ${p.permiso}  (${p.cuantos})`)
            .join("\n")}`
        : "\n  Todavia no hay ningun permiso repartido."
    );
    // Los que mas se olvidan, porque sin ellos no falla nada: simplemente
    // no hay quien mire la cola ni quien reciba los avisos.
    for (const [permiso, para] of [
      ["socios.verificar", "nadie confirma pertenencias en /admin/pertenencias"],
      ["tienda.subastas", "nadie recibe los avisos de ofertas"],
      ["secciones.configurar", "nadie puede entrar a /admin/secciones"],
      ["campanias.editar", "nadie puede dar de alta una rifa en /admin/campanias"],
      ["sorteo.publicar", "nadie puede publicar el ganador de un sorteo en /admin/sorteos"],
      ["apariencia.editar", "nadie puede cargar el logo ni la portada de cada rama en /admin/apariencia"],
    ]) {
      if (!permisos.some((p) => p.permiso === permiso)) {
        console.log(`    FALTA ${permiso}: ${para}`);
      }
    }
  }

  if (columnas.has("Usuario.vinculoEstado")) {
    const estados = (
      await cliente.query(
        `SELECT "vinculoEstado" AS e, count(*)::int AS cuantos
           FROM "Usuario" WHERE activo = true GROUP BY 1 ORDER BY 1`
      )
    ).rows;
    console.log(
      `\n  Pertenencias: ${estados.map((x) => `${x.e} ${x.cuantos}`).join(", ") || "ninguna"}`
    );
  }
}

// ------------------------------------------------------- las secciones
if (tablas.has("Setting")) {
  console.log("\n=== Quien ve cada seccion ===\n");
  const filas = (
    await cliente.query(
      `SELECT key, value FROM "Setting" WHERE key LIKE 'seccion.%' ORDER BY key`
    )
  ).rows;
  console.log(
    filas.length
      ? filas
          .map((f) => `  ${f.key.replace("seccion.", "")}: ${f.value}`)
          .join("\n")
      : "  Ninguna configurada: todas abiertas a todo el mundo, que es lo\n" +
          "  que vale por omision. Se cambia en /admin/secciones."
  );
}

await cliente.end();
console.log("");

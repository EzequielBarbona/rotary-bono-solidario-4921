// Agrega el CBU y el alias a los que venden en la tienda.
//
// Son dos ADD COLUMN IF NOT EXISTS de columnas que admiten nulos y no
// tienen valor por omision: no reescriben la tabla y no tocan ninguna
// fila. Los clubes que ya esten cargados quedan en NULL, que quiere decir
// "no cobra por transferencia": el checkout no la va a ofrecer hasta que
// alguien cargue el dato en /admin/tienda.
//
// Por que no estaba: el bono tiene el CBU en lib/campanias.ts, escrito a
// mano, porque son dos campañas. En la tienda cada club cobra en lo suyo
// y se dan de alta desde el panel, asi que el dato va con la ficha del
// vendedor.
//
// Se puede correr con el sorteo del 19 de diciembre en curso: la version
// que esta en la web no conoce TiendaVendedor.
//
// Conviene correr "node ./scripts/respaldo.mjs" antes, como siempre.
//
//   node ./scripts/migrar-tienda-cobro.mjs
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

const COLUMNAS = ["cbu", "alias"];
const SENTENCIAS = COLUMNAS.map(
  (c) => `ALTER TABLE "TiendaVendedor" ADD COLUMN IF NOT EXISTS "${c}" TEXT`
);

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

async function contar(tabla) {
  const { rows } = await cliente.query(`SELECT count(*)::int AS n FROM "${tabla}"`);
  return rows[0].n;
}

async function main() {
  await cliente.connect();

  if (!(await existe("TiendaVendedor"))) {
    console.error("No existe TiendaVendedor: corre antes migrar-tienda.mjs.");
    process.exitCode = 1;
    await cliente.end();
    return;
  }
  for (const c of COLUMNAS) {
    if (await tieneColumna("TiendaVendedor", c)) {
      console.log(`La columna ${c} ya existia: se deja como esta.`);
    }
  }

  // Lo que tiene que quedar igual: son los datos de gente que pago, mas
  // los vendedores y los pedidos que ya esten cargados.
  const antes = {
    ordenes: await contar("Order"),
    numeros: await contar("Ticket"),
    vendedores: await contar("TiendaVendedor"),
    pedidos: await contar("PedidoTienda"),
  };

  await cliente.query("BEGIN");
  try {
    for (const sentencia of SENTENCIAS) {
      await cliente.query(sentencia);
      console.log(`  ok  ${sentencia.trim().slice(0, 78)}`);
    }

    // --- controles antes de confirmar ---
    for (const c of COLUMNAS) {
      if (!(await tieneColumna("TiendaVendedor", c))) {
        throw new Error(`la columna ${c} no quedo creada`);
      }
    }
    const despues = {
      ordenes: await contar("Order"),
      numeros: await contar("Ticket"),
      vendedores: await contar("TiendaVendedor"),
      pedidos: await contar("PedidoTienda"),
    };
    for (const k of Object.keys(antes)) {
      if (antes[k] !== despues[k]) {
        throw new Error(`cambiaron las filas de ${k}: ${antes[k]} -> ${despues[k]}`);
      }
    }

    await cliente.query("COMMIT");
    console.log("\nListo. Ningun vendedor cambio: los que estaban quedan sin CBU ni alias.");
    console.log("Se cargan en /admin/tienda, en la ficha de cada club.");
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

import { NextResponse } from "next/server";
import { leerCarrito } from "@/lib/carrito";
import { veoLaSeccion } from "@/lib/secciones";
import {
  liberarPedidosVencidos,
  resolverCarrito,
  variantesVivas,
} from "@/lib/tienda-publica";
import { serializarGrupo, type RespuestaCarrito } from "@/lib/tienda-respuesta";

/*
 * Lo que hay en el carrito, con los precios y el stock de ahora.
 *
 * Es POST y no GET porque el carrito viaja en el cuerpo: vive en el
 * localStorage del navegador y puede tener decenas de renglones, que en
 * una query string quedarian cacheados por el CDN con el carrito de
 * otro.
 *
 * No pide sesion: para mirar la tienda no hace falta tener cuenta. La
 * cuenta se pide recien al crear el pedido, que es cuando hay que saber
 * a donde se despacha.
 */
export async function POST(request: Request) {
  // El mismo porton que las pantallas: si la tienda esta reservada a
  // socios, esta ruta tampoco contesta.
  if (!(await veoLaSeccion("tienda"))) {
    return NextResponse.json({ error: "No disponible." }, { status: 404 });
  }

  const cuerpo = await request.json().catch(() => null);
  const lineas = leerCarrito(JSON.stringify(cuerpo?.lineas ?? []));
  if (lineas.length === 0) {
    return NextResponse.json({ grupos: [], vivas: [] } satisfies RespuestaCarrito);
  }

  await liberarPedidosVencidos();

  const grupos = await resolverCarrito(lineas);
  const vivas = await variantesVivas(lineas.map((l) => l.v));

  return NextResponse.json({
    grupos: grupos.map(serializarGrupo),
    vivas,
  } satisfies RespuestaCarrito);
}

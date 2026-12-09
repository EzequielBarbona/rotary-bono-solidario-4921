import { NextResponse } from "next/server";
import { sesionConPermiso } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { subirFoto } from "@/lib/subir-foto";

/**
 * La foto de un producto.
 *
 * El permiso se pide sin decir sobre que club: la foto se sube antes de
 * guardar el producto —para que quien carga desde el celular la vea
 * entrar y siga— y en ese momento todavia no hay producto al que
 * atarla. Quien puede cargar productos de algun club puede dejar una
 * foto en Blob; de que producto es se decide al guardar, y ahi si se
 * chequea el club.
 */
export async function POST(request: Request) {
  const sesion = await sesionConPermiso(request, "tienda.productos");
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const subida = await subirFoto(request, "tienda");
  if (!subida.ok) return subida.respuesta;

  await registrar({
    actor: sesion.actor,
    accion: ACCION.productoFotoSubida,
    objeto: "producto-foto",
    detalle: { url: subida.url, bytes: subida.bytes, tipo: subida.tipo },
    ip: ipDePedido(request),
  });

  return NextResponse.json({ ok: true, url: subida.url });
}

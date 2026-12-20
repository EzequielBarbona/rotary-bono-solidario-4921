import { NextResponse } from "next/server";
import { sesionConPermisoSinAcotar } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { subirFoto } from "@/lib/subir-foto";

/**
 * La imagen de una publicidad de la portada.
 *
 * Sube ni bien se elige, antes de guardar la publicidad, igual que la
 * foto de un producto: quien la carga desde el celular la ve entrar y
 * sigue escribiendo. Guardar al final una imagen de cinco megas junto
 * con el formulario es lo que hace que el guardado se caiga.
 */
export async function POST(request: Request) {
  const sesion = await sesionConPermisoSinAcotar(request, "banners.editar");
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const subida = await subirFoto(request, "banners");
  if (!subida.ok) return subida.respuesta;

  await registrar({
    actor: sesion.actor,
    accion: ACCION.bannerFotoSubida,
    objeto: "banner-foto",
    detalle: { url: subida.url, bytes: subida.bytes, tipo: subida.tipo },
    ip: ipDePedido(request),
  });

  return NextResponse.json({ ok: true, url: subida.url });
}

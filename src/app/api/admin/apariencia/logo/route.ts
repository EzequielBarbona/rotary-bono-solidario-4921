import { NextResponse } from "next/server";
import { sesionConPermisoSinAcotar } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { subirFoto } from "@/lib/subir-foto";

/**
 * Recibe el logo de una rama.
 *
 * Sin acotar, igual que guardar la cara: el logo de Rotaract lo ven los
 * rotaractianos de los 119 clubes.
 *
 * Nada de SVG, y eso lo decide `subirFoto()` para todo el sitio: un SVG
 * es un documento que puede traer script, y este archivo se dibuja en el
 * encabezado de **todas** las pantallas. Un logo oficial se baja del
 * Brand Center en PNG, asi que no se pierde nada.
 */
export async function POST(request: Request) {
  const sesion = await sesionConPermisoSinAcotar(request, "apariencia.editar");
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const subida = await subirFoto(request, "ramas");
  if (!subida.ok) return subida.respuesta;

  await registrar({
    actor: sesion.actor,
    accion: ACCION.aparienciaLogoSubido,
    objeto: "rama-logo",
    detalle: { url: subida.url, bytes: subida.bytes, tipo: subida.tipo },
    ip: ipDePedido(request),
  });

  return NextResponse.json({ ok: true, url: subida.url });
}

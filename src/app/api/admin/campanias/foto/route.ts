import { NextResponse } from "next/server";
import { sesionConPermiso } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { subirFoto } from "@/lib/subir-foto";

/**
 * Recibe una foto del premio, o el logo de la institución que organiza.
 *
 * El permiso se pide sin acotar a nada (`puede()` con `sobre` vacío, que
 * es lo que hace `sesionConPermiso` sin tercer argumento): alcanza con
 * poder cargar campañas en algún club. Acotarlo a la campaña no se puede
 * —la foto se sube antes de que la campaña exista, que es justo lo que se
 * está dando de alta— y la subida sola no revela ni cambia nada de nadie:
 * devuelve una URL que recién sirve cuando se guarda el formulario.
 */
export async function POST(request: Request) {
  const sesion = await sesionConPermiso(request, "campanias.editar");
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const subida = await subirFoto(request, "campanias");
  if (!subida.ok) return subida.respuesta;

  await registrar({
    actor: sesion.actor,
    accion: ACCION.campaniaFotoSubida,
    objeto: "campania-foto",
    detalle: { url: subida.url, bytes: subida.bytes, tipo: subida.tipo },
    ip: ipDePedido(request),
  });

  return NextResponse.json({ ok: true, url: subida.url });
}

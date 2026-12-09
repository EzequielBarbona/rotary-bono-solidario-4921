import { NextResponse } from "next/server";
import { sesionConPermiso } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { subirFoto } from "@/lib/subir-foto";

/** Recibe una foto del formulario del Informativo. La subida vive en lib/subir-foto.ts. */
export async function POST(request: Request) {
  const sesion = await sesionConPermiso(request, "informativo.editar");
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const subida = await subirFoto(request, "informativo");
  if (!subida.ok) return subida.respuesta;

  await registrar({
    actor: sesion.actor,
    accion: ACCION.informativoFotoSubida,
    objeto: "informativo-foto",
    detalle: { url: subida.url, bytes: subida.bytes, tipo: subida.tipo },
    ip: ipDePedido(request),
  });

  return NextResponse.json({ ok: true, url: subida.url });
}

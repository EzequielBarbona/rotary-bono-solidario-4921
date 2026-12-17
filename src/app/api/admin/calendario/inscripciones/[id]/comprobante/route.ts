import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { puedeSinAcotar, sesionUsableDePedido } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";

/*
 * La captura de la transferencia de una entrada, para quien la tiene que
 * mirar.
 *
 * Igual que la de un pedido: si el permiso no alcanza contesta "no
 * encontrado" y no "no autorizado", asi probar numeros no sirve para
 * averiguar quien se anoto a que.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionUsableDePedido(request);
  if (!sesion) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const { id } = await params;
  const inscripcionId = Number(id);
  if (!Number.isInteger(inscripcionId)) {
    return NextResponse.json({ error: "Inscripción inválida." }, { status: 400 });
  }

  const inscripcion = await prisma.inscripcionEvento.findUnique({
    where: { id: inscripcionId },
    select: { id: true, receiptImage: true, receiptMimeType: true },
  });
  if (!inscripcion || !puedeSinAcotar(sesion, "calendario.inscripciones")) {
    return NextResponse.json({ error: "No encontrado." }, { status: 404 });
  }
  if (!inscripcion.receiptImage || !inscripcion.receiptMimeType) {
    return NextResponse.json({ error: "Todavía no subió la captura." }, { status: 404 });
  }

  // Mirar el comprobante de alguien queda anotado, como el de un pedido:
  // es la transferencia de una persona.
  await registrar({
    actor: sesion.actor,
    accion: ACCION.comprobanteDeInscripcionVisto,
    objeto: "inscripcion",
    objetoId: inscripcion.id,
    ip: ipDePedido(request),
  });

  return new NextResponse(new Uint8Array(inscripcion.receiptImage), {
    headers: {
      "Content-Type": inscripcion.receiptMimeType,
      // No cambia nunca, y sin esto el panel vuelve a bajar la foto
      // entera en cada recarga.
      "Cache-Control": "private, max-age=86400, immutable",
    },
  });
}

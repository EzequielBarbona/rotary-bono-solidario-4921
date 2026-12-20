import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { puede, sesionUsableDePedido } from "@/lib/admin-auth";
import { ipDePedido } from "@/lib/auditoria";
import { confirmarOrden } from "@/lib/confirmar-orden";

/**
 * Confirmacion manual de un pago: alguien del subcomite miro el
 * comprobante de la transferencia y lo da por bueno.
 *
 * Sigue existiendo con Mercado Pago conectado, y no es un resto del
 * pasado: la transferencia al alias es el medio que no cobra comision, y
 * una orden que se pago asi la confirma una persona. Lo que cambio es que
 * la logica de dar por pagada una orden vive en lib/confirmar-orden.ts,
 * compartida con el webhook, para que los dos caminos hagan lo mismo.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const sesion = await sesionUsableDePedido(request);
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const { id } = await params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId)) {
    return NextResponse.json({ error: "Orden inválida." }, { status: 400 });
  }

  // El permiso se chequea antes de confirmar, y para eso hay que saber de
  // que campaña es la orden. Una orden de otra campaña no existe para
  // esta sesion: los numeros de orden son correlativos y estan a la vista
  // en el panel. Lo mismo vale para quien puede ver las compras pero no
  // confirmarlas.
  const orden = await prisma.order.findUnique({
    where: { id: orderId },
    select: { campania: true },
  });
  if (!orden || !puede(sesion, "ventas.confirmar", orden.campania)) {
    return NextResponse.json({ error: "Orden no encontrada." }, { status: 404 });
  }

  const resultado = await confirmarOrden({
    ordenId: orderId,
    actor: sesion.actor,
    ip: ipDePedido(request),
  });

  if (!resultado.ok) {
    if (resultado.motivo === "no-existe") {
      return NextResponse.json({ error: "Orden no encontrada." }, { status: 404 });
    }
    return NextResponse.json(
      { error: `La orden ya está en estado ${resultado.estado}.` },
      { status: 409 }
    );
  }

  return NextResponse.json({ ok: true, emailSent: resultado.emailEnviado });
}

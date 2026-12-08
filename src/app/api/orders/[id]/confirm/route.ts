import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendConfirmationEmail } from "@/lib/email";
import { puede, sesionUsableDePedido } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrarEn } from "@/lib/auditoria";
import { campaniaDeSlug, POLIOPLUS } from "@/lib/campanias";

/**
 * Confirmacion manual de pago, para usar mientras Mercado Pago no esta
 * conectado (por ejemplo, alguien del subcomite revisa una transferencia y
 * confirma la orden a mano). Requiere sesion de admin (cookie o header
 * x-admin-secret).
 *
 * Cuando este el checkout de Mercado Pago, esto se reemplaza por el webhook
 * de pagos, que va a llamar a esta misma logica de marcar la orden como
 * PAGADO en vez de depender de un humano.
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

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      campania: true,
      status: true,
      buyerName: true,
      buyerEmail: true,
      totalAmount: true,
      ticketCount: true,
      tickets: { select: { number: true } },
    },
  });

  // Una orden de otra campaña no existe para esta sesion: los numeros de
  // orden son correlativos y estan a la vista en el panel. Lo mismo vale
  // para quien puede ver las compras pero no confirmarlas.
  if (!order || !puede(sesion, "ventas.confirmar", order.campania)) {
    return NextResponse.json({ error: "Orden no encontrada." }, { status: 404 });
  }
  if (order.status !== "PENDIENTE") {
    return NextResponse.json({ error: `La orden ya está en estado ${order.status}.` }, { status: 409 });
  }

  /*
   * La anotacion de quien confirmo va **adentro de la transaccion**, y no
   * despues y sin esperarla. Es plata: si no se puede guardar quien lo
   * hizo, preferimos que la confirmacion no pase y que alguien tenga que
   * apretar el boton de nuevo, antes que un pago confirmado por nadie.
   * Hasta hoy la base guardaba cuando se confirmo y nunca quien, porque
   * con una clave compartida no habia a quien anotar.
   */
  await prisma.$transaction(async (tx) => {
    await tx.order.update({ where: { id: order.id }, data: { status: "PAGADO" } });
    await tx.ticket.updateMany({
      where: { orderId: order.id },
      data: { status: "VENDIDO" },
    });
    await registrarEn(tx, {
      actor: sesion.actor,
      accion: ACCION.ordenConfirmada,
      objeto: "orden",
      objetoId: order.id,
      detalle: {
        campania: order.campania,
        monto: order.totalAmount,
        bonos: order.ticketCount,
        numeros: order.tickets.map((t) => t.number),
        comprador: order.buyerName,
      },
      ip: ipDePedido(request),
    });
  });

  // El pago ya quedo confirmado arriba. Si el mail falla (clave de Resend
  // vencida, dominio sin verificar, Resend caido) no podemos tirar la
  // request abajo: la plata entro y la orden esta paga igual. Avisamos en
  // la respuesta para que el admin sepa que tiene que escribirle a mano.
  let emailSent = false;
  try {
    const result = await sendConfirmationEmail({
      campania: campaniaDeSlug(order.campania) ?? POLIOPLUS,
      buyerName: order.buyerName,
      buyerEmail: order.buyerEmail,
      ticketNumbers: order.tickets.map((t) => t.number),
      totalAmount: order.totalAmount,
      orderId: order.id,
    });
    emailSent = result.sent;
  } catch (err) {
    console.error("[confirm] no se pudo enviar el mail de confirmacion", err);
  }

  return NextResponse.json({ ok: true, emailSent });
}

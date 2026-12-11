import { prisma } from "@/lib/prisma";
import { sendConfirmationEmail } from "@/lib/email";
import { ACCION, registrarEn, type Actor } from "@/lib/auditoria";
import { POLIOPLUS } from "@/lib/campanias";
import { campaniaDe } from "@/lib/campanias-base";
import type { Prisma } from "@prisma/client";

/**
 * Dar una orden por pagada: entregar los numeros y anotar quien lo hizo.
 *
 * Esta en un solo lugar porque ahora hay dos caminos que terminan aca —un
 * admin que mira un comprobante y aprieta el boton, y el webhook de
 * Mercado Pago cuando entra la plata— y los dos tienen que hacer
 * exactamente lo mismo. Tener la logica dos veces es tenerla mal una de
 * las dos, y la que esta mal va a ser la que no se prueba.
 */

export type ResultadoConfirmacion =
  | { ok: true; emailEnviado: boolean }
  | { ok: false; motivo: "no-existe" | "ya-no-esta-pendiente"; estado?: string };

export async function confirmarOrden(opciones: {
  ordenId: number;
  actor: Actor;
  /** Lo que el camino agrega al registro: el id del pago de MP, por ejemplo. */
  detalle?: Prisma.InputJsonObject;
  ip?: string | null;
  /** Datos de MP que se guardan en la orden, cuando vienen de ahi. */
  mp?: { pagoId: string; estado: string };
}): Promise<ResultadoConfirmacion> {
  const { ordenId, actor, detalle, ip, mp } = opciones;

  const orden = await prisma.order.findUnique({
    where: { id: ordenId },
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
  if (!orden) return { ok: false, motivo: "no-existe" };
  if (orden.status !== "PENDIENTE") {
    return { ok: false, motivo: "ya-no-esta-pendiente", estado: orden.status };
  }

  /*
   * La anotacion de quien confirmo va **adentro de la transaccion**, y no
   * despues y sin esperarla. Es plata: si no se puede guardar quien lo
   * hizo, preferimos que la confirmacion no pase y que alguien tenga que
   * apretar el boton de nuevo, antes que un pago confirmado por nadie.
   */
  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: orden.id },
      data: {
        status: "PAGADO",
        ...(mp ? { mpPagoId: mp.pagoId, mpEstado: mp.estado } : {}),
      },
    });
    await tx.ticket.updateMany({
      where: { orderId: orden.id },
      data: { status: "VENDIDO" },
    });
    await registrarEn(tx, {
      actor,
      accion: ACCION.ordenConfirmada,
      objeto: "orden",
      objetoId: orden.id,
      detalle: {
        campania: orden.campania,
        monto: orden.totalAmount,
        bonos: orden.ticketCount,
        numeros: orden.tickets.map((t) => t.number),
        comprador: orden.buyerName,
        ...detalle,
      },
      ip,
    });
  });

  // El pago ya quedo confirmado arriba. Si el mail falla (clave de Resend
  // vencida, dominio sin verificar, Resend caido) no se puede tirar todo
  // abajo: la plata entro y la orden esta paga igual. Se devuelve si salio
  // para que el admin sepa que tiene que escribirle a mano.
  let emailEnviado = false;
  try {
    const resultado = await sendConfirmationEmail({
      campania: (await campaniaDe(orden.campania)) ?? POLIOPLUS,
      buyerName: orden.buyerName,
      buyerEmail: orden.buyerEmail,
      ticketNumbers: orden.tickets.map((t) => t.number),
      totalAmount: orden.totalAmount,
      orderId: orden.id,
    });
    emailEnviado = resultado.sent;
  } catch (err) {
    console.error("[confirmar] no se pudo enviar el mail", err);
  }

  return { ok: true, emailEnviado };
}

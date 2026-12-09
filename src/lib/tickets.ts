import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { raffleConfig } from "@/lib/config";
import type { Campania } from "@/lib/campanias";
import { ACCION, registrarEn } from "@/lib/auditoria";

/*
 * Las reservas de una transferencia no vencen solas. Antes se liberaban a
 * las 72 h, pero eso soltaba numeros de gente que si habia pagado y
 * todavia no habiamos confirmado. Una reserva asi solo se libera si un
 * admin la da de baja desde el panel.
 *
 * **Las de Mercado Pago si vencen**, a los MINUTOS_DE_MP. No es una
 * excepcion arbitraria: la regla de arriba existe para no perjudicar a
 * alguien que ya transfirio, y en un checkout que se abandono no
 * transfirio nadie. Si no vencieran, cada persona que abre Mercado Pago y
 * cierra la pestaña dejaria numeros muertos hasta que un admin los
 * libere a mano, y en una rifa de mil numeros eso se nota en un dia.
 *
 * Todo lo de aca va por campaña: el 7 del PolioPlus y el 007 de la
 * camiseta son dos bonos distintos, y el precio lo pone cada campaña.
 */

/**
 * Cuanto aguanta reservada una compra que se va a pagar por Mercado Pago.
 *
 * Treinta minutos: alcanza de sobra para abrir la app del banco, mirar el
 * saldo y volver, y es poco para que un numero quede trabado.
 */
const MINUTOS_DE_MP = 30;

/**
 * Libera los numeros de las compras por Mercado Pago que nadie pago.
 *
 * Se llama al leer la grilla y antes de reservar, y no desde una tarea
 * programada, porque no hay ninguna: el sitio corre en Vercel sin cron, y
 * meter uno para esto seria una pieza mas que puede fallar en silencio.
 * Asi se limpia justo cuando a alguien le importa —cuando mira los
 * numeros libres o intenta tomar uno—, que es el unico momento en que la
 * diferencia se nota.
 *
 * Solo toca MERCADO_PAGO y PENDIENTE. Una orden ya pagada no entra nunca,
 * porque el webhook la pasa a PAGADO en la misma transaccion en que
 * marca los numeros como vendidos.
 */
export async function liberarVencidasDeMercadoPago(campania?: string) {
  const vencidas = await prisma.order.findMany({
    where: {
      ...(campania ? { campania } : {}),
      status: "PENDIENTE",
      medioPago: "MERCADO_PAGO",
      expiresAt: { lt: new Date() },
    },
    select: { id: true, campania: true, totalAmount: true, ticketCount: true },
  });
  if (vencidas.length === 0) return 0;

  for (const orden of vencidas) {
    /*
     * Una por una y en su propia transaccion: si dos visitas caen al
     * mismo tiempo, lo peor que pasa es que una no encuentre nada que
     * hacer. El `status: "PENDIENTE"` del update es lo que evita pisar
     * una orden que el webhook acaba de acreditar entre la lectura de
     * arriba y esta linea.
     */
    await prisma.$transaction(async (tx) => {
      const marcada = await tx.order.updateMany({
        where: { id: orden.id, status: "PENDIENTE", medioPago: "MERCADO_PAGO" },
        data: { status: "EXPIRADO" },
      });
      if (marcada.count === 0) return;

      await tx.ticket.updateMany({
        where: { orderId: orden.id },
        data: { status: "DISPONIBLE", orderId: null, reservedAt: null },
      });
      await registrarEn(tx, {
        // No lo hizo nadie: se vencio. Queda anotado igual para que
        // despues se pueda ver por que un numero volvio a estar libre.
        actor: { usuarioId: null, nombre: "Vencimiento automático" },
        accion: ACCION.ordenVencida,
        objeto: "orden",
        objetoId: orden.id,
        detalle: {
          campania: orden.campania,
          monto: orden.totalAmount,
          bonos: orden.ticketCount,
          motivo: `no se pagó por Mercado Pago en ${MINUTOS_DE_MP} minutos`,
        },
      });
    });
  }
  return vencidas.length;
}

export async function getTicketGrid(campania: Campania) {
  // Antes de decir que numeros hay libres, soltar los que quedaron
  // trabados en un checkout que nadie termino.
  await liberarVencidasDeMercadoPago(campania.slug);

  const tickets = await prisma.ticket.findMany({
    where: { campania: campania.slug },
    orderBy: { number: "asc" },
    select: { number: true, status: true },
  });
  return tickets;
}

type ReserveInput = {
  campania: Campania;
  numbers: number[];
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerCuit: string;
  buyerClub?: string;
  /** Falta cuando se paga por Mercado Pago: no hay captura que subir. */
  receiptImage?: Uint8Array<ArrayBuffer>;
  receiptMimeType?: string;
  medioPago: "TRANSFERENCIA" | "MERCADO_PAGO";
};

export class ReservationConflictError extends Error {
  constructor() {
    super("Uno o más números elegidos ya no están disponibles.");
    this.name = "ReservationConflictError";
  }
}

/**
 * Reserva los numeros elegidos de forma atomica: si otro comprador ya tomo
 * alguno de esos numeros justo antes, la transaccion falla entera y no se
 * cobra ni reserva nada a medias.
 */
export async function reserveTickets(input: ReserveInput) {
  const {
    campania,
    numbers,
    buyerName,
    buyerEmail,
    buyerPhone,
    buyerCuit,
    buyerClub,
    receiptImage,
    receiptMimeType,
    medioPago,
  } = input;
  const uniqueNumbers = Array.from(new Set(numbers));
  // Huella del comprobante: no bloquea la compra, solo deja rastro para
  // que el panel avise si dos ordenes subieron el mismo archivo. Bloquear
  // aca seria peor: una foto legitima repetida por error dejaria a un
  // comprador afuera sin que nadie se entere.
  const receiptHash = receiptImage
    ? createHash("sha256").update(receiptImage).digest("hex")
    : null;
  const now = new Date();
  // Las dos duraciones son distintas a proposito (ver el comentario de
  // arriba): la de transferencia es larga y no suelta sola, la de MP es
  // corta justamente para que suelte.
  const minutos =
    medioPago === "MERCADO_PAGO" ? MINUTOS_DE_MP : raffleConfig.holdMinutes;
  const expiresAt = new Date(now.getTime() + minutos * 60_000);
  // El precio sale de la campaña y no del entorno: el bono del PolioPlus
  // sale $10.000 y el de la camiseta $2.000, y las dos ventas conviven.
  const totalAmount = uniqueNumbers.length * campania.precioArs;

  // Un numero que quedo trabado en un checkout abandonado tiene que
  // poder tomarse: si no, el que lo quiere ve "no disponible" por algo
  // que ya no existe.
  await liberarVencidasDeMercadoPago(campania.slug);

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        campania: campania.slug,
        buyerName,
        buyerEmail,
        buyerPhone,
        buyerCuit,
        buyerClub: buyerClub || null,
        receiptImage: receiptImage ?? null,
        receiptMimeType: receiptMimeType ?? null,
        receiptHash,
        medioPago,
        ticketCount: uniqueNumbers.length,
        totalAmount,
        expiresAt,
        status: "PENDIENTE",
      },
    });

    const result = await tx.ticket.updateMany({
      // El filtro por campaña es parte de la seguridad, no una comodidad:
      // sin el, una compra de la camiseta reservaria el numero del
      // PolioPlus que lleve el mismo valor.
      where: {
        campania: campania.slug,
        number: { in: uniqueNumbers },
        status: "DISPONIBLE",
      },
      data: { status: "RESERVADO", orderId: order.id, reservedAt: now },
    });

    if (result.count !== uniqueNumbers.length) {
      // Alguno de los numeros ya no estaba disponible: se aborta la transaccion entera.
      throw new ReservationConflictError();
    }

    return order;
  });
}

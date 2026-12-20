import { prisma } from "@/lib/prisma";
import { ACCION, registrarEn, type Actor } from "@/lib/auditoria";
import type { Prisma } from "@prisma/client";

/**
 * Dar un pedido de la tienda por pagado.
 *
 * Igual que `confirmarOrden` y por el mismo motivo: hay dos caminos que
 * terminan aca —alguien del club que mira la captura de la transferencia
 * y aprieta el boton, y el webhook de Mercado Pago cuando entra la
 * plata— y los dos tienen que hacer exactamente lo mismo.
 *
 * **El stock reservado se convierte en stock vendido**: baja `reservado`
 * y baja `stock`. La resta de los dos —lo disponible— no cambia, que es
 * justo lo que tiene que pasar: lo que estaba reservado ya no estaba a la
 * venta. Esto se hace al confirmar y no al crear el pedido porque un
 * pedido que vence tiene que devolver el stock, y para eso solo hay que
 * bajar `reservado`.
 */

export type ResultadoPedido =
  | { ok: true }
  | { ok: false; motivo: "no-existe" | "ya-no-esta-pendiente"; estado?: string };

export async function confirmarPedido(opciones: {
  pedidoId: number;
  actor: Actor;
  /** Lo que el camino agrega al registro: el id del pago de MP, por ejemplo. */
  detalle?: Prisma.InputJsonObject;
  ip?: string | null;
  /** Datos de MP que se guardan en el pedido, cuando vienen de ahi. */
  mp?: { pagoId: string; estado: string };
}): Promise<ResultadoPedido> {
  const { pedidoId, actor, detalle, ip, mp } = opciones;

  const pedido = await prisma.pedidoTienda.findUnique({
    where: { id: pedidoId },
    select: {
      id: true,
      titular: true,
      estado: true,
      totalArs: true,
      compradorNombre: true,
      items: { select: { varianteId: true, cantidad: true, nombreProducto: true } },
    },
  });
  if (!pedido) return { ok: false, motivo: "no-existe" };
  if (pedido.estado !== "PENDIENTE") {
    return { ok: false, motivo: "ya-no-esta-pendiente", estado: pedido.estado };
  }

  try {
    await prisma.$transaction(async (tx) => {
      /*
       * `updateMany` con el estado en el `where`, y no `update`: el
       * webhook de MP llega repetido y la cola del panel se abre en dos
       * pestañas. Si no fue esta llamada la que lo paso a PAGADO, no toca
       * el stock ni anota nada. Es la misma regla que `cerrarVencidas()`
       * en las subastas.
       */
      const tocados = await tx.pedidoTienda.updateMany({
        where: { id: pedido.id, estado: "PENDIENTE" },
        data: {
          estado: "PAGADO",
          pagadoAt: new Date(),
          // Una vez pagado ya no vence: la reserva se volvio venta.
          expiresAt: null,
          ...(mp ? { mpPagoId: mp.pagoId, mpEstado: mp.estado } : {}),
        },
      });
      if (tocados.count !== 1) throw new YaEstaba();

      for (const i of pedido.items) {
        await tx.productoVariante.update({
          where: { id: i.varianteId },
          data: {
            stock: { decrement: i.cantidad },
            reservado: { decrement: i.cantidad },
          },
        });
      }

      // Adentro de la transaccion, como en el bono: es plata, y un pago
      // confirmado por nadie es peor que un boton que hay que apretar de
      // nuevo.
      await registrarEn(tx, {
        actor,
        accion: ACCION.pedidoConfirmado,
        objeto: "pedido",
        objetoId: pedido.id,
        detalle: {
          titular: pedido.titular,
          totalArs: pedido.totalArs,
          comprador: pedido.compradorNombre,
          ...detalle,
        },
        ip,
      });
    });
  } catch (err) {
    if (err instanceof YaEstaba) {
      return { ok: false, motivo: "ya-no-esta-pendiente" };
    }
    throw err;
  }

  return { ok: true };
}

/** Lo decidio otra llamada primero. */
class YaEstaba extends Error {}

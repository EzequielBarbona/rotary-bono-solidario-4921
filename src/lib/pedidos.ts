import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

/*
 * Los pedidos de la tienda, del lado del panel.
 *
 * Esta aparte de `lib/tienda-publica.ts` por lo mismo que `lib/tienda.ts`
 * esta aparte de aquel: el panel lee el domicilio, el telefono, el DNI y
 * las notas internas, y la pantalla publica no tiene por que poder
 * leerlos. Mezclarlos es la forma de terminar mandando un domicilio al
 * navegador de cualquiera.
 */

export const CAMPOS_PEDIDO = {
  id: true,
  titular: true,
  estado: true,
  medioPago: true,
  compradorNombre: true,
  compradorEmail: true,
  compradorTelefono: true,
  compradorDocumento: true,
  modoEntrega: true,
  envioCalle: true,
  envioNumero: true,
  envioPisoDepto: true,
  envioLocalidad: true,
  envioProvincia: true,
  envioCodigoPostal: true,
  envioNotas: true,
  envioMetodo: true,
  subtotalArs: true,
  descuentoArs: true,
  descuentoMotivo: true,
  envioArs: true,
  recargoArs: true,
  totalArs: true,
  receiptMimeType: true,
  receiptHash: true,
  mpPagoId: true,
  expiresAt: true,
  creadoAt: true,
  pagadoAt: true,
  enviadoAt: true,
  entregadoAt: true,
  seguimiento: true,
  transportista: true,
  notasInternas: true,
  items: {
    select: {
      nombreProducto: true,
      nombreVariante: true,
      cantidad: true,
      precioUnitarioArs: true,
    },
  },
  evento: { select: { titulo: true, inicioAt: true, lugar: true, localidad: true } },
  arrepentimientos: {
    select: { id: true, motivo: true, creadoAt: true, atendidoAt: true, resolucion: true },
    orderBy: { creadoAt: "desc" },
  },
} satisfies Prisma.PedidoTiendaSelect;

export type PedidoDelPanel = Prisma.PedidoTiendaGetPayload<{
  select: typeof CAMPOS_PEDIDO;
}>;

/**
 * Los pedidos que esta persona puede atender.
 *
 * `titulares` en null es "todos": el que coordina la tienda desde el
 * distrito tiene el permiso sin acotar.
 *
 * El orden no es por fecha: primero lo que hay que hacer. Un pedido
 * pendiente con el comprobante subido o un arrepentimiento sin atender
 * son lo que alguien vino a buscar, y una lista por fecha los deja
 * enterrados abajo de los entregados del mes pasado.
 */
export async function pedidosDelPanel(titulares: string[] | null): Promise<PedidoDelPanel[]> {
  return prisma.pedidoTienda.findMany({
    where: titulares ? { titular: { in: titulares } } : undefined,
    select: CAMPOS_PEDIDO,
    orderBy: { creadoAt: "desc" },
    // Un club no tiene miles; el distrito si, algun dia. Se corta aca y
    // no en la pantalla para que la consulta no crezca sola.
    take: 300,
  });
}

/** Lo que hay que hacer con este pedido, en una palabra, o null. */
export function queEspera(p: PedidoDelPanel): string | null {
  if (p.arrepentimientos.some((a) => !a.atendidoAt)) return "se arrepintió";
  if (p.estado === "PENDIENTE" && p.receiptMimeType) return "comprobante para revisar";
  if (p.estado === "PAGADO") return "hay que prepararlo";
  if (p.estado === "EN_PREPARACION" && p.modoEntrega === "ENVIO_DOMICILIO") {
    return "hay que despacharlo";
  }
  if (p.estado === "EN_PREPARACION") return "hay que entregarlo";
  return null;
}

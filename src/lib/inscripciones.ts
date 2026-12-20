/*
 * Los anotados a un evento del distrito.
 *
 * El calendario ya sabia cuando y donde es cada cosa; esto es quien va.
 * Hay tres maneras de anotarse y las elige el que carga el evento
 * (`ModoInscripcion`): ninguna, un formulario de afuera, o el del sitio.
 * Solo la tercera deja filas aca.
 *
 * **Una inscripcion no es un pedido de la tienda con un producto
 * "entrada".** No tiene stock por variante, ni envio, ni arrepentimiento
 * de diez dias; el cupo se cuenta por evento y lo que se entrega es un
 * codigo. Lo que si comparte es **como se cobra**, asi que el medio de
 * pago, el comprobante y los campos de Mercado Pago se escriben igual
 * que en `PedidoTienda` y los atiende el mismo webhook.
 */

import { randomInt } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACCION, registrar, registrarEn, type Actor } from "@/lib/auditoria";

export * from "@/lib/inscripciones-tipos";
import {
  LETRAS_DE_CODIGO,
  type EstadoInscripcion,
} from "@/lib/inscripciones-tipos";

/** Cuanto dura la reserva de un lugar que se paga por Mercado Pago. */
export const MINUTOS_DE_RESERVA = 30;

const CAMPOS = {
  id: true,
  eventoId: true,
  nombre: true,
  email: true,
  telefono: true,
  documento: true,
  club: true,
  respuesta: true,
  cantidad: true,
  precioUnitarioArs: true,
  recargoArs: true,
  totalArs: true,
  estado: true,
  medioPago: true,
  codigo: true,
  acreditadaAt: true,
  acreditadaPor: true,
  receiptMimeType: true,
  mpPagoId: true,
  mpEstado: true,
  expiresAt: true,
  notasInternas: true,
  creadoAt: true,
  confirmadaAt: true,
  canceladaAt: true,
} satisfies Prisma.InscripcionEventoSelect;

export type Inscripcion = Prisma.InscripcionEventoGetPayload<{ select: typeof CAMPOS }>;

/** Los estados que ocupan un lugar: los demas lo soltaron. */
const OCUPAN: EstadoInscripcion[] = ["PENDIENTE", "CONFIRMADA"];

/**
 * Cuantos lugares estan tomados en un evento.
 *
 * Se suman las cantidades y no se cuentan las filas: una sola
 * inscripcion puede traer a cuatro personas, y contar filas llenaria la
 * sala al doble.
 */
export async function entradasTomadas(eventoId: number): Promise<number> {
  const suma = await prisma.inscripcionEvento.aggregate({
    where: { eventoId, estado: { in: OCUPAN } },
    _sum: { cantidad: true },
  });
  return suma._sum.cantidad ?? 0;
}

/**
 * Suelta los lugares de los que empezaron a pagar por Mercado Pago y no
 * volvieron.
 *
 * No hay cron en Vercel, asi que la limpieza se cuelga de que alguien
 * mire la pantalla, igual que `liberarVencidasDeMercadoPago()` en la
 * rifa. Las de transferencia **no vencen**: el que transfirio y todavia
 * no subio la captura no puede perder el lugar.
 */
export async function liberarInscripcionesVencidas(ahora = new Date()): Promise<number> {
  const { count } = await prisma.inscripcionEvento.updateMany({
    where: {
      estado: "PENDIENTE",
      medioPago: "MERCADO_PAGO",
      expiresAt: { not: null, lt: ahora },
    },
    data: { estado: "EXPIRADA", canceladaAt: ahora },
  });
  return count;
}

/**
 * Un codigo de entrada libre.
 *
 * Ocho caracteres de un alfabeto sin las letras que se confunden al
 * leerlas en voz alta. Se reintenta contra la base en vez de confiar en
 * que no choque: son 32^8 combinaciones, pero la columna es unica y un
 * choque que explota en la cara del que se esta anotando no se arregla
 * con probabilidad.
 */
export async function codigoLibre(): Promise<string> {
  for (let intento = 0; intento < 20; intento++) {
    let codigo = "";
    for (let i = 0; i < 8; i++) {
      codigo += LETRAS_DE_CODIGO[randomInt(LETRAS_DE_CODIGO.length)];
    }
    const tomado = await prisma.inscripcionEvento.findUnique({
      where: { codigo },
      select: { id: true },
    });
    if (!tomado) return codigo;
  }
  throw new Error("no se pudo armar un codigo de entrada libre");
}

/** Las de un evento, de la mas nueva a la mas vieja. Solo para el panel. */
export async function inscripcionesDeEvento(eventoId: number): Promise<Inscripcion[]> {
  return prisma.inscripcionEvento.findMany({
    where: { eventoId },
    orderBy: { creadoAt: "desc" },
    select: CAMPOS,
  });
}

export async function inscripcionPorId(id: number): Promise<Inscripcion | null> {
  return prisma.inscripcionEvento.findUnique({ where: { id }, select: CAMPOS });
}

/**
 * Que esta esperando esta inscripcion, o null si no espera nada.
 *
 * Es lo que abre la ficha en el panel, igual que `queEspera()` con los
 * pedidos: con ochenta anotados no se encuentra al que hay que mirarle
 * el comprobante.
 */
export function queEsperaLaInscripcion(
  i: Pick<Inscripcion, "estado" | "medioPago" | "receiptMimeType">
): string | null {
  if (i.estado !== "PENDIENTE") return null;
  if (i.medioPago === "MERCADO_PAGO") return "Está pagando con Mercado Pago";
  return i.receiptMimeType ? "Hay un comprobante para mirar" : "Falta que transfiera";
}

export type ResultadoInscripcion =
  | { ok: true }
  | { ok: false; motivo: "no-existe" | "ya-no-esta-pendiente"; estado?: string };

/**
 * Dar una inscripcion por pagada.
 *
 * Igual que `confirmarPedido()` y por el mismo motivo: hay dos caminos
 * que terminan aca —alguien del panel que mira la captura y aprieta el
 * boton, y el webhook de Mercado Pago cuando entra la plata— y los dos
 * tienen que hacer exactamente lo mismo.
 *
 * El `updateMany` con el estado en el `where` es lo que impide decidir
 * dos veces: el aviso de MP llega repetido y la lista del panel se abre
 * en dos pestañas.
 */
export async function confirmarInscripcion(opciones: {
  inscripcionId: number;
  actor: Actor;
  detalle?: Prisma.InputJsonObject;
  ip?: string | null;
  mp?: { pagoId: string; estado: string };
}): Promise<ResultadoInscripcion> {
  const { inscripcionId, actor, detalle, ip, mp } = opciones;

  const fila = await prisma.inscripcionEvento.findUnique({
    where: { id: inscripcionId },
    select: { id: true, eventoId: true, estado: true, totalArs: true, cantidad: true },
  });
  if (!fila) return { ok: false, motivo: "no-existe" };
  if (fila.estado !== "PENDIENTE") {
    return { ok: false, motivo: "ya-no-esta-pendiente", estado: fila.estado };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const tocados = await tx.inscripcionEvento.updateMany({
        where: { id: fila.id, estado: "PENDIENTE" },
        data: {
          estado: "CONFIRMADA",
          confirmadaAt: new Date(),
          // Confirmada ya no vence: la reserva se volvio lugar.
          expiresAt: null,
          ...(mp ? { mpPagoId: mp.pagoId, mpEstado: mp.estado } : {}),
        },
      });
      if (tocados.count !== 1) throw new YaEstaba();

      // Adentro de la transaccion, como en la rifa: es plata, y un pago
      // confirmado por nadie es peor que un boton que hay que apretar de
      // nuevo.
      await registrarEn(tx, {
        actor,
        accion: ACCION.inscripcionConfirmada,
        objeto: "inscripcion",
        objetoId: fila.id,
        detalle: {
          eventoId: fila.eventoId,
          totalArs: fila.totalArs,
          lugares: fila.cantidad,
          ...detalle,
        },
        ip,
      });
    });
  } catch (err) {
    if (err instanceof YaEstaba) return { ok: false, motivo: "ya-no-esta-pendiente" };
    throw err;
  }

  return { ok: true };
}

/**
 * Cancelar una inscripcion.
 *
 * No se borra: el que se anoto y despues no fue tiene que seguir
 * apareciendo con su motivo, igual que una oferta anulada en una
 * subasta. Soltar el lugar es consecuencia de cambiar el estado, porque
 * el cupo se cuenta sobre los estados que ocupan.
 */
export async function cancelarInscripcion(opciones: {
  inscripcionId: number;
  actor: Actor;
  motivo?: string | null;
  ip?: string | null;
}): Promise<ResultadoInscripcion> {
  const { inscripcionId, actor, motivo, ip } = opciones;

  const fila = await prisma.inscripcionEvento.findUnique({
    where: { id: inscripcionId },
    select: { id: true, eventoId: true, estado: true, notasInternas: true },
  });
  if (!fila) return { ok: false, motivo: "no-existe" };
  if (fila.estado === "CANCELADA") {
    return { ok: false, motivo: "ya-no-esta-pendiente", estado: fila.estado };
  }

  await prisma.inscripcionEvento.update({
    where: { id: fila.id },
    data: {
      estado: "CANCELADA",
      canceladaAt: new Date(),
      expiresAt: null,
      notasInternas: motivo?.trim() ? motivo.trim() : fila.notasInternas,
    },
  });
  await registrar({
    actor,
    accion: ACCION.inscripcionCancelada,
    objeto: "inscripcion",
    objetoId: fila.id,
    detalle: { eventoId: fila.eventoId, estadoAnterior: fila.estado },
    ip,
  });
  return { ok: true };
}

/** Lo decidio otra llamada primero. */
class YaEstaba extends Error {}

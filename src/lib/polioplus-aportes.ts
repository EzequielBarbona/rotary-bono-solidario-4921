import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { raffleConfig } from "@/lib/config";

/*
 * Cargar un comprobante de aporte.
 *
 * Vive aparte porque hay **dos puertas** que hacen exactamente lo
 * mismo: la del socio, que sube su captura desde su pantalla, y la del
 * gestor, que la carga por alguien que se la mando por WhatsApp. Dos
 * copias de esto terminan con una validando el tamaño de la imagen y la
 * otra no.
 */

export type AporteNuevo = {
  socioId: number;
  /** Cuando se hizo la transferencia, no cuando se sube la captura. */
  fecha: Date;
  montoArs: number;
  /** Lo pone el gestor; el socio no sabe a que dolar se le reconoce. */
  montoUsd: number | null;
  /** Lo que el gestor carga ya queda aceptado: lo esta mirando. */
  aceptado: boolean;
  cargadoPor: string;
  nota: string | null;
  imagen: { bytes: Uint8Array<ArrayBuffer>; mime: string } | null;
};

/** Lo que puede salir mal con la captura, en texto para la pantalla. */
export function porQueNoSirveLaImagen(archivo: unknown): string | null {
  if (!(archivo instanceof File) || archivo.size === 0) {
    return "Subí una captura del comprobante de transferencia.";
  }
  if (!archivo.type.startsWith("image/")) {
    return "El comprobante tiene que ser una imagen.";
  }
  if (archivo.size > raffleConfig.maxReceiptSizeBytes) {
    return "La imagen del comprobante es demasiado pesada.";
  }
  return null;
}

export async function guardarAporte(nuevo: AporteNuevo) {
  return prisma.aportePolioPlus.create({
    data: {
      socioId: nuevo.socioId,
      fecha: nuevo.fecha,
      montoArs: nuevo.montoArs,
      montoUsd: nuevo.montoUsd,
      aceptado: nuevo.aceptado,
      aceptadoAt: nuevo.aceptado ? new Date() : null,
      cargadoPor: nuevo.cargadoPor,
      nota: nuevo.nota,
      comprobanteImagen: nuevo.imagen?.bytes,
      comprobanteMime: nuevo.imagen?.mime,
      /*
       * Huella del archivo: no bloquea nada, deja con que el panel avise
       * si dos aportes subieron la misma captura. Es la misma regla que
       * en la rifa: bloquear aca dejaria afuera una foto repetida por
       * error, sin que nadie se entere.
       */
      comprobanteHash: nuevo.imagen
        ? createHash("sha256").update(nuevo.imagen.bytes).digest("hex")
        : null,
    },
    select: { id: true },
  });
}

/**
 * Lee la fecha que vino del formulario.
 *
 * A mediodia y no a medianoche, por lo mismo que el cumpleaños: en el
 * huso argentino la medianoche cae a las 21 del dia anterior, y un
 * aporte del 30 de junio se contaria en el año rotario equivocado.
 */
export function fechaDeAporte(texto: unknown): Date | null {
  if (typeof texto !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto.trim());
  if (!m) return null;
  const fecha = new Date(
    Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0)
  );
  if (Number.isNaN(fecha.getTime())) return null;
  // Una transferencia del año que viene es un error de tipeo.
  if (fecha.getTime() > Date.now() + 24 * 60 * 60 * 1000) return null;
  return fecha;
}

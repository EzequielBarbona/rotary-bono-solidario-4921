import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { pesos } from "@/lib/pesos";
import { avisarPorPermiso } from "@/lib/push";
import { raffleConfig } from "@/lib/config";

/*
 * La captura de la transferencia de una entrada.
 *
 * Igual que la de un pedido de la tienda: la imagen va a la base y no a
 * Blob, porque es la prueba de un pago y tiene que estar en la misma
 * transaccion de respaldo que la inscripcion, no en una URL publica.
 */

const malo = (mensaje: string, estado = 400) =>
  NextResponse.json({ error: mensaje }, { status: estado });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionActiva();
  if (!sesion?.usuarioId) return malo("Entrá con tu cuenta para subir el comprobante.", 401);

  const { id } = await params;
  const inscripcionId = Number(id);
  if (!Number.isInteger(inscripcionId) || inscripcionId <= 0) {
    return malo("Inscripción inválida.");
  }

  const persona = await prisma.usuario.findUnique({
    where: { id: sesion.usuarioId },
    select: { email: true },
  });
  if (!persona?.email) return malo("Tu cuenta no tiene correo.", 401);

  const inscripcion = await prisma.inscripcionEvento.findUnique({
    where: { id: inscripcionId },
    select: {
      id: true,
      email: true,
      estado: true,
      medioPago: true,
      totalArs: true,
      evento: { select: { slug: true, titulo: true } },
    },
  });

  // Mismo criterio que la pantalla: la inscripcion de otro no existe.
  if (
    !inscripcion ||
    inscripcion.email.trim().toLowerCase() !== persona.email.trim().toLowerCase()
  ) {
    return malo("No encontramos esa inscripción.", 404);
  }
  if (inscripcion.estado !== "PENDIENTE") {
    return malo("Esa inscripción ya no está esperando el pago.", 409);
  }
  if (inscripcion.medioPago !== "TRANSFERENCIA") {
    return malo("Esa entrada se paga con Mercado Pago: no lleva comprobante.", 409);
  }

  const form = await request.formData().catch(() => null);
  const imagen = form?.get("comprobante");
  if (!(imagen instanceof File) || imagen.size === 0) {
    return malo("Subí una captura del comprobante de transferencia.");
  }
  if (!imagen.type.startsWith("image/")) {
    return malo("El comprobante tiene que ser una imagen.");
  }
  if (imagen.size > raffleConfig.maxReceiptSizeBytes) {
    return malo("La imagen del comprobante es demasiado pesada.");
  }

  const bytes = new Uint8Array(await imagen.arrayBuffer());

  await prisma.inscripcionEvento.update({
    where: { id: inscripcion.id },
    data: {
      receiptImage: bytes,
      receiptMimeType: imagen.type,
      // Huella del archivo: no bloquea nada, deja con que el panel avise
      // si dos inscripciones subieron la misma captura.
      receiptHash: createHash("sha256").update(bytes).digest("hex"),
    },
  });

  /*
   * El aviso sale al subir el comprobante y no al anotarse: lo que hay
   * que ir a hacer es mirar una captura, y antes de que exista no hay
   * nada que mirar.
   */
  await avisarPorPermiso("calendario.inscripciones", {
    titulo: "Hay un comprobante para revisar",
    cuerpo: `Una entrada a ${inscripcion.evento.titulo} por ${pesos(inscripcion.totalArs)}.`,
    url: `/admin/calendario/${inscripcion.evento.slug}/inscripciones`,
    etiqueta: `inscripcion-${inscripcion.id}`,
  });

  return NextResponse.json({ ok: true });
}

import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { pesos } from "@/lib/pesos";
import { avisarPorTitular } from "@/lib/push";
import { raffleConfig } from "@/lib/config";

/*
 * La captura de la transferencia de un pedido.
 *
 * La imagen se guarda en la base, como la de la rifa, y no en Blob: es la
 * prueba de un pago y tiene que estar en la misma transaccion de respaldo
 * que el pedido. Las fotos de productos si van a Blob, porque son
 * publicas y se piden en cada visita.
 */

const malo = (mensaje: string, estado = 400) =>
  NextResponse.json({ error: mensaje }, { status: estado });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionActiva();
  if (!sesion?.usuarioId) return malo("Entrá con tu cuenta para subir el comprobante.", 401);

  const { id } = await params;
  const pedidoId = Number(id);
  if (!Number.isInteger(pedidoId) || pedidoId <= 0) return malo("Pedido inválido.");

  const persona = await prisma.usuario.findUnique({
    where: { id: sesion.usuarioId },
    select: { email: true },
  });
  if (!persona?.email) return malo("Tu cuenta no tiene correo.", 401);

  const pedido = await prisma.pedidoTienda.findUnique({
    where: { id: pedidoId },
    select: {
      id: true,
      titular: true,
      compradorEmail: true,
      estado: true,
      medioPago: true,
      totalArs: true,
    },
  });

  // Mismo criterio que la pantalla: el pedido de otro no existe.
  if (
    !pedido ||
    pedido.compradorEmail.trim().toLowerCase() !== persona.email.trim().toLowerCase()
  ) {
    return malo("No encontramos ese pedido.", 404);
  }
  if (pedido.estado !== "PENDIENTE") {
    return malo("Ese pedido ya no está esperando el pago.", 409);
  }
  if (pedido.medioPago !== "TRANSFERENCIA") {
    return malo("Ese pedido se paga con Mercado Pago: no lleva comprobante.", 409);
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

  await prisma.pedidoTienda.update({
    where: { id: pedido.id },
    data: {
      receiptImage: bytes,
      receiptMimeType: imagen.type,
      // Huella del archivo: no bloquea nada, deja con que el panel avise
      // si dos pedidos subieron la misma captura. Es la misma regla que
      // en la rifa: bloquear aca dejaria afuera una foto repetida por
      // error, sin que nadie se entere.
      receiptHash: createHash("sha256").update(bytes).digest("hex"),
    },
  });

  /*
   * El aviso sale al subir el comprobante y no al crear el pedido: lo
   * que hay que ir a hacer es mirar una captura, y antes de que exista no
   * hay nada que mirar.
   */
  await avisarPorTitular("tienda.pedidos", pedido.titular, {
    titulo: "Hay un comprobante para revisar",
    cuerpo: `Pedido #${pedido.id} por ${pesos(pedido.totalArs)}.`,
    url: "/admin/tienda/pedidos",
    etiqueta: `pedido-${pedido.id}`,
  });

  return NextResponse.json({ ok: true });
}

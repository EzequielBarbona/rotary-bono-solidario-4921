import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { puedeSobreTitular, sesionUsableDePedido } from "@/lib/admin-auth";

/*
 * La captura de la transferencia de un pedido, para el que la tiene que
 * mirar.
 *
 * Igual que la de una orden de la rifa: el permiso se chequea sobre el
 * titular del pedido leido de la base, y si no alcanza contesta "no
 * encontrado" y no "no autorizado", asi probar numeros de pedido no sirve
 * para averiguar cuanto vende otro club.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionUsableDePedido(request);
  if (!sesion) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const { id } = await params;
  const pedidoId = Number(id);
  if (!Number.isInteger(pedidoId)) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }

  const pedido = await prisma.pedidoTienda.findUnique({
    where: { id: pedidoId },
    select: { titular: true, receiptImage: true, receiptMimeType: true },
  });
  if (!pedido || !puedeSobreTitular(sesion, "tienda.pedidos", pedido.titular)) {
    return NextResponse.json({ error: "Pedido no encontrado." }, { status: 404 });
  }
  if (!pedido.receiptImage || !pedido.receiptMimeType) {
    return NextResponse.json(
      { error: "Este pedido se paga con Mercado Pago: no tiene comprobante subido." },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(pedido.receiptImage), {
    headers: {
      "Content-Type": pedido.receiptMimeType,
      // No cambia nunca. Con no-store el panel volvia a bajar la foto
      // entera en cada recarga, y cada pedido es una lectura de la base.
      "Cache-Control": "private, max-age=86400, immutable",
    },
  });
}

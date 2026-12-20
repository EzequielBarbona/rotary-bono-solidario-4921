import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { puede, sesionUsableDePedido } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrarEn } from "@/lib/auditoria";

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
    select: { campania: true, id: true, status: true },
  });
  /*
   * La orden existe pero puede ser de la otra campaña. Los numeros de
   * orden son correlativos y estan a la vista en el panel, asi que sin
   * este control la clave de una campaña alcanzaba para operar sobre las
   * compras de la otra cambiando un numero en la URL.
   *
   * Responde "no encontrada" y no "no autorizado": asi tampoco se puede
   * averiguar cuantas ordenes tiene la otra campaña.
   */
  if (!order || !puede(sesion, "ventas.cancelar", order.campania)) {
    return NextResponse.json({ error: "Orden no encontrada." }, { status: 404 });
  }
  if (order.status === "CANCELADO" || order.status === "EXPIRADO") {
    return NextResponse.json(
      { error: `La orden ya está en estado ${order.status}.` },
      { status: 409 }
    );
  }

  /*
   * Quien cancelo va adentro de la transaccion, igual que al confirmar:
   * cancelar devuelve numeros a la venta, y un numero que volvio a estar
   * libre sin que nadie figure haberlo liberado es la clase de cosa que
   * despues no se puede reconstruir.
   */
  await prisma.$transaction(async (tx) => {
    await tx.ticket.updateMany({
      where: { orderId: order.id },
      data: { status: "DISPONIBLE", orderId: null, reservedAt: null },
    });
    await tx.order.update({ where: { id: order.id }, data: { status: "CANCELADO" } });
    await registrarEn(tx, {
      actor: sesion.actor,
      accion: ACCION.ordenCancelada,
      objeto: "orden",
      objetoId: order.id,
      detalle: { campania: order.campania, estadoAnterior: order.status },
      ip: ipDePedido(request),
    });
  });

  return NextResponse.json({ ok: true });
}

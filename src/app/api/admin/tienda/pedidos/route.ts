import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { puedeSobreTitular, sesionUsableDePedido } from "@/lib/admin-auth";
import { ACCION, registrar, registrarEn } from "@/lib/auditoria";
import { confirmarPedido } from "@/lib/confirmar-pedido";

/*
 * Lo que alguien del club hace con un pedido: confirmar la
 * transferencia, prepararlo, despacharlo, entregarlo, cancelarlo, y
 * contestar un arrepentimiento.
 *
 * El permiso se chequea **sobre el titular del pedido leido de la base**,
 * nunca sobre uno que venga en el cuerpo: los numeros de pedido son
 * correlativos, asi que si el titular llegara de afuera, el permiso sobre
 * un club alcanzaria para operar los pedidos de otro cambiando un numero.
 * Es la misma regla que la cola de pertenencias.
 */

const malo = (mensaje: string, estado = 400) =>
  NextResponse.json({ error: mensaje }, { status: estado });

/** A que estado se puede pasar desde cual. */
const SIGUIENTE: Record<string, string[]> = {
  PAGADO: ["EN_PREPARACION", "ENVIADO", "ENTREGADO"],
  EN_PREPARACION: ["ENVIADO", "ENTREGADO"],
  ENVIADO: ["ENTREGADO"],
};

export async function POST(request: Request) {
  const sesion = await sesionUsableDePedido(request);
  if (!sesion) return malo("No autorizado.", 401);

  const cuerpo = await request.json().catch(() => null);
  const op = String(cuerpo?.op ?? "");
  const pedidoId = Number(cuerpo?.pedidoId);
  if (!Number.isInteger(pedidoId) || pedidoId <= 0) return malo("Pedido inválido.");

  const pedido = await prisma.pedidoTienda.findUnique({
    where: { id: pedidoId },
    select: {
      id: true,
      titular: true,
      estado: true,
      medioPago: true,
      totalArs: true,
      compradorNombre: true,
      items: { select: { varianteId: true, cantidad: true } },
    },
  });
  if (!pedido) return malo("Ese pedido no existe.", 404);
  if (!puedeSobreTitular(sesion, "tienda.pedidos", pedido.titular)) {
    return malo("No autorizado.", 401);
  }

  const refrescar = () => {
    revalidatePath("/admin/tienda/pedidos");
    revalidatePath(`/pedido/${pedido.id}`);
  };

  // ----------------------------------------------------- confirmar el pago
  if (op === "confirmar") {
    if (pedido.medioPago !== "TRANSFERENCIA") {
      return malo("Un pedido de Mercado Pago lo confirma el webhook, no una persona.");
    }
    const resultado = await confirmarPedido({
      pedidoId: pedido.id,
      actor: sesion.actor,
      detalle: { via: "transferencia" },
    });
    if (!resultado.ok) {
      // Dos personas abriendo la misma cola: el segundo clic no pisa nada
      // y la pantalla lo dice en vez de mostrar un error.
      return malo("Ese pedido ya lo confirmó alguien.", 409);
    }
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------- moverlo de lugar
  if (op === "estado") {
    const nuevo = String(cuerpo?.estado ?? "");
    if (!SIGUIENTE[pedido.estado]?.includes(nuevo)) {
      return malo(`Un pedido ${pedido.estado.toLowerCase()} no puede pasar a ${nuevo.toLowerCase()}.`);
    }
    const seguimiento = String(cuerpo?.seguimiento ?? "").trim().slice(0, 120);
    const transportista = String(cuerpo?.transportista ?? "").trim().slice(0, 80);

    await prisma.pedidoTienda.update({
      where: { id: pedido.id },
      data: {
        estado: nuevo as "EN_PREPARACION",
        ...(nuevo === "ENVIADO" ? { enviadoAt: new Date() } : {}),
        ...(nuevo === "ENTREGADO" ? { entregadoAt: new Date() } : {}),
        ...(seguimiento ? { seguimiento } : {}),
        ...(transportista ? { transportista } : {}),
      },
    });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.pedidoEnCamino,
      objeto: "pedido",
      objetoId: pedido.id,
      // El seguimiento si, el domicilio no: el registro lo lee cualquiera
      // que administre el panel.
      detalle: { titular: pedido.titular, estado: nuevo, seguimiento: seguimiento || null },
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------------- cancelarlo
  if (op === "cancelar") {
    const motivo = String(cuerpo?.motivo ?? "").trim().slice(0, 300);
    if (!["PENDIENTE", "PAGADO", "EN_PREPARACION"].includes(pedido.estado)) {
      return malo("Ese pedido ya no se puede cancelar.");
    }
    /*
     * El stock vuelve de distinta forma segun donde estaba.
     *
     * Un pedido PENDIENTE solo tiene `reservado` levantado: alcanza con
     * bajarlo. Uno ya confirmado tiene el `stock` descontado, asi que hay
     * que devolverlo. Hacer las dos cosas siempre dejaria stock inventado,
     * que es justo lo que `reservado` vino a evitar.
     */
    const yaCobrado = pedido.estado !== "PENDIENTE";
    await prisma.$transaction(async (tx) => {
      const tocados = await tx.pedidoTienda.updateMany({
        where: { id: pedido.id, estado: pedido.estado },
        data: { estado: "CANCELADO", expiresAt: null },
      });
      if (tocados.count !== 1) throw new YaEstaba();

      for (const i of pedido.items) {
        await tx.productoVariante.update({
          where: { id: i.varianteId },
          data: yaCobrado
            ? { stock: { increment: i.cantidad } }
            : { reservado: { decrement: i.cantidad } },
        });
      }
      await registrarEn(tx, {
        actor: sesion.actor,
        accion: ACCION.pedidoCancelado,
        objeto: "pedido",
        objetoId: pedido.id,
        detalle: {
          titular: pedido.titular,
          desde: pedido.estado,
          totalArs: pedido.totalArs,
          motivo: motivo || null,
        },
      });
    }).catch((err) => {
      if (err instanceof YaEstaba) return null;
      throw err;
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------ las notas de adentro
  if (op === "notas") {
    const notas = String(cuerpo?.notas ?? "").trim().slice(0, 2000);
    await prisma.pedidoTienda.update({
      where: { id: pedido.id },
      data: { notasInternas: notas || null },
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------- contestar un arrepentimiento
  if (op === "arrepentimiento") {
    const arrepentimientoId = Number(cuerpo?.arrepentimientoId);
    const resolucion = String(cuerpo?.resolucion ?? "").trim().slice(0, 500);
    if (!resolucion) return malo("Escribí cómo se resolvió.");

    const fila = await prisma.arrepentimiento.findUnique({
      where: { id: arrepentimientoId },
      select: { id: true, pedidoId: true, atendidoAt: true },
    });
    if (!fila || fila.pedidoId !== pedido.id) return malo("Ese pedido no existe.", 404);
    if (fila.atendidoAt) return malo("Ya lo contestó alguien.", 409);

    /*
     * `devolver` deja el pedido en DEVUELTO y el stock vuelve a la
     * tienda. Es opcional porque no todo arrepentimiento termina en una
     * devolucion: el comprador se puede arrepentir de arrepentirse, y
     * eso tambien hay que poder anotarlo.
     */
    const devolver = cuerpo?.devolver === true;

    await prisma.$transaction(async (tx) => {
      const tocados = await tx.arrepentimiento.updateMany({
        where: { id: fila.id, atendidoAt: null },
        data: { atendidoAt: new Date(), atendidoPor: sesion.actor.nombre, resolucion },
      });
      if (tocados.count !== 1) throw new YaEstaba();

      if (devolver) {
        await tx.pedidoTienda.update({
          where: { id: pedido.id },
          data: { estado: "DEVUELTO" },
        });
        for (const i of pedido.items) {
          await tx.productoVariante.update({
            where: { id: i.varianteId },
            data: { stock: { increment: i.cantidad } },
          });
        }
      }

      await registrarEn(tx, {
        actor: sesion.actor,
        accion: ACCION.arrepentimientoAtendido,
        objeto: "pedido",
        objetoId: pedido.id,
        detalle: { titular: pedido.titular, devuelto: devolver, resolucion },
      });
    }).catch((err) => {
      if (err instanceof YaEstaba) return null;
      throw err;
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  return malo("No sé qué hacer con eso.");
}

/** Lo decidio otra pestaña primero. */
class YaEstaba extends Error {}

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ACCION, registrar } from "@/lib/auditoria";
import { avisarPorTitular } from "@/lib/push";

/*
 * Tomar un arrepentimiento.
 *
 * **No se rechaza por fecha.** No guardamos el dia en que el correo lo
 * entrego —lo sabe el comprador, no el sitio—, asi que contar los 10
 * dias aca seria inventar una fecha para negarle el derecho a alguien.
 * La ruta registra el pedido con su hora y el club resuelve: es lo mismo
 * que con el comprobante de una transferencia, que tambien lo mira una
 * persona.
 *
 * Tampoco pide sesion, por lo mismo que la pantalla: el tramite tiene que
 * poder hacerse. Lo que lo sostiene es que hay que saber el numero de
 * pedido **y** el correo con el que se compro.
 */

const malo = (mensaje: string, estado = 400) =>
  NextResponse.json({ error: mensaje }, { status: estado });

/** Los estados en los que arrepentirse tiene sentido. */
const RECIBIBLES = ["PAGADO", "EN_PREPARACION", "ENVIADO", "ENTREGADO"] as const;

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const pedidoId = Number(cuerpo?.pedidoId);
  const email = String(cuerpo?.email ?? "")
    .trim()
    .toLowerCase();
  const motivo = String(cuerpo?.motivo ?? "").trim().slice(0, 500);

  if (!Number.isInteger(pedidoId) || pedidoId <= 0) return malo("Falta el número de pedido.");
  if (!email.includes("@")) return malo("Falta el correo con el que compraste.");

  const pedido = await prisma.pedidoTienda.findUnique({
    where: { id: pedidoId },
    select: {
      id: true,
      titular: true,
      compradorEmail: true,
      estado: true,
      totalArs: true,
      vendedor: { select: { nombre: true, contactoEmail: true, contactoTelefono: true } },
      arrepentimientos: { select: { id: true, atendidoAt: true } },
    },
  });

  /*
   * El mismo mensaje para "no existe" y "el correo no es el de la
   * compra": con dos mensajes distintos, probar numeros de pedido seria
   * una forma de averiguar con que correo compro otra persona.
   */
  if (!pedido || pedido.compradorEmail.trim().toLowerCase() !== email) {
    return malo("No encontramos un pedido con ese número y ese correo.", 404);
  }

  if (!RECIBIBLES.includes(pedido.estado as (typeof RECIBIBLES)[number])) {
    return malo(
      "Ese pedido todavía no está pagado o ya se canceló, así que no hay nada que devolver. Si creés que es un error, escribile al club.",
      409
    );
  }

  const pendiente = pedido.arrepentimientos.find((a) => !a.atendidoAt);
  if (pendiente) {
    return NextResponse.json({
      aviso: `Ya habías pedido el arrepentimiento de este pedido y ${pedido.vendedor.nombre} todavía lo está resolviendo. No hace falta pedirlo otra vez.`,
    });
  }

  await prisma.arrepentimiento.create({
    data: { pedidoId: pedido.id, pedidoPorEmail: email, motivo: motivo || null },
  });

  await registrar({
    // Lo pide el comprador, que no es alguien del panel: el registro lo
    // deja asentado igual, porque despues hay que poder probar que
    // entro en fecha.
    actor: { usuarioId: null, nombre: "el comprador" },
    accion: ACCION.arrepentimientoPedido,
    objeto: "pedido",
    objetoId: pedido.id,
    detalle: { titular: pedido.titular, totalArs: pedido.totalArs },
  });

  await avisarPorTitular("tienda.pedidos", pedido.titular, {
    titulo: "Un comprador se arrepintió",
    cuerpo: `Pedido #${pedido.id}. Hay 10 días corridos para devolverle la plata.`,
    url: "/admin/tienda/pedidos",
    etiqueta: `arrepentimiento-${pedido.id}`,
  });

  const comoLlegar = [pedido.vendedor.contactoTelefono, pedido.vendedor.contactoEmail]
    .filter(Boolean)
    .join(" o ");

  return NextResponse.json({
    aviso: `Avisamos a ${pedido.vendedor.nombre}, que se va a contactar con vos para coordinar la devolución.${
      comoLlegar ? ` Si preferís escribirle vos: ${comoLlegar}.` : ""
    }`,
  });
}

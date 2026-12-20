import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { confirmarOrden } from "@/lib/confirmar-orden";
import { comoTitular, titularDeCampania } from "@/lib/titular";
import { ACCION, registrar } from "@/lib/auditoria";
import { cuentaDeCobro, traerPago } from "@/lib/mercadopago";
import { avisarPorCampania, avisarPorPermiso, avisarPorTitular } from "@/lib/push";
import { confirmarPedido } from "@/lib/confirmar-pedido";
import { confirmarInscripcion } from "@/lib/inscripciones";
import { pesos } from "@/lib/pesos";

/**
 * El aviso de Mercado Pago cuando pasa algo con un pago.
 *
 * Dos reglas que ordenan todo lo de abajo:
 *
 * **Uno: el cuerpo del aviso no es prueba de nada.** Trae un id y nada
 * mas que valga. El estado, el monto y de quien es el pago se le preguntan
 * a MP con ese id (ver traerPago). Confiar en el cuerpo seria dejar que
 * cualquiera que conozca la URL acredite la orden que quiera.
 *
 * **Dos: el mismo aviso llega varias veces.** MP reintenta si no
 * contestamos rapido, y ademas manda un aviso por cada cambio de estado.
 * La idempotencia no se apoya en que el codigo se acuerde de chequear: la
 * columna Order.mpPagoId es unica, asi que la base misma impide acreditar
 * dos veces el mismo pago.
 *
 * Se contesta 200 incluso cuando el pago no sirve (rechazado, de otra
 * cuenta, de una orden que no existe). Un 500 hace que MP reintente el
 * mismo aviso durante horas, y no hay reintento que arregle un pago
 * rechazado.
 */

/*
 * La firma, como la documenta MP: el manifiesto es
 * "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" —con los punto y coma
 * del final— y la firma es su HMAC-SHA256 en hexadecimal con el secreto
 * del panel de notificaciones.
 *
 * El `ts` se usa tal cual viene y no se convierte a numero: la
 * documentacion lo llama milisegundos pero los ejemplos parecen segundos,
 * y lo unico que importa es firmar la misma cadena que firmo MP.
 */
function firmaValida(request: Request, dataId: string): boolean {
  const secreto = process.env.MP_WEBHOOK_SECRET;
  // Sin secreto configurado no se puede validar. No se rechaza por eso:
  // la confirmacion igual depende de preguntarle a MP por el pago, que es
  // la defensa que de verdad sostiene todo. Queda el aviso en el log.
  if (!secreto) {
    console.warn("[mercadopago] sin MP_WEBHOOK_SECRET: el aviso no se puede validar");
    return true;
  }

  const cabecera = request.headers.get("x-signature");
  const pedidoId = request.headers.get("x-request-id");
  if (!cabecera || !pedidoId) return false;

  let ts = "";
  let v1 = "";
  for (const parte of cabecera.split(",")) {
    const [clave, valor] = parte.split("=").map((x) => x?.trim());
    if (clave === "ts") ts = valor ?? "";
    if (clave === "v1") v1 = valor ?? "";
  }
  if (!ts || !v1) return false;

  const esperada = createHmac("sha256", secreto)
    .update(`id:${dataId};request-id:${pedidoId};ts:${ts};`)
    .digest("hex");

  const a = Buffer.from(esperada, "hex");
  const b = Buffer.from(v1, "hex");
  // timingSafeEqual tira si los largos no coinciden, de ahi el chequeo.
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const cuerpo = await request.json().catch(() => null);

  // El id del pago viene en la query ("data.id") o en el cuerpo, segun el
  // tipo de aviso. La firma se arma con el de la query, que es el que MP
  // usa para firmar.
  const dataId = url.searchParams.get("data.id") ?? "";
  const pagoId = dataId || String(cuerpo?.data?.id ?? "");

  const tipo = url.searchParams.get("type") ?? cuerpo?.type ?? "";
  if (tipo && tipo !== "payment") {
    // Avisos de suscripciones y otras cosas que esta integracion no usa.
    return NextResponse.json({ ok: true, ignorado: tipo });
  }
  if (!pagoId) return NextResponse.json({ ok: true, ignorado: "sin id" });

  if (!firmaValida(request, dataId)) {
    console.warn("[mercadopago] aviso con firma invalida", pagoId);
    return NextResponse.json({ error: "Firma inválida." }, { status: 401 });
  }

  /*
   * De quien es este pago. No lo dice el aviso, asi que se prueba con la
   * cuenta de cada titular conectado: el que reconoce el pago es el que
   * cobro. Son una o dos cuentas, no cien.
   */
  const conectadas = await prisma.cuentaMercadoPago.findMany({ select: { titular: true } });

  for (const fila of conectadas) {
    // Viene de la base: puede ser cualquier cosa si alguien la edito a mano.
    const titular = comoTitular(fila.titular);
    if (!titular) continue;

    const cuenta = await cuentaDeCobro(titular);
    if (!cuenta) continue;

    const pago = await traerPago(cuenta.accessToken, pagoId);
    if (!pago) continue;

    // Que el pago haya caido en la cuenta de esta campaña y no en otra.
    if (pago.cobradoPor && pago.cobradoPor !== cuenta.mpUserId) continue;

    if (pago.estado !== "approved") {
      console.log(`[mercadopago] pago ${pagoId} en estado ${pago.estado}: no se acredita`);
      return NextResponse.json({ ok: true, estado: pago.estado });
    }

    /*
     * Un pago de la tienda, no de una rifa. Lo distingue el
     * `external_reference`, que `traerPago` ya separo: "pedido:<id>" es un
     * pedido de la tienda y un numero suelto es una orden de la rifa (asi
     * quedo por compatibilidad: las ordenes que estan cobrando hoy se
     * crearon con el numero solo).
     */
    if (pago.pedidoId) {
      return await acreditarPedido({ pagoId, pago, titular });
    }

    // Una entrada a un evento: "inscripcion:<id>".
    if (pago.inscripcionId) {
      return await acreditarInscripcion({ pagoId, pago, titular });
    }

    if (!pago.ordenId) {
      console.warn(`[mercadopago] pago ${pagoId} aprobado sin orden asociada`);
      return NextResponse.json({ ok: true, aviso: "sin external_reference" });
    }

    const orden = await prisma.order.findUnique({
      where: { id: pago.ordenId },
      select: { id: true, campania: true, totalAmount: true, mpPagoId: true },
    });
    if (!orden) {
      console.warn(`[mercadopago] pago ${pagoId} apunta a la orden ${pago.ordenId}, que no existe`);
      return NextResponse.json({ ok: true, aviso: "orden inexistente" });
    }
    /*
     * Que la orden sea de quien cobro. Una rifa cobra con la cuenta de su
     * campaña: si el pago entro por otra cuenta, no se acredita.
     */
    if (titular !== titularDeCampania(orden.campania)) {
      console.warn(
        `[mercadopago] pago ${pagoId} de ${titular} apunta a una orden de ${orden.campania}`
      );
      return NextResponse.json({ ok: true, aviso: "la orden es de otro titular" });
    }
    if (orden.mpPagoId === pagoId) {
      // Ya estaba acreditado: es el mismo aviso otra vez.
      return NextResponse.json({ ok: true, repetido: true });
    }

    /*
     * Que el monto alcance. Se compara contra el total de la orden y no
     * contra el monto con recargo: si el recargo cambio entre que se creo
     * el cobro y que se pago, lo que no puede pasar es acreditar una
     * orden por menos de lo que vale.
     */
    if (pago.monto + 0.01 < orden.totalAmount) {
      console.warn(
        `[mercadopago] pago ${pagoId} por ${pago.monto} para una orden de ${orden.totalAmount}`
      );
      await registrar({
        actor: { usuarioId: null, nombre: "Mercado Pago" },
        accion: ACCION.pagoAcreditado,
        objeto: "orden",
        objetoId: orden.id,
        detalle: {
          rechazado: "el monto no alcanza",
          pagoId,
          pagado: pago.monto,
          esperado: orden.totalAmount,
        },
      });
      return NextResponse.json({ ok: true, aviso: "monto insuficiente" });
    }

    const resultado = await confirmarOrden({
      ordenId: orden.id,
      // Queda a nombre de MP y no de una persona: nadie apreto nada.
      actor: { usuarioId: null, nombre: "Mercado Pago" },
      detalle: { mpPagoId: pagoId, mpMonto: pago.monto, via: "mercadopago" },
      mp: { pagoId, estado: pago.estado },
    });

    if (!resultado.ok) {
      console.log(`[mercadopago] la orden ${orden.id} ya no estaba pendiente`, resultado);
      return NextResponse.json({ ok: true, aviso: resultado.motivo });
    }

    /*
     * Se avisa aunque nadie tenga que hacer nada: es la unica forma de
     * ver que la rifa esta vendiendo. El aviso va despues de confirmar y
     * con techo de tiempo, porque MP reintenta el aviso si tardamos en
     * contestarle y un reintento no puede depender de que el servicio de
     * push este rapido.
     */
    await avisarPorCampania("ventas.confirmar", orden.campania, {
      titulo: "Entró un pago",
      cuerpo: `Mercado Pago acreditó ${pesos(orden.totalAmount)} de la orden ${orden.id}. Los números ya salieron.`,
      url: "/admin",
      etiqueta: `orden-${orden.id}`,
    });
    return NextResponse.json({ ok: true, acreditada: orden.id });
  }

  console.warn(`[mercadopago] ninguna cuenta conectada reconoce el pago ${pagoId}`);
  return NextResponse.json({ ok: true, aviso: "pago desconocido" });
}

/**
 * Acreditar un pedido de la tienda.
 *
 * Los mismos tres controles que una orden de la rifa, en el mismo orden:
 * que el pedido exista, que sea de quien cobro —si no, la cuenta de un
 * club acreditaria los pedidos de otro— y que el monto alcance.
 */
async function acreditarPedido({
  pagoId,
  pago,
  titular,
}: {
  pagoId: string;
  pago: { pedidoId: number | null; monto: number; estado: string };
  titular: string;
}) {
  const pedido = await prisma.pedidoTienda.findUnique({
    where: { id: pago.pedidoId! },
    select: { id: true, titular: true, totalArs: true, mpPagoId: true },
  });
  if (!pedido) {
    console.warn(`[mercadopago] pago ${pagoId} apunta al pedido ${pago.pedidoId}, que no existe`);
    return NextResponse.json({ ok: true, aviso: "pedido inexistente" });
  }
  if (pedido.titular !== titular) {
    console.warn(`[mercadopago] pago ${pagoId} de ${titular} apunta a un pedido de ${pedido.titular}`);
    return NextResponse.json({ ok: true, aviso: "el pedido es de otro titular" });
  }
  if (pedido.mpPagoId === pagoId) {
    return NextResponse.json({ ok: true, repetido: true });
  }

  if (pago.monto + 0.01 < pedido.totalArs) {
    console.warn(
      `[mercadopago] pago ${pagoId} por ${pago.monto} para un pedido de ${pedido.totalArs}`
    );
    await registrar({
      actor: { usuarioId: null, nombre: "Mercado Pago" },
      accion: ACCION.pagoAcreditado,
      objeto: "pedido",
      objetoId: pedido.id,
      detalle: {
        rechazado: "el monto no alcanza",
        pagoId,
        pagado: pago.monto,
        esperado: pedido.totalArs,
      },
    });
    return NextResponse.json({ ok: true, aviso: "monto insuficiente" });
  }

  const resultado = await confirmarPedido({
    pedidoId: pedido.id,
    actor: { usuarioId: null, nombre: "Mercado Pago" },
    detalle: { mpPagoId: pagoId, mpMonto: pago.monto, via: "mercadopago" },
    mp: { pagoId, estado: pago.estado },
  });
  if (!resultado.ok) {
    console.log(`[mercadopago] el pedido ${pedido.id} ya no estaba pendiente`, resultado);
    return NextResponse.json({ ok: true, aviso: resultado.motivo });
  }

  await avisarPorTitular("tienda.pedidos", pedido.titular, {
    titulo: "Entró un pedido pago",
    cuerpo: `Mercado Pago acreditó ${pesos(pedido.totalArs)} del pedido ${pedido.id}. Hay que prepararlo.`,
    url: "/admin/tienda/pedidos",
    etiqueta: `pedido-${pedido.id}`,
  });
  return NextResponse.json({ ok: true, pedidoAcreditado: pedido.id });
}

/**
 * Acreditar una entrada a un evento.
 *
 * Los mismos tres controles que un pedido —que exista, que sea de quien
 * cobro, que el monto alcance— con una diferencia: quien cobra no esta
 * en la inscripcion sino en el evento (`titularCobro`), porque la plata
 * de las entradas es del que organiza y no del que se anota.
 */
async function acreditarInscripcion({
  pagoId,
  pago,
  titular,
}: {
  pagoId: string;
  pago: { inscripcionId: number | null; monto: number; estado: string };
  titular: string;
}) {
  const inscripcion = await prisma.inscripcionEvento.findUnique({
    where: { id: pago.inscripcionId! },
    select: {
      id: true,
      totalArs: true,
      mpPagoId: true,
      cantidad: true,
      evento: { select: { slug: true, titulo: true, titularCobro: true } },
    },
  });
  if (!inscripcion) {
    console.warn(
      `[mercadopago] pago ${pagoId} apunta a la inscripcion ${pago.inscripcionId}, que no existe`
    );
    return NextResponse.json({ ok: true, aviso: "inscripcion inexistente" });
  }
  if (inscripcion.evento.titularCobro !== titular) {
    console.warn(
      `[mercadopago] pago ${pagoId} de ${titular} apunta a un evento de ${inscripcion.evento.titularCobro}`
    );
    return NextResponse.json({ ok: true, aviso: "el evento es de otro titular" });
  }
  if (inscripcion.mpPagoId === pagoId) {
    return NextResponse.json({ ok: true, repetido: true });
  }

  if (pago.monto + 0.01 < inscripcion.totalArs) {
    console.warn(
      `[mercadopago] pago ${pagoId} por ${pago.monto} para una inscripcion de ${inscripcion.totalArs}`
    );
    await registrar({
      actor: { usuarioId: null, nombre: "Mercado Pago" },
      accion: ACCION.pagoAcreditado,
      objeto: "inscripcion",
      objetoId: inscripcion.id,
      detalle: {
        rechazado: "el monto no alcanza",
        pagoId,
        pagado: pago.monto,
        esperado: inscripcion.totalArs,
      },
    });
    return NextResponse.json({ ok: true, aviso: "monto insuficiente" });
  }

  const resultado = await confirmarInscripcion({
    inscripcionId: inscripcion.id,
    actor: { usuarioId: null, nombre: "Mercado Pago" },
    detalle: { mpPagoId: pagoId, mpMonto: pago.monto, via: "mercadopago" },
    mp: { pagoId, estado: pago.estado },
  });
  if (!resultado.ok) {
    console.log(`[mercadopago] la inscripcion ${inscripcion.id} ya no estaba pendiente`, resultado);
    return NextResponse.json({ ok: true, aviso: resultado.motivo });
  }

  /*
   * Se avisa aunque nadie tenga que hacer nada: es la unica forma de ver
   * que las entradas se estan vendiendo. El permiso es el mismo que abre
   * la lista de anotados, asi que recibe quien la atiende.
   */
  await avisarPorPermiso("calendario.inscripciones", {
    titulo: "Se anotó alguien y ya pagó",
    cuerpo: `${inscripcion.cantidad === 1 ? "Un lugar" : `${inscripcion.cantidad} lugares`} en ${inscripcion.evento.titulo}, por ${pesos(inscripcion.totalArs)}.`,
    url: `/admin/calendario/${inscripcion.evento.slug}/inscripciones`,
    etiqueta: `inscripcion-${inscripcion.id}`,
  });
  return NextResponse.json({ ok: true, inscripcionAcreditada: inscripcion.id });
}

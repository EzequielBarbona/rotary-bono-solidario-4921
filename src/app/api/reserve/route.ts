import { NextResponse } from "next/server";
import { z } from "zod";
import { raffleConfig } from "@/lib/config";
import { ReservationConflictError, reserveTickets } from "@/lib/tickets";
import { prisma } from "@/lib/prisma";
import { avisarPorCampania } from "@/lib/push";
import { pesos } from "@/lib/pesos";
import { cuentaDeCobro, crearPreferencia } from "@/lib/mercadopago";
import { titularDeCampania } from "@/lib/titular";
import { conRecargo } from "@/lib/recargo";
import { estadoDeVenta } from "@/lib/cierre";
import {
  numeroValido,
  ultimoNumero,
  DOCUMENTOS,
  type Campania,
} from "@/lib/campanias";
import { campaniaDe } from "@/lib/campanias-base";

/*
 * El documento que se pide cambia por campaña —el PolioPlus pidio
 * CUIT/CUIL, la camiseta pide DNI—, asi que el esquema se arma con la
 * campaña ya resuelta. Se guarda siempre en la misma columna: es "el
 * documento de quien transfirio", cualquiera sea.
 */
const fieldsSchemaDe = (campania: Campania) => {
  const doc = DOCUMENTOS[campania.documento];
  return z.object({
    buyerName: z.string().trim().min(2, "Falta el nombre."),
    buyerEmail: z.string().trim().email("Email inválido."),
    buyerPhone: z.string().trim().min(6, "Falta el teléfono."),
    buyerCuit: z
      .string()
      .trim()
      // Se guarda solo en cifras: asi el buscador del panel encuentra
      // igual al que lo escribio con puntos y al que lo escribio sin.
      .transform((v) => v.replace(/\D/g, ""))
      .refine((v) => v.length >= doc.minimo && v.length <= doc.maximo, doc.error),
    buyerClub: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : undefined)),
  });
};

/*
 * El rango lo pone la campaña: el PolioPlus numera del 1 al 1000 y la
 * camiseta del 0 al 999, asi que el esquema se arma con la campaña ya
 * resuelta y no una sola vez al cargar el modulo.
 */
const numbersSchemaDe = (campania: Campania) =>
  z
    .array(
      z
        .number()
        .refine(
          (n) => numeroValido(campania, n),
          `Los números de esta campaña van del ${campania.primerNumero} al ${ultimoNumero(campania)}.`
        )
    )
    .min(1, "Elegí al menos un número.")
    .max(
      raffleConfig.maxTicketsPerOrder,
      `Como máximo se pueden reservar ${raffleConfig.maxTicketsPerOrder} números por compra.`
    );

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  /*
   * De que campaña es la compra. Lo decide el servidor a partir del slug,
   * no el formulario: el precio, el rango de numeros y la hora de cierre
   * salen de aca, asi que un slug que no existe no puede seguir.
   */
  const campania = await campaniaDe(String(form.get("campania") ?? ""));
  if (!campania) {
    return NextResponse.json({ error: "Campaña inválida." }, { status: 400 });
  }

  /*
   * El cierre de verdad es este, no el boton: la pantalla puede estar
   * abierta desde antes de la hora, y sin este control una pestaña vieja
   * seguiria reservando numeros el domingo.
   *
   * Durante la media hora de gracia sigue aceptando, para no dejar
   * colgado al que ya transfirio.
   */
  if (estadoDeVenta(campania) === "cerrada") {
    return NextResponse.json(
      {
        error:
          "La venta cerró. Si ya hiciste la transferencia, escribinos y lo resolvemos.",
      },
      { status: 409 }
    );
  }

  let numbers: number[];
  try {
    numbers = numbersSchemaDe(campania).parse(JSON.parse(String(form.get("numbers"))));
  } catch {
    return NextResponse.json({ error: "Números inválidos." }, { status: 400 });
  }

  const parsedFields = fieldsSchemaDe(campania).safeParse({
    buyerName: form.get("buyerName"),
    buyerEmail: form.get("buyerEmail"),
    buyerPhone: form.get("buyerPhone"),
    buyerCuit: form.get("buyerCuit"),
    buyerClub: form.get("buyerClub") ?? undefined,
  });
  if (!parsedFields.success) {
    return NextResponse.json(
      { error: parsedFields.error.issues.map((i) => i.message).join(" ") },
      { status: 400 }
    );
  }

  /*
   * Como va a pagar. Lo pide el formulario y cambia dos cosas: si hace
   * falta el comprobante, y quien confirma la orden despues.
   */
  const porMercadoPago = String(form.get("medioPago") ?? "") === "mercadopago";

  let receiptImage: Uint8Array<ArrayBuffer> | undefined;
  let receiptMimeType: string | undefined;
  let cuenta: Awaited<ReturnType<typeof cuentaDeCobro>> = null;

  if (porMercadoPago) {
    /*
     * Que la rifa tenga cuenta conectada se chequea **antes** de reservar
     * nada. Al reves, el comprador se quedaria con numeros tomados y una
     * pantalla que no lo lleva a ningun lado.
     */
    cuenta = await cuentaDeCobro(titularDeCampania(campania.slug)).catch((err) => {
      console.error("[reserve] no se pudo leer la cuenta de MP", err);
      return null;
    });
    if (!cuenta) {
      return NextResponse.json(
        {
          error:
            "Esta rifa no está aceptando Mercado Pago en este momento. Podés pagar por transferencia.",
        },
        { status: 409 }
      );
    }
  } else {
    const receipt = form.get("receipt");
    if (!(receipt instanceof File) || receipt.size === 0) {
      return NextResponse.json(
        { error: "Subí una captura del comprobante de transferencia." },
        { status: 400 }
      );
    }
    if (!receipt.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "El comprobante tiene que ser una imagen." },
        { status: 400 }
      );
    }
    if (receipt.size > raffleConfig.maxReceiptSizeBytes) {
      return NextResponse.json(
        { error: "La imagen del comprobante es demasiado pesada." },
        { status: 400 }
      );
    }
    receiptImage = new Uint8Array(await receipt.arrayBuffer());
    receiptMimeType = receipt.type;
  }

  try {
    const order = await reserveTickets({
      campania,
      numbers,
      ...parsedFields.data,
      // En la venta directa no hay club al que acreditarle el bono: si
      // llegara igual, se descarta aca y no se guarda.
      buyerClub: campania.pideClub ? parsedFields.data.buyerClub : undefined,
      receiptImage,
      receiptMimeType,
      medioPago: porMercadoPago ? "MERCADO_PAGO" : "TRANSFERENCIA",
    });

    if (!porMercadoPago || !cuenta) {
      /*
       * El aviso al que confirma. Va aca y no al confirmar: una reserva
       * por transferencia se queda quieta hasta que **una persona** mira
       * el comprobante, y mientras nadie lo mira el comprador tiene la
       * plata puesta. Es el unico caso del sitio donde la demora la
       * provoca que no nos enteramos.
       */
      await avisarPorCampania("ventas.confirmar", campania.slug, {
        titulo: "Comprobante para revisar",
        cuerpo: `${order.buyerName} subió el comprobante de ${order.ticketCount} ${
          order.ticketCount === 1 ? "número" : "números"
        } de ${campania.nombreCorto} (${pesos(order.totalAmount)}).`,
        url: "/admin",
        etiqueta: `orden-${order.id}`,
      });
      return NextResponse.json({ orderId: order.id, expiresAt: order.expiresAt });
    }

    /*
     * El cobro en MP. El recargo se le suma aca y no al total de la
     * orden: la orden vale lo que vale el bono, y el recargo es lo que
     * cuesta pagarlo por este medio. Asi el webhook puede seguir
     * controlando que lo pagado alcance para cubrir la orden, sin
     * depender de cuanto valia el recargo cuando se creo el cobro.
     */
    try {
      const preferencia = await crearPreferencia({
        cuenta,
        ordenId: order.id,
        titulo: `${campania.nombreCorto} — ${order.ticketCount} ${
          order.ticketCount === 1 ? "número" : "números"
        }`,
        monto: conRecargo(order.totalAmount, cuenta.recargoPorciento),
        nombre: order.buyerName,
        email: order.buyerEmail,
        vence: order.expiresAt,
      });
      await prisma.order.update({
        where: { id: order.id },
        data: { mpPreferenciaId: preferencia.id },
      });
      return NextResponse.json({
        orderId: order.id,
        expiresAt: order.expiresAt,
        irA: preferencia.irA,
      });
    } catch (err) {
      /*
       * Si MP no acepta el cobro, los numeros quedarian reservados por
       * una compra que no se puede pagar. Se liberan ya: esperar los
       * treinta minutos del vencimiento seria dejar al comprador sin
       * poder reintentar con los mismos numeros.
       */
      console.error("[reserve] MP no acepto el cobro, se libera la reserva", err);
      await prisma.$transaction(async (tx) => {
        await tx.order.update({ where: { id: order.id }, data: { status: "EXPIRADO" } });
        await tx.ticket.updateMany({
          where: { orderId: order.id },
          data: { status: "DISPONIBLE", orderId: null, reservedAt: null },
        });
      });
      return NextResponse.json(
        {
          error:
            "Mercado Pago no pudo iniciar el pago. Probá de nuevo o pagá por transferencia.",
        },
        { status: 502 }
      );
    }
  } catch (error) {
    if (error instanceof ReservationConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error(error);
    return NextResponse.json({ error: "No se pudo procesar la reserva." }, { status: 500 });
  }
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatArs } from "@/lib/format";
import { rutaDeClub } from "@/lib/clubs";
import { ShareWhatsAppButton } from "@/components/ShareWhatsAppButton";

type OrderStatus = "PENDIENTE" | "PAGADO" | "EXPIRADO" | "CANCELADO";
type Order = {
  id: number;
  buyerClub: string | null;
  ticketCount: number;
  totalAmount: number;
  status: OrderStatus;
  medioPago: "TRANSFERENCIA" | "MERCADO_PAGO";
  tickets: { number: number }[];
};

/** El estado como se dice, no como se guarda. */
const ESTADO: Record<OrderStatus, string> = {
  PENDIENTE: "Esperando la confirmación del pago",
  PAGADO: "Pago confirmado",
  EXPIRADO: "Vencida",
  CANCELADO: "Cancelada",
};

export function DetalleOrden({
  id,
  digitos,
  rutaDifusion,
  textoDifusion,
  mensajeParaCompartir,
  rutaCampania,
  nombreCampania,
}: {
  id: string;
  /** Con cuantos ceros se escribe un numero de esta campaña: "0001" o "000". */
  digitos: number;
  /** El link que se comparte cuando el comprador no llego por un club. */
  rutaDifusion: string;
  /** Por que vale la pena compartirlo, en una linea, en los terminos de su campaña. */
  textoDifusion: string;
  /**
   * El texto del boton de WhatsApp, armado en el servidor: sale del precio
   * y la fecha del sorteo, que son variables de entorno que el navegador
   * no ve.
   */
  mensajeParaCompartir: string;
  /** La home de la campaña de esta orden, para el pie de la pantalla. */
  rutaCampania: string;
  /** Como se la nombra en ese link: "la Camiseta Solidaria". */
  nombreCampania: string;
}) {
  const [order, setOrder] = useState<Order | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [sinConexion, setSinConexion] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch(`/api/orders/${id}`, { cache: "no-store" });
        if (cancelled) return;
        // Solo el 404 quiere decir que no existe. Un tropiezo del servidor
        // le decia "no encontramos esa orden" a alguien que ya transfirio.
        if (res.status === 404) {
          setNotFound(true);
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        if (cancelled) return;
        setOrder(data.order);
        setSinConexion(false);
      } catch {
        if (!cancelled) setSinConexion(true);
      }
    }

    load();
    // Un minuto, y no para siempre: confirmar un pago lleva horas, no
    // segundos, y el comprador recibe ademas un WhatsApp. Cada sondeo es
    // una consulta a la base por cada pantalla abierta.
    const interval = setInterval(load, 60_000);
    const corte = setTimeout(() => clearInterval(interval), 30 * 60_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
      clearTimeout(corte);
    };
  }, [id]);

  if (notFound) {
    return (
      <main className="flex-1 max-w-lg w-full mx-auto px-4 py-12">
        <p className="text-base text-rotary-ink">No encontramos esa orden.</p>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="flex-1 max-w-lg w-full mx-auto px-4 py-12">
        <p role="status" className="text-base text-rotary-ink/75">
          {sinConexion
            ? "No pudimos traer tu orden. Está guardada: fijate si tenés señal y volvé a cargar la página."
            : "Cargando..."}
        </p>
      </main>
    );
  }

  const numbersText = order.tickets
    .map((t) => t.number.toString().padStart(digitos, "0"))
    .join(", ");

  const rutaClub = rutaDeClub(order.buyerClub);

  return (
    <main className="flex-1 max-w-lg w-full mx-auto px-4 py-12 flex flex-col gap-6">
      <h1 className="text-2xl font-extrabold text-rotary-ink">Orden #{order.id}</h1>

      <div className="border border-rotary-ink/10 bg-rotary-azure/5 rounded-lg p-4 flex flex-col gap-2 text-rotary-ink">
        <p>
          <span className="font-semibold">Números:</span> {numbersText}
        </p>
        <p>
          <span className="font-semibold">Total:</span> {formatArs(order.totalAmount)}
        </p>
        <p>
          <span className="font-semibold">Estado:</span> {ESTADO[order.status]}
        </p>
      </div>

      {order.status === "PENDIENTE" && (
        <div className="border border-rotary-gold/40 bg-rotary-gold/10 rounded-lg p-4 flex flex-col gap-2">
          <p className="text-base font-bold text-rotary-ink">
            Estamos verificando tu pago
          </p>
          <p className="text-sm text-rotary-ink/80">
            {order.medioPago === "MERCADO_PAGO"
              ? "Si ya pagaste, Mercado Pago nos avisa solo y esta pantalla cambia en unos minutos."
              : "Recibimos tu comprobante. Cuando confirmemos que llegó la transferencia te vamos a enviar un mensaje por WhatsApp y tu reserva queda confirmada."}
          </p>
          <p className="text-sm text-rotary-ink/80">
            {order.medioPago === "MERCADO_PAGO"
              ? "Si no llegaste a pagar, los números se liberan a la media hora y podés volver a elegirlos."
              : "Tus números quedan reservados a tu nombre hasta que confirmemos el pago. No se liberan solos."}
          </p>
        </div>
      )}

      {order.status === "PAGADO" && (
        <div className="border border-rotary-teal/30 bg-rotary-teal/10 rounded-lg p-4">
          <p className="text-base font-bold text-rotary-teal-dark">
            ¡Pago confirmado! Tus números ya quedaron asegurados para el
            sorteo.
          </p>
        </div>
      )}

      {order.status === "EXPIRADO" && (
        <div className="border border-red-300 bg-red-50 rounded-lg p-4">
          <p className="text-base font-bold text-red-800">
            La reserva expiró sin confirmarse el pago. Volvé a elegir tus números.
          </p>
        </div>
      )}

      {order.status === "CANCELADO" && (
        <div className="border border-red-300 bg-red-50 rounded-lg p-4">
          <p className="text-base font-bold text-red-800">
            Esta compra se canceló y los números volvieron a estar a la venta. Si no
            sabés por qué, escribinos.
          </p>
        </div>
      )}

      {/* Acá el link deja de ser el limpio: el que comparte un comprador
          lleva el código de su club, así que todo lo que se venda por esa
          cadena le suma a ese club. Si no eligió ninguno del padrón,
          comparte el link de difusión del distrito. */}
      {(order.status === "PENDIENTE" || order.status === "PAGADO") && (
        <div className="border-t border-rotary-ink/10 pt-6 flex flex-col items-center gap-3 text-center">
          <p className="text-lg font-bold text-rotary-ink">
            Ya sos parte. ¿Nos ayudás a que llegue más lejos?
          </p>

          {rutaClub ? (
            <div className="w-full max-w-md bg-rotary-azure/5 border border-rotary-azure/20 rounded-xl p-4 flex flex-col gap-2 text-left">
              <p className="text-base text-rotary-ink">
                El botón de abajo comparte{" "}
                <span className="font-bold">el link de tu club</span>.
              </p>
              <p className="text-sm text-rotary-ink/75">
                Quien compre un bono entrando por ese link le suma a{" "}
                <span className="font-semibold">{order.buyerClub}</span> en la
                copa entre clubes del distrito, aunque no sea rotario y aunque
                no conozca a nadie de Rotary.
              </p>
              <p className="text-sm text-rotary-ink/75">
                Por eso conviene que lo mandes vos y no el link común: si lo
                compartís en tu familia, tu trabajo o tus grupos, cada bono que
                salga de ahí queda contado para tu club.
              </p>
            </div>
          ) : (
            <p className="text-base text-rotary-ink/75 max-w-md">{textoDifusion}</p>
          )}

          <ShareWhatsAppButton
            ruta={rutaClub ?? rutaDifusion}
            mensaje={mensajeParaCompartir}
          />
        </div>
      )}

      {/*
        * Las dos salidas del comprobante, que hasta acá no tenía ninguna.
        * El que cierra la pestaña se quedaba sin forma de volver a sus
        * números: ahora /mi-cuenta los lista, así que de acá tiene que
        * salir un camino hasta ahí.
        *
        * Se dibujan siempre, también cuando la orden venció o se canceló:
        * es justo cuando la persona necesita volver a comprar.
        */}
      <div className="border-t border-rotary-ink/10 pt-6 flex flex-col sm:flex-row items-center justify-center gap-x-5 gap-y-2 text-sm">
        <Link href="/mi-cuenta" className="font-bold text-rotary-azure hover:underline">
          Ver todas mis compras
        </Link>
        <span aria-hidden className="hidden sm:inline text-rotary-ink/20">
          ·
        </span>
        <Link href={rutaCampania} className="text-rotary-azure hover:underline">
          Volver a {nombreCampania}
        </Link>
      </div>
    </main>
  );
}

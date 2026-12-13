"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/*
 * Mientras Mercado Pago no avise, esta pantalla no tiene de donde
 * enterarse: el que acredita el pago es el webhook, en otro pedido y en
 * otra instancia. Asi que refresca sola.
 *
 * Cada minuto y por media hora, igual que la pantalla de la orden de la
 * rifa: el pago de MP se acredita en segundos, y un pedido que a la
 * media hora sigue sin acreditarse ya vencio. Sondear para siempre es una
 * consulta a la base por minuto por cada pestaña que alguien dejo
 * abierta.
 */
export function EsperandoPago() {
  const router = useRouter();

  useEffect(() => {
    const cada = setInterval(() => router.refresh(), 60_000);
    const corte = setTimeout(() => clearInterval(cada), 30 * 60_000);
    return () => {
      clearInterval(cada);
      clearTimeout(corte);
    };
  }, [router]);

  return null;
}

"use client";

import Link from "next/link";
import { useCarrito } from "@/components/tienda/useCarrito";

/*
 * El carrito, visible desde el catalogo y desde la ficha de un producto.
 *
 * Con el contador adentro: un carrito que no dice cuanto lleva obliga a
 * entrar para saberlo, y el que agrega algo desde la ficha no tiene
 * ninguna señal de que quedo guardado. Hasta que `listo` sea true no
 * dibuja el numero, porque el servidor no puede leer el localStorage y
 * dibujarlo distinto en el primer render hace que React descarte la
 * pagina (lo de siempre).
 */
export function EnlaceAlCarrito({ claro = false }: { claro?: boolean }) {
  const { unidades, listo } = useCarrito();

  return (
    <Link
      href="/carrito"
      className={`inline-flex items-center gap-2 rounded-full border-2 px-4 py-2 text-sm font-bold ${
        claro
          ? "border-white/40 text-white hover:bg-white/10"
          : "border-rotary-azure text-rotary-azure hover:bg-rotary-azure/5"
      }`}
    >
      Mi carrito
      {listo && unidades > 0 && (
        <span
          className={`min-w-6 rounded-full px-1.5 text-center ${
            claro ? "bg-white text-rotary-azure" : "bg-rotary-azure text-white"
          }`}
        >
          {unidades}
        </span>
      )}
    </Link>
  );
}

"use client";

import { useState } from "react";

/*
 * Un numero con − y + a los costados.
 *
 * Lo que se escribe se guarda aparte del valor mientras se escribe. Antes
 * cada tecla se corregia en el acto: con un "1" puesto, borrarlo lo
 * volvia a poner, y el que queria doce terminaba con "112" recortado al
 * maximo. En el carrito era peor: vaciar el campo para escribir otro
 * numero sacaba el producto.
 *
 * No es `type="number"`: en la computadora, la rueda del mouse sobre ese
 * campo cambia la cantidad sin que nadie se entere.
 */
export function ElegirCantidad({
  valor,
  onCambio,
  maximo,
  etiqueta,
  grande = false,
}: {
  valor: number;
  onCambio: (n: number) => void;
  maximo: number;
  /** Que se esta contando: "Cantidad de números". */
  etiqueta: string;
  grande?: boolean;
}) {
  const [escrito, setEscrito] = useState<string | null>(null);
  const entre = (n: number) => Math.min(Math.max(1, maximo), Math.max(1, n));

  const boton = `shrink-0 rounded-full border-2 border-rotary-azure text-rotary-azure font-bold bg-white hover:bg-rotary-azure/5 disabled:opacity-40 disabled:cursor-not-allowed ${
    grande ? "size-14 text-2xl" : "size-11 text-xl"
  }`;

  const mover = (cuanto: 1 | -1) => {
    setEscrito(null);
    onCambio(entre(valor + cuanto));
  };

  return (
    <div role="group" aria-label={etiqueta} className={`flex items-center ${grande ? "gap-4" : "gap-2"}`}>
      <button
        type="button"
        onClick={() => mover(-1)}
        disabled={valor <= 1}
        aria-label="Uno menos"
        className={boton}
      >
        −
      </button>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={etiqueta}
        value={escrito ?? String(valor)}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const cifras = e.target.value.replace(/\D/g, "").slice(0, 4);
          setEscrito(cifras);
          if (Number(cifras) >= 1) onCambio(entre(Number(cifras)));
        }}
        // Al salir del campo se ve el numero que de verdad quedo.
        onBlur={() => setEscrito(null)}
        className={`text-center font-extrabold bg-white border-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-rotary-azure ${
          grande ? "w-24 text-3xl py-2" : "w-16 text-base py-2"
        }`}
      />
      <button
        type="button"
        onClick={() => mover(1)}
        disabled={valor >= maximo}
        aria-label="Uno más"
        className={boton}
      >
        +
      </button>
    </div>
  );
}

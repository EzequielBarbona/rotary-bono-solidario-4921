"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Una fila que se arrastra de izquierda a derecha.
 *
 * El arrastre es del navegador y no nuestro: la fila es un
 * `overflow-x-auto` con `snap`, asi que en el celular funciona con el
 * dedo aunque el javascript todavia no haya cargado, que es la regla de
 * siempre acá. Lo unico que agrega este componente son las dos flechas
 * de escritorio, donde no hay dedo que arrastre y un mouse con rueda
 * vertical no mueve una fila horizontal.
 *
 * Las tarjetas llegan ya dibujadas desde el servidor, igual que las del
 * filtro del Rotashop: asi la grilla sigue siendo del servidor y este
 * componente no necesita saber qué hay adentro.
 */
export function Carrusel({
  children,
  etiqueta,
}: {
  children: React.ReactNode;
  /** Qué se está mirando, para los botones: "productos del Rotashop". */
  etiqueta: string;
}) {
  const fila = useRef<HTMLUListElement>(null);
  const [puedeIzquierda, setPuedeIzquierda] = useState(false);
  const [puedeDerecha, setPuedeDerecha] = useState(false);

  const mirar = useCallback(() => {
    const f = fila.current;
    if (!f) return;
    // 4 px de tolerancia: el navegador redondea el scroll y sin eso la
    // flecha de la derecha queda encendida para siempre al final.
    setPuedeIzquierda(f.scrollLeft > 4);
    setPuedeDerecha(f.scrollLeft + f.clientWidth < f.scrollWidth - 4);
  }, []);

  useEffect(() => {
    mirar();
    /*
     * Tambien al cambiar de tamaño: al girar el telefono o al abrir el
     * panel del navegador, lo que entra cambia y las flechas se quedan
     * diciendo lo de antes.
     */
    window.addEventListener("resize", mirar);
    return () => window.removeEventListener("resize", mirar);
  }, [mirar, children]);

  const correr = (hacia: 1 | -1) => {
    const f = fila.current;
    if (!f) return;
    // El 85% y no el ancho entero: queda media tarjeta a la vista, que es
    // lo que muestra que hay mas y de donde agarrar para seguir.
    f.scrollBy({
      left: hacia * f.clientWidth * 0.85,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };

  const flecha =
    "grid place-items-center size-10 rounded-full bg-white border border-rotary-ink/15 text-rotary-azure-dark font-extrabold shadow-sm hover:bg-rotary-azure/10 disabled:opacity-0 disabled:pointer-events-none transition";

  return (
    <div className="relative">
      <ul
        ref={fila}
        onScroll={mirar}
        /*
         * `-mx-4 px-4` hace que la fila sangre hasta el borde de la
         * pantalla en el celular: una fila que corta justo en el margen
         * se lee como que ahi se termina, y nadie prueba arrastrarla.
         */
        className="flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-4 -mx-4 px-4 pb-2 [scrollbar-width:thin]"
      >
        {children}
      </ul>

      {/* Solo en escritorio: en el celular se arrastra con el dedo. */}
      <div className="hidden sm:flex gap-2 justify-end pt-2">
        <button
          type="button"
          onClick={() => correr(-1)}
          disabled={!puedeIzquierda}
          aria-label={`Ver los ${etiqueta} anteriores`}
          className={flecha}
        >
          <span aria-hidden>‹</span>
        </button>
        <button
          type="button"
          onClick={() => correr(1)}
          disabled={!puedeDerecha}
          aria-label={`Ver más ${etiqueta}`}
          className={flecha}
        >
          <span aria-hidden>›</span>
        </button>
      </div>
    </div>
  );
}

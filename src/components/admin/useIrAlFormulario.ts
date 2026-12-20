"use client";

import { useEffect, useRef } from "react";

/**
 * Lleva la pantalla hasta el formulario de edicion cuando se abre.
 *
 * En casi todos los paneles el formulario se dibuja arriba de la lista y el
 * boton "Editar" esta abajo de todo. Al apretarlo el formulario aparece,
 * pero la pantalla se queda donde estaba: desde el celular se lee como que
 * el boton no hizo nada, y lo primero que hace la persona es volver a
 * apretarlo. Esto no es cosmetico, es la unica señal de que guardo el
 * click.
 *
 * `clave` es *que* se esta editando, no si el formulario esta abierto: con
 * un booleano, apretar "Editar" en otra fila mientras el formulario ya esta
 * abierto no moveria nada, que es justo el caso en el que la pantalla puede
 * haber quedado mas lejos.
 */
export function useIrAlFormulario<E extends HTMLElement>(clave: string | number | null) {
  const caja = useRef<E>(null);
  const anterior = useRef<string | number | null>(null);

  useEffect(() => {
    const venia = anterior.current;
    anterior.current = clave;
    if (clave === null || clave === venia) return;

    const destino = caja.current;
    if (!destino) return;

    /*
     * La barra del panel es `sticky`: medida sobre la pantalla, la posicion
     * del formulario es correcta, pero el titulo queda tapado abajo de las
     * solapas. Se le descuenta el alto de la barra, leido del DOM y no
     * escrito a mano, porque en un celular angosto son dos renglones.
     */
    const barra = document.querySelector<HTMLElement>("[data-barra-panel]");
    const tapa = barra ? barra.offsetHeight : 0;
    const arriba = destino.getBoundingClientRect().top + window.scrollY - tapa - 12;

    window.scrollTo({
      top: Math.max(0, arriba),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [clave]);

  return caja;
}

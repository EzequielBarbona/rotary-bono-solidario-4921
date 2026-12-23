"use client";

import { useSyncExternalStore } from "react";
import { CLAVE_LETRA } from "@/lib/letra";

/*
 * El boton de "Letra más grande". Va en el pie y en el menu del celular.
 *
 * Lee del <html> y no de un estado propio: hay dos botones en la misma
 * pantalla, y con un estado cada uno, tocar el del menu dejaria al del
 * pie ofreciendo agrandar una letra que ya esta grande.
 */
const EVENTO = "letra-cambio";

const suscribir = (avisar: () => void) => {
  window.addEventListener(EVENTO, avisar);
  return () => window.removeEventListener(EVENTO, avisar);
};
const esGrande = () => document.documentElement.dataset.letra === "grande";

export function TamanoDeLetra({ clase = "" }: { clase?: string }) {
  // En el servidor no se sabe: se dibuja como si fuera la normal y el
  // navegador lo corrige al hidratar.
  const grande = useSyncExternalStore(suscribir, esGrande, () => false);

  function cambiar() {
    const html = document.documentElement;
    if (grande) delete html.dataset.letra;
    else html.dataset.letra = "grande";
    try {
      if (grande) localStorage.removeItem(CLAVE_LETRA);
      else localStorage.setItem(CLAVE_LETRA, "grande");
    } catch {
      // En modo privado no se puede guardar: vale para esta visita.
    }
    window.dispatchEvent(new Event(EVENTO));
  }

  return (
    <button type="button" onClick={cambiar} className={clase}>
      <span aria-hidden className="font-extrabold">
        {grande ? "A−" : "A+"}
      </span>{" "}
      {grande ? "Letra normal" : "Letra más grande"}
    </button>
  );
}

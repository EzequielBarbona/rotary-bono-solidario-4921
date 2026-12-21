"use client";

import { useEffect, useRef } from "react";

import { irHasta } from "@/components/admin/ir-hasta";

/*
 * El cartel de un error, dibujado **en la parte del formulario que lo
 * causo** y no arriba de todo.
 *
 * Antes todos los errores salian en un solo renglon arriba de la
 * pantalla. Con un formulario de dos pantallas de alto eso es un cartel
 * que nadie ve: se aprieta "Guardar" abajo de todo, el boton parece no
 * hacer nada y el aviso queda fuera de la vista. Paso de verdad
 * corrigiendo un producto del Rotashop.
 *
 * Son dos cosas y las dos hacen falta: el aviso va al lado del campo
 * —para saber **que** corregir— y la pantalla se mueve hasta ahi —para
 * enterarse de que hay algo que corregir—. Con solo lo segundo, la
 * persona llega a un lugar sin saber por que.
 */
export type Aviso = {
  texto: string;
  bien: boolean;
  /**
   * Que parte del formulario es. Vacio quiere decir que no es de
   * ninguna —publicar, borrar, el servidor que no contesta— y entonces
   * el cartel va arriba, que es donde esta el boton que se apreto.
   */
  parte?: string;
};

/** Si el aviso que hay es de esta parte. */
export const avisoDe = (aviso: Aviso | null, parte: string) =>
  aviso && !aviso.bien && aviso.parte === parte ? aviso : null;

/** Si el aviso que hay no es de ninguna parte y va arriba de todo. */
export const avisoSuelto = (aviso: Aviso | null) =>
  aviso && (aviso.bien || !aviso.parte) ? aviso : null;

/**
 * Mueve la pantalla hasta el cartel cada vez que aparece uno. Devuelve
 * la referencia que hay que colgarle al elemento.
 *
 * Lo usan los paneles que tienen su propio cartel arriba y no
 * `AvisoArriba`: el dibujo de cada uno es distinto —unos en verde, otros
 * en azul— y lo que hace falta compartir es el movimiento, no el color.
 *
 * **La dependencia es el aviso entero, no su texto.** Apretar "Guardar"
 * dos veces sin corregir nada tiene que volver a mover la pantalla, que
 * es justo el caso en el que la persona ya se fue para abajo a buscar
 * el boton otra vez. Con el texto solo, React no corre el efecto la
 * segunda vez. Funciona porque todos los paneles apagan el cartel
 * (`setAviso(null)`) antes de pedirle algo al servidor: el aviso pasa
 * por null y vuelve, aunque diga lo mismo.
 */
export function useIrAlAviso<E extends HTMLElement = HTMLParagraphElement>(
  aviso: unknown,
  /*
   * Mas aire del habitual porque arriba del cartel esta el titulo de la
   * parte ("Cuantos hay", "Como se entrega"). Con el justo, la barra
   * del panel se lo come y el error queda sin decir de que seccion es.
   */
  aire = 64
) {
  const caja = useRef<E>(null);
  useEffect(() => {
    if (aviso && caja.current) irHasta(caja.current, aire);
  }, [aviso, aire]);
  return caja;
}

export function AvisoAca({ aviso, parte }: { aviso: Aviso | null; parte: string }) {
  const mio = avisoDe(aviso, parte);
  const caja = useIrAlAviso<HTMLParagraphElement>(mio);

  if (!mio) return null;
  return (
    <p
      ref={caja}
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-700"
    >
      {mio.texto}
    </p>
  );
}

/**
 * El cartel de arriba del panel: lo que no es de ningun campo.
 *
 * "Guardado", "borrado", el club que no puede vender todavia, el
 * servidor que no contesta. Tambien se mueve hasta el, por lo mismo: el
 * boton de publicar esta abajo, en la lista, y el cartel arriba de
 * todo. Los de exito tambien, porque "guardado" es la unica señal de
 * que el click hizo algo.
 */
export function AvisoArriba({ aviso }: { aviso: Aviso | null }) {
  const mio = avisoSuelto(aviso);
  const caja = useIrAlAviso<HTMLParagraphElement>(mio);

  if (!mio) return null;
  return (
    <p
      ref={caja}
      role={mio.bien ? "status" : "alert"}
      className={`rounded-xl px-4 py-3 text-sm ${
        mio.bien
          ? "bg-rotary-azure/10 text-rotary-azure-dark"
          : "border border-red-200 bg-red-50 font-bold text-red-700"
      }`}
    >
      {mio.texto}
    </p>
  );
}

"use client";

import { useSyncExternalStore } from "react";

/*
 * Si esta pantalla ya la agarro React en el navegador.
 *
 * Hace falta en los formularios que mandan con `fetch`: hasta que el
 * javascript no llega, la pantalla la dibujo el servidor y se ve entera,
 * pero el `onSubmit` no existe. Un formulario sin accion manda un GET a
 * la misma URL, asi que el boton recarga la pagina, borra lo escrito y no
 * manda nada: desde el celular se ve como que algo abre y se cierra, y en
 * el servidor no queda ni el intento fallido. Con una raya de señal eso
 * pasa en cada intento.
 *
 * Va con `useSyncExternalStore` y no con un `useEffect` que llame a
 * `setState`, por lo mismo que el carrito: encadenar dibujados y que el
 * linter lo marque. La lectura del servidor devuelve false y la del
 * navegador true, que es justo lo que se quiere saber.
 */

// No hay a que suscribirse: esto cambia una sola vez, al hidratar, y de
// eso se encarga React.
const suscribir = () => () => {};
const enElNavegador = () => true;
const enElServidor = () => false;

export function useHidratado(): boolean {
  return useSyncExternalStore(suscribir, enElNavegador, enElServidor);
}

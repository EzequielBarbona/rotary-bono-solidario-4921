"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  CLAVE_CARRITO,
  EVENTO_CARRITO,
  escribirCarrito,
  leerCarrito,
  ponerCantidad,
  sacarDelCarrito,
  sumarAlCarrito,
  unidadesEnElCarrito,
  type LineaGuardada,
} from "@/lib/carrito";

/*
 * El carrito del navegador, para los componentes que lo tocan.
 *
 * Va con `useSyncExternalStore` y no con un `useEffect` que lee el
 * localStorage y llama a `setState`. Las dos cosas que eso resuelve:
 *
 * - **El servidor no puede leer el localStorage.** Dibujar el carrito
 *   lleno en el primer render hace que React descarte la pagina entera
 *   (es lo mismo que pasa con el reloj de la subasta holandesa). Este
 *   hook tiene una lectura aparte para el servidor, que devuelve
 *   `undefined`: de ahi sale `listo`, que es false hasta que el navegador
 *   hidrato y lo que se ve es el carrito vacio del servidor.
 * - **Leer y despues llamar a setState dentro del efecto encadena
 *   dibujados**, y el linter lo marca con razon: el localStorage es un
 *   sistema de afuera, y para eso esta este hook de React.
 *
 * El evento propio es lo que mantiene en hora al contador del encabezado
 * cuando se agrega algo desde la ficha de un producto: `storage` solo lo
 * escuchan las **otras** pestañas, nunca la que escribio.
 */

function suscribir(alCambiar: () => void) {
  window.addEventListener(EVENTO_CARRITO, alCambiar);
  window.addEventListener("storage", alCambiar);
  return () => {
    window.removeEventListener(EVENTO_CARRITO, alCambiar);
    window.removeEventListener("storage", alCambiar);
  };
}

/*
 * Lo que se guarda es el texto crudo y no las lineas ya leidas: React
 * compara lo que devuelve esta funcion con `===`, y un arreglo nuevo en
 * cada llamada es un dibujado infinito.
 */
const enElNavegador = (): string | undefined =>
  window.localStorage.getItem(CLAVE_CARRITO) ?? "";

const enElServidor = (): string | undefined => undefined;

export function useCarrito() {
  const crudo = useSyncExternalStore(suscribir, enElNavegador, enElServidor);
  const listo = crudo !== undefined;
  const lineas = useMemo(() => (crudo === undefined ? [] : leerCarrito(crudo)), [crudo]);

  const guardar = useCallback((nuevas: LineaGuardada[]) => {
    window.localStorage.setItem(CLAVE_CARRITO, escribirCarrito(nuevas));
    // El evento es lo que avisa: lo escucha este mismo hook, en esta
    // pestaña y en todos los componentes que lo usan.
    window.dispatchEvent(new Event(EVENTO_CARRITO));
  }, []);

  return {
    lineas,
    listo,
    unidades: unidadesEnElCarrito(lineas),
    agregar: (varianteId: number, cantidad = 1) =>
      guardar(
        sumarAlCarrito(
          leerCarrito(window.localStorage.getItem(CLAVE_CARRITO)),
          varianteId,
          cantidad
        )
      ),
    poner: (varianteId: number, cantidad: number) => guardar(ponerCantidad(lineas, varianteId, cantidad)),
    sacar: (varianteId: number) => guardar(sacarDelCarrito(lineas, varianteId)),
    vaciar: () => guardar([]),
    guardar,
  };
}

"use client";

import { useEffect, useRef } from "react";

import { irHasta } from "@/components/admin/ir-hasta";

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

    irHasta(destino);
  }, [clave]);

  return caja;
}

"use client";

import { useEffect } from "react";
import { COOKIE_APARIENCIA, OPCIONES_APARIENCIA } from "@/lib/tema";

/*
 * Vuelve a escribir la cookie del color con lo que dice la base ahora.
 *
 * Hace falta porque la cookie se escribe al entrar, y entre que alguien
 * entro y que le confirmaron el club pasan dias: sin esto, el que acaba
 * de ser confirmado tiene que cerrar la sesion y volver a entrar para
 * ver los colores de su rama, que es lo ultimo que se le ocurre probar.
 *
 * La escribe el navegador y no el servidor porque una pantalla no puede
 * escribir cookies mientras se dibuja. **Se puede justamente porque esta
 * cookie no es secreta** (ver lib/tema.ts): no abre nada, y lo peor que
 * consigue alguien editandola es ver su propia pantalla de otro color.
 */
export function ActualizarApariencia({ valor }: { valor: string }) {
  useEffect(() => {
    document.cookie = [
      `${COOKIE_APARIENCIA}=${encodeURIComponent(valor)}`,
      `path=${OPCIONES_APARIENCIA.path}`,
      `max-age=${OPCIONES_APARIENCIA.maxAge}`,
      `samesite=${OPCIONES_APARIENCIA.sameSite}`,
      ...(OPCIONES_APARIENCIA.secure ? ["secure"] : []),
    ].join("; ");

    try {
      const a = JSON.parse(valor) as { tema?: string };
      if (a.tema) document.documentElement.dataset.rama = a.tema;
    } catch {
      // Un valor que no se puede parsear deja la pantalla como estaba,
      // que es mejor que una pantalla en blanco por un color.
    }
  }, [valor]);

  return null;
}

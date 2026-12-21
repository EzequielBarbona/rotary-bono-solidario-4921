"use client";

import { usePathname } from "next/navigation";

/*
 * El boton de "Iniciar sesion" del cartel de una seccion reservada.
 *
 * Es de cliente por una sola razon: necesita la ruta en la que esta
 * parada la persona para armar el `volverA`, y una pantalla del
 * servidor no la sabe. Pasarsela desde cada pantalla seria repetirla en
 * las dieciocho que tienen porton, y en las de ruta dinamica habria que
 * rearmarla a mano. "Crear una cuenta" no la lleva: esa pantalla
 * termina siempre en /mi-cuenta, que es justo donde el recien llegado
 * tiene que declarar su club.
 *
 * Es un `<a>` pelado y no un `<Link>`, como todos los links que llevan
 * a la cuenta: con media raya de señal un `<Link>` no falla, se cuelga,
 * y el que aprieta "Entrar" se queda mirando la misma pantalla sin que
 * pase nada. Ver la trampa en CLAUDE.md.
 */
export function EntrarASeccion() {
  const pathname = usePathname();
  const volverA = pathname ? `?volverA=${encodeURIComponent(pathname)}` : "";
  return (
    <div className="flex flex-wrap gap-3">
      <a
        href={`/entrar${volverA}`}
        className="rounded-full bg-rotary-azure px-6 py-2.5 font-bold text-white hover:bg-rotary-azure-dark"
      >
        Iniciar sesión
      </a>
      <a
        href="/crear-cuenta"
        className="rounded-full border-2 border-rotary-azure px-6 py-2.5 font-bold text-rotary-azure hover:bg-rotary-azure/10"
      >
        Crear una cuenta
      </a>
    </div>
  );
}

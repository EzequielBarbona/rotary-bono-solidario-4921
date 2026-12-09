"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoutButton } from "@/components/admin/LogoutButton";

/**
 * Las pantallas del panel, siempre a la vista.
 *
 * Antes cada pagina llevaba su propio juego de links, distinto en cada
 * una, y algunos vivian metidos adentro de un parrafo explicativo: para
 * pasar de difusion a ventas por semana habia que volver al panel
 * primero, y para enterarse de que existia el ranking por club habia que
 * leer una nota al pie. La barra queda pegada arriba, asi que se llega a
 * cualquier seccion desde cualquier lugar de cualquier pagina.
 *
 * Cuales son las secciones ya no esta escrito aca: lo decide el layout a
 * partir de los permisos de la persona. Antes la lista era fija y se
 * filtraba por "entro con clave de campaña, si o no", que era la unica
 * distincion que existia.
 */
export function NavAdmin({
  secciones,
  campania,
  nombre,
}: {
  /** Las secciones que esta persona puede abrir, en el orden del panel. */
  secciones: { href: string; texto: string }[];
  /**
   * El nombre de la campaña cuando la sesion esta acotada a una sola, o
   * null cuando ve varias. Se deja a la vista para que nadie dude de que
   * compras esta mirando.
   */
  campania: string | null;
  /** Quien entro, cuando entro con una cuenta y no con una clave suelta. */
  nombre: string | null;
}) {
  const pathname = usePathname();
  const pestanas = useRef<HTMLDivElement>(null);

  // En un celular las cuatro pestañas no entran y la activa puede quedar
  // fuera de cuadro: sin esto entras a "Difusión" y la barra parece decir
  // que estas en "Órdenes". Movemos solo el scroll horizontal de la fila;
  // scrollIntoView arrastraria tambien al documento.
  useEffect(() => {
    const caja = pestanas.current;
    const activa = caja?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!caja || !activa) return;
    const centro =
      activa.offsetLeft - caja.offsetLeft - (caja.clientWidth - activa.clientWidth) / 2;
    caja.scrollLeft = Math.max(0, centro);
  }, [pathname]);

  return (
    <nav className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-rotary-ink/10">
      <div className="max-w-4xl mx-auto px-4 py-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        {/* En un celular angosto las secciones no entran: la fila scrollea
            en horizontal en vez de apilarse. En una pantalla grande, en
            cambio, pasan a dos renglones: scrollear ahi dejaba la ultima
            seccion cortada a la mitad contra el nombre de quien entro, y
            una palabra cortada parece un error, no un "hay mas al lado". */}
        <div
          ref={pestanas}
          className="flex items-center gap-1 overflow-x-auto sm:flex-wrap sm:overflow-x-visible"
        >
          {secciones.map((seccion) => {
            const activa = pathname === seccion.href;
            return (
              <Link
                key={seccion.href}
                href={seccion.href}
                aria-current={activa ? "page" : undefined}
                className={`whitespace-nowrap text-sm rounded-full px-3 py-1.5 transition-colors ${
                  activa
                    ? "bg-rotary-azure text-white font-bold"
                    : "text-rotary-ink/70 hover:bg-rotary-ink/5 hover:text-rotary-ink"
                }`}
              >
                {seccion.texto}
              </Link>
            );
          })}
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {nombre && (
            <span
              className="whitespace-nowrap text-xs text-rotary-ink/60 max-w-[12ch] overflow-hidden text-ellipsis"
              title={nombre}
            >
              {nombre}
            </span>
          )}
          {campania && (
            <span className="whitespace-nowrap text-xs font-bold uppercase tracking-wide bg-rotary-azure/10 text-rotary-azure-dark rounded-full px-3 py-1">
              {campania}
            </span>
          )}
          <Link
            href="/"
            className="text-sm text-rotary-azure hover:underline whitespace-nowrap"
          >
            Ver el sitio
          </Link>
          <LogoutButton />
        </div>
      </div>
    </nav>
  );
}

"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoutButton } from "@/components/admin/LogoutButton";
import { rutaCaeEn, type GrupoDelPanel } from "@/lib/panel-mapa-tipos";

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
 * Son **dos lineas**: arriba los cinco grupos y abajo las solapas del
 * grupo en el que estas parado. Con dieciocho links sueltos en una sola
 * fila no se encontraba nada y nada decia que "Sorteos" iba con "Campanias".
 * La segunda linea va pegada abajo de la primera y no adentro de cada
 * pantalla, por lo mismo que la del Rotashop: asi no se mueve al cambiar
 * de solapa, que es lo que las hace leer como un mismo lugar.
 *
 * Cuales son los grupos no esta escrito aca: sale de `lib/panel-mapa.ts`
 * filtrado por los permisos de la persona.
 */
export function NavAdmin({
  grupos,
  campania,
  nombre,
}: {
  /** Los grupos que esta persona puede abrir, con sus solapas visibles. */
  grupos: GrupoDelPanel[];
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

  /*
   * Gana la solapa mas larga que coincide: estando en
   * /admin/tienda/pedidos, "Productos" (/admin/tienda) tambien es
   * prefijo, y sin esto se encenderian las dos.
   */
  let activa: { grupo: GrupoDelPanel; solapa: string } | null = null;
  for (const grupo of grupos) {
    for (const solapa of grupo.solapas) {
      if (!rutaCaeEn(solapa.href, pathname)) continue;
      if (activa && activa.solapa.length >= solapa.href.length) continue;
      activa = { grupo, solapa: solapa.href };
    }
  }

  // En un celular las pestañas no entran y la activa puede quedar fuera
  // de cuadro: sin esto entras a "Socios" y la barra parece decir que
  // estas en "Bonos". Movemos solo el scroll horizontal de la fila;
  // scrollIntoView arrastraria tambien al documento.
  useEffect(() => {
    const caja = pestanas.current;
    const marcada = caja?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!caja || !marcada) return;
    const centro =
      marcada.offsetLeft - caja.offsetLeft - (caja.clientWidth - marcada.clientWidth) / 2;
    caja.scrollLeft = Math.max(0, centro);
  }, [pathname]);

  const solapas = activa?.grupo.solapas ?? [];

  return (
    // La marca la lee useIrAlFormulario, que necesita el alto de esta barra
    // para no dejar el formulario tapado abajo de las solapas.
    <nav
      data-barra-panel
      className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-rotary-ink/10"
    >
      <div className="max-w-4xl mx-auto px-4 py-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        {/* En un celular angosto los grupos no entran: la fila scrollea en
            horizontal en vez de apilarse. */}
        <div
          ref={pestanas}
          className="flex items-center gap-1 overflow-x-auto sm:flex-wrap sm:overflow-x-visible"
        >
          {grupos.map((grupo) => {
            const encendido = activa?.grupo.id === grupo.id;
            return (
              <Link
                key={grupo.id}
                href={grupo.href}
                aria-current={encendido ? "page" : undefined}
                className={`whitespace-nowrap text-sm rounded-full px-3 py-1.5 transition-colors ${
                  encendido
                    ? "bg-rotary-azure text-white font-bold"
                    : "text-rotary-ink/70 hover:bg-rotary-ink/5 hover:text-rotary-ink"
                }`}
              >
                {grupo.texto}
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

      {/* Con una sola solapa la segunda linea es el titulo repetido. */}
      {solapas.length > 1 && (
        <div className="border-t border-rotary-ink/10 bg-rotary-azure/5">
          <div className="max-w-4xl mx-auto px-4 py-1.5 flex items-center gap-1 overflow-x-auto sm:flex-wrap sm:overflow-x-visible">
            {solapas.map((solapa) => {
              const encendida = activa?.solapa === solapa.href;
              return (
                <Link
                  key={solapa.href}
                  href={solapa.href}
                  aria-current={encendida ? "page" : undefined}
                  className={`whitespace-nowrap text-sm rounded-full px-3 py-1 transition-colors ${
                    encendida
                      ? "bg-white font-bold text-rotary-azure-dark shadow-sm"
                      : "text-rotary-ink/70 hover:bg-white/70"
                  }`}
                >
                  {solapa.texto}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </nav>
  );
}

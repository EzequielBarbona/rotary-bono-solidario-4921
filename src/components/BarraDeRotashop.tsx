"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/*
 * La segunda linea de la barra, la de adentro de Rotashop.
 *
 * Rotashop junta dos cosas que se miran distinto: lo que se compra
 * —productos y subastas, que se ven en la misma grilla— y los bonos,
 * que son bonos con su numeracion y su sorteo. En vez de una pantalla
 * indice con tarjetas, que obliga a un clic de mas cada vez, se entra
 * directo a lo que se compra y los bonos quedan a un toque al lado.
 *
 * Va pegada abajo de la barra del sitio y no adentro de cada pantalla:
 * asi no se mueve al cambiar de solapa, que es lo que hace que se lea
 * como dos solapas de un mismo lugar y no como dos paginas distintas.
 */

/** Donde se considera que uno esta adentro de Rotashop. */
const RAICES = [
  "/rotashop",
  "/bonos",
  "/bono",
  "/tienda",
  "/subastas",
  "/carrito",
  "/comprar",
];

export function BarraDeRotashop({
  entradas,
}: {
  entradas: { href: string; texto: string; tambien?: string[]; cerrado?: boolean }[];
}) {
  const pathname = usePathname();
  const bajo = (p: string) => pathname === p || pathname?.startsWith(`${p}/`);

  // Con una sola solapa la linea no ofrece nada: es un titulo repetido.
  if (entradas.length < 2) return null;
  if (!RAICES.some(bajo)) return null;

  const activo = (e: { href: string; tambien?: string[] }) =>
    bajo(e.href) || (e.tambien ?? []).some(bajo);

  return (
    <nav
      aria-label="Rotashop"
      className="bg-white border-b border-rotary-ink/10"
    >
      <div className="max-w-5xl mx-auto px-4 flex flex-wrap items-center gap-2 py-2">
        {entradas.map((e) => {
          const aqui = activo(e);
          return (
            <Link
              key={e.href}
              href={e.href}
              aria-current={aqui ? "page" : undefined}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${
                aqui
                  ? "bg-rotary-azure text-white"
                  : "text-rotary-azure hover:bg-rotary-azure/10"
              }`}
            >
              {e.texto}
              {e.cerrado ? (
                <span title="Reservada" className="ml-1.5 text-xs">
                  <span aria-hidden>🔒</span>
                  <span className="sr-only"> (reservada)</span>
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TamanoDeLetra } from "@/components/TamanoDeLetra";

/*
 * La barra con las secciones del sitio.
 *
 * Que secciones van adentro lo decide el servidor (MenuDelSitio), que
 * ademas marca cuales estan cerradas para esta persona: esas van con un
 * candado y llevan igual a su pantalla, que es la que explica para quien
 * es y como se abre.
 *
 * En el celular se despliega con un boton en vez de una fila que se
 * corre al costado: con nueve secciones, una fila con scroll esconde
 * justo las ultimas y nadie se entera de que hay mas.
 */
const SIN_BARRA = ["/admin", "/flyer", "/entrar", "/crear-cuenta"];

export function BarraDelSitio({
  enlaces,
}: {
  enlaces: { href: string; texto: string; tambien?: string[]; cerrado?: boolean }[];
}) {
  const pathname = usePathname();
  /*
   * Se guarda en que pantalla se abrio, no un si/no: al navegar cambia
   * el pathname y el menu queda cerrado solo. Con un booleano haria
   * falta un efecto que lo cierre, y un efecto que escribe estado
   * vuelve a dibujar la pagina entera al entrar.
   */
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const abierto = abiertoEn !== null && abiertoEn === pathname;

  if (enlaces.length === 0) return null;
  if (pathname && SIN_BARRA.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return null;
  }

  /*
   * La barra es plana y las pantallas de adentro conservan su URL de
   * siempre (/informativo, /tienda), asi que sin `tambien` leer la
   * revista dejaria toda la barra apagada y el lector no sabria por
   * donde entro.
   */
  const bajo = (p: string) => pathname === p || pathname?.startsWith(`${p}/`);
  const activo = (e: { href: string; tambien?: string[] }) =>
    bajo(e.href) || (e.tambien ?? []).some(bajo);

  return (
    <nav
      aria-label="Secciones del sitio"
      onKeyDown={(e) => {
        if (e.key === "Escape") setAbiertoEn(null);
      }}
      className="bg-rotary-azure-dark text-white"
    >
      {/*
        * El padding de la derecha deja libre la esquina donde flota el
        * circulito de la cuenta (o el boton "Entrar", que es mas
        * ancho), que va fijo arriba de todo. Con menos, la cruz de
        * cerrar el menu queda justo abajo del boton y no se puede
        * apretar.
        */}
      <div className="max-w-5xl mx-auto px-4 pr-28 sm:pr-32">
        <button
          type="button"
          onClick={() => setAbiertoEn(abierto ? null : pathname)}
          aria-expanded={abierto}
          className="sm:hidden w-full flex items-center justify-between py-4 font-bold"
        >
          <span>Secciones</span>
          <span aria-hidden className="text-lg leading-none">
            {abierto ? "✕" : "☰"}
          </span>
        </button>

        <ul
          className={`${
            abierto ? "flex" : "hidden"
          } sm:flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-5 sm:gap-y-1 pb-3 sm:py-2.5 divide-y divide-white/15 sm:divide-y-0`}
        >
          <li>
            <Link
              href="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className={`block py-3 sm:py-1.5 text-base sm:text-sm font-bold hover:underline ${
                pathname === "/" ? "text-rotary-gold" : "text-white"
              }`}
            >
              Inicio
            </Link>
          </li>
          {enlaces.map((e) => (
            <li key={e.href}>
              <Link
                href={e.href}
                aria-current={activo(e) ? "page" : undefined}
                className={`block py-3 sm:py-1.5 text-base sm:text-sm font-bold hover:underline ${
                  activo(e) ? "text-rotary-gold" : "text-white"
                }`}
              >
                {e.texto}
                {e.cerrado ? (
                  /*
                   * El candado va con title y con texto para el lector de
                   * pantalla: un emoji solo se anuncia como "candado" y no
                   * dice de que seccion es.
                   */
                  <span title="Reservada" className="ml-1.5 text-xs">
                    <span aria-hidden>🔒</span>
                    <span className="sr-only"> (reservada)</span>
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
          {/* Solo en el celular: en la computadora el del pie alcanza, y
              aca le sacaria lugar a las secciones. */}
          <li className="sm:hidden">
            <TamanoDeLetra clase="w-full py-3 text-left text-base font-bold text-white" />
          </li>
        </ul>
      </div>
    </nav>
  );
}

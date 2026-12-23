"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/*
 * La rayita de arriba que dice "ya va".
 *
 * `<Link>` no avisa nada mientras espera al servidor: con poca señal se
 * toca, no pasa nada, se vuelve a tocar, y la persona concluye que el
 * boton no anda. Esto se cuelga de todos los links del sitio desde un
 * solo lugar, y si la espera se hace larga ofrece abrir la pantalla con
 * el navegador, que es lo que destraba un pedido colgado.
 *
 * No es un `loading.tsx` a proposito: ese archivo manda la pantalla por
 * partes y la termina de armar con javascript, y el ingreso tiene que
 * andar sin javascript. Ademas, una pagina que no existe pasaria a
 * contestar 200 en vez de 404.
 */

/** A partir de aca ya no es "esta cargando", es "algo pasa con la señal". */
const DEMASIADO_MS = 8_000;

type Viaje = { desde: string; hacia: string; lento: boolean };

/** Lo que se baja no cambia de pantalla: la rayita no terminaria nunca. */
const ES_ARCHIVO = /\.(pdf|ics|png|jpe?g|xlsx|csv)$/i;

function Barra() {
  const aca = `${usePathname()}?${useSearchParams()}`;
  const [viaje, setViaje] = useState<Viaje | null>(null);

  /*
   * Se guarda desde donde se salio, no un si/no: al cambiar la pantalla
   * deja de coincidir y la rayita se va sola, sin un efecto que la apague.
   */
  const viajando = viaje !== null && viaje.desde === aca;

  useEffect(() => {
    function alTocar(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || ES_ARCHIVO.test(url.pathname)) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      setViaje({ desde: aca, hacia: url.href, lento: false });
    }
    // Volver con el boton del navegador trae la pantalla como quedo, con
    // la rayita puesta.
    const alVolver = () => setViaje(null);

    // En captura: `<Link>` frena el click antes de que llegue arriba.
    document.addEventListener("click", alTocar, true);
    window.addEventListener("pageshow", alVolver);
    return () => {
      document.removeEventListener("click", alTocar, true);
      window.removeEventListener("pageshow", alVolver);
    };
  }, [aca]);

  const hacia = viajando ? viaje.hacia : null;
  useEffect(() => {
    if (!hacia) return;
    const reloj = setTimeout(
      () => setViaje((v) => (v ? { ...v, lento: true } : v)),
      DEMASIADO_MS
    );
    return () => clearTimeout(reloj);
  }, [hacia]);

  return (
    <div role="status">
      {viajando && (
        <>
          <span className="sr-only">Cargando…</span>
          {/* El retraso evita el parpadeo en las pantallas que abren al toque. */}
          <div
            aria-hidden
            className="fixed inset-x-0 top-0 z-50 h-1 origin-left bg-rotary-gold"
            style={{ animation: "barra-de-carga 8s cubic-bezier(0.1, 0.7, 0.2, 1) 120ms both" }}
          />
          {viaje.lento && (
            <div className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-2xl bg-rotary-ink text-white px-5 py-4 shadow-xl flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm">Está tardando más de lo normal.</span>
              <button
                type="button"
                onClick={() => window.location.assign(viaje.hacia)}
                className="rounded-full bg-white text-rotary-azure-dark font-bold text-sm px-4 py-2"
              >
                Probar de nuevo
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function BarraDeCarga() {
  // `useSearchParams` lo pide.
  return (
    <Suspense fallback={null}>
      <Barra />
    </Suspense>
  );
}

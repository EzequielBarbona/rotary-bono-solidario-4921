"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { COOKIE_APARIENCIA, type Apariencia } from "@/lib/tema";
import { iniciales } from "@/lib/perfil-tipos";

/*
 * El boton de la persona, arriba a la derecha de todo el sitio.
 *
 * **Sale de la cookie de apariencia, no de la sesion.** Va en el layout
 * raiz, asi que leer la sesion aca volveria dinamica toda la pagina
 * —portada, Informativo, calendario— para dibujar un circulito. Ver
 * lib/tema.ts. El costo es que por un instante no esta y despues
 * aparece; por eso no empuja nada: va flotando y encima, no en el flujo.
 *
 * Nada de lo que muestra decide acceso. El que edite la cookie a mano
 * consigue verse con otro nombre en su propia pantalla; lo que abre cada
 * seccion es la sesion, que es httpOnly y vive en la base.
 *
 * En el panel no se dibuja: la barra de /admin ya tiene el nombre y el
 * boton de salir, y dos lugares para lo mismo en la misma pantalla es
 * la clase de cosa por la que alguien aprieta el que no cierra sesion.
 *
 * **Los links de acá son <a> pelados y no <Link>.** Un <Link> intercepta
 * el click y espera la respuesta del servidor antes de mover la pantalla;
 * con media raya de señal ese pedido no falla, se cuelga, y mientras
 * tanto no pasa absolutamente nada: ni barra de carga, ni error, ni la
 * pantalla vieja avisando. Desde el celular se describe como "aprieto
 * entrar y no me lleva a ningun lado", y el que lo aprieta se queda
 * afuera de su cuenta sin entender por que. Con el <a>, el navegador
 * pone su barra de carga y, si de verdad no hay señal, contesta el
 * service worker con la pantalla de "sin conexion". El precio es
 * recargar la pagina entera, y para el link que te deja entrar es
 * barato.
 */
export function MenuDeCuenta() {
  const pathname = usePathname();
  const [quien, setQuien] = useState<Apariencia | null>(null);
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLElement>(null);

  useEffect(() => {
    const reloj = setTimeout(() => {
      try {
        const cruda = document.cookie
          .split("; ")
          .find((c) => c.startsWith(`${COOKIE_APARIENCIA}=`))
          ?.slice(COOKIE_APARIENCIA.length + 1);
        setQuien(cruda ? JSON.parse(decodeURIComponent(cruda)) : null);
      } catch {
        // Una cookie rota no puede romper el encabezado de la pagina.
        setQuien(null);
      }
    }, 0);
    return () => clearTimeout(reloj);
  }, [pathname]);

  // Cerrar al tocar afuera y con Escape. Sin esto, en un celular el menu
  // queda abierto tapando la pantalla y no hay forma obvia de sacarlo.
  useEffect(() => {
    if (!abierto) return;
    const afuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    document.addEventListener("mousedown", afuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", afuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  /*
   * Al salir se borra el estado a mano ademas de pedirle al servidor que
   * cierre la sesion: la cookie la borra la respuesta, pero este boton
   * no la vuelve a leer hasta que cambia la ruta, y mientras tanto
   * seguiria con el nombre puesto. Es justo la duda de "¿me fui o no me
   * fui?".
   */
  async function salir() {
    setAbierto(false);
    setQuien(null);
    await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
    // Tambien con el navegador y no con el router, por lo mismo que los
    // links: un "Salir" que no mueve la pantalla se lee como que no cerro
    // la sesion, que es justo la duda que este boton tiene que sacar.
    window.location.assign("/");
  }

  // El panel tiene lo suyo, y las pantallas de entrar no necesitan un
  // boton que lleve a entrar.
  if (pathname?.startsWith("/admin")) return null;
  if (pathname === "/entrar" || pathname === "/crear-cuenta") return null;

  if (!quien) {
    return (
      <nav aria-label="Tu cuenta" className="fixed top-2 right-2 z-40">
        <a
          href={`/entrar?volverA=${encodeURIComponent(pathname ?? "/")}`}
          className="block bg-white/90 backdrop-blur border border-rotary-ink/10 shadow-sm rounded-full px-4 py-2 text-sm font-semibold text-rotary-azure hover:bg-white"
        >
          Entrar
        </a>
      </nav>
    );
  }

  return (
    <nav
      ref={caja}
      aria-label="Tu cuenta"
      className="fixed top-2 right-2 z-40 flex flex-col items-end gap-2"
    >
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        aria-label={`Mi cuenta: ${quien.nombre}`}
        className="relative w-11 h-11 rounded-full bg-white/90 backdrop-blur border border-rotary-ink/10 shadow-sm overflow-hidden flex items-center justify-center hover:bg-white"
      >
        {quien.foto ? (
          /*
           * <img> y no <Image>: la foto vive en Vercel Blob, viene de un
           * dominio que cambia por proyecto, y este boton esta en todas
           * las pantallas. Optimizarla costaria una vuelta al
           * optimizador en cada pagina para un circulito de 40 px.
           */
          // eslint-disable-next-line @next/next/no-img-element
          <img src={quien.foto} alt="" className="w-full h-full object-cover" />
        ) : (
          <span aria-hidden className="text-sm font-extrabold text-rotary-azure">
            {iniciales(quien.nombre)}
          </span>
        )}
        {quien.falta && (
          <span
            // Un punto y no un cartel: avisa que falta algo sin tapar la
            // pantalla ni pedir que se haga ahora.
            className="absolute top-0 right-0 w-3 h-3 rounded-full bg-rotary-gold border-2 border-white"
            aria-hidden
          />
        )}
      </button>

      {abierto && (
        <div className="bg-white rounded-xl border border-rotary-ink/10 shadow-lg py-2 min-w-52 text-sm">
          <p className="px-4 py-1 font-bold text-rotary-ink break-words">{quien.nombre}</p>
          {quien.falta && (
            <p className="px-4 pb-2 text-xs text-rotary-ink/75">
              Te faltan datos por cargar.
            </p>
          )}
          <a
            href="/mi-cuenta"
            className="block px-4 py-3 hover:bg-rotary-azure/5 text-rotary-ink"
          >
            Mi perfil
          </a>
          {quien.panel && (
            <a
              href="/admin"
              className="block px-4 py-3 hover:bg-rotary-azure/5 text-rotary-ink"
            >
              Panel
            </a>
          )}
          <button
            type="button"
            onClick={salir}
            className="w-full text-left px-4 py-3 hover:bg-rotary-azure/5 text-rotary-ink"
          >
            Salir
          </button>
        </div>
      )}
    </nav>
  );
}

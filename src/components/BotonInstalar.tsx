"use client";

import { useEffect, useState } from "react";

/*
 * El boton de "Instalar" de verdad, el que abre el cartel del sistema.
 *
 * Solo existe donde el navegador lo ofrece: Chrome en Android y en la
 * computadora disparan `beforeinstallprompt` y ahi recien aparece. En
 * iPhone ese evento no existe —no es un olvido de Apple, es que ahi se
 * instala desde Compartir— y en un celular donde ya esta instalado
 * tampoco se dispara. Por eso la pantalla igual explica los pasos a
 * mano: si dependiera del boton, el que entra desde un iPhone veria una
 * pagina que no dice nada.
 */

// El tipo no esta en lib.dom: es de Chrome y no esta estandarizado.
type EventoDeInstalacion = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function BotonInstalar() {
  const [pedido, setPedido] = useState<EventoDeInstalacion | null>(null);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    const alOfrecer = (e: Event) => {
      // Sin esto Chrome dibuja su propio cartel abajo de todo y el boton
      // de la pantalla queda sin nada que hacer.
      e.preventDefault();
      setPedido(e as EventoDeInstalacion);
    };
    const alInstalar = () => {
      setPedido(null);
      setListo(true);
    };
    window.addEventListener("beforeinstallprompt", alOfrecer);
    window.addEventListener("appinstalled", alInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", alOfrecer);
      window.removeEventListener("appinstalled", alInstalar);
    };
  }, []);

  if (listo) {
    return (
      <p className="rounded-2xl bg-rotary-teal/10 text-rotary-teal-dark font-semibold px-5 py-3">
        Listo: ya lo tenés en la pantalla de inicio.
      </p>
    );
  }

  if (!pedido) return null;

  return (
    <button
      type="button"
      onClick={async () => {
        await pedido.prompt();
        await pedido.userChoice;
        // El evento no se puede usar dos veces: si lo cancelan, Chrome
        // vuelve a dispararlo solo cuando se le da la gana.
        setPedido(null);
      }}
      className="self-start rounded-full bg-rotary-azure hover:bg-rotary-azure-dark text-white font-bold px-6 py-3 transition"
    >
      Instalar la app
    </button>
  );
}

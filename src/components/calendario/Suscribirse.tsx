"use client";

import { useState } from "react";

/**
 * Como se lleva el calendario del distrito al telefono.
 *
 * Suscribirse primero y bajar despues, a proposito: suscribirse es lo que
 * hace que un evento que el distrito corre de fecha se corra solo en el
 * telefono de todos. Bajar el archivo entra una vez y queda congelado, y
 * el que lo bajo se entera del cambio por WhatsApp o no se entera.
 *
 * El link de Google es el suyo propio (calendar.google.com/render) porque
 * en una computadora abrir un .ics no hace nada util: el navegador lo
 * baja y queda en Descargas. En un telefono, en cambio, el sistema se lo
 * pasa al calendario solo, asi que ahi alcanza con el archivo.
 */
export function Suscribirse({ url }: { url: string }) {
  const [copiado, setCopiado] = useState(false);

  // webcal:// es lo que hace que Apple Calendar y Outlook se ofrezcan a
  // suscribirse en vez de bajar el archivo. No es un protocolo de verdad:
  // es https con otro nombre, y asi lo entienden los dos.
  const webcal = url.replace(/^https?:/, "webcal:");
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;

  return (
    <section className="rounded-3xl border border-rotary-ink/10 bg-white p-5 sm:p-7 flex flex-col gap-3">
      <h2 className="font-bold text-rotary-azure-dark">
        Llevate el calendario a tu teléfono
      </h2>
      <p className="text-sm text-foreground/75 text-pretty">
        Una vez que te suscribís, lo que el distrito agregue o cambie aparece solo. No
        hay que volver acá.
      </p>
      <div className="flex flex-wrap gap-2">
        <a
          href={google}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full bg-rotary-azure px-5 py-2.5 text-sm font-bold text-white hover:bg-rotary-azure-dark"
        >
          Agregar a Google Calendar
        </a>
        <a
          href={webcal}
          className="rounded-full border border-rotary-azure/40 px-5 py-2.5 text-sm font-semibold text-rotary-azure-dark hover:bg-rotary-azure/10"
        >
          Agregar a Apple o Outlook
        </a>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2500);
          }}
          className="rounded-full border border-rotary-ink/20 px-5 py-2.5 text-sm font-semibold text-rotary-ink/80 hover:bg-rotary-ink/5"
        >
          {copiado ? "¡Copiado!" : "Copiar el link"}
        </button>
      </div>
      <p className="text-xs text-foreground/60 text-pretty">
        Google puede tardar unas horas en releer el calendario; Apple lo hace más
        seguido. Un evento recién cargado puede no aparecer enseguida en el teléfono,
        pero acá se ve siempre.
      </p>
    </section>
  );
}

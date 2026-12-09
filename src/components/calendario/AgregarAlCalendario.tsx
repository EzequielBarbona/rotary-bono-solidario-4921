import Link from "next/link";

/**
 * El boton de un solo evento.
 *
 * Baja un .ics con ese evento: entra una vez y queda congelado. Por eso
 * abajo manda a suscribirse al calendario entero, que es lo que se
 * actualiza solo si la fecha cambia.
 */
export function AgregarAlCalendario({ slug, titulo }: { slug: string; titulo: string }) {
  return (
    <section className="flex flex-col gap-2">
      <a
        href={`/calendario/${slug}/evento.ics`}
        className="self-start rounded-full border border-rotary-azure/40 px-5 py-2.5 text-sm font-semibold text-rotary-azure-dark hover:bg-rotary-azure/10"
      >
        Agregar &ldquo;{titulo}&rdquo; a mi calendario
      </a>
      <p className="text-xs text-foreground/60 text-pretty">
        Entra una sola vez: si después cambia la hora, tu calendario no se entera.{" "}
        <Link href="/calendario" className="font-semibold text-rotary-azure hover:underline">
          Suscribirte al calendario del distrito
        </Link>{" "}
        sí se actualiza solo.
      </p>
    </section>
  );
}

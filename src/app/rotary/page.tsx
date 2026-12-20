import { notFound } from "next/navigation";
import { IndiceDeSeccion, type TarjetaDeIndice } from "@/components/IndiceDeSeccion";
import { seccionesQueVeo, veoLaSeccion } from "@/lib/secciones";

/*
 * Rotary en el Distrito 4921.
 *
 * Es la pantalla indice de Rotary: adentro va el Comite de La Fundacion
 * Rotaria —que es lo unico que hoy tiene contenido— y el resto todavia
 * se esta escribiendo. Por eso lista tarjetas y ademas dice que falta,
 * en vez de ser solo un cartel de "en preparacion" como Rotaract e
 * Interact: esconder la revista detras de ese cartel seria esconder lo
 * unico que hay.
 *
 * No usa `exigirSeccion("rotary")` sola: si el distrito reservara la
 * seccion Rotary pero dejara abierta la revista, el link del comite
 * desapareceria del menu sin que nadie lo haya decidido.
 */

export const dynamic = "force-dynamic";

const TITULO = "Rotary en el Distrito 4921";
const BAJADA =
  "Los clubes rotarios del distrito, qué hacen en sus comunidades y el Comité de La Fundación Rotaria.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: {
    type: "website" as const,
    locale: "es_AR",
    url: "/rotary",
    siteName: TITULO,
    title: TITULO,
    description: BAJADA,
  },
  twitter: { card: "summary_large_image" as const, title: TITULO, description: BAJADA },
};

export default async function RotaryPage() {
  const veo = await seccionesQueVeo();
  const veoRotary = await veoLaSeccion("rotary");
  const hayComite = veo.has("informativo") || veo.has("calendario");

  if (!veoRotary && !hayComite) notFound();

  const tarjetas: TarjetaDeIndice[] = hayComite
    ? [
        {
          href: "/rotary/comite",
          titulo: "Comité de La Fundación Rotaria",
          detalle:
            "El comité del distrito: su revista mensual con los números club por club, y qué hace con lo que se dona.",
        },
      ]
    : [];

  return (
    <IndiceDeSeccion
      titulo={TITULO}
      bajada={BAJADA}
      tarjetas={tarjetas}
      loQueVaAVenir={
        veoRotary
          ? [
              "Qué es Rotary y qué hace un club rotario en su ciudad.",
              "Los clubes del distrito, con dónde y cuándo se reúne cada uno.",
              "Las autoridades del distrito y cómo contactarlas.",
              "Cómo sumarse a un club.",
            ]
          : undefined
      }
    />
  );
}

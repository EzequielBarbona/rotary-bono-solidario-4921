import { notFound } from "next/navigation";
import { IndiceDeSeccion, type TarjetaDeIndice } from "@/components/IndiceDeSeccion";
import { porticoDeSeccion } from "@/components/SeccionCerrada";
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
 * No usa el porton de "rotary" solo: si el distrito reservara la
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
  /*
   * La misma condicion que el porton de /rotary/comite, escrita igual en
   * los dos lados a proposito: la pantalla del comite ya no es solo la
   * revista y el calendario, tambien cuenta que es la Fundacion y a
   * donde va lo que se dona. Si acá se pidiera menos, el link llevaria a
   * un 404; si se pidiera mas, la pantalla existiria sin que nada la
   * ofrezca.
   */
  const hayComite = veoRotary || veo.has("informativo") || veo.has("calendario");

  /*
   * Con las tres cerradas no queda nada adentro, y el cartel que va en
   * lugar de la pantalla es el de Rotary: si las tres estan cerradas,
   * Rotary lo esta. El notFound es el imposible, y esta para que el
   * tipo cierre.
   */
  if (!hayComite) return (await porticoDeSeccion("rotary")) ?? notFound();

  const tarjetas: TarjetaDeIndice[] = hayComite
    ? [
        {
          href: "/rotary/comite",
          titulo: "Comité de La Fundación Rotaria",
          detalle:
            "Qué es La Fundación Rotaria, a dónde va lo que se dona y la revista mensual del comité con los números club por club.",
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

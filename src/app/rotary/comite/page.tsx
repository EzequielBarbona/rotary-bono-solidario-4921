import Link from "next/link";
import { notFound } from "next/navigation";
import { IndiceDeSeccion, type TarjetaDeIndice } from "@/components/IndiceDeSeccion";
import { seccionesQueVeo } from "@/lib/secciones";

/*
 * El Comite de La Fundacion Rotaria del distrito.
 *
 * Esta pantalla es el indice del comite: lo que publica y a donde
 * escribirle. El equipo con nombre y club no se repite acá, vive en la
 * pagina del equipo de la revista, que es donde se carga y donde se
 * actualiza; tenerlo en dos lados es tenerlo desactualizado en uno.
 *
 * Cuelga de /rotary y no de la raiz aunque la portada del sitio sea la
 * del comite: en la barra de arriba el comite entra por Rotary, que es
 * como lo busca alguien que no sabe que este sitio es del comite.
 */

export const dynamic = "force-dynamic";

const TITULO = "Comité de La Fundación Rotaria";
const BAJADA =
  "El comité del Distrito 4921: qué publica, qué campañas lleva adelante y a quién escribirle.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: {
    type: "website" as const,
    locale: "es_AR",
    url: "/rotary/comite",
    siteName: TITULO,
    title: TITULO,
    description: BAJADA,
  },
  twitter: { card: "summary_large_image" as const, title: TITULO, description: BAJADA },
};

export default async function ComitePage() {
  const veo = await seccionesQueVeo();

  const tarjetas: TarjetaDeIndice[] = [
    veo.has("informativo")
      ? {
          href: "/informativo",
          titulo: "Revista informativa",
          detalle:
            "El Informativo mensual del comité: cómo viene el distrito, club por club, y qué se hizo con lo donado.",
        }
      : null,
    veo.has("calendario")
      ? {
          href: "/calendario",
          titulo: "Calendario del distrito",
          detalle:
            "Los eventos y las fechas importantes del comité y del distrito.",
        }
      : null,
  ].filter((t) => t !== null);

  /*
   * Sin la revista ni el calendario no queda nada propio que mostrar:
   * un titulo sobre nada se lee como que la pantalla se rompio.
   */
  if (tarjetas.length === 0) notFound();

  return (
    <IndiceDeSeccion
      titulo={TITULO}
      bajada={BAJADA}
      tarjetas={tarjetas}
      vuelveA={{ href: "/rotary", texto: "Rotary" }}
      nota={
        <>
          El comité acompaña a los clubes del distrito en lo que donan y en lo
          que piden a La Fundación Rotaria: subvenciones, Fondo Anual,
          PolioPlus, becas y donaciones extraordinarias. Quiénes lo integran
          está en{" "}
          <Link
            href="/informativo"
            className="font-semibold text-rotary-azure hover:underline"
          >
            la página del equipo, en la revista
          </Link>
          .
        </>
      }
    />
  );
}

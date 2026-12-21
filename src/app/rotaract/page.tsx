import { EnPreparacion } from "@/components/EnPreparacion";
import { porticoDeSeccion } from "@/components/SeccionCerrada";

/*
 * Rotaract en el Distrito 4921.
 *
 * El contenido lo carga el distrito; por ahora la pantalla dice que
 * viene. El lugar se designa igual para que el menu del sitio ya la
 * liste y el link lleve a algun lado. Ver "Quien ve cada seccion" en
 * CLAUDE.md.
 */

export const dynamic = "force-dynamic";

const TITULO = "Rotaract en el Distrito 4921";
const BAJADA = "Los clubes Rotaract del Distrito 4921, qué hacen y cómo sumarse.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: {
    type: "website" as const,
    locale: "es_AR",
    url: "/rotaract",
    siteName: TITULO,
    title: TITULO,
    description: BAJADA,
  },
  twitter: { card: "summary_large_image" as const, title: TITULO, description: BAJADA },
};

export default async function RotaractPage() {
  // El porton: si esta seccion esta reservada y esta persona no entra,
  // en lugar de la pantalla va el cartel que dice para quien es. Ver
  // components/SeccionCerrada.tsx.
  const reservada = await porticoDeSeccion("rotaract");
  if (reservada) return reservada;

  return (
    <EnPreparacion
      titulo="Rotaract en el Distrito 4921"
      bajada="Los clubes Rotaract del distrito: jóvenes que hacen proyectos en su comunidad."
      loQueVaAVenir={[
        "Qué es Rotaract y en qué se diferencia de un club rotario.",
        "Los clubes Rotaract del distrito y cómo contactarlos.",
        "Los proyectos que están haciendo.",
        "Cómo sumarse o cómo armar un club nuevo.",
      ]}
    />
  );
}

import { EnPreparacion } from "@/components/EnPreparacion";
import { porticoDeSeccion } from "@/components/SeccionCerrada";

/*
 * Interact en el Distrito 4921.
 *
 * El contenido lo carga el distrito; por ahora la pantalla dice que
 * viene. El lugar se designa igual para que el menu del sitio ya la
 * liste y el link lleve a algun lado. Ver "Quien ve cada seccion" en
 * CLAUDE.md.
 */

export const dynamic = "force-dynamic";

const TITULO = "Interact en el Distrito 4921";
const BAJADA = "Los clubes Interact del Distrito 4921, cómo funcionan y cómo armar uno.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: {
    type: "website" as const,
    locale: "es_AR",
    url: "/interact",
    siteName: TITULO,
    title: TITULO,
    description: BAJADA,
  },
  twitter: { card: "summary_large_image" as const, title: TITULO, description: BAJADA },
};

export default async function InteractPage() {
  // El porton: si esta seccion esta reservada y esta persona no entra,
  // en lugar de la pantalla va el cartel que dice para quien es. Ver
  // components/SeccionCerrada.tsx.
  const reservada = await porticoDeSeccion("interact");
  if (reservada) return reservada;

  return (
    <EnPreparacion
      titulo="Interact en el Distrito 4921"
      bajada="Los clubes Interact del distrito, que funcionan en escuelas y los apadrina un club rotario."
      loQueVaAVenir={[
        "Qué es Interact y cómo funciona en una escuela.",
        "Los clubes Interact del distrito y qué club los apadrina.",
        "Lo que están haciendo.",
        "Cómo armar un club Interact.",
      ]}
    />
  );
}

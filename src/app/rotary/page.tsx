import { EnPreparacion } from "@/components/EnPreparacion";
import { exigirSeccion } from "@/lib/secciones";

/*
 * Rotary en el Distrito 4921.
 *
 * El contenido lo carga el distrito; por ahora la pantalla dice que
 * viene. El lugar se designa igual para que el menu del sitio ya la
 * liste y el link lleve a algun lado. Ver "Quien ve cada seccion" en
 * CLAUDE.md.
 */

export const dynamic = "force-dynamic";

const TITULO = "Rotary en el Distrito 4921";
const BAJADA = "Qué es Rotary en el Distrito 4921, los clubes que lo forman y cómo sumarse.";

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
  await exigirSeccion("rotary");

  return (
    <EnPreparacion
      titulo="Rotary en el Distrito 4921"
      bajada="Los clubes rotarios del distrito, qué hacen en sus comunidades y cómo sumarse a uno."
      loQueVaAVenir={[
        "Qué es Rotary y qué hace un club rotario en su ciudad.",
        "Los clubes del distrito, con dónde y cuándo se reúne cada uno.",
        "Las autoridades del distrito y cómo contactarlas.",
        "Cómo sumarse a un club.",
      ]}
    />
  );
}

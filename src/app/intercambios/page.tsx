import { EnPreparacion } from "@/components/EnPreparacion";
import { exigirSeccion } from "@/lib/secciones";

/*
 * Programa de intercambios.
 *
 * El contenido lo carga el distrito; por ahora la pantalla dice que
 * viene. El lugar se designa igual para que el menu del sitio ya la
 * liste y el link lleve a algun lado. Ver "Quien ve cada seccion" en
 * CLAUDE.md.
 */

export const dynamic = "force-dynamic";

const TITULO = "Programa de intercambios · Distrito 4921";
const BAJADA = "El intercambio de jóvenes de Rotary en el Distrito 4921: cómo postularse, los plazos y cómo recibir a un estudiante.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: {
    type: "website" as const,
    locale: "es_AR",
    url: "/intercambios",
    siteName: TITULO,
    title: TITULO,
    description: BAJADA,
  },
  twitter: { card: "summary_large_image" as const, title: TITULO, description: BAJADA },
};

export default async function IntercambiosPage() {
  await exigirSeccion("intercambios");

  return (
    <EnPreparacion
      titulo="Programa de intercambios"
      bajada="El intercambio de jóvenes de Rotary: irse a otro país, o recibir a alguien en casa."
      loQueVaAVenir={[
        "Qué programas hay y a qué edad se puede ir.",
        "Cómo postularse y hasta cuándo.",
        "Qué sale y qué cubre el club.",
        "Cómo ofrecerse como familia anfitriona.",
        "A quién preguntarle en el distrito.",
      ]}
    />
  );
}

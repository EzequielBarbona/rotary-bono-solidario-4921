import { EnPreparacion } from "@/components/EnPreparacion";
import { porticoDeSeccion } from "@/components/SeccionCerrada";

/*
 * Becas.
 *
 * El contenido lo carga el distrito; por ahora la pantalla dice que
 * viene. El lugar se designa igual para que el menu del sitio ya la
 * liste y el link lleve a algun lado. Ver "Quien ve cada seccion" en
 * CLAUDE.md.
 */

export const dynamic = "force-dynamic";

const TITULO = "Becas · Distrito 4921";
const BAJADA = "Las becas de La Fundación Rotaria y del Distrito 4921: quién puede pedirlas, qué cubren y hasta cuándo se presentan.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: {
    type: "website" as const,
    locale: "es_AR",
    url: "/becas",
    siteName: TITULO,
    title: TITULO,
    description: BAJADA,
  },
  twitter: { card: "summary_large_image" as const, title: TITULO, description: BAJADA },
};

export default async function BecasPage() {
  // El porton: si esta seccion esta reservada y esta persona no entra,
  // en lugar de la pantalla va el cartel que dice para quien es. Ver
  // components/SeccionCerrada.tsx.
  const reservada = await porticoDeSeccion("becas");
  if (reservada) return reservada;

  return (
    <EnPreparacion
      titulo="Becas"
      bajada="Las becas de La Fundación Rotaria y las del distrito: quién puede pedirlas y cuándo."
      loQueVaAVenir={[
        "Qué becas hay y qué cubre cada una.",
        "Quién puede presentarse.",
        "Qué papeles hacen falta y hasta cuándo.",
        "A quién preguntarle en el distrito.",
      ]}
    />
  );
}

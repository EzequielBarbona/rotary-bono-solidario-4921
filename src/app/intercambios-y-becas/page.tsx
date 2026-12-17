import { notFound } from "next/navigation";
import { IndiceDeSeccion, type TarjetaDeIndice } from "@/components/IndiceDeSeccion";
import { seccionesQueVeo } from "@/lib/secciones";

/*
 * Intercambios y becas, juntos en la barra de arriba.
 *
 * Son dos secciones distintas en el panel —se le puede abrir una a los
 * rotaractianos y la otra no— pero en el menu van como una sola: las
 * dos son "irse a estudiar afuera con Rotary", y la persona que las
 * busca no sabe de antemano si lo suyo es un intercambio o una beca.
 */

export const dynamic = "force-dynamic";

const TITULO = "Intercambios y becas";
const BAJADA =
  "Los programas del Distrito 4921 para estudiar, viajar y formarse con Rotary.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: {
    type: "website" as const,
    locale: "es_AR",
    url: "/intercambios-y-becas",
    siteName: TITULO,
    title: TITULO,
    description: BAJADA,
  },
  twitter: { card: "summary_large_image" as const, title: TITULO, description: BAJADA },
};

export default async function IntercambiosYBecasPage() {
  const veo = await seccionesQueVeo();

  const tarjetas: TarjetaDeIndice[] = [
    veo.has("intercambios")
      ? {
          href: "/intercambios",
          titulo: "Programa de intercambios",
          detalle:
            "El intercambio de jóvenes: quién puede ir, cómo se postula y qué club lo acompaña.",
          enPreparacion: true,
        }
      : null,
    veo.has("becas")
      ? {
          href: "/becas",
          titulo: "Becas",
          detalle:
            "Las becas de La Fundación Rotaria y del distrito, con sus fechas de postulación.",
          enPreparacion: true,
        }
      : null,
  ].filter((t) => t !== null);

  if (tarjetas.length === 0) notFound();

  return (
    <IndiceDeSeccion titulo={TITULO} bajada={BAJADA} tarjetas={tarjetas} />
  );
}

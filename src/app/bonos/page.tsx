import Link from "next/link";
import { ORDEN_ESTADO, TarjetaCampania } from "@/components/TarjetaCampania";
import { ventasDe } from "@/lib/ventas-campania";
import { estadoDe } from "@/lib/campanias";
import { campanias as todasLasCampanias } from "@/lib/campanias-base";
import { porticoDeSeccion } from "@/components/SeccionCerrada";

/*
 * Las campañas de bonos, todas: las abiertas, las que vienen y las que
 * ya cerraron.
 *
 * Esto era la portada del sitio cuando el sitio eran los bonos. Al pasar
 * a ser el sitio del Comite de La Fundacion Rotaria, la portada quedo
 * para el comite y las campañas se mudaron acá. La portada muestra solo
 * las que se pueden comprar hoy y enlaza a esta pagina para el resto.
 */

export const dynamic = "force-dynamic";

const TITULO = "Bonos solidarios de Rotary";
const BAJADA =
  "Las campañas de bonos solidarios del Distrito 4921: cuál está abierta, cuál ya cerró y a dónde va lo que se recauda.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: {
    type: "website" as const,
    locale: "es_AR",
    url: "/bonos",
    siteName: TITULO,
    title: TITULO,
    description: BAJADA,
  },
  twitter: { card: "summary_large_image" as const, title: TITULO, description: BAJADA },
};

export default async function BonosPage() {
  // El porton: si esta seccion esta reservada y esta persona no entra,
  // en lugar de la pantalla va el cartel que dice para quien es. Ver
  // components/SeccionCerrada.tsx.
  const reservada = await porticoDeSeccion("rifas");
  if (reservada) return reservada;

  const todas = await todasLasCampanias();
  const ventas = new Map(
    await Promise.all(todas.map(async (c) => [c.slug, await ventasDe(c.slug)] as const))
  );
  const campanias = [...todas].sort(
    (a, b) => ORDEN_ESTADO[estadoDe(a)] - ORDEN_ESTADO[estadoDe(b)]
  );

  return (
    <main className="flex-1 flex flex-col">
      <section className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col items-center gap-3 text-center">
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold-claro">
            Rotary · Distrito 4921
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            Cada número ayuda a alguien
          </h1>
          <p className="max-w-2xl text-base sm:text-lg opacity-90 text-pretty">
            Estas son las campañas de bonos de Rotary y de las instituciones que
            trabajan con nosotros. Elegí la que quieras acompañar.
          </p>
        </div>
      </section>

      <section className="max-w-5xl w-full mx-auto px-4 py-8 sm:py-12">
        <div className="grid gap-5 sm:gap-6 md:grid-cols-2 items-stretch">
          {campanias.map((campania) => (
            <TarjetaCampania
              key={campania.slug}
              campania={campania}
              nivel="h2"
              vendido={ventas.get(campania.slug)}
            />
          ))}
        </div>

        {/* Decía "usá el link que te quedó al terminar la compra", que era
            cierto hasta que /mi-cuenta pasó a listar los bonos de cada
            uno: mandar a buscar una pestaña cerrada cuando el sitio ya
            sabe la respuesta es la clase de texto que envejece sin que
            nadie lo note. */}
        <p className="mt-8 text-center text-sm text-foreground/75 text-pretty">
          ¿Compraste un bono y querés ver tu orden? Está en{" "}
          <Link href="/mi-cuenta" className="font-semibold text-rotary-azure hover:underline">
            Mi cuenta
          </Link>
          , si compraste con tu cuenta. Si no, usá el link que te quedó al terminar la
          compra o escribile al club que te lo vendió.
        </p>
      </section>
    </main>
  );
}

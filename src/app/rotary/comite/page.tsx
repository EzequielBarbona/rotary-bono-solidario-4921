import Link from "next/link";
import { notFound } from "next/navigation";
import { VolverA } from "@/components/VolverA";
import {
  FONDO,
  FONDOS,
  anioRotario,
  fechaLarga,
  rutaDeEdicion,
  totalesDe,
  usd,
} from "@/lib/informativo";
import { ultimaEdicion } from "@/lib/informativo-datos";
import { porticoDeSeccion } from "@/components/SeccionCerrada";
import { seccionesQueVeo, veoLaSeccion } from "@/lib/secciones";

/*
 * El Comite de La Fundacion Rotaria del distrito.
 *
 * **Acá vive lo que antes era la portada del sitio.** Hasta diciembre de
 * 2026 el inicio se presentaba como el comite: el ultimo Informativo con
 * el total aportado y la grilla de a donde va lo que se dona. El inicio
 * paso a ser la vidriera del distrito —lo que se vende, lo que se
 * subasta, los bonos, lo que viene— y esto se mudo entero acá, que es
 * donde lo busca el que entra por Rotary queriendo leer sobre la
 * Fundacion.
 *
 * El equipo con nombre y club no se repite acá: vive en la pagina del
 * equipo de la revista, que es donde se carga y donde se actualiza;
 * tenerlo en dos lados es tenerlo desactualizado en uno.
 *
 * Cuelga de /rotary y no de la raiz: en la barra de arriba el comite
 * entra por Rotary, que es como lo busca alguien que no sabe que este
 * sitio nacio siendo el del comite.
 */

export const dynamic = "force-dynamic";

const TITULO = "Comité de La Fundación Rotaria";
const BAJADA =
  "Lo que donan los clubes del Distrito 4921 vuelve como agua potable, vacunas, becas y proyectos de sus propias comunidades. Acá se ve cuánto se lleva aportado, quién lo hizo y en qué se convirtió.";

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
  const veoRotary = await veoLaSeccion("rotary");

  /*
   * Sin Rotary, sin revista y sin calendario no queda nada que mostrar.
   * Es la misma regla que tenia esta pantalla cuando era un indice: un
   * titulo sobre nada se lee como que se rompio. Va el cartel de Rotary,
   * porque si las tres estan cerradas, Rotary lo esta.
   */
  if (!veoRotary && !veo.has("informativo") && !veo.has("calendario")) {
    return (await porticoDeSeccion("rotary")) ?? notFound();
  }

  const edicion = veo.has("informativo") ? await ultimaEdicion() : null;

  return (
    <main className="flex-1 flex flex-col">
      <VolverA href="/rotary" texto="Rotary" />

      <section className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-5xl w-full mx-auto px-4 py-12 sm:py-16 flex flex-col items-center gap-4 text-center">
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold-claro">
            Distrito 4921
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            {TITULO}
          </h1>
          <p className="max-w-2xl text-base sm:text-lg opacity-90 text-pretty">
            {BAJADA}
          </p>
          {edicion && (
            <Link
              href={rutaDeEdicion(edicion)}
              className="mt-2 rounded-full bg-rotary-gold text-rotary-ink px-6 py-3 font-extrabold hover:bg-rotary-gold-dark transition"
            >
              Leer el último Informativo ›
            </Link>
          )}
        </div>
      </section>

      <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-12 sm:gap-16">
        {edicion && (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
                Todos los meses
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-rotary-azure-dark text-balance">
                El Informativo del distrito
              </h2>
            </div>
            <p className="text-foreground/75 text-pretty max-w-3xl">
              Cómo viene cada club con sus aportes a La Fundación Rotaria, qué cambió
              contra el mes pasado y qué se está haciendo con esa plata. Se publica
              acá y se puede descargar para compartir.
            </p>
            <Link
              href={rutaDeEdicion(edicion)}
              className="group rounded-3xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-4 hover:border-rotary-azure hover:shadow-lg transition"
            >
              <span className="text-xs sm:text-sm uppercase tracking-widest font-semibold text-foreground/75">
                N.º {edicion.numero} · {edicion.periodo}
                {edicion.esMuestra && (
                  <span className="ml-2 rounded-full bg-rotary-gold text-rotary-ink px-2.5 py-0.5 normal-case tracking-normal">
                    muestra
                  </span>
                )}
              </span>
              <h3 className="text-2xl sm:text-3xl font-extrabold leading-tight text-balance text-rotary-azure-dark">
                {edicion.titulo}
              </h3>
              <div className="grid gap-4 sm:grid-cols-3">
                {/* El boton va afuera de la lista de datos: no es un dato. */}
                <dl className="contents">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-foreground/75 font-semibold">
                    Aportado en {anioRotario(edicion.informe.anioRotario)}
                  </dt>
                  <dd className="text-2xl font-extrabold tabular-nums">
                    {usd(totalesDe(edicion.informe).total)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-foreground/75 font-semibold">
                    Datos al
                  </dt>
                  <dd className="text-2xl font-extrabold">
                    {fechaLarga(edicion.informe.corte)}
                  </dd>
                </div>
                </dl>
                <div className="sm:text-right sm:self-end">
                  <span className="inline-block rounded-full bg-rotary-azure text-white px-5 py-2.5 font-bold group-hover:bg-rotary-azure-dark transition">
                    Leer la edición ›
                  </span>
                </div>
              </div>
            </Link>
            <p className="text-sm">
              <Link href="/informativo" className="font-semibold text-rotary-azure hover:underline">
                Ver todas las ediciones ›
              </Link>
            </p>
          </section>
        )}

        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
              Para el que llegó sin saber
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-rotary-azure-dark text-balance">
              A dónde va lo que se dona
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {FONDOS.map((k) => (
              <article
                key={k}
                className="rounded-2xl bg-white border border-rotary-ink/10 p-5 flex flex-col gap-2"
              >
                <span
                  aria-hidden
                  className="h-1.5 w-12 rounded-full"
                  style={{ background: FONDO[k].color }}
                />
                <h3 className="font-bold text-rotary-azure-dark">{FONDO[k].nombre}</h3>
                <p className="text-sm text-foreground/75 text-pretty">{FONDO[k].detalle}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-3 text-sm text-foreground/75">
          <p className="text-pretty">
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
          </p>
          <div className="flex flex-wrap gap-4">
            {veo.has("calendario") && (
              <Link
                href="/calendario"
                className="font-semibold text-rotary-azure hover:underline"
              >
                Calendario del distrito ›
              </Link>
            )}
            <Link href="/" className="font-semibold text-rotary-azure hover:underline">
              ← Volver al inicio
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

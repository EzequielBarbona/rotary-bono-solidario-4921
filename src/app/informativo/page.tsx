import Link from "next/link";
import {
  anioRotario,
  fechaLarga,
  rutaDeEdicion,
  totalesDe,
  usd,
} from "@/lib/informativo";
import { edicionesPublicadas } from "@/lib/informativo-datos";
import { porticoDeSeccion } from "@/components/SeccionCerrada";
import { VolverA } from "@/components/VolverA";

/*
 * El indice del Informativo: todas las ediciones, la ultima primero.
 *
 * Es tambien la pagina que explica que es esto, porque va a ser el link
 * que el comite mande al distrito la primera vez.
 */

const TITULO = "Informativo del Comité de La Fundación Rotaria";
const BAJADA =
  "Todos los meses: cómo viene el distrito con sus aportes a La Fundación Rotaria, club por club, y qué se está haciendo con esa plata.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: { type: "website" as const, locale: "es_AR", title: TITULO, description: BAJADA },
};

/** Igual que la pagina de una edicion: se rearma cada diez minutos. */
/*
 * Dinamica desde que la seccion se puede reservar.
 *
 * Antes se servia cacheada diez minutos. Una pantalla que muestra
 * distinto segun quien mira no se puede servir de un cache compartido:
 * el primero que entra deja su version guardada para todos. El costo es
 * una consulta mas por visita y lo amortigua la memoria corta de
 * lib/secciones.ts. Ver "Quien ve cada seccion" en CLAUDE.md.
 */
export const dynamic = "force-dynamic";

export default async function InformativoPage() {
  // El porton: si esta seccion esta reservada y esta persona no entra,
  // en lugar de la pantalla va el cartel que dice para quien es. Ver
  // components/SeccionCerrada.tsx.
  const reservada = await porticoDeSeccion("informativo");
  if (reservada) return reservada;

  const [ultima, ...anteriores] = await edicionesPublicadas();

  return (
    <main className="flex-1 flex flex-col">
      {/* Sube al comite y no a /rotary: el Informativo cuelga del comite,
          que es de donde se entra, y la barra de arriba solo ilumina
          "Rotary" sin decir que hay un escalon en el medio. */}
      <VolverA href="/rotary/comite" texto="Comité de La Fundación Rotaria" />
      <header className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col items-center gap-3 text-center">
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold-claro">
            Distrito 4921
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            {TITULO}
          </h1>
          <p className="max-w-2xl text-base sm:text-lg opacity-90 text-pretty">{BAJADA}</p>
        </div>
      </header>

      <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-10">
        {!ultima && (
          <p className="text-center text-foreground/75">
            Todavía no hay ediciones publicadas. La primera sale en cuanto llegue el
            informe de contribuciones del distrito.
          </p>
        )}

        {ultima && (
          <section className="flex flex-col gap-4">
            <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
              Última edición
            </h2>
            <Link
              href={rutaDeEdicion(ultima)}
              className="group rounded-3xl bg-white border border-rotary-ink/10 p-6 sm:p-9 flex flex-col gap-4 hover:border-rotary-azure hover:shadow-lg transition"
            >
              <span className="text-xs sm:text-sm uppercase tracking-widest font-semibold text-foreground/75">
                N.º {ultima.numero} · {ultima.periodo}
                {ultima.esMuestra && (
                  <span className="ml-2 rounded-full bg-rotary-gold text-rotary-ink px-2.5 py-0.5 normal-case tracking-normal">
                    muestra
                  </span>
                )}
              </span>
              <h3 className="text-2xl sm:text-4xl font-extrabold leading-tight text-balance text-rotary-azure-dark">
                {ultima.titulo}
              </h3>
              <p className="text-foreground/75 text-pretty max-w-3xl">{ultima.bajada}</p>
              <div className="grid gap-4 sm:grid-cols-3 pt-2">
                {/* El boton va afuera de la lista de datos: no es un dato. */}
                <dl className="contents">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-foreground/75 font-semibold">
                    Aportado en el año {anioRotario(ultima.informe.anioRotario)}
                  </dt>
                  <dd className="text-2xl font-extrabold tabular-nums">
                    {usd(totalesDe(ultima.informe).total)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-foreground/75 font-semibold">
                    Datos al
                  </dt>
                  <dd className="text-2xl font-extrabold">{fechaLarga(ultima.informe.corte)}</dd>
                </div>
                </dl>
                <div className="sm:text-right sm:self-end">
                  <span className="inline-block rounded-full bg-rotary-azure text-white px-5 py-2.5 font-bold group-hover:bg-rotary-azure-dark transition">
                    Leer la edición ›
                  </span>
                </div>
              </div>
            </Link>
          </section>
        )}

        {anteriores.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
              Ediciones anteriores
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {anteriores.map((e) => (
                <li key={e.slug}>
                  <Link
                    href={rutaDeEdicion(e)}
                    className="block rounded-2xl bg-white border border-rotary-ink/10 p-5 hover:border-rotary-azure transition h-full"
                  >
                    <span className="text-xs uppercase tracking-widest font-semibold text-rotary-azure">
                      N.º {e.numero} · {e.periodo}
                    </span>
                    <span className="block font-bold text-lg leading-tight mt-1">{e.titulo}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-2xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-3">
          <h2 className="text-xl font-extrabold text-rotary-azure-dark">Cómo se arma</h2>
          <p className="text-pretty text-foreground/80">
            Todos los meses La Fundación Rotaria le manda al distrito el informe de
            contribuciones. Ese archivo se sube al panel y de ahí salen solas las
            tablas, las comparaciones contra el mes anterior, los podios y la lista de
            clubes que todavía no aportaron.
          </p>
          <p className="text-pretty text-foreground/80">
            Lo único que se escribe a mano es la carta del mes y el proyecto destacado.
            Por eso el Informativo puede salir todos los meses sin que nadie tenga que
            maquetar nada.
          </p>
        </section>
      </div>
    </main>
  );
}

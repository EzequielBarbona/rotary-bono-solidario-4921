import Link from "next/link";
import { notFound } from "next/navigation";
import { TablaClubes } from "@/components/TablaClubes";
import {
  FONDO,
  FONDOS,
  anioRotario,
  comparaConAnterior,
  conSigno,
  fechaLarga,
  podios,
  rutaDeEdicion,
  sinAportar,
  tablaDe,
  totalesDe,
  usd,
  variacion,
  type Edicion,
} from "@/lib/informativo";
import { edicionPorSlug, edicionesPublicadas } from "@/lib/informativo-datos";

/*
 * Una edicion del Informativo.
 *
 * La pagina no "maqueta" una revista: la calcula. Todo lo que se ve acá
 * abajo sale de los dos informes de la edicion —el corte de este mes y
 * el del mes pasado— menos la carta y el proyecto, que son los dos
 * unicos textos escritos a mano.
 *
 * Cada seccion tiene su `id` a proposito: el enlace que se manda al
 * grupo de WhatsApp apunta a una seccion, no a un PDF de catorce
 * paginas. Es lo unico que el papel no puede hacer.
 */

/*
 * Se rearma cada diez minutos en vez de quedar congelada en el build.
 *
 * Antes era `force-static` porque las ediciones estaban escritas en el
 * codigo: la unica forma de que cambiaran era un deploy. Ahora las carga
 * una persona desde el panel, y una edicion recien publicada que no
 * aparece hasta el proximo deploy es una edicion que no se publico.
 *
 * Al publicar, el panel pide la revalidacion de estas rutas, asi que en
 * la practica aparece enseguida; los diez minutos son la red de abajo.
 */
export const revalidate = 600;

export async function generateStaticParams() {
  const todas = await edicionesPublicadas();
  return todas.map((e) => ({ edicion: e.slug }));
}

export async function generateMetadata({ params }: PageProps<"/informativo/[edicion]">) {
  const { edicion } = await params;
  const e = await edicionPorSlug(edicion);
  if (!e) return {};
  const titulo = `${e.titulo} · Informativo del Distrito 4921`;
  return {
    title: titulo,
    description: e.bajada,
    openGraph: { type: "article" as const, locale: "es_AR", title: titulo, description: e.bajada },
  };
}

function Seccion({
  id,
  titulo,
  bajada,
  children,
}: {
  id: string;
  titulo: string;
  bajada?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-4 flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-rotary-azure-dark text-balance">
          {titulo}
        </h2>
        {bajada && <p className="text-foreground/70 text-pretty max-w-3xl">{bajada}</p>}
      </div>
      {children}
    </section>
  );
}

/** Las cuatro cajas de arriba: cuanto lleva el distrito en cada fondo. */
function Fondos({ e }: { e: Edicion }) {
  const total = totalesDe(e.informe);
  const delPeriodo = variacion(e);
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
          <p className="text-3xl font-extrabold tabular-nums leading-none">{usd(total[k])}</p>
          {delPeriodo && (
            <p className="text-sm font-semibold text-emerald-700 tabular-nums">
              {delPeriodo[k] > 0
                ? `${conSigno(delPeriodo[k])} en el ${e.lapso}`
                : `sin movimiento en el ${e.lapso}`}
            </p>
          )}
          <p className="text-sm text-foreground/60 text-pretty mt-auto pt-1">
            {FONDO[k].detalle}
          </p>
        </article>
      ))}
    </div>
  );
}

function Podio({
  titulo,
  explicacion,
  filas,
  valor,
}: {
  titulo: string;
  explicacion: string;
  filas: { club: string; socios?: number }[];
  valor: (i: number) => string;
}) {
  return (
    <article className="rounded-2xl bg-white border border-rotary-ink/10 p-5 flex flex-col gap-3">
      <div>
        <h3 className="font-bold text-rotary-azure-dark">{titulo}</h3>
        <p className="text-sm text-foreground/60 text-pretty">{explicacion}</p>
      </div>
      <ol className="flex flex-col gap-2">
        {filas.map((f, i) => (
          <li key={f.club} className="flex items-baseline gap-3">
            <span
              className={`shrink-0 w-7 h-7 rounded-full grid place-items-center text-sm font-extrabold ${
                i === 0 ? "bg-rotary-gold text-rotary-ink" : "bg-rotary-ink/10 text-rotary-ink"
              }`}
            >
              {i + 1}
            </span>
            <span className="flex-1 font-semibold leading-tight">{f.club}</span>
            <span className="tabular-nums font-bold whitespace-nowrap">{valor(i)}</span>
          </li>
        ))}
        {filas.length === 0 && (
          <li className="text-sm text-foreground/60">Todavía no hay datos para este podio.</li>
        )}
      </ol>
    </article>
  );
}

export default async function EdicionPage({ params }: PageProps<"/informativo/[edicion]">) {
  const { edicion } = await params;
  const e = await edicionPorSlug(edicion);
  if (!e) notFound();

  const total = totalesDe(e.informe);
  const delPeriodo = variacion(e);
  const compara = comparaConAnterior(e);
  const tabla = tablaDe(e);
  const p = podios(e);
  const faltan = sinAportar(e);
  const clubesConAporte = tabla.filter((c) => c.acumulado.total > 0).length;
  const otras = (await edicionesPublicadas()).filter((x) => x.slug !== e.slug);

  return (
    <main className="flex-1 flex flex-col">
      {e.esMuestra && (
        <p className="bg-rotary-gold text-rotary-ink px-4 py-2.5 text-center text-sm font-semibold">
          Edición de muestra: los montos son inventados. Sirve para ver cómo queda la
          revista hasta que llegue el primer informe del distrito.
        </p>
      )}

      <header className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-rotary-gold uppercase tracking-widest text-xs sm:text-sm font-semibold">
            <span>Informativo n.º {e.numero}</span>
            <span aria-hidden className="opacity-50">·</span>
            <span>{e.periodo}</span>
            <span aria-hidden className="opacity-50">·</span>
            <span>Año rotario {anioRotario(e.informe.anioRotario)}</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            {e.titulo}
          </h1>
          <p className="max-w-3xl text-base sm:text-lg opacity-90 text-pretty">{e.bajada}</p>
          <p className="text-sm opacity-75">
            Datos del informe de La Fundación Rotaria al {fechaLarga(e.informe.corte)}.
          </p>

          <nav aria-label="Secciones de esta edición" className="flex flex-wrap gap-2 pt-2">
            {[
              ["#numeros", `El ${e.lapso} en números`],
              ["#podio", "Quiénes empujaron"],
              ["#clubes", "Club por club"],
              ["#faltan", "Todavía en cero"],
              // Una entrada por nota y por proyecto: el ancla es el slug
              // de cada uno, asi que el link que se manda al grupo de
              // WhatsApp puede apuntar a un proyecto en particular.
              ...e.notas.map((n) => [`#${n.slug}`, n.titulo] as [string, string]),
              ...e.proyectos.map((p) => [`#${p.slug}`, p.titulo] as [string, string]),
            ]
              .filter((x): x is [string, string] => x !== null)
              .map(([href, texto]) => (
                <a
                  key={href}
                  href={href}
                  className="rounded-full bg-white/15 hover:bg-white/25 px-4 py-1.5 text-sm font-semibold transition"
                >
                  {texto}
                </a>
              ))}
          </nav>
        </div>
      </header>

      <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-12 sm:gap-16">
        <Seccion
          id="numeros"
          titulo={`El ${e.lapso} en números`}
          bajada={`Lo que el distrito lleva aportado en el año rotario ${anioRotario(
            e.informe.anioRotario
          )}, hasta el ${fechaLarga(e.informe.corte)}.`}
        >
          <div className="rounded-2xl bg-rotary-azure-dark text-white p-6 sm:p-8 flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="uppercase tracking-widest text-xs font-semibold text-rotary-gold">
                Total del distrito
              </p>
              <p className="text-4xl sm:text-6xl font-extrabold tabular-nums leading-none mt-1">
                {usd(total.total)}
              </p>
            </div>
            <dl className="flex gap-6 sm:gap-10">
              {/* Sin corte anterior, "en el semestre" seria el total otra vez. */}
              {delPeriodo && (
                <div>
                  <dt className="text-xs uppercase tracking-wide opacity-75">
                    En el {e.lapso}
                  </dt>
                  <dd className="text-2xl font-bold tabular-nums">
                    {conSigno(delPeriodo.total)}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs uppercase tracking-wide opacity-75">Clubes que aportaron</dt>
                <dd className="text-2xl font-bold tabular-nums">
                  {clubesConAporte} de {tabla.length}
                </dd>
              </div>
            </dl>
          </div>
          <Fondos e={e} />
        </Seccion>

        <Seccion
          id="podio"
          titulo={`Quiénes empujaron este ${e.lapso}`}
          bajada="Por monto y por socio. El podio por socio existe para que no ganen siempre los clubes grandes: un club de ocho socios que pone mil dólares hizo un esfuerzo mayor que uno de cincuenta que pone dos mil."
        >
          <div className={`grid gap-4 ${compara ? "lg:grid-cols-3" : "sm:grid-cols-2"}`}>
            {compara && (
              <Podio
                titulo={`Lo aportado en el ${e.lapso}`}
                explicacion="Diferencia contra el corte anterior."
                filas={p.delPeriodo}
                valor={(i) => usd(p.delPeriodo[i].delPeriodo ?? 0)}
              />
            )}
            <Podio
              titulo="Acumulado del año"
              explicacion="Lo que llevan aportado desde julio."
              filas={p.acumulado}
              valor={(i) => usd(p.acumulado[i].acumulado.total)}
            />
            <Podio
              titulo="Por socio"
              explicacion="El acumulado dividido por el padrón del club."
              filas={p.perCapita}
              valor={(i) => `${usd(p.perCapita[i].perCapita ?? 0)}/socio`}
            />
          </div>
        </Seccion>

        <Seccion
          id="clubes"
          titulo="Club por club"
          bajada="Buscá tu club o tocá cualquier columna para reordenar la tabla."
        >
          <TablaClubes filas={tabla} lapso={e.lapso} comparaConAnterior={compara} />
        </Seccion>

        <Seccion
          id="faltan"
          titulo={`Todavía en cero: ${faltan.length} ${faltan.length === 1 ? "club" : "clubes"}`}
          bajada="Clubes del distrito que este año rotario todavía no registran un aporte a La Fundación Rotaria. No es un reproche: es el recordatorio de que faltan, y de que cualquier monto los saca de esta lista."
        >
          {faltan.length === 0 ? (
            <p className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 font-semibold text-emerald-800">
              Ningún club del distrito está en cero. No había pasado nunca.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {faltan.map((c) => (
                <li
                  key={c}
                  className="rounded-full bg-white border border-rotary-ink/15 px-4 py-1.5 text-sm font-medium"
                >
                  {c}
                </li>
              ))}
            </ul>
          )}
        </Seccion>

        {e.notas.map((nota) => (
          <Seccion key={nota.slug} id={nota.slug} titulo={nota.titulo} bajada={nota.bajada}>
            <article className="rounded-2xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-4">
              {nota.cuerpo.map((p, i) => (
                <p key={i} className="text-pretty leading-relaxed">
                  {p}
                </p>
              ))}
              {nota.firma && (
                <footer className="pt-2 border-t border-rotary-ink/10">
                  <p className="font-bold text-rotary-azure-dark">{nota.firma}</p>
                  {nota.cargo && <p className="text-sm text-foreground/70">{nota.cargo}</p>}
                </footer>
              )}
            </article>
          </Seccion>
        ))}

        {e.proyectos.map((proyecto) => (
          <Seccion
            key={proyecto.slug}
            id={proyecto.slug}
            titulo={proyecto.titulo}
            bajada={proyecto.bajada}
          >
            <article className="rounded-2xl overflow-hidden bg-white border border-rotary-ink/10">
              {proyecto.foto && (
                <figure className="flex flex-col">
                  {/*
                   * La foto la sube una persona desde el formulario y
                   * queda en Vercel Blob, asi que no se sabe de antemano
                   * que tamanio tiene. Con `aspect-video` y `object-cover`
                   * la tarjeta mide siempre lo mismo y la foto apaisada o
                   * vertical se recorta en vez de desarmar la pagina.
                   */}
                  <img
                    src={proyecto.foto}
                    alt={proyecto.fotoPie ?? `Proyecto: ${proyecto.titulo}`}
                    className="w-full aspect-video object-cover bg-rotary-ink/5"
                    loading="lazy"
                  />
                  {proyecto.fotoPie && (
                    <figcaption className="px-5 py-2.5 text-sm text-foreground/70 border-b border-rotary-ink/10">
                      {proyecto.fotoPie}
                    </figcaption>
                  )}
                </figure>
              )}
              <dl className="grid gap-px bg-rotary-ink/10 sm:grid-cols-3">
                {[
                  ["Subvención", proyecto.subvencion],
                  ["Monto", proyecto.montoUsd ? usd(proyecto.montoUsd) : null],
                  ["Club patrocinador", proyecto.club],
                  ["Dónde", proyecto.localidad],
                  ["Con", proyecto.socios?.join(" · ")],
                  ["Para saber más", proyecto.contacto],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k as string} className="bg-white px-5 py-3">
                      <dt className="text-xs uppercase tracking-wide text-foreground/55 font-semibold">
                        {k}
                      </dt>
                      <dd className="font-semibold leading-snug">{v}</dd>
                    </div>
                  ))}
              </dl>
              <div className="p-6 sm:p-8 flex flex-col gap-4">
                {proyecto.cuerpo.map((p, i) => (
                  <p key={i} className="text-pretty leading-relaxed">
                    {p}
                  </p>
                ))}
              </div>
            </article>
          </Seccion>
        ))}

        {otras.length > 0 && (
          <Seccion id="anteriores" titulo="Otras ediciones">
            <ul className="grid gap-3 sm:grid-cols-2">
              {otras.map((x) => (
                <li key={x.slug}>
                  <Link
                    href={rutaDeEdicion(x)}
                    className="block rounded-2xl bg-white border border-rotary-ink/10 p-5 hover:border-rotary-azure transition"
                  >
                    <span className="text-xs uppercase tracking-widest font-semibold text-rotary-azure">
                      N.º {x.numero} · {x.periodo}
                    </span>
                    <span className="block font-bold text-lg leading-tight mt-1">{x.titulo}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Seccion>
        )}
      </div>
    </main>
  );
}

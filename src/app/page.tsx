import Link from "next/link";
import { LogoInstitucion } from "@/components/LogoInstitucion";
import { ORDEN_ESTADO, TarjetaCampania } from "@/components/TarjetaCampania";
import { ventasDe } from "@/lib/ventas-campania";
import { estadoDe } from "@/lib/campanias";
import { campanias } from "@/lib/campanias-base";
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
import { eventosPublicados, yaPaso } from "@/lib/calendario";
import { estaAbierta, modalidad, reglasDe, subastasPublicas } from "@/lib/subastas";
import { formatArtDayTime, formatArtDiaLargo, paraInputHora } from "@/lib/dates";
import { seccionesQueVeo } from "@/lib/secciones";
import { marcaQueVeo } from "@/lib/marca";

/*
 * La portada del sitio del Comite de La Fundacion Rotaria del Distrito
 * 4921.
 *
 * Hasta noviembre de 2026 la portada eran las campañas de bonos, y eso
 * dejaba el sitio muerto cada vez que una campaña cerraba: un resultado
 * viejo y nada mas. Lo permanente es el comite; las campañas y el
 * Informativo son lo que el comite hace. De ahi el orden de esta
 * pagina:
 *
 *   1. que es el comite y para que esta,
 *   2. el ultimo Informativo, que es lo que cambia todos los meses,
 *   3. las campañas abiertas, que es lo que se puede hacer hoy,
 *   4. las subastas abiertas, que son lo mismo pero con fecha propia,
 *   5. lo que viene en el calendario, que es donde hay que estar,
 *   6. los fondos, para el que llego sin saber que es la Fundacion.
 *
 * Las campañas que cerraron no desaparecen: viven en /bonos.
 */

export const dynamic = "force-dynamic";

const TITULO = "Comité de La Fundación Rotaria · Distrito 4921";
const BAJADA =
  "Lo que los clubes del distrito aportan a La Fundación Rotaria, en qué se convierte y cómo sumarse.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: {
    type: "website" as const,
    locale: "es_AR",
    url: "/",
    siteName: "Comité de La Fundación Rotaria · Distrito 4921",
    title: TITULO,
    description: BAJADA,
  },
  twitter: { card: "summary_large_image" as const, title: TITULO, description: BAJADA },
};

function Titulo({ chico, grande }: { chico: string; grande: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
        {chico}
      </span>
      <h2 className="text-2xl sm:text-3xl font-extrabold text-rotary-azure-dark text-balance">
        {grande}
      </h2>
    </div>
  );
}

export default async function Portada() {
  // La portada no puede ofrecer lo que la persona no va a poder abrir:
  // un link a una seccion reservada la lleva a un 404 y parece el
  // sitio roto. Las secciones que no ve no se calculan ni se dibujan.
  /*
   * La cara de la rama: el encabezado de la portada lo escribe cada
   * rama en /admin/apariencia. Lo que no se configuro cae en lo del
   * distrito, que es lo que decia esta pagina antes de que la cara
   * fuera configurable: una rama que todavia no escribio su portada
   * tiene que ver la del distrito y no una pantalla en blanco.
   */
  const marca = await marcaQueVeo();

  const veo = await seccionesQueVeo();
  const veoRifas = veo.has("rifas");

  const edicion = veo.has("informativo") ? await ultimaEdicion() : null;
  // Las dos del codigo y las que se dieron de alta en el panel, juntas.
  const todas = veoRifas ? await campanias() : [];
  const abiertas = todas
    .filter((c) => estadoDe(c) !== "cerrada")
    .sort((a, b) => ORDEN_ESTADO[estadoDe(a)] - ORDEN_ESTADO[estadoDe(b)]);
  const ventas = new Map(
    await Promise.all(abiertas.map(async (c) => [c.slug, await ventasDe(c.slug)] as const))
  );
  const hayCerradas = todas.length > abiertas.length;

  // Los tres que vienen, no todos: la portada avisa que hay calendario,
  // el calendario es el que lo cuenta entero.
  const ahora = new Date();
  const anioActual = ahora.getUTCFullYear();
  const proximos = veo.has("calendario")
    ? (await eventosPublicados()).filter((e) => !yaPaso(e, ahora)).slice(0, 3)
    : [];

  // Las que cierran primero: una subasta que cierra el viernes le gana en
  // urgencia a una que cierra el mes que viene.
  const subastas = veo.has("subastas")
    ? (await subastasPublicas()).filter((s) => estaAbierta(reglasDe(s), ahora)).slice(0, 3)
    : [];

  return (
    <main className="flex-1 flex flex-col">
      <section className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-5xl w-full mx-auto px-4 py-12 sm:py-16 flex flex-col items-center gap-4 text-center">
          {/*
            * El logo de la rama, sobre una tarjeta blanca: igual que en
            * la pagina de una rifa, porque casi ningun logo tiene
            * version en blanco y sobre el azul se pierde. Si la rama no
            * cargo el suyo no va ninguno: la portada ya se presenta con
            * el titulo, y un logo del distrito arriba del titulo de
            * Rotaract se lee como un error.
            */}
          {marca.logo && (
            <div className="bg-white rounded-2xl px-4 sm:px-5 py-3">
              <LogoInstitucion
                institucion={{
                  nombre: marca.logoAlt,
                  logo: marca.logo,
                  ancho: marca.logoAncho,
                  alto: marca.logoAlto,
                }}
                alto={2.5}
                altoSm={3.5}
                priority
              />
            </div>
          )}
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold">
            {marca.volanta}
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            {marca.titulo}
          </h1>
          <p className="max-w-2xl text-base sm:text-lg opacity-90 text-pretty">
            {marca.bajada}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {edicion && (
              <Link
                href={rutaDeEdicion(edicion)}
                className="rounded-full bg-rotary-gold text-rotary-ink px-6 py-3 font-extrabold hover:bg-rotary-gold-dark transition"
              >
                Leer el último Informativo ›
              </Link>
            )}
            {abiertas.length > 0 && (
              <a
                href="#campanias"
                className="rounded-full bg-white/15 hover:bg-white/25 px-6 py-3 font-bold transition"
              >
                Comprar un bono
              </a>
            )}
          </div>
        </div>
      </section>

      <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-12 sm:gap-16">
        {edicion && (
          <section className="flex flex-col gap-4">
            <Titulo chico="Todos los meses" grande="El Informativo del distrito" />
            <p className="text-foreground/75 text-pretty max-w-3xl">
              Cómo viene cada club con sus aportes a La Fundación Rotaria, qué cambió
              contra el mes pasado y qué se está haciendo con esa plata. Se publica
              acá y se puede descargar para compartir.
            </p>
            <Link
              href={rutaDeEdicion(edicion)}
              className="group rounded-3xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-4 hover:border-rotary-azure hover:shadow-lg transition"
            >
              <span className="text-xs sm:text-sm uppercase tracking-widest font-semibold text-foreground/55">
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
              <dl className="grid gap-4 sm:grid-cols-3">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-foreground/55 font-semibold">
                    Aportado en {anioRotario(edicion.informe.anioRotario)}
                  </dt>
                  <dd className="text-2xl font-extrabold tabular-nums">
                    {usd(totalesDe(edicion.informe).total)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-foreground/55 font-semibold">
                    Datos al
                  </dt>
                  <dd className="text-2xl font-extrabold">
                    {fechaLarga(edicion.informe.corte)}
                  </dd>
                </div>
                <div className="sm:text-right sm:self-end">
                  <span className="inline-block rounded-full bg-rotary-azure text-white px-5 py-2.5 font-bold group-hover:bg-rotary-azure-dark transition">
                    Leer la edición ›
                  </span>
                </div>
              </dl>
            </Link>
            <p className="text-sm">
              <Link href="/informativo" className="font-semibold text-rotary-azure hover:underline">
                Ver todas las ediciones ›
              </Link>
            </p>
          </section>
        )}

        {abiertas.length > 0 && (
          <section id="campanias" className="scroll-mt-4 flex flex-col gap-4">
            <Titulo chico="Para sumarse hoy" grande="Campañas de bonos" />
            <p className="text-foreground/75 text-pretty max-w-3xl">
              Los clubes del distrito venden bonos solidarios para financiar sus
              proyectos y los de la Fundación. Cada número ayuda a alguien.
            </p>
            <div className="grid gap-5 sm:gap-6 md:grid-cols-2 items-stretch">
              {abiertas.map((campania) => (
                <TarjetaCampania
                  key={campania.slug}
                  campania={campania}
                  vendido={ventas.get(campania.slug)}
                />
              ))}
            </div>
            {hayCerradas && (
              <p className="text-sm">
                <Link href="/bonos" className="font-semibold text-rotary-azure hover:underline">
                  Ver también las campañas que ya cerraron ›
                </Link>
              </p>
            )}
          </section>
        )}

        {veoRifas && abiertas.length === 0 && (
          <section id="campanias" className="scroll-mt-4 flex flex-col gap-4">
            <Titulo chico="Campañas" grande="No hay ninguna campaña abierta" />
            <p className="text-foreground/75 text-pretty max-w-3xl">
              En este momento el distrito no tiene bonos a la venta. Las campañas que
              ya terminaron, con sus resultados, siguen publicadas.
            </p>
            <p className="text-sm">
              <Link href="/bonos" className="font-semibold text-rotary-azure hover:underline">
                Ver las campañas anteriores ›
              </Link>
            </p>
          </section>
        )}

        {subastas.length > 0 && (
          <section className="flex flex-col gap-4">
            <Titulo chico="A beneficio" grande="Subastas abiertas" />
            <p className="text-foreground/75 text-pretty max-w-3xl">
              Los clubes del distrito ponen cosas en subasta para juntar fondos. Se
              oferta desde el sitio y el club se contacta con el ganador: acá no se
              paga nada.
            </p>
            <ul className="flex flex-col gap-3">
              {subastas.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/subastas/${s.slug}`}
                    className="group flex flex-col gap-1 rounded-2xl bg-white border border-rotary-ink/10 p-5 hover:border-rotary-azure hover:shadow-lg transition"
                  >
                    <span className="text-xs sm:text-sm uppercase tracking-widest font-semibold text-foreground/55">
                      Cierra el {formatArtDayTime(s.cierraAt)}
                    </span>
                    <span className="text-xl font-extrabold text-rotary-azure-dark text-balance group-hover:underline">
                      {s.titulo}
                    </span>
                    <span className="text-sm text-foreground/70">
                      {modalidad(s.modalidad).nombre}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="text-sm">
              <Link href="/subastas" className="font-semibold text-rotary-azure hover:underline">
                Ver todas las subastas ›
              </Link>
            </p>
          </section>
        )}

        {proximos.length > 0 && (
          <section className="flex flex-col gap-4">
            <Titulo chico="Agendate" grande="Lo que viene en el distrito" />
            <ul className="flex flex-col gap-3">
              {proximos.map((evento) => (
                <li key={evento.id}>
                  <Link
                    href={`/calendario/${evento.slug}`}
                    className="group flex flex-col gap-1 rounded-2xl bg-white border border-rotary-ink/10 p-5 hover:border-rotary-azure hover:shadow-lg transition"
                  >
                    <span className="text-xs sm:text-sm uppercase tracking-widest font-semibold text-foreground/55 first-letter:uppercase">
                      {formatArtDiaLargo(evento.inicioAt, anioActual)}
                      {!evento.todoElDia && ` · ${paraInputHora(evento.inicioAt)}`}
                    </span>
                    <span className="text-xl font-extrabold text-rotary-azure-dark text-balance group-hover:underline">
                      {evento.titulo}
                    </span>
                    {(evento.lugar || evento.localidad) && (
                      <span className="text-sm text-foreground/70">
                        {[evento.lugar, evento.localidad].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="text-sm">
              <Link href="/calendario" className="font-semibold text-rotary-azure hover:underline">
                Ver el calendario completo ›
              </Link>
            </p>
          </section>
        )}

        <section className="flex flex-col gap-4">
          <Titulo chico="Para el que llegó sin saber" grande="A dónde va lo que se dona" />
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
                <p className="text-sm text-foreground/70 text-pretty">{FONDO[k].detalle}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}

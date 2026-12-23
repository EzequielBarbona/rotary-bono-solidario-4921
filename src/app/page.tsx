import Link from "next/link";
import { LogoInstitucion } from "@/components/LogoInstitucion";
import { Carrusel } from "@/components/Carrusel";
import { Publicidades } from "@/components/Publicidades";
import { ORDEN_ESTADO, TarjetaCampania } from "@/components/TarjetaCampania";
import {
  TarjetaProducto,
  TarjetaSubasta,
} from "@/components/tienda/TarjetasDeRotashop";
import { ventasDe } from "@/lib/ventas-campania";
import { estadoDe } from "@/lib/campanias";
import { campanias } from "@/lib/campanias-base";
import { bannersPublicados } from "@/lib/banners";
import { rutaDeEdicion } from "@/lib/informativo";
import { ultimaEdicion } from "@/lib/informativo-datos";
import { eventosPublicados, yaPaso } from "@/lib/calendario";
import { subastasParaTarjetas } from "@/lib/rotashop";
import { liberarPedidosVencidos, productosPublicados } from "@/lib/tienda-publica";
import { formatArtDiaLargo, paraInputHora } from "@/lib/dates";
import { seccionesQueVeo } from "@/lib/secciones";
import { marcaQueVeo } from "@/lib/marca";

/*
 * La portada del sitio del Distrito 4921.
 *
 * **Es una vidriera, no la presentacion del comite.** Hasta diciembre de
 * 2026 la portada era el Comite de La Fundacion Rotaria: quien es, el
 * ultimo Informativo con sus numeros y a donde va lo que se dona. Todo
 * eso sigue existiendo y ahora vive en `/rotary/comite`, que es donde lo
 * busca el que quiere leerlo, adentro de Rotary.
 *
 * Lo que queda acá es lo que se puede hacer hoy, en el orden en que
 * conviene ofrecerlo al que entra desde un link de WhatsApp:
 *
 *   1. las publicidades que el distrito eligio destacar,
 *   2. el Rotashop, en una fila que se arrastra al costado,
 *   3. los bonos abiertos, que es la venta grande,
 *   4. lo que viene en el calendario,
 *   5. una banda chica del Informativo, que lleva a la revista.
 *
 * Lo que no se puede hacer hoy no esta: una campaña cerrada vive en
 * `/bonos` y un evento que paso, en `/calendario`.
 */

export const dynamic = "force-dynamic";

const TITULO = "Distrito Rotary 4921";
const BAJADA =
  "Los clubes rotarios de Neuquén, Río Negro, La Pampa y el sur de Buenos Aires: lo que venden, lo que subastan, los bonos solidarios y lo que viene.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: {
    type: "website" as const,
    locale: "es_AR",
    url: "/",
    siteName: TITULO,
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
  const veoTienda = veo.has("tienda");
  const veoSubastas = veo.has("subastas");

  const banners = await bannersPublicados();

  // Las dos del codigo y las que se dieron de alta en el panel, juntas.
  const todas = veoRifas ? await campanias() : [];
  const abiertas = todas
    .filter((c) => estadoDe(c) !== "cerrada")
    .sort((a, b) => ORDEN_ESTADO[estadoDe(a)] - ORDEN_ESTADO[estadoDe(b)]);
  const ventas = new Map(
    await Promise.all(abiertas.map(async (c) => [c.slug, await ventasDe(c.slug)] as const))
  );
  const hayCerradas = todas.length > abiertas.length;

  /*
   * Antes de mostrar el stock, soltar el de los checkouts abandonados,
   * igual que /rotashop: no hay cron en Vercel, la limpieza se cuelga de
   * que alguien mire, y ahora la portada tambien muestra stock. Sin
   * esto, la vidriera diria "no queda" por una pestaña que alguien cerro.
   */
  if (veoTienda) await liberarPedidosVencidos();

  /*
   * Doce productos y ocho subastas: es una vidriera, no el catalogo. El
   * que quiere ver todo entra a Rotashop, que es a donde lleva el link
   * del final. Las subastas cerradas no entran: lo que no se puede
   * ofertar ocupa el lugar de algo que si.
   */
  const productos = veoTienda ? (await productosPublicados()).slice(0, 12) : [];
  const subastas = veoSubastas
    ? (await subastasParaTarjetas()).filter((t) => t.abierta).slice(0, 8)
    : [];
  const hayRotashop = productos.length > 0 || subastas.length > 0;

  // Los tres que vienen, no todos: la portada avisa que hay calendario,
  // el calendario es el que lo cuenta entero.
  const ahora = new Date();
  const anioActual = ahora.getUTCFullYear();
  const proximos = veo.has("calendario")
    ? (await eventosPublicados()).filter((e) => !yaPaso(e, ahora)).slice(0, 3)
    : [];

  const edicion = veo.has("informativo") ? await ultimaEdicion() : null;

  // Ancho propio para poder arrastrarse al costado: en la grilla del
  // catalogo la estira la grilla, acá no hay grilla que la estire.
  const enCarrusel = "w-44 sm:w-56 shrink-0 snap-start";

  return (
    <main className="flex-1 flex flex-col">
      <section className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-5xl w-full mx-auto px-4 py-12 sm:py-16 flex flex-col items-center gap-4 text-center">
          {/*
            * El logo de la rama, sobre una tarjeta blanca: igual que en
            * la pagina de un bono, porque casi ningun logo tiene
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
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold-claro">
            {marca.volanta}
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            {marca.titulo}
          </h1>
          <p className="max-w-2xl text-base sm:text-lg opacity-90 text-pretty">
            {marca.bajada}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {abiertas.length > 0 && (
              <a
                href="#campanias"
                className="rounded-full bg-rotary-gold text-rotary-ink px-6 py-3 font-extrabold hover:bg-rotary-gold-dark transition"
              >
                Comprar un bono
              </a>
            )}
            {hayRotashop && (
              <Link
                href="/rotashop"
                className="rounded-full bg-white/15 hover:bg-white/25 px-6 py-3 font-bold transition"
              >
                Ver el Rotashop
              </Link>
            )}
          </div>
        </div>
      </section>

      <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-12 sm:gap-16">
        <Publicidades banners={banners} />

        {hayRotashop && (
          <section className="flex flex-col gap-4">
            <Titulo chico="Rotashop" grande="Lo que venden los clubes" />
            <p className="text-foreground/75 text-pretty max-w-3xl">
              Productos y subastas a beneficio. Lo que se recauda queda en el
              club que lo vende: el distrito no cobra nada en el medio.
            </p>
            <Carrusel etiqueta="productos del Rotashop">
              {/*
                Las subastas primero: tienen fecha de cierre y el producto
                no, asi que lo que se puede perder va adelante.
              */}
              {subastas.map((t) => (
                <TarjetaSubasta key={`s-${t.subasta.id}`} {...t} clase={enCarrusel} />
              ))}
              {productos.map((p) => (
                <TarjetaProducto key={`p-${p.id}`} p={p} clase={enCarrusel} />
              ))}
            </Carrusel>
            <p className="text-sm">
              <Link href="/rotashop" className="font-semibold text-rotary-azure hover:underline">
                Ver todo el Rotashop ›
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
                    <span className="text-xs sm:text-sm uppercase tracking-widest font-semibold text-foreground/75 first-letter:uppercase">
                      {formatArtDiaLargo(evento.inicioAt, anioActual)}
                      {!evento.todoElDia && ` · ${paraInputHora(evento.inicioAt)}`}
                    </span>
                    <span className="text-xl font-extrabold text-rotary-azure-dark text-balance group-hover:underline">
                      {evento.titulo}
                    </span>
                    {(evento.lugar || evento.localidad) && (
                      <span className="text-sm text-foreground/75">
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

        {/*
          El Informativo queda en una banda y no en una seccion con sus
          numeros: la revista y lo que el comite hace con lo donado son
          de /rotary/comite, y repetir acá el total aportado es tener el
          mismo dato en dos pantallas para que una envejezca.
        */}
        {edicion && (
          <Link
            href={rutaDeEdicion(edicion)}
            className="group rounded-3xl bg-white border border-rotary-ink/10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 hover:border-rotary-azure hover:shadow-lg transition"
          >
            <div className="flex-1 flex flex-col gap-1">
              <span className="text-xs uppercase tracking-widest font-semibold text-rotary-azure">
                El Informativo del comité · N.º {edicion.numero}
              </span>
              <span className="text-xl font-extrabold text-rotary-azure-dark text-balance group-hover:underline">
                {edicion.titulo}
              </span>
              <span className="text-sm text-foreground/75 text-pretty">
                Cómo viene cada club con sus aportes a La Fundación Rotaria y qué
                se está haciendo con esa plata.
              </span>
            </div>
            <span className="self-start sm:self-auto shrink-0 rounded-full bg-rotary-azure text-white px-5 py-2.5 font-bold group-hover:bg-rotary-azure-dark transition">
              Leer la edición ›
            </span>
          </Link>
        )}
      </div>
    </main>
  );
}

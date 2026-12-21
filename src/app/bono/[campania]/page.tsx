import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LogoInstitucion } from "@/components/LogoInstitucion";
import { ContadorBonos } from "@/components/ContadorBonos";
import { CuentaRegresiva } from "@/components/CuentaRegresiva";
import { GanadorDelSorteo } from "@/components/GanadorDelSorteo";
import { estadoDe, rangoDe, rutaDeCompra } from "@/lib/campanias";
import { campaniaDe, campaniaDelPanelPorSlug, organizaDe } from "@/lib/campanias-base";
import { ventasDe } from "@/lib/ventas-campania";
import { cierreDe } from "@/lib/cierre";
import { formatArtDayTime } from "@/lib/dates";
import { formatArs } from "@/lib/format";
import { porticoDeSeccion } from "@/components/SeccionCerrada";
import { ganadorPublicado } from "@/lib/sorteos";

/*
 * La pagina de cualquier bono dado de alta desde el panel.
 *
 * Es **una sola pagina para todas**: el PolioPlus y la camiseta tienen la
 * suya escrita a mano, con los parrafos que redactaron las instituciones y
 * las piezas que son de esa campaña y de ninguna otra. Lo que se carga en
 * el panel no tiene a nadie que le escriba eso, asi que se dibuja de lo
 * que el formulario sabe preguntar: el premio, el precio, los numeros, el
 * cierre, el sorteo, las fotos y los colores.
 *
 * Que el molde sea mas pobre que las dos a medida es a proposito y no una
 * etapa: una pantalla que se arma sola es la unica forma de que un club
 * abra su bono un martes sin esperar un deploy. Cuando una campaña
 * merezca su propia pagina, se le escribe, y esta sigue sirviendo para
 * las demas.
 *
 * Va en /bono/<slug> y no en la raiz: ahi no puede chocar nunca con
 * /rotary, /becas, /admin ni con una seccion que todavia no existe. Un
 * slug igual al de una seccion romperia esa seccion, y el que lo elige es
 * el que carga el bono.
 */

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/bono/[campania]">) {
  const { campania: slug } = await params;
  const campania = await campaniaDe(slug);
  if (!campania) return { title: "Bono solidario" };

  /*
   * El titulo y la bajada van tambien en openGraph: lo que WhatsApp pone
   * arriba de la imagen sale de ahi. Sin esto hereda los del layout raiz
   * —los del PolioPlus— y el link se comparte anunciando otra campaña.
   */
  const titulo = campania.titulo;
  const bajada = `${campania.bajada} Sorteamos ${campania.premio.toLowerCase()}.`;
  return {
    title: titulo,
    description: bajada,
    openGraph: {
      type: "website" as const,
      locale: "es_AR",
      url: campania.ruta,
      title: titulo,
      description: bajada,
    },
    twitter: { card: "summary_large_image" as const, title: titulo, description: bajada },
  };
}

export default async function PaginaDeBono({ params }: PageProps<"/bono/[campania]">) {
  // El porton: si esta seccion esta reservada y esta persona no entra,
  // en lugar de la pantalla va el cartel que dice para quien es. Ver
  // components/SeccionCerrada.tsx.
  const reservada = await porticoDeSeccion("rifas");
  if (reservada) return reservada;

  const { campania: slug } = await params;
  const campania = await campaniaDe(slug);
  if (!campania) notFound();

  /*
   * Una campaña sin publicar no existe para nadie de afuera: 404, no una
   * pagina que dice "proximamente". Es la misma regla que el Informativo
   * y el calendario, y existe para que el club pueda cargarla a medias
   * sin que el link ande circulando antes de que este lista. La portada
   * si la anuncia, y eso lo decide la portada.
   */
  if (!campania.publicada) notFound();

  const vendido = await ventasDe(campania.slug);
  const abierta = estadoDe(campania) === "abierta";
  const fila = await campaniaDelPanelPorSlug(campania.slug);

  /*
   * El cierre, para la cuenta regresiva. Se resuelve aca y no en el
   * navegador porque el instante y su version en palabras tienen que
   * salir del servidor: si cada uno los armara por su lado, el primer
   * dibujo no coincidiria y React reharia la pagina entera.
   */
  // Lo que se publico del sorteo, si ya se publico. Con memoria corta
  // adentro: la pagina es force-dynamic y esto es una consulta mas por
  // visita.
  const ganador = await ganadorPublicado(campania.slug);

  const cierre = cierreDe(campania);
  const cuenta = cierre
    ? {
        cierraEn: cierre.getTime(),
        // La pagina es force-dynamic: se dibuja de nuevo en cada visita,
        // asi que leer el reloj del servidor es justo lo que hace falta.
        // eslint-disable-next-line react-hooks/purity
        restante: cierre.getTime() - Date.now(),
        texto: formatArtDayTime(cierre),
      }
    : null;

  return (
    <main className="flex-1 flex flex-col">
      <section
        className="relative overflow-hidden text-white"
        style={{ background: campania.paleta.fondo, color: campania.paleta.texto }}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 w-80 h-80 rounded-full border-[24px] border-white/10"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -left-16 bottom-[-6rem] w-56 h-56 rounded-full border-[16px] border-white/10"
        />

        <div className="relative max-w-3xl w-full mx-auto px-4 pt-8 sm:pt-12 pb-12 sm:pb-16 flex flex-col items-center gap-5 text-center">
          {/* Los logos sobre una tarjeta blanca: casi ningun logo de club
              tiene version en blanco y sobre un fondo de color se pierde. */}
          <div className="flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-5 gap-y-3 bg-white rounded-2xl px-4 sm:px-5 py-3">
            {campania.instituciones.map((inst) => (
              <LogoInstitucion
                key={inst.logo}
                institucion={inst}
                alto={2}
                altoSm={3.5}
                priority
              />
            ))}
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight text-balance">
            {campania.titulo}
          </h1>
          <p
            className="text-lg sm:text-2xl font-extrabold"
            style={{ color: campania.paleta.acento }}
          >
            {campania.bajada}
          </p>

          <p className="bg-white/15 rounded-2xl px-5 py-3 text-base sm:text-xl font-extrabold text-balance">
            {formatArs(campania.precioArs)} por número · {campania.premio}
            {campania.premioDetalle && (
              <span className="block font-semibold text-sm sm:text-base opacity-90">
                {campania.premioDetalle}
              </span>
            )}
          </p>

          {/* Lejos del cierre no se dibuja; adentro de las ultimas 48
              horas es el reloj grande, que es cuando el apuro es real. */}
          {abierta && cuenta && (
            <CuentaRegresiva
              cierraEn={cuenta.cierraEn}
              restanteInicial={cuenta.restante}
              textoCierre={cuenta.texto}
              titulo="Últimas horas para comprar"
            />
          )}

          <ContadorBonos
            vendidos={vendido.bonos}
            total={campania.totalNumeros}
            recaudado={vendido.monto}
            acento={campania.paleta.acento}
            sobreColor
          />

          {abierta ? (
            <Link
              href={rutaDeCompra(campania)}
              style={{
                background: campania.paleta.acento,
                color: campania.paleta.acentoTexto,
              }}
              className="mt-1 rounded-full px-10 py-4 text-xl font-extrabold shadow-lg hover:brightness-95 transition"
            >
              Comprar mi número
            </Link>
          ) : (
            <p className="mt-1 rounded-full bg-white/20 px-8 py-3 text-lg font-bold">
              {cierre ? "La venta cerró" : "La venta abre en los próximos días"}
            </p>
          )}

          {campania.sorteo && (
            <p className="text-sm sm:text-base opacity-90">{campania.sorteo}</p>
          )}
        </div>
      </section>

      {/* El ganador va arriba de todo lo demas en cuanto se publica: el
          que entra despues del sorteo viene a eso y no a comprar. */}
      {ganador && (
        <GanadorDelSorteo
          ganador={ganador}
          fondo={campania.paleta.fondo}
          texto={campania.paleta.texto}
          acento={campania.paleta.acento}
        />
      )}

      {/* El premio, apenas se termina el hero: un bono se vende mostrando
          lo que se sortea. */}
      {campania.fotos && campania.fotos.length > 0 && (
        <section className="max-w-3xl w-full mx-auto px-4 pt-8 sm:pt-12">
          <div className="grid gap-4 sm:grid-cols-2">
            {campania.fotos.map((foto) => (
              <figure
                key={foto.src}
                className="bg-white rounded-2xl p-3 shadow-sm overflow-hidden"
              >
                <Image
                  src={foto.src}
                  alt={foto.alt}
                  width={foto.ancho}
                  height={foto.alto}
                  className="w-full h-auto rounded-xl"
                  sizes="(min-width: 640px) 440px, 92vw"
                />
              </figure>
            ))}
          </div>
        </section>
      )}

      <section className="max-w-3xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-8">
        <dl className="grid gap-3 sm:grid-cols-3">
          {[
            [
              "El premio",
              [campania.premio, campania.premioDetalle].filter(Boolean).join(" · "),
            ],
            [
              "Los números",
              `${campania.totalNumeros.toLocaleString("es-AR")}, del ${rangoDe(campania)}`,
            ],
            ["Cada número", formatArs(campania.precioArs)],
          ].map(([titulo, valor]) => (
            <div key={titulo} className="bg-white rounded-2xl px-4 py-3 shadow-sm">
              <dt className="text-xs uppercase tracking-wide text-foreground/60">{titulo}</dt>
              <dd className="font-semibold leading-snug">{valor}</dd>
            </div>
          ))}
        </dl>

        {/*
         * Quien organiza, con nombre. El que compra tiene derecho a saber
         * a quien le esta comprando antes de transferir, y en un bono de
         * un club eso no sale de ningun otro lado de la pantalla.
         */}
        <p className="text-sm text-foreground/70">
          Organiza {fila ? organizaDe(fila.titular) : "el Distrito 4921"}. El bono se
          paga por transferencia a la cuenta de {campania.cuenta.titular}: los datos
          para transferir y el lugar para subir el comprobante aparecen al final de la
          compra.
        </p>

        {/* A /bonos y no a la portada: las campañas se mudaron ahí cuando
            la portada pasó a ser la del comité, y este link se quedó
            apuntando a una pantalla que ya no es la lista. */}
        <Link href="/bonos" className="text-rotary-azure font-semibold hover:underline">
          ‹ Ver todas las campañas
        </Link>
      </section>
    </main>
  );
}

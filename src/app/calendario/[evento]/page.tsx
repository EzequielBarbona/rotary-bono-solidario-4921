import Link from "next/link";
import { notFound } from "next/navigation";
import {
  esFecha,
  eventoDeSlug,
  eventosPublicados,
  nombreDeModalidad,
  nombreDeRama,
  nombreDeTipo,
  yaPaso,
  type RenglonDeCronograma,
} from "@/lib/calendario";
import { formatArtDiaLargo, formatArtDate, paraInputHora } from "@/lib/dates";
import { AgregarAlCalendario } from "@/components/calendario/AgregarAlCalendario";
import { exigirSeccion } from "@/lib/secciones";
import { pesos } from "@/lib/pesos";
import {
  entradasTomadas,
  liberarInscripcionesVencidas,
  lugaresLibres,
} from "@/lib/inscripciones";

/*
 * Un evento del calendario, con su propia direccion.
 *
 * Tiene pagina propia y no solo una tarjeta en la lista porque este es el
 * link que alguien manda por WhatsApp: "la conferencia es acá". Sin
 * pagina propia habria que mandar el calendario entero y explicar cual
 * de los eventos es.
 */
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

export async function generateStaticParams() {
  // El porton: si esta seccion esta reservada y esta persona no
  // entra, contesta 404. Ver lib/secciones.ts.
  await exigirSeccion("calendario");

  const todos = await eventosPublicados();
  return todos.map((e) => ({ evento: e.slug }));
}

export async function generateMetadata({ params }: PageProps<"/calendario/[evento]">) {
  const { evento } = await params;
  const e = await eventoDeSlug(evento);
  if (!e || !e.publicado) return {};
  const cuando = formatArtDate(e.inicioAt);
  const donde = [e.lugar, e.localidad].filter(Boolean).join(", ");
  const bajada = donde ? `${cuando} · ${donde}` : cuando;
  const titulo = `${e.titulo} · Calendario del Distrito 4921`;
  return {
    title: titulo,
    description: bajada,
    openGraph: { type: "article" as const, locale: "es_AR", title: titulo, description: bajada },
  };
}

export default async function EventoPage({ params }: PageProps<"/calendario/[evento]">) {
  const { evento } = await params;
  const e = await eventoDeSlug(evento);
  // Un evento sin publicar da 404 y no una pagina vacia: desde afuera no
  // tiene que haber diferencia entre "no existe" y "todavia no se mostro".
  if (!e || !e.publicado) notFound();

  const anioActual = new Date().getUTCFullYear();
  const hora = e.todoElDia ? null : paraInputHora(e.inicioAt);
  const horaFin = e.finAt && !e.todoElDia ? paraInputHora(e.finAt) : null;
  const mismoDia = e.finAt ? dia(e.finAt) === dia(e.inicioAt) : true;
  const paso = yaPaso(e);

  /*
   * El cupo se cuenta solo cuando el evento toma inscripciones aca: en
   * un evento al que se va sin anotarse, esto seria una consulta de mas
   * en cada visita para no mostrar nada.
   */
  let libres: number | null = null;
  if (e.inscripcion === "PROPIA" && !paso) {
    await liberarInscripcionesVencidas();
    libres = lugaresLibres(e.cupo, await entradasTomadas(e.id));
  }

  return (
    <main className="flex-1 flex flex-col">
      <header className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-3xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-3">
          <Link
            href="/calendario"
            className="text-sm font-semibold text-rotary-gold hover:underline self-start"
          >
            ← Calendario del distrito
          </Link>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            {e.titulo}
          </h1>
          <p className="text-base sm:text-lg opacity-90 first-letter:uppercase">
            {formatArtDiaLargo(e.inicioAt, anioActual)}
            {hora && ` a las ${hora}`}
            {!mismoDia && e.finAt && ` al ${formatArtDiaLargo(e.finAt, anioActual)}`}
            {mismoDia && horaFin && ` hasta las ${horaFin}`}
          </p>
          {(esFecha(e) || e.ramas.length > 0 || e.modalidad !== "PRESENCIAL") && (
            <ul className="flex flex-wrap gap-2">
              {esFecha(e) && (
                <li className="rounded-full bg-rotary-gold text-rotary-ink px-3 py-1 text-sm font-bold">
                  {nombreDeTipo(e.tipo)}
                </li>
              )}
              {e.ramas.map((rama) => (
                <li
                  key={rama}
                  className="rounded-full bg-white/15 px-3 py-1 text-sm font-semibold"
                >
                  {nombreDeRama(rama)}
                </li>
              ))}
              {!esFecha(e) && e.modalidad !== "PRESENCIAL" && (
                <li className="rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
                  {nombreDeModalidad(e.modalidad)}
                </li>
              )}
            </ul>
          )}
          {paso && (
            <p className="self-start rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
              Este evento ya pasó
            </p>
          )}
        </div>
      </header>

      <div className="max-w-3xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-8">
        {/*
          La inscripcion va arriba de todo y no al final: es lo que la
          persona vino a hacer, y abajo del cronograma de una conferencia
          de dos dias no la encuentra nadie.
        */}
        {!paso && e.inscripcion === "EXTERNA" && e.inscripcionUrl && (
          <a
            href={e.inscripcionUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="self-start rounded-full bg-rotary-gold px-6 py-3 font-extrabold text-rotary-ink hover:brightness-95"
          >
            Anotarme ›
          </a>
        )}

        {!paso && e.inscripcion === "PROPIA" && (
          <section className="rounded-2xl border-2 border-rotary-gold bg-rotary-gold/10 p-5 flex flex-col gap-3">
            <h2 className="font-extrabold text-rotary-ink">
              {e.precioArs > 0
                ? `Entrada: ${pesos(e.precioArs)} por persona`
                : "Hay que anotarse, y es gratis"}
            </h2>
            {libres !== null && (
              <p className="text-sm text-foreground/80">
                {libres === 0
                  ? "Ya no quedan lugares."
                  : libres === 1
                    ? "Queda un solo lugar."
                    : `Quedan ${libres} lugares de ${e.cupo}.`}
              </p>
            )}
            {e.inscripcionHastaAt && libres !== 0 && (
              <p className="text-sm text-foreground/80">
                Se puede anotar hasta el{" "}
                {formatArtDiaLargo(e.inscripcionHastaAt, anioActual)}.
              </p>
            )}
            {libres !== 0 && (
              <Link
                href={`/calendario/${e.slug}/inscribirme`}
                className="self-start rounded-full bg-rotary-azure px-6 py-3 font-extrabold text-white hover:bg-rotary-azure-dark"
              >
                Anotarme ›
              </Link>
            )}
          </section>
        )}

        {e.enlace && (
          <a
            href={e.enlace}
            target="_blank"
            rel="noopener noreferrer"
            className="self-start rounded-full bg-rotary-azure px-5 py-2.5 font-bold text-white hover:bg-rotary-azure-dark"
          >
            {/* En una mixta el link tambien es por donde se entra, no un
                formulario: solo en la presencial pura el link es "otra
                cosa" y conviene no prometer una reunion. */}
            {!esFecha(e) && e.modalidad !== "PRESENCIAL"
              ? "Entrar a la reunión"
              : "Abrir el link"}{" "}
            ›
          </a>
        )}

        {(e.lugar || e.direccion || e.localidad) && (
          <section className="rounded-2xl border border-rotary-ink/10 bg-white p-5 flex flex-col gap-1">
            <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
              Dónde
            </h2>
            {e.lugar && <p className="font-bold text-rotary-ink">{e.lugar}</p>}
            {e.direccion && <p className="text-foreground/75">{e.direccion}</p>}
            {(e.localidad || e.provincia) && (
              <p className="text-foreground/75">
                {[e.localidad, e.provincia].filter(Boolean).join(", ")}
              </p>
            )}
          </section>
        )}

        {e.descripcion && (
          <section className="flex flex-col gap-3">
            {e.descripcion
              .split(/\n\s*\n/)
              .map((p) => p.trim())
              .filter(Boolean)
              .map((parrafo, i) => (
                <p key={i} className="text-foreground/85 text-pretty leading-relaxed">
                  {parrafo}
                </p>
              ))}
          </section>
        )}

        {e.cronograma.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
              Cronograma
            </h2>
            {agruparPorDia(e.cronograma).map((dia) => (
              <div key={dia.clave} className="flex flex-col gap-2">
                {/* El dia solo se escribe cuando el cronograma cruza mas
                    de uno: en un evento de una tarde, repetirlo en cada
                    renglon es ruido. */}
                {dia.mostrarDia && (
                  <h3 className="font-bold text-rotary-ink/80 first-letter:uppercase">
                    {formatArtDiaLargo(dia.renglones[0].desdeAt, anioActual)}
                  </h3>
                )}
                <ul className="flex flex-col gap-2">
                  {dia.renglones.map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-col gap-0.5 rounded-2xl border border-rotary-ink/10 bg-white p-4 sm:flex-row sm:gap-4"
                    >
                      <span className="shrink-0 font-bold tabular-nums text-rotary-azure-dark sm:w-28">
                        {paraInputHora(r.desdeAt)}
                        {r.hastaAt && ` a ${paraInputHora(r.hastaAt)}`}
                      </span>
                      <span className="flex flex-col">
                        <span className="font-semibold text-rotary-ink">{r.titulo}</span>
                        {r.detalle && (
                          <span className="text-sm text-foreground/70 text-pretty">
                            {r.detalle}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        {!paso && <AgregarAlCalendario slug={e.slug} titulo={e.titulo} />}

        {e.habilitaRetiro && !paso && (
          <section className="rounded-2xl border border-rotary-azure/30 bg-rotary-azure/5 p-5 flex flex-col gap-2">
            <h2 className="font-bold text-rotary-azure-dark">
              Acá se puede retirar lo que compraste en la tienda
            </h2>
            <p className="text-sm text-foreground/80 text-pretty">
              Al comprar, elegí &ldquo;retirar en un evento&rdquo; y después este evento.
              Cada club decide si ofrece esta entrega para sus productos.
              {e.retiroHastaAt && (
                <> Se puede elegir hasta el {formatArtDate(e.retiroHastaAt)}.</>
              )}
            </p>
          </section>
        )}
      </div>
    </main>
  );
}

/** Los renglones del cronograma partidos por dia, en orden. */
function agruparPorDia(renglones: RenglonDeCronograma[]) {
  const dias: { clave: string; renglones: RenglonDeCronograma[]; mostrarDia: boolean }[] = [];
  for (const r of renglones) {
    const clave = dia(r.desdeAt);
    const ultimo = dias[dias.length - 1];
    if (ultimo?.clave === clave) ultimo.renglones.push(r);
    else dias.push({ clave, renglones: [r], mostrarDia: false });
  }
  return dias.map((d) => ({ ...d, mostrarDia: dias.length > 1 }));
}

/** El dia en huso argentino, para saber si el fin es otro dia. */
const dia = (d: Date) => new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

import Link from "next/link";
import { notFound } from "next/navigation";
import { eventoDeSlug, eventosPublicados, yaPaso } from "@/lib/calendario";
import { formatArtDiaLargo, formatArtDate, paraInputHora } from "@/lib/dates";

/*
 * Un evento del calendario, con su propia direccion.
 *
 * Tiene pagina propia y no solo una tarjeta en la lista porque este es el
 * link que alguien manda por WhatsApp: "la conferencia es acá". Sin
 * pagina propia habria que mandar el calendario entero y explicar cual
 * de los eventos es.
 */
export const revalidate = 600;

export async function generateStaticParams() {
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
          {paso && (
            <p className="self-start rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
              Este evento ya pasó
            </p>
          )}
        </div>
      </header>

      <div className="max-w-3xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-8">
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

/** El dia en huso argentino, para saber si el fin es otro dia. */
const dia = (d: Date) => new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

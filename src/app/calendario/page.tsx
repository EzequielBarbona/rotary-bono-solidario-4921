import Link from "next/link";
import { eventosPublicados, yaPaso, type Evento } from "@/lib/calendario";
import {
  claveDeMesArt,
  formatArtDiaLargo,
  formatArtMes,
  paraInputHora,
} from "@/lib/dates";

/*
 * El calendario del distrito: lo que viene primero y lo que ya paso
 * despues, agrupado por mes.
 *
 * Agrupado por mes y no en una grilla de almanaque a proposito: el
 * distrito tiene unos pocos eventos grandes por año, no treinta por mes.
 * Un almanaque de celular para cuatro eventos es una pantalla con mucho
 * dibujo y poca informacion, y se lee peor en un telefono.
 */

const TITULO = "Calendario del Distrito 4921";
const BAJADA =
  "Las conferencias, capacitaciones, asambleas y fechas importantes del distrito, con el lugar y la hora de cada una.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: { type: "website" as const, locale: "es_AR", title: TITULO, description: BAJADA },
};

/** Igual que el Informativo: se rearma cada diez minutos. */
export const revalidate = 600;

export default async function CalendarioPage() {
  const todos = await eventosPublicados();
  const ahora = new Date();
  const proximos = todos.filter((e) => !yaPaso(e, ahora));
  // Del mas reciente al mas viejo: a lo que ya paso se le busca lo de la
  // semana pasada, no lo de hace tres años.
  const pasados = todos.filter((e) => yaPaso(e, ahora)).reverse();

  return (
    <main className="flex-1 flex flex-col">
      <header className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-4xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col items-center gap-3 text-center">
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold">
            Distrito 4921
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            Calendario
          </h1>
          <p className="max-w-2xl text-base sm:text-lg opacity-90 text-pretty">{BAJADA}</p>
        </div>
      </header>

      <div className="max-w-4xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-10">
        {proximos.length === 0 ? (
          <p className="text-center text-foreground/70 text-pretty">
            Todavía no hay eventos cargados. En cuanto el distrito confirme las fechas del
            año rotario, aparecen acá.
          </p>
        ) : (
          <PorMes titulo="Lo que viene" eventos={proximos} />
        )}

        {pasados.length > 0 && (
          <details className="rounded-3xl border border-rotary-ink/10 bg-white p-5 sm:p-7">
            <summary className="cursor-pointer text-sm uppercase tracking-widest font-semibold text-rotary-azure">
              Eventos que ya pasaron
            </summary>
            <div className="pt-6">
              <PorMes eventos={pasados} />
            </div>
          </details>
        )}
      </div>
    </main>
  );
}

function PorMes({ titulo, eventos }: { titulo?: string; eventos: Evento[] }) {
  const meses: { clave: string; nombre: string; eventos: Evento[] }[] = [];
  for (const e of eventos) {
    const clave = claveDeMesArt(e.inicioAt);
    const ultimo = meses[meses.length - 1];
    if (ultimo?.clave === clave) ultimo.eventos.push(e);
    else meses.push({ clave, nombre: formatArtMes(e.inicioAt), eventos: [e] });
  }

  return (
    <section className="flex flex-col gap-8">
      {titulo && (
        <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
          {titulo}
        </h2>
      )}
      {meses.map((mes) => (
        <div key={mes.clave} className="flex flex-col gap-3">
          <h3 className="text-lg font-bold text-rotary-ink/80 first-letter:uppercase">
            {mes.nombre}
          </h3>
          <ul className="flex flex-col gap-3">
            {mes.eventos.map((e) => (
              <li key={e.id}>
                <TarjetaDeEvento evento={e} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function TarjetaDeEvento({ evento }: { evento: Evento }) {
  const anioActual = new Date().getUTCFullYear();
  const dias = [formatArtDiaLargo(evento.inicioAt, anioActual)];
  if (evento.finAt && claveDiaria(evento.finAt) !== claveDiaria(evento.inicioAt)) {
    dias.push(formatArtDiaLargo(evento.finAt, anioActual));
  }
  const cuando = dias.join(" al ");
  const hora = evento.todoElDia ? null : paraInputHora(evento.inicioAt);
  const donde = [evento.lugar, evento.direccion, evento.localidad]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      href={`/calendario/${evento.slug}`}
      className="group block rounded-2xl bg-white border border-rotary-ink/10 p-5 hover:border-rotary-azure hover:shadow-lg transition"
    >
      <p className="text-xs sm:text-sm uppercase tracking-widest font-semibold text-foreground/55 first-letter:uppercase">
        {cuando}
        {hora && ` · ${hora}`}
      </p>
      <h4 className="pt-1 text-xl sm:text-2xl font-extrabold text-rotary-azure-dark text-balance group-hover:underline">
        {evento.titulo}
      </h4>
      {donde && <p className="pt-1 text-sm text-foreground/70 text-pretty">{donde}</p>}
      {evento.habilitaRetiro && (
        <p className="pt-2 text-sm font-semibold text-rotary-azure">
          Acá se puede retirar lo que compraste en la tienda
        </p>
      )}
    </Link>
  );
}

/** El dia de una fecha en huso argentino, para saber si son dos dias distintos. */
const claveDiaria = (d: Date) =>
  new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

import Link from "next/link";
import {
  eventosPublicados,
  nombreDeModalidad,
  yaPaso,
  type Evento,
} from "@/lib/calendario";
import {
  claveDeMesArt,
  formatArtDiaLargo,
  formatArtMes,
  paraInputHora,
} from "@/lib/dates";
import { ListaDeEventos, type EventoEnLista } from "@/components/calendario/ListaDeEventos";
import { Suscribirse } from "@/components/calendario/Suscribirse";
import { raffleConfig } from "@/lib/config";
import { porticoDeSeccion } from "@/components/SeccionCerrada";

/*
 * El calendario del distrito: lo que viene primero y lo que ya paso
 * despues, agrupado por mes y filtrable por rama y por tipo.
 *
 * Agrupado por mes y no en una grilla de almanaque a proposito: el
 * distrito tiene unos pocos eventos grandes por año, no treinta por mes.
 * Un almanaque de celular para cuatro eventos es una pantalla con mucho
 * dibujo y poca informacion, y se lee peor en un telefono.
 *
 * El filtrado es en el navegador y no en el servidor: son decenas de
 * filas, no miles, y asi tocar un filtro es instantaneo y no una vuelta
 * al servidor con la pagina parpadeando.
 */

const TITULO = "Calendario del Distrito 4921";
const BAJADA =
  "Las conferencias, capacitaciones y asambleas del distrito, y las fechas límite para postularse o inscribirse.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: { type: "website" as const, locale: "es_AR", title: TITULO, description: BAJADA },
};

/** Igual que el Informativo: se rearma cada diez minutos. */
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

export default async function CalendarioPage() {
  // El porton: si esta seccion esta reservada y esta persona no entra,
  // en lugar de la pantalla va el cartel que dice para quien es. Ver
  // components/SeccionCerrada.tsx.
  const reservada = await porticoDeSeccion("calendario");
  if (reservada) return reservada;

  const todos = await eventosPublicados();
  const ahora = new Date();
  const anioActual = ahora.getUTCFullYear();

  const paraLista = (e: Evento): EventoEnLista => ({
    id: e.id,
    slug: e.slug,
    titulo: e.titulo,
    tipo: e.tipo,
    ramas: e.ramas,
    mes: formatArtMes(e.inicioAt),
    claveDeMes: claveDeMesArt(e.inicioAt),
    cuando: formatArtDiaLargo(e.inicioAt, anioActual),
    hora: e.todoElDia ? null : paraInputHora(e.inicioAt),
    donde:
      [e.lugar, e.direccion, e.localidad].filter(Boolean).join(" · ") || null,
    // En un evento presencial no se aclara: es lo que se espera. Lo que
    // hay que avisar es cuando se puede entrar desde la casa.
    modalidad:
      e.tipo === "EVENTO" && e.modalidad !== "PRESENCIAL"
        ? nombreDeModalidad(e.modalidad)
        : null,
    habilitaRetiro: e.habilitaRetiro,
  });

  const proximos = todos.filter((e) => !yaPaso(e, ahora)).map(paraLista);
  // Del mas reciente al mas viejo: a lo que ya paso se le busca lo de la
  // semana pasada, no lo de hace tres años.
  const pasados = todos
    .filter((e) => yaPaso(e, ahora))
    .reverse()
    .map(paraLista);

  return (
    <main className="flex-1 flex flex-col">
      <header className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-4xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col items-center gap-3 text-center">
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold-claro">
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
          <p className="text-center text-foreground/75 text-pretty">
            Todavía no hay eventos cargados. En cuanto el distrito confirme las fechas del
            año rotario, aparecen acá.
          </p>
        ) : (
          <section className="flex flex-col gap-4">
            <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
              Lo que viene
            </h2>
            <ListaDeEventos eventos={proximos} conFiltros />
          </section>
        )}

        {pasados.length > 0 && (
          <details className="rounded-3xl border border-rotary-ink/10 bg-white p-5 sm:p-7">
            <summary className="cursor-pointer text-sm uppercase tracking-widest font-semibold text-rotary-azure">
              Lo que ya pasó
            </summary>
            <div className="pt-6">
              <ListaDeEventos eventos={pasados} conFiltros={false} />
            </div>
          </details>
        )}

        <Suscribirse url={`${raffleConfig.siteUrl}/calendario.ics`} />

        <p className="text-sm text-foreground/75">
          <Link href="/" className="font-semibold text-rotary-azure hover:underline">
            ← Volver a la portada
          </Link>
        </p>
      </div>
    </main>
  );
}

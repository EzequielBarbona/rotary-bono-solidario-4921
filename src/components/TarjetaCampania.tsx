import Link from "next/link";
import { LogoInstitucion } from "@/components/LogoInstitucion";
import { formatArs } from "@/lib/format";
import { formatArtDayTime } from "@/lib/dates";
import {
  ETIQUETA_ESTADO,
  estadoDe,
  rangoDe,
  type Campania,
  type EstadoCampania,
} from "@/lib/campanias";
import type { Vendido } from "@/lib/ventas-campania";

/*
 * La tarjeta de una campaña de bonos.
 *
 * Vivia dentro de la portada, cuando la portada eran las campañas. Ahora
 * el sitio es del Comite de La Fundacion Rotaria y las campañas son una
 * seccion mas: la tarjeta se usa en la portada (solo las que estan
 * abiertas) y en /bonos (todas, incluidas las que ya cerraron).
 */

const ESTILO_ETIQUETA: Record<EstadoCampania, string> = {
  abierta: "bg-emerald-700 text-white",
  proxima: "bg-white/25 text-white",
  cerrada: "bg-white/20 text-white/90",
};

function Etiqueta({ estado }: { estado: EstadoCampania }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs sm:text-sm font-bold uppercase tracking-wide ${ESTILO_ETIQUETA[estado]}`}
    >
      {/* El punto late solo en la que se puede comprar ahora. */}
      <span
        aria-hidden
        className={`w-2 h-2 rounded-full ${
          estado === "abierta" ? "bg-white animate-pulse" : "bg-white/70"
        }`}
      />
      {ETIQUETA_ESTADO[estado]}
    </span>
  );
}

export function TarjetaCampania({
  campania,
  vendido,
  nivel: Titulo = "h3",
}: {
  campania: Campania;
  vendido: Vendido | undefined;
  /** En la portada cuelga de un titulo de seccion; en /bonos, no. */
  nivel?: "h2" | "h3";
}) {
  const estado = estadoDe(campania);
  const abierta = estado === "abierta";
  const proxima = estado === "proxima";
  const porcentaje = vendido
    ? Math.min(100, Math.round((vendido.bonos / campania.totalNumeros) * 100))
    : 0;

  const contenido = (
    <article
      style={{ background: campania.paleta.fondo, color: campania.paleta.texto }}
      className={`relative overflow-hidden rounded-3xl h-full p-6 sm:p-8 flex flex-col gap-5 shadow-lg transition ${
        proxima ? "" : "group-hover:shadow-2xl group-hover:-translate-y-1"
      }`}
    >
      {/* Las mismas ruedas que la home de la campaña, de marca de agua. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-20 -top-20 w-64 h-64 rounded-full border-[20px] border-white/10"
      />

      <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <Etiqueta estado={estado} />
        {!proxima && (
          <span className="text-xs sm:text-sm font-semibold opacity-80 whitespace-nowrap">
            {abierta ? "Comprar ›" : "Ver la campaña ›"}
          </span>
        )}
      </div>

      <div className="relative flex flex-wrap items-center gap-x-4 gap-y-3 bg-white rounded-2xl px-4 py-3">
        {campania.instituciones.map((inst) => (
          <LogoInstitucion key={inst.logo} institucion={inst} alto={2} altoSm={2.75} />
        ))}
      </div>

      <div className="relative flex flex-col gap-2">
        <Titulo className="text-2xl sm:text-3xl font-extrabold leading-tight text-balance">
          {campania.titulo}
        </Titulo>
        <p className="text-sm sm:text-base opacity-90 text-pretty">{campania.bajada}</p>
      </div>

      <dl className="relative grid grid-cols-2 gap-3 text-sm">
        <div className="bg-white/15 rounded-xl px-3 py-2">
          <dt className="opacity-80 text-xs uppercase tracking-wide">Premio</dt>
          <dd className="font-semibold leading-snug">
            {campania.premio}
            {campania.premioDetalle && (
              <span className="block font-normal opacity-80">{campania.premioDetalle}</span>
            )}
          </dd>
        </div>
        <div className="bg-white/15 rounded-xl px-3 py-2">
          <dt className="opacity-80 text-xs uppercase tracking-wide">Números</dt>
          <dd className="font-semibold leading-snug">
            {campania.totalNumeros.toLocaleString("es-AR")}, del {rangoDe(campania)}
          </dd>
        </div>
      </dl>

      <div className="relative mt-auto flex flex-col gap-3">
        {/* Lo vendido solo donde hubo venta: una barra en cero no informa. */}
        {vendido && vendido.bonos > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">
                {vendido.bonos.toLocaleString("es-AR")} de{" "}
                {campania.totalNumeros.toLocaleString("es-AR")} bonos
              </span>
              <span className="opacity-90">{formatArs(vendido.monto)}</span>
            </div>
            <div className="h-2 rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${porcentaje}%`, background: campania.paleta.acento }}
              />
            </div>
          </div>
        )}

        <p className="text-sm opacity-90">
          {campania.sorteo ??
            (campania.cierreAt
              ? `La venta cierra el ${formatArtDayTime(new Date(campania.cierreAt))}`
              : "Fecha de sorteo a confirmar")}
        </p>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span
            style={{ background: campania.paleta.acento, color: campania.paleta.acentoTexto }}
            className="rounded-full px-4 py-2 font-extrabold text-lg"
          >
            {formatArs(campania.precioArs)}
            <span className="font-semibold text-sm"> por número</span>
          </span>
          {proxima && (
            <span className="text-sm font-semibold opacity-90">
              Abre la venta en los próximos días
            </span>
          )}
        </div>
      </div>
    </article>
  );

  // Una campaña sin publicar se anuncia pero no se puede abrir: no hay
  // pagina que mostrar todavia.
  if (proxima) return <div className="h-full">{contenido}</div>;

  return (
    <Link href={campania.ruta} className="group block h-full">
      {contenido}
    </Link>
  );
}

/** Lo vendido por cada campaña, para dibujar las barras. */
export const ORDEN_ESTADO: Record<EstadoCampania, number> = {
  abierta: 0,
  proxima: 1,
  cerrada: 2,
};

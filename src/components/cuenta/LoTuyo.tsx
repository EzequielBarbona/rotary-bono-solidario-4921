import Link from "next/link";
import { pesos } from "@/lib/pesos";
import { formatArtDate, formatArtDiaLargo } from "@/lib/dates";
import { modalidad } from "@/lib/subastas-tipos";
import type { LoTuyo as LoTuyoDeLaPersona } from "@/lib/mi-cuenta";

/*
 * Lo que la persona compro, pidio, oferto y a que se anoto.
 *
 * Cada fila es un link al comprobante que ya existia —la orden, el
 * pedido, la entrada, la subasta—, no una copia de lo que dicen esas
 * pantallas: lo que hace falta aca es encontrarlos. Antes de esto, el que
 * cerraba la pestaña del comprobante se quedaba sin forma de volver.
 *
 * Es un componente del servidor: no hay nada que tocar, y asi no se
 * manda al navegador una pantalla entera de datos de una persona.
 */

/*
 * Como se le dice a cada estado, del lado del que compro.
 *
 * PENDIENTE son dos cosas distintas para el que esta mirando: si
 * todavia no subio la captura, la pelota la tiene el; si ya la subio,
 * esta esperando que alguien la mire. Un solo texto para las dos deja al
 * que ya transfirio creyendo que le falta hacer algo.
 */
const DICE_EL_BONO = {
  PENDIENTE: { texto: "Falta pagar", tono: "espera" },
  PAGADO: { texto: "Pagado", tono: "bien" },
  EXPIRADO: { texto: "Venció", tono: "frio" },
  CANCELADO: { texto: "Cancelada", tono: "frio" },
} as const;

const DICE_EL_PEDIDO = {
  PENDIENTE: { texto: "Falta pagar", tono: "espera" },
  PAGADO: { texto: "Pagado", tono: "bien" },
  EN_PREPARACION: { texto: "En preparación", tono: "bien" },
  ENVIADO: { texto: "Enviado", tono: "bien" },
  ENTREGADO: { texto: "Entregado", tono: "bien" },
  CANCELADO: { texto: "Cancelado", tono: "frio" },
  EXPIRADO: { texto: "Venció", tono: "frio" },
  DEVUELTO: { texto: "Devuelto", tono: "frio" },
} as const;

const DICE_LA_ENTRADA = {
  PENDIENTE: { texto: "Falta pagar", tono: "espera" },
  CONFIRMADA: { texto: "Entrada lista", tono: "bien" },
  CANCELADA: { texto: "Cancelada", tono: "frio" },
  EXPIRADA: { texto: "Venció", tono: "frio" },
} as const;

/** El PENDIENTE de quien ya mando la captura. */
const MIRANDOLO = { texto: "Lo están mirando", tono: "espera" } as const;

const TONOS = {
  bien: "bg-emerald-50 text-emerald-800 border-emerald-200",
  espera: "bg-amber-50 text-amber-900 border-amber-200",
  frio: "bg-rotary-ink/5 text-rotary-ink/60 border-rotary-ink/10",
  gana: "bg-rotary-gold/15 text-rotary-ink border-rotary-gold/40",
} as const;

function Pastilla({
  texto,
  tono,
}: {
  texto: string;
  tono: keyof typeof TONOS;
}) {
  return (
    <span
      className={`shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full border ${TONOS[tono]}`}
    >
      {texto}
    </span>
  );
}

function Grupo({
  titulo,
  deMas,
  children,
}: {
  titulo: string;
  deMas: number;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-bold text-rotary-ink/70 uppercase tracking-wide">
        {titulo}
      </h3>
      <ul className="flex flex-col gap-2">{children}</ul>
      {deMas > 0 && (
        <p className="text-xs text-rotary-ink/50">
          {deMas === 1
            ? "Hay uno más, más viejo que estos."
            : `Hay ${deMas} más, más viejos que estos.`}
        </p>
      )}
    </div>
  );
}

const FILA =
  "block border border-rotary-ink/10 rounded-xl p-3 hover:border-rotary-azure/40 hover:bg-rotary-azure/5 transition-colors";

export function LoTuyo({ lo }: { lo: LoTuyoDeLaPersona }) {
  // El año solo se escribe cuando no es el que corre: "viernes 14 de
  // mayo" se lee mejor, y el del año que viene tiene que decirlo.
  const esteAnio = new Date().getFullYear();

  return (
    <div className="flex flex-col gap-5">
      {lo.bonos.items.length > 0 && (
        <Grupo titulo="Bonos" deMas={lo.bonos.deMas}>
          {lo.bonos.items.map((b) => {
            const dice =
              b.estado === "PENDIENTE" && b.conComprobante
                ? MIRANDOLO
                : DICE_EL_BONO[b.estado];
            return (
              <li key={b.id}>
                <Link href={`/orden/${b.id}`} className={FILA}>
                  <span className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                    <span className="font-semibold text-rotary-ink">
                      {b.campania}
                    </span>
                    <Pastilla texto={dice.texto} tono={dice.tono} />
                  </span>
                  <span className="block text-sm text-rotary-ink/70">
                    {b.cantidad === 1 ? "1 número" : `${b.cantidad} números`}
                    {" · "}
                    {pesos(b.totalArs)}
                    {" · "}
                    {formatArtDate(b.creadoAt)}
                  </span>
                  {/*
                    * Los numeros van en la fila y no adentro del
                    * comprobante nada mas: es lo primero que la persona
                    * viene a mirar cuando se acerca el sorteo.
                    */}
                  {b.numeros.length > 0 && (
                    <span className="block text-sm font-mono text-rotary-azure">
                      {b.numeros.join(" · ")}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </Grupo>
      )}

      {lo.pedidos.items.length > 0 && (
        <Grupo titulo="Rotashop" deMas={lo.pedidos.deMas}>
          {lo.pedidos.items.map((p) => {
            const dice =
              p.estado === "PENDIENTE" && p.conComprobante
                ? MIRANDOLO
                : DICE_EL_PEDIDO[p.estado];
            return (
              <li key={p.id}>
                <Link href={`/pedido/${p.id}`} className={FILA}>
                  <span className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                    <span className="font-semibold text-rotary-ink">
                      Pedido #{p.id}
                    </span>
                    <Pastilla texto={dice.texto} tono={dice.tono} />
                  </span>
                  <span className="block text-sm text-rotary-ink/70">
                    {p.articulos.join(", ") || "—"}
                  </span>
                  <span className="block text-sm text-rotary-ink/70">
                    {pesos(p.totalArs)} · {formatArtDate(p.creadoAt)}
                  </span>
                </Link>
              </li>
            );
          })}
        </Grupo>
      )}

      {lo.entradas.items.length > 0 && (
        <Grupo titulo="Eventos" deMas={lo.entradas.deMas}>
          {lo.entradas.items.map((e) => {
            const dice =
              e.estado === "PENDIENTE" && e.conComprobante
                ? MIRANDOLO
                : DICE_LA_ENTRADA[e.estado];
            return (
              <li key={e.id}>
                <Link href={`/inscripcion/${e.id}`} className={FILA}>
                  <span className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                    <span className="font-semibold text-rotary-ink">
                      {e.evento.titulo}
                    </span>
                    <Pastilla
                      texto={e.llego ? "Llegaste" : dice.texto}
                      tono={e.llego ? "bien" : dice.tono}
                    />
                  </span>
                  <span className="block text-sm text-rotary-ink/70">
                    {formatArtDiaLargo(e.evento.inicioAt, esteAnio)}
                    {" · "}
                    {e.cantidad === 1 ? "1 lugar" : `${e.cantidad} lugares`}
                    {e.totalArs > 0 && ` · ${pesos(e.totalArs)}`}
                  </span>
                </Link>
              </li>
            );
          })}
        </Grupo>
      )}

      {lo.ofertas.items.length > 0 && (
        <Grupo titulo="Subastas" deMas={lo.ofertas.deMas}>
          {lo.ofertas.items.map((o) => (
            <li key={o.subasta.slug}>
              <Link href={`/subastas/${o.subasta.slug}`} className={FILA}>
                <span className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                  <span className="font-semibold text-rotary-ink">
                    {o.subasta.titulo}
                  </span>
                  {o.gano ? (
                    <Pastilla texto="Ganaste" tono="gana" />
                  ) : o.subasta.estado === "ADJUDICADA" ? (
                    <Pastilla texto="Adjudicada" tono="frio" />
                  ) : o.subasta.estado === "CANCELADA" ? (
                    <Pastilla texto="Cancelada" tono="frio" />
                  ) : o.subasta.estado === "CERRADA" ? (
                    <Pastilla texto="Cerró, falta adjudicar" tono="espera" />
                  ) : o.vaGanando === true ? (
                    <Pastilla texto="Vas ganando" tono="bien" />
                  ) : o.vaGanando === false ? (
                    <Pastilla texto="Te pasaron" tono="espera" />
                  ) : (
                    <Pastilla texto="Ofertaste" tono="espera" />
                  )}
                </span>
                <span className="block text-sm text-rotary-ink/70">
                  {o.montoArs === null
                    ? "Tu oferta quedó anulada"
                    : `Tu oferta: ${pesos(o.montoArs)}`}
                  {o.veces > 1 && ` · ofertaste ${o.veces} veces`}
                  {o.aPagarArs !== null && ` · pagás ${pesos(o.aPagarArs)}`}
                </span>
                <span className="block text-sm text-rotary-ink/60">
                  {modalidad(o.subasta.modalidad).nombre}
                  {" · "}
                  {o.subasta.estado === "PUBLICADA"
                    ? `cierra el ${formatArtDate(o.subasta.cierraAt)}`
                    : `cerró el ${formatArtDate(o.subasta.cierraAt)}`}
                </span>
              </Link>
            </li>
          ))}
        </Grupo>
      )}
    </div>
  );
}

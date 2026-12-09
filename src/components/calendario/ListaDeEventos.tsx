"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { RAMAS, TIPOS, type Rama, type TipoEvento } from "@/lib/calendario-tipos";

/**
 * Un evento ya listo para dibujar.
 *
 * Las fechas vienen formateadas desde el servidor y no como Date: el
 * formateo lleva el huso argentino pegado, y hacerlo en el navegador le
 * mostraria a cada visitante la hora de su propio telefono. Alguien
 * mirando desde España veria la conferencia tres horas antes.
 */
export type EventoEnLista = {
  id: number;
  slug: string;
  titulo: string;
  tipo: TipoEvento;
  ramas: Rama[];
  /** "mayo de 2027", para el titulo del grupo. */
  mes: string;
  claveDeMes: string;
  /** "viernes 14 de mayo de 2027", ya con el año si no es el que corre. */
  cuando: string;
  /** "18:30", o null si dura todo el dia. */
  hora: string | null;
  donde: string | null;
  modalidad: string | null;
  habilitaRetiro: boolean;
};

const CHIP =
  "rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap";

export function ListaDeEventos({
  eventos,
  conFiltros,
}: {
  eventos: EventoEnLista[];
  /** Los pasados no llevan filtros: son pocos y se miran de corrido. */
  conFiltros: boolean;
}) {
  const [ramas, setRamas] = useState<Rama[]>([]);
  const [tipos, setTipos] = useState<TipoEvento[]>([]);

  const alternar = <T,>(lista: T[], valor: T): T[] =>
    lista.includes(valor) ? lista.filter((x) => x !== valor) : [...lista, valor];

  const visibles = useMemo(
    () =>
      eventos.filter((e) => {
        /*
         * Un evento sin ninguna rama marcada es de todos, asi que pasa
         * cualquier filtro de rama. Al reves —esconderlo porque no dice
         * "Rotary"— haria desaparecer del calendario rotario justo los
         * eventos abiertos, que son los que mas gente puede ir.
         */
        const porRama =
          ramas.length === 0 ||
          e.ramas.length === 0 ||
          e.ramas.some((r) => ramas.includes(r));
        const porTipo = tipos.length === 0 || tipos.includes(e.tipo);
        return porRama && porTipo;
      }),
    [eventos, ramas, tipos]
  );

  const meses = useMemo(() => {
    const salida: { clave: string; nombre: string; eventos: EventoEnLista[] }[] = [];
    for (const e of visibles) {
      const ultimo = salida[salida.length - 1];
      if (ultimo?.clave === e.claveDeMes) ultimo.eventos.push(e);
      else salida.push({ clave: e.claveDeMes, nombre: e.mes, eventos: [e] });
    }
    return salida;
  }, [visibles]);

  const hayFiltro = ramas.length > 0 || tipos.length > 0;

  return (
    <div className="flex flex-col gap-6">
      {conFiltros && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs uppercase tracking-widest font-semibold text-foreground/55">
              Para quién
            </span>
            {RAMAS.map((rama) => {
              const puesto = ramas.includes(rama.id);
              return (
                <button
                  key={rama.id}
                  type="button"
                  aria-pressed={puesto}
                  onClick={() => setRamas((r) => alternar(r, rama.id))}
                  className={`${CHIP} ${
                    puesto
                      ? "bg-rotary-azure border-rotary-azure text-white"
                      : "bg-white border-rotary-ink/20 text-rotary-ink/70 hover:border-rotary-azure"
                  }`}
                >
                  {rama.nombre}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs uppercase tracking-widest font-semibold text-foreground/55">
              Qué
            </span>
            {TIPOS.map((tipo) => {
              const puesto = tipos.includes(tipo.id);
              return (
                <button
                  key={tipo.id}
                  type="button"
                  aria-pressed={puesto}
                  onClick={() => setTipos((t) => alternar(t, tipo.id))}
                  className={`${CHIP} ${
                    puesto
                      ? "bg-rotary-azure border-rotary-azure text-white"
                      : "bg-white border-rotary-ink/20 text-rotary-ink/70 hover:border-rotary-azure"
                  }`}
                >
                  {tipo.plural}
                </button>
              );
            })}
            {hayFiltro && (
              <button
                type="button"
                onClick={() => {
                  setRamas([]);
                  setTipos([]);
                }}
                className="text-sm font-semibold text-rotary-azure hover:underline"
              >
                Ver todo
              </button>
            )}
          </div>
        </div>
      )}

      {visibles.length === 0 ? (
        <p className="text-foreground/70 text-pretty">
          No hay nada que cumpla con ese filtro.{" "}
          <button
            type="button"
            onClick={() => {
              setRamas([]);
              setTipos([]);
            }}
            className="font-semibold text-rotary-azure hover:underline"
          >
            Ver todo
          </button>
        </p>
      ) : (
        <div className="flex flex-col gap-8">
          {meses.map((mes) => (
            <div key={mes.clave} className="flex flex-col gap-3">
              <h3 className="text-lg font-bold text-rotary-ink/80 first-letter:uppercase">
                {mes.nombre}
              </h3>
              <ul className="flex flex-col gap-3">
                {mes.eventos.map((e) => (
                  <li key={e.id}>
                    <Tarjeta evento={e} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Tarjeta({ evento }: { evento: EventoEnLista }) {
  const esFecha = evento.tipo !== "EVENTO";
  return (
    <Link
      href={`/calendario/${evento.slug}`}
      className={`group block rounded-2xl bg-white border p-5 hover:border-rotary-azure hover:shadow-lg transition ${
        // Una fecha limite se distingue de un golpe de vista: es lo que la
        // gente escanea buscando "¿cuando se me vence esto?".
        esFecha ? "border-l-4 border-l-rotary-gold border-rotary-ink/10" : "border-rotary-ink/10"
      }`}
    >
      <p className="text-xs sm:text-sm uppercase tracking-widest font-semibold text-foreground/55 first-letter:uppercase">
        {evento.cuando}
        {evento.hora && ` · ${evento.hora}`}
      </p>
      <h4 className="pt-1 text-xl sm:text-2xl font-extrabold text-rotary-azure-dark text-balance group-hover:underline">
        {evento.titulo}
      </h4>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-2">
        {esFecha && (
          <Etiqueta clase="bg-rotary-gold/20 text-rotary-ink">
            {TIPOS.find((t) => t.id === evento.tipo)?.nombre}
          </Etiqueta>
        )}
        {evento.ramas.map((rama) => (
          <Etiqueta key={rama} clase="bg-rotary-azure/10 text-rotary-azure-dark">
            {RAMAS.find((r) => r.id === rama)?.nombre}
          </Etiqueta>
        ))}
        {evento.modalidad && (
          <Etiqueta clase="bg-rotary-ink/5 text-rotary-ink/70">{evento.modalidad}</Etiqueta>
        )}
      </div>
      {evento.donde && (
        <p className="pt-2 text-sm text-foreground/70 text-pretty">{evento.donde}</p>
      )}
      {evento.habilitaRetiro && (
        <p className="pt-2 text-sm font-semibold text-rotary-azure">
          Acá se puede retirar lo que compraste en la tienda
        </p>
      )}
    </Link>
  );
}

const Etiqueta = ({ clase, children }: { clase: string; children: React.ReactNode }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${clase}`}>{children}</span>
);

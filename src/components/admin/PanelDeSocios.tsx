"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { clasesDeColor } from "@/lib/distintivos-tipos";
import { RAMAS, VINCULOS } from "@/lib/pertenencia-tipos";
import type { FichaDeSocio, ResumenDeClub } from "@/lib/socios-panel";

/**
 * El padron del distrito, una ficha por persona.
 *
 * Arranca en el tablero de clubes y no en la lista de los 1.800 socios:
 * quien entra viene a mirar un club —el suyo, o el que le preguntaron—
 * y una lista de mil ochocientos nombres no se recorre. La busqueda
 * cruza todos los clubes y eso es lo que resuelve el otro caso, el de
 * "me acuerdo del apellido y nada mas".
 *
 * Las fichas arrancan cerradas, como los pedidos y los socios PolioPlus:
 * lo que se lee de un vistazo es el nombre, el cargo y si entro al
 * sitio; el correo y el telefono se abren cuando hacen falta, que no es
 * siempre y son datos de una persona.
 */

const ESTADOS: Record<string, { texto: string; clase: string }> = {
  SIN_DECLARAR: { texto: "No declaró club", clase: "bg-rotary-ink/10 text-rotary-ink/75" },
  DECLARADO: { texto: "Esperando confirmación", clase: "bg-amber-100 text-amber-800" },
  VERIFICADO: { texto: "Verificado", clase: "bg-emerald-100 text-emerald-800" },
  RECHAZADO: { texto: "Rechazado", clase: "bg-red-100 text-red-800" },
};

const FILTROS = {
  todos: { texto: "Todos", pasa: () => true },
  "con-cuenta": { texto: "Con cuenta", pasa: (f: FichaDeSocio) => f.cuenta !== null },
  "sin-cuenta": { texto: "Sin cuenta", pasa: (f: FichaDeSocio) => f.cuenta === null },
  chapita: { texto: "Con chapita", pasa: (f: FichaDeSocio) => f.chapitas.length > 0 },
  polioplus: { texto: "Socio PolioPlus", pasa: (f: FichaDeSocio) => f.polioplus !== null },
  compro: {
    texto: "Compró algo",
    pasa: (f: FichaDeSocio) => f.bonos + f.pedidos + f.eventos > 0,
  },
  cumple: { texto: "Cumple este mes", pasa: cumpleEsteMes },
} as const;

type Filtro = keyof typeof FILTROS;

/*
 * El cumpleaños se guarda a mediodia UTC justamente para que el dia no
 * se corra al leerlo: por eso se mira el mes en UTC y no en local.
 */
function cumpleEsteMes(f: FichaDeSocio) {
  if (!f.cuenta?.nacimientoAt) return false;
  return new Date(f.cuenta.nacimientoAt).getUTCMonth() === new Date().getUTCMonth();
}

function diaDeCumple(iso: string) {
  const d = new Date(iso);
  const meses = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
  ];
  return `${d.getUTCDate()} de ${meses[d.getUTCMonth()]}`;
}

export function TableroDeClubes({
  clubes,
  buscar,
}: {
  clubes: ResumenDeClub[];
  buscar: string;
}) {
  const totales = clubes.reduce(
    (a, c) => ({
      socios: a.socios + c.socios,
      conCuenta: a.conCuenta + c.conCuenta,
      verificados: a.verificados + c.verificados,
    }),
    { socios: 0, conCuenta: 0, verificados: 0 }
  );

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold text-rotary-ink">Socios del distrito</h1>
        <p className="text-sm text-foreground/75 text-pretty">
          El padrón de My Rotary cruzado con lo que el sitio sabe de cada uno: si
          tiene cuenta, si le confirmaron el club, qué chapitas lleva y qué compró.
          Elegí un club, o buscá a alguien por nombre.
        </p>
      </header>

      <Buscador valor={buscar} />

      <dl className="grid gap-3 sm:grid-cols-3">
        <Numero titulo="Socios" valor={String(totales.socios)} />
        <Numero
          titulo="Con cuenta en el sitio"
          valor={`${totales.conCuenta}${totales.socios > 0 ? ` · ${Math.round((totales.conCuenta / totales.socios) * 100)}%` : ""}`}
        />
        <Numero titulo="Pertenencia verificada" valor={String(totales.verificados)} />
      </dl>

      <ul className="flex flex-col gap-2">
        {clubes.map((c) => (
          <li key={c.club}>
            <Link
              href={`/admin/socios?club=${encodeURIComponent(c.club)}`}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-2xl border border-rotary-ink/10 bg-white px-4 py-3 hover:border-rotary-azure/40"
            >
              <span className="font-bold text-rotary-ink">{c.club}</span>
              <span className="text-sm text-foreground/75 tabular-nums">
                {c.socios} {c.socios === 1 ? "socio" : "socios"} · {c.conCuenta} con cuenta
                {c.conContacto < c.socios && (
                  <span className="text-amber-700">
                    {" "}
                    · {c.socios - c.conContacto} sin contacto
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

export function ListaDeSocios({
  titulo,
  fichas,
  hayMas,
  buscar,
}: {
  titulo: string;
  fichas: FichaDeSocio[];
  hayMas: boolean;
  buscar: string;
}) {
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [abierta, setAbierta] = useState<number | null>(null);

  const visibles = useMemo(() => fichas.filter(FILTROS[filtro].pasa), [fichas, filtro]);
  const bajas = fichas.filter((f) => !f.enElPadron).length;

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-8 flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <Link
          href="/admin/socios"
          className="self-start text-sm font-semibold text-rotary-azure hover:underline"
        >
          ‹ Todos los clubes
        </Link>
        <h1 className="text-2xl font-extrabold text-rotary-ink">{titulo}</h1>
        <p className="text-sm text-foreground/75">
          {fichas.length} {fichas.length === 1 ? "persona" : "personas"}
          {bajas > 0 && ` · ${bajas} ya no figura${bajas === 1 ? "" : "n"} en el padrón`}
          {hayMas && " · hay más, afiná la búsqueda"}
        </p>
      </header>

      <Buscador valor={buscar} />

      <div className="flex flex-wrap gap-2">
        {(Object.keys(FILTROS) as Filtro[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={filtro === id}
            onClick={() => setFiltro(id)}
            className={`rounded-full px-3 py-1 text-sm font-semibold ${
              filtro === id
                ? "bg-rotary-azure text-white"
                : "border border-rotary-ink/20 text-rotary-ink/75 hover:bg-rotary-ink/5"
            }`}
          >
            {FILTROS[id].texto}
          </button>
        ))}
      </div>

      {visibles.length === 0 ? (
        <p className="text-foreground/75">No hay nadie que coincida con eso.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visibles.map((f) => (
            <li
              key={f.id}
              className={`rounded-2xl border bg-white p-4 flex flex-col gap-3 ${
                f.enElPadron ? "border-rotary-ink/10" : "border-dashed border-rotary-ink/25"
              }`}
            >
              <button
                type="button"
                onClick={() => setAbierta(abierta === f.id ? null : f.id)}
                className="flex flex-wrap items-center justify-between gap-2 text-left"
              >
                <span className="flex flex-col">
                  <span className="font-bold text-rotary-ink">{f.nombre}</span>
                  <span className="text-sm text-foreground/75">
                    {f.rol ?? "Socio"}
                    {!f.enElPadron && " · ya no figura en el padrón"}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  {f.chapitas.map((c) => (
                    <span
                      key={c.nombre}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${clasesDeColor(c.color)}`}
                    >
                      {c.nombre}
                    </span>
                  ))}
                  {f.cuenta ? (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        ESTADOS[f.cuenta.vinculoEstado]?.clase ?? ""
                      }`}
                    >
                      {ESTADOS[f.cuenta.vinculoEstado]?.texto ?? f.cuenta.vinculoEstado}
                    </span>
                  ) : (
                    <span className="rounded-full bg-rotary-ink/5 px-2.5 py-0.5 text-xs font-bold text-rotary-ink/75">
                      Sin cuenta
                    </span>
                  )}
                </span>
              </button>

              {abierta === f.id && (
                <div className="flex flex-col gap-3 border-t border-rotary-ink/10 pt-3 text-sm">
                  <dl className="grid gap-1 sm:grid-cols-2">
                    <Dato titulo="Club" valor={f.club} />
                    <Dato titulo="Correo" valor={f.email ?? "—"} />
                    <Dato titulo="Teléfono" valor={f.telefono ?? "—"} />
                    <Dato titulo="Nº de My Rotary" valor={f.rotaryId ?? "—"} />
                  </dl>

                  {f.cuenta ? (
                    <div className="rounded-xl bg-rotary-azure/5 px-3 py-2 flex flex-col gap-1">
                      <p className="font-semibold text-rotary-azure-dark">
                        Tiene cuenta en el sitio
                      </p>
                      <dl className="grid gap-1 sm:grid-cols-2">
                        <Dato titulo="Entra como" valor={f.cuenta.email ?? f.cuenta.nombre} />
                        <Dato
                          titulo="Entra con"
                          valor={f.cuenta.entraConGoogle ? "Google" : "Contraseña"}
                        />
                        <Dato
                          titulo="Declaró"
                          valor={comoSeDeclaro(f.cuenta.rama, f.cuenta.vinculo)}
                        />
                        <Dato titulo="Cargo que dice tener" valor={f.cuenta.cargo ?? "—"} />
                        <Dato
                          titulo="Cumpleaños"
                          valor={
                            f.cuenta.nacimientoAt ? diaDeCumple(f.cuenta.nacimientoAt) : "—"
                          }
                        />
                        <Dato
                          titulo="Última vez que entró"
                          valor={
                            f.cuenta.ultimoIngresoAt
                              ? new Date(f.cuenta.ultimoIngresoAt).toLocaleDateString("es-AR")
                              : "Nunca"
                          }
                        />
                      </dl>
                    </div>
                  ) : (
                    <p className="rounded-xl bg-rotary-ink/5 px-3 py-2 text-foreground/75">
                      Todavía no se creó cuenta en el sitio. Sin cuenta no ve lo reservado
                      a socios, no le llega el descuento ni puede anotarse a un evento.
                    </p>
                  )}

                  {f.polioplus && (
                    <p className="rounded-xl bg-rotary-gold/15 px-3 py-2">
                      <span className="font-semibold">Socio PolioPlus</span> ·{" "}
                      {f.polioplus.estado.toLowerCase()} · lleva US$ {f.polioplus.aportadoUsd}{" "}
                      de {f.polioplus.compromisoUsd} este año rotario
                    </p>
                  )}

                  <p className="text-foreground/75">
                    {f.bonos + f.pedidos + f.eventos === 0
                      ? "No compró nada en el sitio."
                      : [
                          f.bonos > 0 && `${f.bonos} bono${f.bonos === 1 ? "" : "s"}`,
                          f.pedidos > 0 &&
                            `${f.pedidos} pedido${f.pedidos === 1 ? "" : "s"} en el Rotashop`,
                          f.eventos > 0 &&
                            `anotado a ${f.eventos} evento${f.eventos === 1 ? "" : "s"}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                  </p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function comoSeDeclaro(rama: string | null, vinculo: string | null) {
  if (!rama) return "No declaró";
  const r = RAMAS.find((x) => x.id === rama)?.nombre ?? rama;
  const v = VINCULOS.find((x) => x.id === vinculo)?.etiqueta;
  return v ? `${v} de ${r}` : r;
}

/* El buscador es un form normal y no un campo que filtra al tipear: lo
   que busca cruza los 119 clubes y eso lo resuelve el servidor. */
function Buscador({ valor }: { valor: string }) {
  return (
    <form method="get" action="/admin/socios" className="flex gap-2">
      <input
        type="search"
        name="buscar"
        defaultValue={valor}
        placeholder="Buscar por nombre, correo o teléfono"
        // min-w-0 porque un input es un elemento de flex que no baja de su
        // ancho propio: sin eso, en 375 px el boton "Buscar" quedaba afuera.
        className="min-w-0 flex-1 rounded-xl border border-rotary-ink/20 px-3 py-2 text-sm focus:border-rotary-azure focus:outline-none focus:ring-2 focus:ring-rotary-azure"
      />
      <button
        type="submit"
        className="rounded-full bg-rotary-azure px-5 py-2 text-sm font-bold text-white hover:bg-rotary-azure-dark"
      >
        Buscar
      </button>
    </form>
  );
}

function Numero({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="rounded-2xl border border-rotary-ink/10 bg-white p-4">
      <dt className="text-xs uppercase tracking-wide text-foreground/75">{titulo}</dt>
      <dd className="text-xl font-extrabold text-rotary-ink tabular-nums">{valor}</dd>
    </div>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="flex gap-2">
      <dt className="text-foreground/75">{titulo}</dt>
      <dd className="font-semibold break-all">{valor}</dd>
    </div>
  );
}

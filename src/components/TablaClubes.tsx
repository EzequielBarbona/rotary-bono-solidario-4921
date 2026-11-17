"use client";

import { useMemo, useState } from "react";
import { FONDO, FONDOS, conSigno, usd, type ClubEnLaTabla } from "@/lib/informativo";

/*
 * La tabla de clubes del Informativo.
 *
 * Es la razon de ser de la version web. En el PDF del que salio la idea
 * esta misma tabla es una imagen: el presidente de un club tiene que
 * buscar su fila a ojo entre cien, y nadie puede ordenarla por otra cosa
 * que no sea lo que decidio quien la maqueto. Aca se busca, se ordena y
 * se resalta, que es exactamente lo que hace cualquiera que la abre:
 * encontrarse a si mismo y mirar a quien tiene cerca.
 */

type Columna = "club" | "socios" | "delPeriodo" | "perCapita" | "total" | (typeof FONDOS)[number];

/*
 * En un telefono no entran nueve columnas. Las que sobreviven son las
 * tres que contesta cualquiera que abre la tabla: quien es, cuanto lleva
 * y cuanto puso en el periodo. El desglose por fondo aparece en tablet y el
 * resto en pantalla ancha; nada se pierde, se escalona.
 */
const DESDE: Record<Columna, string> = {
  club: "",
  socios: "hidden lg:table-cell",
  anual: "hidden md:table-cell",
  polioPlus: "hidden md:table-cell",
  dotacion: "hidden lg:table-cell",
  otros: "hidden lg:table-cell",
  total: "",
  delPeriodo: "",
  perCapita: "hidden lg:table-cell",
};

/** `lapso` es "mes" o "semestre": de ahi sale el rotulo de esa columna. */
const columnasDe = (lapso: string): { k: Columna; etiqueta: string }[] => [
  { k: "club", etiqueta: "Club" },
  { k: "socios", etiqueta: "Socios" },
  { k: "anual", etiqueta: FONDO.anual.corto },
  { k: "polioPlus", etiqueta: FONDO.polioPlus.corto },
  { k: "dotacion", etiqueta: FONDO.dotacion.corto },
  { k: "otros", etiqueta: FONDO.otros.corto },
  { k: "total", etiqueta: "Total" },
  { k: "delPeriodo", etiqueta: `Del ${lapso}` },
  { k: "perCapita", etiqueta: "Por socio" },
];

const sinAcentos = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function valor(c: ClubEnLaTabla, k: Columna): number | string | null {
  if (k === "club") return c.club;
  if (k === "socios") return c.socios ?? null;
  if (k === "total") return c.acumulado.total;
  if (k === "delPeriodo") return c.delPeriodo;
  if (k === "perCapita") return c.perCapita;
  return c.acumulado[k];
}

export function TablaClubes({
  filas,
  lapso,
  comparaConAnterior,
}: {
  filas: ClubEnLaTabla[];
  lapso: string;
  /**
   * La primera edicion del año rotario no compara contra nada: su
   * columna "del semestre" seria una copia exacta del total. En vez de
   * repetirla, se esconde.
   */
  comparaConAnterior: boolean;
}) {
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Columna>("total");
  const COLUMNAS = useMemo(
    () => columnasDe(lapso).filter((c) => c.k !== "delPeriodo" || comparaConAnterior),
    [lapso, comparaConAnterior]
  );

  const visibles = useMemo(() => {
    const q = sinAcentos(busqueda.trim());
    const filtradas = q ? filas.filter((f) => sinAcentos(f.club).includes(q)) : filas;
    return [...filtradas].sort((a, b) => {
      if (orden === "club") return a.club.localeCompare(b.club, "es");
      const x = valor(a, orden), y = valor(b, orden);
      // Los clubes sin el dato van al final, no arriba con un cero que no es cero.
      if (x === null) return y === null ? 0 : 1;
      if (y === null) return -1;
      return (y as number) - (x as number) || a.club.localeCompare(b.club, "es");
    });
  }, [filas, busqueda, orden]);

  const conAporte = visibles.filter((f) => f.acumulado.total > 0).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex-1 min-w-55">
          <span className="sr-only">Buscar un club</span>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscá tu club…"
            className="w-full rounded-full border border-rotary-ink/15 bg-white px-5 py-2.5 text-base outline-none focus:border-rotary-azure focus:ring-2 focus:ring-rotary-azure/20"
          />
        </label>
        <p className="text-sm text-foreground/60">
          {visibles.length} {visibles.length === 1 ? "club" : "clubes"}
          {conAporte < visibles.length && ` · ${visibles.length - conAporte} sin aportes`}
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-rotary-ink/10 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-rotary-azure-dark text-white text-left">
              {COLUMNAS.map((c) => (
                <th
                  key={c.k}
                  scope="col"
                  className={`px-2 sm:px-3 py-2.5 font-semibold whitespace-nowrap ${
                    c.k === "club" ? "" : "text-right"
                  } ${DESDE[c.k]}`}
                >
                  <button
                    type="button"
                    onClick={() => setOrden(c.k)}
                    className={`inline-flex items-center gap-1 hover:underline ${
                      orden === c.k ? "text-rotary-gold" : ""
                    }`}
                  >
                    {c.etiqueta}
                    {orden === c.k && <span aria-hidden>▾</span>}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibles.map((f, i) => (
              <tr
                key={f.club}
                className={`border-t border-rotary-ink/8 ${
                  i % 2 ? "bg-rotary-ink/[0.025]" : ""
                } ${f.acumulado.total === 0 ? "text-foreground/45" : ""}`}
              >
                <th scope="row" className="px-2 sm:px-3 py-2 font-semibold text-left">
                  {f.club}
                </th>
                <td className={`px-2 sm:px-3 py-2 text-right tabular-nums ${DESDE.socios}`}>
                  {f.socios ?? "—"}
                </td>
                {FONDOS.map((k) => (
                  <td key={k} className={`px-2 sm:px-3 py-2 text-right tabular-nums ${DESDE[k]}`}>
                    {f.acumulado[k] ? usd(f.acumulado[k]) : "—"}
                  </td>
                ))}
                <td className="px-2 sm:px-3 py-2 text-right tabular-nums font-bold">
                  {f.acumulado.total ? usd(f.acumulado.total) : "—"}
                </td>
                {comparaConAnterior && (
                  <td className="px-2 sm:px-3 py-2 text-right tabular-nums">
                    {f.delPeriodo !== null && f.delPeriodo > 0 ? (
                      <span className="font-semibold text-emerald-700">
                        {conSigno(f.delPeriodo)}
                      </span>
                    ) : (
                      <span className="text-foreground/40">—</span>
                    )}
                  </td>
                )}
                <td className={`px-2 sm:px-3 py-2 text-right tabular-nums ${DESDE.perCapita}`}>
                  {f.perCapita ? usd(f.perCapita) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {visibles.length === 0 && (
        <p className="text-center text-foreground/60 py-6">
          Ningún club del distrito coincide con «{busqueda}».
        </p>
      )}

      <p className="text-sm text-foreground/60 text-pretty">
        Todos los montos son el acumulado del año rotario en dólares, a la fecha de
        corte del informe.{" "}
        {comparaConAnterior
          ? `«Del ${lapso}» es la diferencia contra el corte anterior.`
          : `Como es la primera edición del año rotario, el acumulado es todo lo aportado en el ${lapso}.`}{" "}
        En el teléfono se muestra el total; el desglose por fondo aparece en
        pantallas más anchas.
      </p>
    </div>
  );
}

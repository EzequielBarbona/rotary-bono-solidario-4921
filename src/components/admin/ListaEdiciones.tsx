"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * Las ediciones del Informativo y el alta de una nueva.
 *
 * El alta pide lo minimo: de que mes habla y como se lee el periodo. Todo
 * lo demas —titulo, textos, fotos, numeros— se carga despues, en el
 * formulario, porque pedirlo todo junto en una pantalla de alta significa
 * que nadie puede empezar una edicion hasta tenerla terminada.
 */

export type EdicionEnLaLista = {
  slug: string;
  numero: number;
  periodo: string;
  titulo: string;
  estado: "borrador" | "publicada";
  clubes: number;
  proyectos: number;
  editadoPor: string | null;
  editadoAt: string;
};

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

export function ListaEdiciones({
  ediciones,
  puedeEditar,
}: {
  ediciones: EdicionEnLaLista[];
  puedeEditar: boolean;
}) {
  const router = useRouter();
  const [abriendo, setAbriendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);

  const hoy = new Date();
  const [mes, setMes] = useState(String(hoy.getMonth() + 1).padStart(2, "0"));
  const [anio, setAnio] = useState(String(hoy.getFullYear()));

  const periodo = `${MESES[Number(mes) - 1]} de ${anio}`;

  async function crear() {
    setError(null);
    setTrabajando(true);
    try {
      const r = await fetch("/api/admin/informativo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "crear", slug: `${anio}-${mes}`, periodo, lapso: "mes" }),
      });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setError(datos?.error ?? "No se pudo crear.");
        return;
      }
      router.push(`/admin/informativo/${datos.slug}`);
    } catch {
      setError("No se pudo conectar.");
    } finally {
      setTrabajando(false);
    }
  }

  const campo =
    "border border-rotary-ink/15 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rotary-azure";

  return (
    <div className="flex flex-col gap-5">
      {error && (
        <p
          role="alert"
          className="border-2 border-red-600 bg-red-50 text-red-800 rounded-lg px-4 py-3 text-sm font-semibold"
        >
          {error}
        </p>
      )}

      {puedeEditar && !abriendo && (
        <button
          type="button"
          onClick={() => setAbriendo(true)}
          className="self-start bg-rotary-azure text-white font-bold px-6 py-2.5 rounded-full hover:bg-rotary-azure-dark"
        >
          Empezar una edición
        </button>
      )}

      {abriendo && (
        <div className="border-2 border-rotary-azure/30 rounded-xl p-4 flex flex-col gap-4">
          <h2 className="font-extrabold text-rotary-ink">¿De qué mes habla?</h2>
          <div className="flex flex-wrap gap-3 items-end">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-rotary-ink/80">Mes</span>
              <select value={mes} onChange={(e) => setMes(e.target.value)} className={campo}>
                {MESES.map((m, i) => (
                  <option key={m} value={String(i + 1).padStart(2, "0")}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-rotary-ink/80">Año</span>
              <input
                type="number"
                value={anio}
                onChange={(e) => setAnio(e.target.value)}
                className={`${campo} w-28`}
              />
            </label>
            <p className="text-sm text-rotary-ink/75 pb-2">
              Va a quedar como <strong>{periodo}</strong>.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={trabajando}
              onClick={crear}
              className="bg-rotary-azure text-white font-bold px-6 py-2.5 rounded-full disabled:opacity-50"
            >
              {trabajando ? "Creando..." : "Crear el borrador"}
            </button>
            <button
              type="button"
              onClick={() => setAbriendo(false)}
              className="border border-rotary-ink/25 px-6 py-2.5 rounded-full font-semibold"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {ediciones.length === 0 ? (
        <p className="text-sm text-rotary-ink/75">
          Todavía no hay ninguna edición. Mientras tanto, el sitio muestra las de muestra, con el
          cartel que avisa que los montos son inventados.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {ediciones.map((e) => (
            <li
              key={e.slug}
              className="border border-rotary-ink/15 rounded-lg p-4 flex flex-wrap items-center gap-x-4 gap-y-2"
            >
              <div className="flex-1 min-w-[14rem]">
                <p className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-rotary-ink">
                    N.º {e.numero} · {e.periodo}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      e.estado === "publicada"
                        ? "bg-green-100 text-green-900"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {e.estado === "publicada" ? "publicada" : "borrador"}
                  </span>
                </p>
                <p className="text-sm text-rotary-ink/75">{e.titulo}</p>
                <p className="text-xs text-rotary-ink/75">
                  {e.clubes > 0 ? `${e.clubes} clubes` : "sin números todavía"}
                  {e.proyectos > 0 && ` · ${e.proyectos} proyectos`}
                  {e.editadoPor && ` · lo último lo tocó ${e.editadoPor}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {/* El del panel y no el publico: el borrador tambien se baja. */}
                <a
                  href={`/admin/informativo/${e.slug}/revista.pdf`}
                  className="border-2 border-rotary-gold-dark text-rotary-gold-texto font-bold px-4 py-2 rounded-full text-sm hover:bg-rotary-gold/15"
                >
                  PDF
                </a>
                <Link
                  href={`/admin/informativo/${e.slug}`}
                  className="border-2 border-rotary-azure text-rotary-azure-dark font-bold px-5 py-2 rounded-full text-sm hover:bg-rotary-azure/10"
                >
                  {puedeEditar ? "Abrir" : "Mirar"}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

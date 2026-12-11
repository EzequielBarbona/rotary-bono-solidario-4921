"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ESTADOS,
  RAMAS,
  VINCULOS,
  clubesDe,
  type EstadoVinculo,
  type Rama,
  type Vinculo,
} from "@/lib/pertenencia-tipos";

/*
 * "¿Quién sos?": la rama, si es socio o aspirante, y el club.
 *
 * Se pregunta despues de entrar y no antes: pedir club y rama para
 * dejar crear la cuenta es la pantalla que se abandona, y el que solo
 * quiere comprar una rifa no tiene nada que contestar.
 *
 * Lo que la persona dice queda **declarado**, no confirmado. La pantalla
 * lo dice con todas las letras, porque si no, el que elige "Rotary" y no
 * ve la revista al dia siguiente cree que el sitio esta roto.
 */

const CAMPO =
  "border border-rotary-ink/15 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-rotary-azure";

export function QuienSos({
  inicial,
  clubes,
}: {
  inicial: {
    rama: Rama | null;
    vinculo: Vinculo | null;
    club: string | null;
    estado: EstadoVinculo;
  };
  /** La lista del padron del distrito, entera: se filtra por rama. */
  clubes: string[];
}) {
  const router = useRouter();
  const [rama, setRama] = useState<Rama | "">(inicial.rama ?? "");
  const [vinculo, setVinculo] = useState<Vinculo | "">(inicial.vinculo ?? "SOCIO");
  const [club, setClub] = useState(inicial.club ?? "");
  const [estado, setEstado] = useState<EstadoVinculo>(inicial.estado);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);
  const opciones = clubesDe(clubes, rama || null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    setListo(false);
    try {
      const res = await fetch("/api/cuenta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "pertenencia",
          rama: rama || null,
          vinculo: rama ? vinculo || null : null,
          club: rama ? club.trim() || null : null,
        }),
      });
      const datos = await res.json().catch(() => null);
      if (!res.ok) {
        setError(datos?.error ?? "No se pudo guardar.");
        return;
      }
      setEstado(datos?.pertenencia?.estado ?? "DECLARADO");
      setListo(true);
      // Para que el resto de la pantalla —y el color, si el padron lo
      // confirmo en el acto— se vuelvan a dibujar con lo nuevo.
      router.refresh();
    } catch {
      setError("No se pudo conectar. Probá de nuevo.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="font-semibold text-rotary-ink/80 text-sm">
          ¿Pertenecés a Rotary, Rotaract o Interact?
        </span>
        <div className="flex flex-col gap-2">
          {[...RAMAS, { id: "", nombre: "No pertenezco", detalle: "Entré a comprar o a participar de algo puntual." }].map(
            (opcion) => (
              <label
                key={opcion.id || "ninguna"}
                className={`flex gap-3 items-start border rounded-lg p-3 cursor-pointer transition-colors ${
                  rama === opcion.id
                    ? "border-rotary-azure bg-rotary-azure/5"
                    : "border-rotary-ink/15 hover:border-rotary-ink/30"
                }`}
              >
                <input
                  type="radio"
                  name="rama"
                  className="mt-1.5"
                  checked={rama === opcion.id}
                  onChange={() => setRama(opcion.id as Rama | "")}
                />
                <span className="flex flex-col">
                  <span className="font-semibold text-rotary-ink">{opcion.nombre}</span>
                  <span className="text-sm text-rotary-ink/60">{opcion.detalle}</span>
                </span>
              </label>
            )
          )}
        </div>
      </div>

      {rama && (
        <>
          <div className="flex flex-col gap-2">
            <span className="font-semibold text-rotary-ink/80 text-sm">
              ¿Ya sos socio?
            </span>
            <div className="flex gap-2">
              {VINCULOS.map((v) => (
                <label
                  key={v.id}
                  className={`flex-1 flex flex-col gap-0.5 border rounded-lg p-3 cursor-pointer transition-colors ${
                    vinculo === v.id
                      ? "border-rotary-azure bg-rotary-azure/5"
                      : "border-rotary-ink/15 hover:border-rotary-ink/30"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="vinculo"
                      checked={vinculo === v.id}
                      onChange={() => setVinculo(v.id)}
                    />
                    <span className="font-semibold text-rotary-ink">{v.etiqueta}</span>
                  </span>
                  <span className="text-xs text-rotary-ink/60">{v.detalle}</span>
                </label>
              ))}
            </div>
          </div>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-rotary-ink/80">Tu club</span>
            {/*
              * Desplegable cuando el padron del distrito tiene esa rama
              * (Rotary y Rotaract) y texto libre cuando no (Interact,
              * que Rotary registra aparte). Un desplegable sin el club
              * adentro deja afuera justo al que queremos que entre.
              */}
            {opciones.length > 0 ? (
              <select
                required
                value={club}
                onChange={(e) => setClub(e.target.value)}
                className={CAMPO}
              >
                <option value="">Elegí tu club</option>
                {opciones.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            ) : (
              <input
                required
                value={club}
                onChange={(e) => setClub(e.target.value)}
                placeholder="Rotaract Club de Neuquén"
                className={CAMPO}
              />
            )}
          </label>
        </>
      )}

      {error && (
        <p role="alert" className="text-red-600 text-sm font-semibold">
          {error}
        </p>
      )}
      {listo && (
        <p className="text-sm text-emerald-700">
          Guardado. {ESTADOS[estado].detalle}
        </p>
      )}

      <button
        type="submit"
        disabled={guardando}
        className="self-start bg-rotary-azure text-white font-bold rounded-full px-6 py-2.5 hover:bg-rotary-azure-dark disabled:opacity-50 transition-colors"
      >
        {guardando ? "Guardando..." : "Guardar quién soy"}
      </button>
    </form>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RAMAS } from "@/lib/pertenencia-tipos";
import {
  SECCIONES,
  comoSeLee,
  siempreAbierta,
  type Acceso,
  type SeccionId,
} from "@/lib/secciones-tipos";

/*
 * Para quien es cada seccion del sitio.
 *
 * Una fila por seccion, con dos opciones y, cuando se reserva, los
 * casilleros de rama. Es una pantalla de configuracion que se abre dos
 * veces por año: lo que importa no es que sea rapida de usar, es que
 * diga en castellano que pasa al apretar, porque una marca de mas
 * esconde la revista a los 119 clubes.
 */

export function PanelDeSecciones({ inicial }: { inicial: Record<SeccionId, Acceso> }) {
  const router = useRouter();
  const [accesos, setAccesos] = useState(inicial);
  const [guardando, setGuardando] = useState<SeccionId | null>(null);
  const [guardada, setGuardada] = useState<SeccionId | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function guardar(id: SeccionId, acceso: Acceso) {
    setAccesos((a) => ({ ...a, [id]: acceso }));
    setGuardando(id);
    setError(null);
    setGuardada(null);
    try {
      const r = await fetch("/api/admin/secciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...acceso }),
      });
      if (!r.ok) {
        const datos = await r.json().catch(() => null);
        setError(datos?.error ?? "No se pudo guardar.");
        // Se vuelve a leer del servidor: dejar la pantalla mostrando lo
        // que no se guardo es como alguien se entera tarde de que la
        // revista seguia abierta.
        router.refresh();
        return;
      }
      setGuardada(id);
      router.refresh();
    } catch {
      setError("No se pudo guardar. Fijate la conexión.");
      router.refresh();
    } finally {
      setGuardando(null);
    }
  }

  return (
    <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold text-rotary-ink">
          Quién ve cada sección
        </h1>
        <p className="text-rotary-ink/75">
          Una sección reservada no aparece para el que no entra: ni la pantalla,
          ni el link en la página principal. No ve un cartel, no ve nada.
        </p>
        <p className="text-sm text-rotary-ink/75">
          Reservar pide <strong>pertenencia confirmada</strong>: no alcanza con
          que la persona haya dicho que es de un club. Quien tiene el permiso de
          esa sección en el panel la ve siempre, para poder revisar lo que
          publica.
        </p>
        <p className="text-sm text-rotary-ink/75">
          Lo que cambiás acá tarda <strong>hasta medio minuto</strong> en verse
          en el sitio. Si abrís la página de al lado y todavía está como antes,
          esperá y recargá: no se guardó mal.
        </p>
      </header>

      {error && (
        <p role="alert" className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3">
          {error}
        </p>
      )}

      <ul className="flex flex-col gap-4">
        {SECCIONES.map((s) => {
          const a = accesos[s.id];
          return (
            <li key={s.id} className="border border-rotary-ink/10 rounded-xl p-4 flex flex-col gap-3">
              <div>
                <p className="font-bold text-rotary-ink">{s.nombre}</p>
                <p className="text-sm text-rotary-ink/75">{s.detalle}</p>
              </div>

              {siempreAbierta(s.id) ? (
                <p className="rounded-lg border border-rotary-ink/15 bg-rotary-ink/[0.03] px-3 py-2 text-sm text-rotary-ink/75">
                  <strong className="text-rotary-ink">
                    Esta sección es para todo el mundo y no se reserva.
                  </strong>{" "}
                  El que compra un bono casi nunca tiene cuenta: es el vecino al
                  que un socio le pasó el link.
                </p>
              ) : (
              <div className="flex flex-col gap-2">
                {[
                  { publico: true, etiqueta: "Todo el mundo", detalle: "También el que entra sin cuenta." },
                  {
                    publico: false,
                    etiqueta: "Solo la familia rotaria",
                    detalle: "Con la pertenencia ya confirmada.",
                  },
                ].map((opcion) => (
                  <label
                    key={String(opcion.publico)}
                    className={`flex gap-3 items-start border rounded-lg p-3 cursor-pointer transition-colors ${
                      a.publico === opcion.publico
                        ? "border-rotary-azure bg-rotary-azure/5"
                        : "border-rotary-ink/15 hover:border-rotary-ink/30"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`acceso-${s.id}`}
                      className="mt-1.5"
                      checked={a.publico === opcion.publico}
                      onChange={() => guardar(s.id, { ...a, publico: opcion.publico })}
                    />
                    <span className="flex flex-col">
                      <span className="font-semibold text-rotary-ink">{opcion.etiqueta}</span>
                      <span className="text-sm text-rotary-ink/75">{opcion.detalle}</span>
                    </span>
                  </label>
                ))}
              </div>
              )}

              {!a.publico && (
                <div className="flex flex-col gap-2 pl-1">
                  <span className="text-sm font-semibold text-rotary-ink/80">
                    ¿Qué ramas?
                  </span>
                  <div className="flex flex-wrap gap-3">
                    {RAMAS.map((r) => {
                      // Vacio quiere decir las tres: asi una rama nueva
                      // no queda afuera por omision de nadie.
                      const marcada = a.ramas.length === 0 || a.ramas.includes(r.id);
                      return (
                        <label key={r.id} className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={marcada}
                            onChange={() => {
                              const todas = RAMAS.map((x) => x.id);
                              const actuales = a.ramas.length === 0 ? todas : a.ramas;
                              const nuevas = marcada
                                ? actuales.filter((x) => x !== r.id)
                                : [...actuales, r.id];
                              // Destildar la ultima dejaria la seccion
                              // sin nadie adentro: eso es "reservada
                              // para nadie", y no es lo que quiso hacer
                              // el que destildo.
                              if (nuevas.length === 0) return;
                              guardar(s.id, {
                                ...a,
                                ramas: nuevas.length === todas.length ? [] : nuevas,
                              });
                            }}
                          />
                          <span className="text-rotary-ink">{r.nombre}</span>
                        </label>
                      );
                    })}
                  </div>

                  <label className="flex items-center gap-2 text-sm mt-1">
                    <input
                      type="checkbox"
                      checked={a.soloSocios}
                      onChange={() => guardar(s.id, { ...a, soloSocios: !a.soloSocios })}
                    />
                    <span className="text-rotary-ink">
                      Solo socios: el aspirante no entra
                    </span>
                  </label>
                </div>
              )}

              <p className="text-sm text-rotary-ink/75">
                Hoy la ve: <strong>{comoSeLee(a)}</strong>
                {guardando === s.id && " · guardando…"}
                {guardada === s.id && guardando !== s.id && " · guardado"}
              </p>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

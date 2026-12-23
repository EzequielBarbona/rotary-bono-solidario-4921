"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/*
 * El formulario de la carta compromiso.
 *
 * La carta se muestra entera y no detras de un link: es a lo que la
 * persona se esta comprometiendo, y un "acepto los terminos" con un
 * link al costado es la forma de que nadie los lea. El casillero esta
 * abajo del texto por lo mismo.
 *
 * Los datos vienen precargados del perfil. Lo unico que se pregunta de
 * nuevo es el telefono, que es por donde le van a escribir cuando
 * falten dolares para completar el año.
 */
export function InscripcionPolioPlus({
  carta,
  nombre,
  club,
  telefono,
  documento,
}: {
  carta: string;
  nombre: string;
  club: string;
  telefono: string;
  documento: string;
}) {
  const router = useRouter();
  const [datos, setDatos] = useState({
    nombre,
    telefono,
    documento,
    club,
    compromisoUsd: "100",
  });
  const [acepta, setAcepta] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cambiar = (k: keyof typeof datos, v: string) =>
    setDatos((d) => ({ ...d, [k]: v }));

  const listo =
    acepta && datos.nombre.trim().length >= 3 && datos.telefono.trim().length >= 6;

  async function inscribirse() {
    setTrabajando(true);
    setError(null);
    try {
      const r = await fetch("/api/polioplus/inscribir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...datos,
          compromisoUsd: Number(datos.compromisoUsd) || 100,
          acepta: true,
        }),
      });
      const resp = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(resp.error ?? "No se pudo enviar la inscripción.");
        return;
      }
      router.refresh();
    } catch {
      setError("No se pudo conectar. Probá de nuevo.");
    } finally {
      setTrabajando(false);
    }
  }

  return (
    <section className="rounded-3xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-5">
      <h2 className="text-2xl font-extrabold text-rotary-azure-dark text-balance">
        La carta compromiso
      </h2>

      <div className="rounded-2xl bg-rotary-ink/5 p-4 flex flex-col gap-3">
        {carta.split("\n\n").map((parrafo) => (
          <p key={parrafo.slice(0, 40)} className="text-foreground/85 text-pretty">
            {parrafo}
          </p>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">Nombre y apellido</span>
          <input
            value={datos.nombre}
            onChange={(e) => cambiar("nombre", e.target.value)}
            className="rounded-xl border border-rotary-ink/20 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">Teléfono</span>
          <input
            value={datos.telefono}
            inputMode="tel"
            onChange={(e) => cambiar("telefono", e.target.value)}
            placeholder="299 155 1234"
            className="rounded-xl border border-rotary-ink/20 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">
            DNI <span className="font-normal text-foreground/75">(opcional)</span>
          </span>
          <input
            value={datos.documento}
            inputMode="numeric"
            onChange={(e) => cambiar("documento", e.target.value)}
            className="rounded-xl border border-rotary-ink/20 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">
            Cuánto te comprometés por año (US$)
          </span>
          <input
            type="number"
            min={100}
            step={100}
            value={datos.compromisoUsd}
            onChange={(e) => cambiar("compromisoUsd", e.target.value)}
            className="rounded-xl border border-rotary-ink/20 px-3 py-2"
          />
          <span className="text-xs text-foreground/75">
            Cien es el compromiso de un Socio PolioPlus. Se puede más.
          </span>
        </label>
      </div>

      {club && (
        <p className="text-sm text-foreground/75">
          Lo va a gestionar <strong>{club}</strong>, que es el club que
          declaraste en tu cuenta.
        </p>
      )}

      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={acepta}
          onChange={(e) => setAcepta(e.target.checked)}
          className="mt-1 size-5 accent-rotary-azure"
        />
        <span className="text-foreground/85 text-pretty">
          Leí y acepto la carta compromiso. Me comprometo a aportar{" "}
          {datos.compromisoUsd || "100"} dólares por año rotario al Fondo
          PolioPlus hasta que la polio esté erradicada.
        </span>
      </label>

      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 border border-red-200 text-red-800 px-4 py-3 font-semibold">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={!listo || trabajando}
        onClick={inscribirse}
        className="self-start rounded-full bg-rotary-azure text-white px-6 py-2.5 font-extrabold hover:bg-rotary-azure-dark disabled:opacity-50"
      >
        {trabajando ? "Enviando…" : "Firmar y enviar"}
      </button>
    </section>
  );
}

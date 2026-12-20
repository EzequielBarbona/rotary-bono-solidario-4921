"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { pesos } from "@/lib/pesos";
import { conRecargo } from "@/lib/recargo";
import { porQueNoEntra, totalDeInscripcion } from "@/lib/inscripciones-tipos";
import type { ReglasDeInscripcion } from "@/lib/inscripciones-tipos";

/*
 * Anotarse a un evento.
 *
 * Los datos de la persona **no se preguntan**: salen de su cuenta. Es la
 * misma decision que el checkout de la tienda —quien se anota ya cargo
 * su nombre, su telefono y su documento en el perfil, y volver a
 * pedirlos es escribir dos veces lo mismo— y ademas es lo que hace que
 * la lista de la puerta tenga los datos completos siempre.
 *
 * Lo que si se pregunta es para cuantos, como paga y la pregunta propia
 * del evento, si tiene.
 */
export function FormularioDeInscripcion({
  slug,
  reglas,
  tomados,
  preguntaExtra,
  aceptaMercadoPago,
  recargoPorciento,
  aceptaTransferencia,
}: {
  slug: string;
  /** Las mismas fechas y el mismo cupo con los que decide el servidor. */
  reglas: ReglasDeInscripcion;
  tomados: number;
  preguntaExtra: string | null;
  aceptaMercadoPago: boolean;
  recargoPorciento: number;
  aceptaTransferencia: boolean;
}) {
  const router = useRouter();
  const [cantidad, setCantidad] = useState(1);
  const [respuesta, setRespuesta] = useState("");
  const [medioPago, setMedioPago] = useState<"TRANSFERENCIA" | "MERCADO_PAGO">(
    aceptaTransferencia ? "TRANSFERENCIA" : "MERCADO_PAGO"
  );
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const gratis = reglas.precioArs <= 0;
  const subtotal = totalDeInscripcion(reglas.precioArs, cantidad);
  const total =
    gratis || medioPago !== "MERCADO_PAGO"
      ? subtotal
      : conRecargo(subtotal, recargoPorciento);

  /*
   * La misma funcion que corre la ruta. La pantalla la usa para avisar
   * antes de mandar; la ruta la vuelve a correr porque el formulario se
   * puede saltear y porque el cupo se puede llenar en el medio.
   */
  const no = porQueNoEntra(reglas, { cuantos: cantidad, tomados });

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (no) return;
    setTrabajando(true);
    setError(null);
    try {
      const r = await fetch("/api/eventos/inscribir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, cantidad, respuesta, medioPago }),
      });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setError(datos?.error ?? "No pudimos anotarte.");
        setTrabajando(false);
        return;
      }
      // Con Mercado Pago se va a pagar; si no, al comprobante, que es
      // donde dice a donde transferir y donde sube la captura.
      if (datos?.irA) window.location.href = datos.irA;
      else router.push(`/inscripcion/${datos.inscripcionId}`);
    } catch {
      setError("No pudimos anotarte. Probá de nuevo.");
      setTrabajando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1 text-sm font-semibold text-rotary-ink/80">
        ¿Para cuántas personas?
        <select
          value={cantidad}
          onChange={(e) => setCantidad(Number(e.target.value))}
          className="w-full max-w-[12rem] rounded-xl border border-rotary-ink/20 px-3 py-2 text-sm"
        >
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n === 1 ? "1 lugar" : `${n} lugares`}
            </option>
          ))}
        </select>
        <span className="font-normal text-foreground/70">
          Si venís con alguien más, anotalos acá y no de nuevo: así quedan juntos
          en la lista de la puerta.
        </span>
      </label>

      {preguntaExtra && (
        <label className="flex flex-col gap-1 text-sm font-semibold text-rotary-ink/80">
          {preguntaExtra}
          <input
            type="text"
            value={respuesta}
            onChange={(e) => setRespuesta(e.target.value)}
            maxLength={500}
            className="w-full rounded-xl border border-rotary-ink/20 px-3 py-2 text-sm"
          />
        </label>
      )}

      {!gratis && (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-semibold text-rotary-ink/80">
              ¿Cómo lo pagás?
            </legend>
            {aceptaTransferencia && (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="medioPago"
                  checked={medioPago === "TRANSFERENCIA"}
                  onChange={() => setMedioPago("TRANSFERENCIA")}
                  className="mt-1"
                />
                <span>
                  <span className="font-semibold">Transferencia</span>
                  <span className="block text-foreground/70">
                    Te damos el alias en la pantalla siguiente y subís la captura.
                    Lo confirma una persona.
                  </span>
                </span>
              </label>
            )}
            {aceptaMercadoPago && (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="medioPago"
                  checked={medioPago === "MERCADO_PAGO"}
                  onChange={() => setMedioPago("MERCADO_PAGO")}
                  className="mt-1"
                />
                <span>
                  <span className="font-semibold">Mercado Pago</span>
                  <span className="block text-foreground/70">
                    Se confirma solo.
                    {recargoPorciento > 0 && ` Tiene ${recargoPorciento}% de recargo.`}{" "}
                    El lugar queda reservado 30 minutos.
                  </span>
                </span>
              </label>
            )}
          </fieldset>

          <dl className="rounded-2xl border border-rotary-ink/10 bg-white p-4 text-sm flex flex-col gap-1">
            <div className="flex justify-between">
              <dt className="text-foreground/75">
                {cantidad === 1 ? "1 lugar" : `${cantidad} lugares`} ·{" "}
                {pesos(reglas.precioArs)} cada uno
              </dt>
              <dd className="font-semibold tabular-nums">{pesos(subtotal)}</dd>
            </div>
            {total !== subtotal && (
              <div className="flex justify-between">
                <dt className="text-foreground/75">Recargo de Mercado Pago</dt>
                <dd className="font-semibold tabular-nums">{pesos(total - subtotal)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t border-rotary-ink/10 pt-2 mt-1">
              <dt className="font-bold">Total</dt>
              <dd className="font-extrabold tabular-nums text-rotary-azure">
                {pesos(total)}
              </dd>
            </div>
          </dl>
        </>
      )}

      {(error || no) && (
        <p className="rounded-2xl border-2 border-red-700 bg-red-50 text-red-900 px-4 py-3 text-sm font-semibold">
          {error ?? no}
        </p>
      )}

      <button
        type="submit"
        disabled={trabajando || Boolean(no)}
        className="self-start bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark disabled:opacity-50"
      >
        {trabajando
          ? "Anotándote…"
          : gratis
            ? "Anotarme"
            : medioPago === "MERCADO_PAGO"
              ? "Pagar con Mercado Pago"
              : "Anotarme y pagar por transferencia"}
      </button>
    </form>
  );
}

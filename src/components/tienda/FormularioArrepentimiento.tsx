"use client";

import { useState } from "react";
import Link from "next/link";

const campo =
  "w-full rounded-xl border border-rotary-ink/20 px-3 py-2 focus:border-rotary-azure focus:outline-none focus:ring-2 focus:ring-rotary-azure";

/*
 * El formulario del boton de arrepentimiento.
 *
 * Pide el numero de pedido y el correo con el que se compro, y no sesion:
 * la Resolucion 424/2020 pide que el boton este a la vista y que el
 * tramite se pueda hacer, no que el consumidor se acuerde de una
 * contraseña. Si la persona esta con su cuenta abierta, el correo llega
 * cargado.
 */
export function FormularioArrepentimiento({ emailDeLaCuenta }: { emailDeLaCuenta: string | null }) {
  const [pedido, setPedido] = useState("");
  const [email, setEmail] = useState(emailDeLaCuenta ?? "");
  const [motivo, setMotivo] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setTrabajando(true);
    setError(null);
    try {
      const r = await fetch("/api/tienda/arrepentimiento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pedidoId: pedido, email, motivo }),
      });
      const datos = await r.json();
      if (!r.ok) {
        setError(datos?.error ?? "No pudimos tomar el pedido de arrepentimiento.");
        return;
      }
      setListo(datos.aviso);
    } catch {
      setError("No pudimos tomar el pedido de arrepentimiento. Probá de nuevo.");
    } finally {
      setTrabajando(false);
    }
  }

  if (listo) {
    return (
      <div className="rounded-3xl border-2 border-rotary-azure bg-white p-6 flex flex-col gap-3">
        <h2 className="text-xl font-extrabold text-rotary-azure">Quedó registrado</h2>
        <p className="text-pretty">{listo}</p>
        <Link href="/rotashop" className="font-semibold text-rotary-azure hover:underline">
          Volver a Rotashop
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={enviar}
      className="rounded-3xl border border-rotary-ink/10 bg-white p-6 flex flex-col gap-4"
    >
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Número de pedido
        <input
          value={pedido}
          onChange={(e) => setPedido(e.target.value)}
          inputMode="numeric"
          required
          className={campo}
        />
        <span className="font-normal text-foreground/75">
          Está en el comprobante que te quedó al comprar, arriba de todo.
        </span>
      </label>

      <label className="flex flex-col gap-1 text-sm font-semibold">
        Correo con el que compraste
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className={campo}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm font-semibold">
        Por qué, si querés contarlo{" "}
        <span className="font-normal text-foreground/75">(no hace falta)</span>
        <textarea
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          rows={3}
          maxLength={500}
          className={campo}
        />
      </label>

      {error && (
        <p role="alert" className="rounded-2xl border-2 border-red-700 bg-red-50 text-red-900 px-4 py-3 text-sm font-semibold">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={trabajando}
        className="bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark disabled:opacity-50"
      >
        {trabajando ? "Un momento…" : "Ejercer el arrepentimiento"}
      </button>
    </form>
  );
}

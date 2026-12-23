"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/*
 * La captura de la transferencia de un pedido de la tienda.
 *
 * En el bono el comprobante se sube **durante** la compra, antes de
 * reservar los numeros. Aca va despues: el pedido ya existe con su
 * numero, y el comprador tiene que ir al banco, transferir y volver. Si
 * se pidiera en el mismo paso, el que todavia no transfirio no podria
 * terminar el pedido y perderia el carrito.
 */
export function SubirComprobante({ pedidoId }: { pedidoId: number }) {
  const router = useRouter();
  const [archivo, setArchivo] = useState<File | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!archivo) return;
    setTrabajando(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("comprobante", archivo);
      const r = await fetch(`/api/tienda/pedido/${pedidoId}/comprobante`, {
        method: "POST",
        body: form,
      });
      if (!r.ok) {
        const datos = await r.json().catch(() => null);
        setError(datos?.error ?? "No pudimos subir la captura.");
        setTrabajando(false);
        return;
      }
      // La pantalla la dibuja el servidor: refrescarla es lo que hace que
      // el cartel pase a "estamos verificando tu pago".
      router.refresh();
    } catch {
      setError("No pudimos subir la captura. Probá de nuevo.");
      setTrabajando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-semibold">
        La captura de la transferencia
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
          required
          className="text-sm file:mr-3 file:rounded-full file:border-0 file:bg-rotary-azure file:px-4 file:py-2 file:text-sm file:font-bold file:text-white"
        />
      </label>

      {error && (
        <p role="alert" className="rounded-2xl border-2 border-red-700 bg-red-50 text-red-900 px-4 py-3 text-sm font-semibold">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={trabajando || !archivo}
        className="self-start bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark disabled:opacity-50"
      >
        {trabajando ? "Subiendo…" : "Subir el comprobante"}
      </button>
    </form>
  );
}

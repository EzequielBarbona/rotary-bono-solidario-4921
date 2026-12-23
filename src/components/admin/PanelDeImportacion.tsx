"use client";

import { useState } from "react";
import { formatArtDayTime } from "@/lib/dates";

/*
 * Habilitar una carga del padron de My Rotary.
 *
 * El token se muestra **una sola vez**, al emitirlo: guardado queda solo su
 * hash. Por eso la pantalla no tiene un boton de "ver el token": el que lo
 * pierde emite otro, que es mas barato que guardar una credencial en la
 * base para poder redibujarla.
 */
export function PanelDeImportacion({
  vigente,
  origen,
}: {
  /** El que ya estaba, si hay: nunca el token, solo hasta cuando vale. */
  vigente: { expiraAt: string; nombre: string } | null;
  /** El origen del sitio, para escribir la URL del snippet. */
  origen: string;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [expira, setExpira] = useState<string | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  async function emitir() {
    setPidiendo(true);
    setError(null);
    try {
      const r = await fetch("/api/admin/socios/token", { method: "POST" });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setError(datos?.error ?? "No se pudo emitir el token.");
        return;
      }
      setToken(datos.token);
      setExpira(datos.expiraAt);
    } catch {
      setError("No se pudo emitir el token. Fijate si tenés conexión.");
    } finally {
      setPidiendo(false);
    }
  }

  async function copiar() {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Sin permiso de portapapeles queda el texto a la vista para
      // copiarlo a mano: no hace falta avisar nada.
    }
  }

  return (
    <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-8 flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold text-rotary-ink">
          Cargar el padrón de My Rotary
        </h1>
        <p className="text-sm text-rotary-ink/75 text-pretty">
          El padrón se carga desde una pestaña de My Rotary, club por club.
          Como ese pedido viene de otro dominio no puede mandar tu sesión,
          así que se habilita con un token que pedís acá y que vence solo.
        </p>
      </div>

      {vigente && !token && (
        <p className="text-sm bg-rotary-gold/10 border border-rotary-gold/40 rounded-xl px-4 py-3 text-rotary-ink/80 text-pretty">
          Ya hay un token habilitado, pedido por <strong>{vigente.nombre}</strong>,
          que vale hasta el {formatArtDayTime(new Date(vigente.expiraAt))}. Si
          emitís otro, ese deja de funcionar en el acto y quien lo esté usando
          va a tener que volver a pegar el nuevo.
        </p>
      )}

      {token ? (
        <div className="flex flex-col gap-3 border border-rotary-azure/30 bg-rotary-azure/5 rounded-xl p-4">
          <p className="text-sm font-bold text-rotary-ink">
            Tu token, que se muestra una sola vez:
          </p>
          <code className="block bg-white border border-rotary-ink/15 rounded-lg px-3 py-3 font-mono text-base tracking-wide break-all text-rotary-ink">
            {token}
          </code>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={copiar}
              className="bg-rotary-azure text-white font-bold px-5 py-2 rounded-full hover:bg-rotary-azure-dark transition-colors text-sm"
            >
              {copiado ? "Copiado" : "Copiar"}
            </button>
            {expira && (
              <span className="text-xs text-rotary-ink/75">
                Vence el {formatArtDayTime(new Date(expira))}
              </span>
            )}
          </div>
          <p className="text-xs text-rotary-ink/75 text-pretty">
            Si cerrás esta pantalla no se puede volver a ver: guardado queda
            solo una huella, no el token. Emitís otro y listo.
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={emitir}
          disabled={pidiendo}
          className="self-start bg-rotary-azure text-white font-bold px-8 py-3 rounded-full hover:bg-rotary-azure-dark transition-colors disabled:opacity-60"
        >
          {pidiendo ? "Emitiendo..." : vigente ? "Emitir uno nuevo" : "Emitir un token"}
        </button>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2 border-t border-rotary-ink/10 pt-5">
        <h2 className="text-base font-extrabold text-rotary-ink">
          Dónde va el token
        </h2>
        <p className="text-sm text-rotary-ink/75 text-pretty">
          En el campo <code className="font-mono text-xs">secreto</code> del
          pedido que manda el snippet, que es donde antes iba la clave del
          panel. Lo demás del snippet no cambia: sigue mandando un POST por
          club a
        </p>
        <code className="block bg-rotary-ink/5 border border-rotary-ink/10 rounded-lg px-3 py-2 font-mono text-xs break-all text-rotary-ink/80">
          {origen}/api/admin/socios/importar
        </code>
        <p className="text-sm text-rotary-ink/75 text-pretty">
          con <code className="font-mono text-xs">clubMyRotary</code>,{" "}
          <code className="font-mono text-xs">tipo</code> y la lista de{" "}
          <code className="font-mono text-xs">socios</code>, como texto plano.
        </p>
        <p className="text-xs text-rotary-ink/75 text-pretty">
          Cada club que se carga queda anotado a nombre de quien pidió el
          token, así que de acá en adelante se puede saber quién cargó cada
          padrón.
        </p>
      </div>
    </main>
  );
}

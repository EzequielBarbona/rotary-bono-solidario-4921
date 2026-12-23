"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/*
 * El cambio de contraseña.
 *
 * Aparece de dos maneras. Con `obligatorio`, tapa el panel entero: es lo
 * que ve alguien que entro con la clave provisoria que le dieron en el
 * alta o en un reseteo, y no puede hacer nada mas hasta cambiarla. Sin
 * `obligatorio` es el cambio voluntario, desde la pantalla de usuarios.
 *
 * El motivo de que la provisoria no sirva para trabajar: se la dictan por
 * telefono o se la mandan por WhatsApp, asi que la saben dos personas. Si
 * alcanzara para confirmar pagos, el cambio obligatorio no obligaria a
 * nada y la mitad de las cuentas quedarian con la clave del alta.
 */
export function CambiarClave({
  obligatorio = false,
  nombre,
}: {
  obligatorio?: boolean;
  /** Para saludar a la persona y que vea que entro con su cuenta. */
  nombre?: string;
}) {
  const router = useRouter();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetida, setRepetida] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    // Se compara aca y no en el servidor: es el unico error que la
    // pantalla puede ver sola, y hacerlo ir y volver para decir "no
    // coinciden" es un viaje al servidor para nada.
    if (nueva !== repetida) {
      setError("Las dos contraseñas nuevas no coinciden.");
      return;
    }

    setEnviando(true);
    try {
      const res = await fetch("/api/admin/clave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claveActual: actual, claveNueva: nueva }),
      });
      const datos = await res.json().catch(() => null);
      if (!res.ok) {
        setError(datos?.error ?? "No se pudo cambiar la contraseña.");
        return;
      }
      setListo(true);
      setActual("");
      setNueva("");
      setRepetida("");
      router.refresh();
    } catch {
      setError("Error de conexión. Intentá de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  const campo =
    "border border-rotary-ink/15 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-rotary-azure";

  // Adentro de "Cuentas" la pantalla ya tiene su <main>.
  const Caja = obligatorio ? "main" : "div";
  const Titulo = obligatorio ? "h1" : "h2";

  return (
    <Caja className="flex-1 flex items-center justify-center px-4 py-16">
      <form
        onSubmit={enviar}
        className="w-full max-w-sm flex flex-col gap-4 border border-rotary-ink/10 rounded-xl p-6 shadow-sm"
      >
        <Titulo className="text-xl font-extrabold text-rotary-ink">
          {obligatorio ? "Elegí tu contraseña" : "Cambiar mi contraseña"}
        </Titulo>

        {obligatorio && (
          <p className="text-sm text-rotary-ink/75">
            {nombre ? `Hola ${nombre}. ` : ""}
            Entraste con una contraseña provisoria. Elegí una nueva para
            poder usar el panel: la provisoria la sabe también quien te dio
            el acceso.
          </p>
        )}

        {error && (
          <p role="alert" className="text-red-700 text-sm font-semibold">
            {error}
          </p>
        )}
        {listo && !obligatorio && (
          <p role="status" className="text-green-700 text-sm font-semibold">
            Contraseña cambiada. Se cerraron tus otras sesiones.
          </p>
        )}

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold text-rotary-ink/80">
            {obligatorio ? "Contraseña provisoria" : "Contraseña actual"}
          </span>
          <input
            required
            autoFocus
            type="password"
            autoComplete="current-password"
            value={actual}
            onChange={(e) => setActual(e.target.value)}
            className={campo}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold text-rotary-ink/80">
            Contraseña nueva
          </span>
          <input
            required
            type="password"
            autoComplete="new-password"
            value={nueva}
            onChange={(e) => setNueva(e.target.value)}
            className={campo}
          />
          <span className="text-xs text-rotary-ink/75">
            Al menos 12 caracteres. Una frase corta que te acuerdes es mejor
            que una palabra con símbolos.
          </span>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold text-rotary-ink/80">
            Repetí la nueva
          </span>
          <input
            required
            type="password"
            autoComplete="new-password"
            value={repetida}
            onChange={(e) => setRepetida(e.target.value)}
            className={campo}
          />
        </label>

        <button
          type="submit"
          disabled={enviando}
          className="bg-rotary-azure text-white font-bold rounded-full py-2.5 hover:bg-rotary-azure-dark disabled:opacity-50 transition-colors"
        >
          {enviando ? "Guardando..." : "Guardar la contraseña"}
        </button>
      </form>
    </Caja>
  );
}

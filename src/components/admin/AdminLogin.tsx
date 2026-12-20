"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useHidratado } from "@/components/useHidratado";
import Link from "next/link";

/*
 * El ingreso al panel.
 *
 * El formulario normal es usuario y contraseña. Abajo, chico, hay una
 * forma de entrar con la clave del panel: son las claves de antes, que
 * siguen andando mientras dure la transicion y son la unica forma de
 * entrar el dia que no haya ninguna cuenta dada de alta todavia. Esta
 * escondida a proposito —es la salida de emergencia, no la puerta—, pero
 * tiene que estar a la vista de quien la necesita.
 *
 * El campo de usuario acepta el nombre de usuario o el correo: el que
 * entra una vez por mes se acuerda del correo y no del usuario.
 */
export function AdminLogin() {
  const router = useRouter();
  const [conClaveSuelta, setConClaveSuelta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // El boton espera a que la pantalla este viva: ver useHidratado.
  const listo = useHidratado();

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    /*
     * Lo que se manda se lee del formulario, no del estado de React. El
     * que escribe antes de que la pantalla termine de hidratar —o el
     * gestor de contraseñas del celular, que rellena sin avisarle a
     * React— deja el texto en el campo y el estado vacio: con el estado,
     * el panel mandaba usuario y clave en blanco y el servidor contestaba
     * "Contraseña incorrecta." sobre una clave que estaba bien escrita en
     * la pantalla.
     */
    const campos = new FormData(e.currentTarget);
    const usuario = String(campos.get("usuario") ?? "").trim();
    const password = String(campos.get("password") ?? "");

    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/entrar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          conClaveSuelta ? { password } : { usuario, password }
        ),
      });
      if (!res.ok) {
        const datos = await res.json().catch(() => null);
        setError(datos?.error ?? "No se pudo iniciar sesión.");
        return;
      }
      // El cambio de clave obligatorio lo decide el servidor en la
      // proxima carga: aca solo hace falta volver a pedir la pantalla.
      router.refresh();
    } catch {
      setError("Error de conexión. Intentá de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="flex-1 flex items-center justify-center px-4 py-16">
      <form
        onSubmit={enviar}
        className="w-full max-w-sm flex flex-col gap-4 border border-rotary-ink/10 rounded-xl p-6 shadow-sm"
      >
        <h1 className="text-xl font-extrabold text-rotary-ink">
          Panel de administración
        </h1>

        {error && (
          <p role="alert" className="text-red-600 text-sm font-semibold">
            {error}
          </p>
        )}

        {!conClaveSuelta && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-rotary-ink/80">
              Usuario o correo
            </span>
            <input
              required
              name="usuario"
              autoFocus
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="username"
              className="border border-rotary-ink/15 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-rotary-azure"
            />
          </label>
        )}

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold text-rotary-ink/80">Contraseña</span>
          <input
            required
            name="password"
            type="password"
            autoFocus={conClaveSuelta}
            autoComplete="current-password"
            className="border border-rotary-ink/15 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-rotary-azure"
          />
        </label>

        <button
          type="submit"
          disabled={enviando || !listo}
          className="bg-rotary-azure text-white font-bold rounded-full py-2.5 hover:bg-rotary-azure-dark disabled:opacity-50 transition-colors"
        >
          {enviando ? "Ingresando..." : "Ingresar"}
        </button>

        {!listo && (
          <p className="text-xs text-center text-rotary-ink/60">
            Esperá unos segundos: la pantalla se está terminando de cargar.
          </p>
        )}

        <button
          type="button"
          onClick={() => {
            setConClaveSuelta(!conClaveSuelta);
            setError(null);
          }}
          className="self-center text-xs text-rotary-ink/50 hover:text-rotary-azure hover:underline"
        >
          {conClaveSuelta
            ? "Entrar con mi usuario y contraseña"
            : "Entrar con la clave del panel"}
        </button>

        <Link
          href="/"
          className="self-center text-sm text-rotary-azure hover:underline"
        >
          ‹ Volver a la página principal
        </Link>
      </form>
    </main>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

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
 *
 * **Anda sin javascript.** El formulario tiene `action` y `method`, asi
 * que si React todavia no hidrato —o no hidrata nunca, que desde un
 * celular con una raya de señal pasa— el navegador lo manda igual y la
 * ruta contesta con una redireccion. Antes el boton recargaba la pagina,
 * borraba lo escrito y no mandaba nada: desde el telefono se veia como
 * que algo abria y se cerraba, y en el servidor no quedaba ni el intento.
 * Por eso tambien el cambio a la clave del panel es un link y no un
 * boton: un boton que necesita javascript deja afuera justo a quien se
 * quedo sin el.
 */
export function AdminLogin({
  conClaveSuelta = false,
  errorInicial,
}: {
  conClaveSuelta?: boolean;
  errorInicial?: string;
}) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(errorInicial ?? null);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    /*
     * Lo que se manda se lee del formulario, no de un estado de React. El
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
    e.preventDefault();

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
        method="post"
        action="/api/entrar"
        onSubmit={enviar}
        className="w-full max-w-sm flex flex-col gap-4 border border-rotary-ink/10 rounded-xl p-6 shadow-sm"
      >
        {/* A donde vuelve el navegador cuando manda el formulario crudo.
            `desde` es esta pantalla, para dibujar el error aca mismo. */}
        <input type="hidden" name="desde" value={conClaveSuelta ? "/admin?clave=1" : "/admin"} />
        <input type="hidden" name="volverA" value="/admin" />

        <h1 className="text-xl font-extrabold text-rotary-ink">
          Panel de administración
        </h1>

        {error && (
          <p role="alert" className="text-red-700 text-sm font-semibold">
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
          disabled={enviando}
          className="bg-rotary-azure text-white font-bold rounded-full py-2.5 hover:bg-rotary-azure-dark disabled:opacity-50 transition-colors"
        >
          {enviando ? "Ingresando..." : "Ingresar"}
        </button>

        {!conClaveSuelta && (
          <a
            href="/recuperar"
            className="self-center text-sm text-rotary-azure hover:underline"
          >
            Olvidé mi contraseña
          </a>
        )}

        {/* Los links de esta pantalla son <a> pelados y no <Link>: un
            <Link> intercepta el click y espera la respuesta del servidor
            antes de mover la pantalla, y con media raya de señal ese
            pedido no falla, se cuelga, sin barra de carga ni error. Se
            describe como "aprieto y no me lleva a ningun lado". Esta es
            justo la pantalla del que no puede entrar. */}
        <a
          href={conClaveSuelta ? "/admin" : "/admin?clave=1"}
          className="self-center text-xs text-rotary-ink/75 hover:text-rotary-azure hover:underline"
        >
          {conClaveSuelta
            ? "Entrar con mi usuario y contraseña"
            : "Entrar con la clave del panel"}
        </a>

        <a href="/" className="self-center text-sm text-rotary-azure hover:underline">
          ‹ Volver a la página principal
        </a>
      </form>
    </main>
  );
}

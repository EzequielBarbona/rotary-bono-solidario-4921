"use client";

import { useRouter } from "next/navigation";
import { useHidratado } from "@/components/useHidratado";
import { useState } from "react";

/*
 * Entrar o crear la cuenta. Un solo componente para los dos, porque son
 * el mismo formulario con un campo mas y otro boton: tenerlos separados
 * terminaba con el boton de Google puesto distinto en cada uno.
 *
 * El boton de Google va **arriba** y separado: es el camino que queremos
 * que tome la mayoria, y el que no tiene que leer nada para usarlo.
 */

const CAMPO =
  "border border-rotary-ink/15 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-rotary-azure";

export function FormularioDeCuenta({
  modo,
  hayGoogle,
  volverA,
  errorInicial,
}: {
  modo: "entrar" | "crear";
  hayGoogle: boolean;
  volverA: string;
  errorInicial?: string;
}) {
  const router = useRouter();
  const crear = modo === "crear";
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(errorInicial ?? null);
  /*
   * Entrar anda sin javascript: el formulario tiene `action` y la ruta
   * contesta con una redireccion, porque quedarse afuera del sitio
   * porque no cargo un chunk no es aceptable. Crear la cuenta no: la ruta
   * /api/cuenta solo habla JSON, asi que ahi el boton espera a que la
   * pantalla este viva en vez de mandar un GET que borra lo escrito.
   */
  const listo = useHidratado();

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    /*
     * Lo que se manda se lee del formulario, no del estado de React. El
     * que escribe antes de que la pantalla termine de hidratar —o el
     * gestor de contraseñas del celular, que rellena sin avisarle a
     * React— deja el texto en el campo y el estado vacio: con el estado,
     * el sitio mandaba los campos en blanco y contestaba que la
     * contraseña estaba mal sobre una que estaba bien escrita.
     */
    const campos = new FormData(e.currentTarget);
    const nombre = String(campos.get("nombre") ?? "").trim();
    const usuario = String(campos.get("usuario") ?? "").trim();
    const clave = String(campos.get(crear ? "clave" : "password") ?? "");

    setEnviando(true);
    setError(null);
    try {
      const res = await fetch(crear ? "/api/cuenta" : "/api/entrar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          crear
            ? { nombre, email: usuario, clave }
            : { usuario, password: clave }
        ),
      });
      const datos = await res.json().catch(() => null);
      if (!res.ok) {
        setError(datos?.error ?? "No se pudo entrar.");
        return;
      }
      /*
       * refresh() antes de navegar: la pantalla a la que va ya se dibujo
       * sin sesion y Next se la serviria de su cache, asi que se veria
       * como si no hubiera entrado.
       */
      router.refresh();
      router.push(datos?.debeCambiarClave ? "/admin" : crear ? "/mi-cuenta?bienvenida=1" : volverA);
    } catch {
      setError("No se pudo conectar. Probá de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="w-full max-w-sm flex flex-col gap-5">
      <h1 className="text-xl font-extrabold text-rotary-ink">
        {crear ? "Crear mi cuenta" : "Entrar"}
      </h1>

      {error && (
        <p role="alert" className="text-red-700 text-sm font-semibold">
          {error}
        </p>
      )}

      {hayGoogle && (
        <>
          <a
            href={`/api/entrar/google?volverA=${encodeURIComponent(volverA)}`}
            className="flex items-center justify-center gap-3 border border-rotary-ink/15 rounded-full py-2.5 font-semibold text-rotary-ink hover:bg-rotary-ink/5 transition-colors"
          >
            {/* El logo de Google, en SVG y con sus colores: es como pide
                mostrarlo Google y es como lo reconoce la gente. */}
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
              <path
                fill="#4285F4"
                d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
              />
              <path
                fill="#34A853"
                d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
              />
              <path
                fill="#FBBC05"
                d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"
              />
              <path
                fill="#EA4335"
                d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
              />
            </svg>
            Continuar con Google
          </a>
          <div className="flex items-center gap-3 text-xs text-rotary-ink/75">
            <span className="h-px flex-1 bg-rotary-ink/10" />o con tu correo
            <span className="h-px flex-1 bg-rotary-ink/10" />
          </div>
        </>
      )}

      <form
        method="post"
        action={crear ? undefined : "/api/entrar"}
        onSubmit={enviar}
        className="flex flex-col gap-4"
      >
        {!crear && (
          <>
            {/* A donde vuelve el navegador sin javascript. */}
            <input type="hidden" name="desde" value="/entrar" />
            <input type="hidden" name="volverA" value={volverA} />
          </>
        )}
        {crear && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-rotary-ink/80">Nombre y apellido</span>
            <input
              required
              name="nombre"
              autoFocus
              autoComplete="name"
              className={CAMPO}
            />
          </label>
        )}

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold text-rotary-ink/80">
            {crear ? "Correo" : "Correo o usuario"}
          </span>
          <input
            required
            type={crear ? "email" : "text"}
            autoFocus={!crear}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete={crear ? "email" : "username"}
            name="usuario"
            className={CAMPO}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold text-rotary-ink/80">Contraseña</span>
          <input
            required
            type="password"
            autoComplete={crear ? "new-password" : "current-password"}
            name={crear ? "clave" : "password"}
            className={CAMPO}
          />
          {crear && (
            <span className="text-xs text-rotary-ink/75">
              Al menos 12 caracteres. Una frase que te acuerdes sirve y es más
              segura que ocho letras raras.
            </span>
          )}
        </label>

        <button
          type="submit"
          disabled={enviando || (crear && !listo)}
          className="bg-rotary-azure text-white font-bold rounded-full py-2.5 hover:bg-rotary-azure-dark disabled:opacity-50 transition-colors"
        >
          {enviando ? "Un momento..." : crear ? "Crear mi cuenta" : "Entrar"}
        </button>

        {crear && !listo && (
          <p className="text-xs text-center text-rotary-ink/75">
            Esperá unos segundos: la pantalla se está terminando de cargar.
          </p>
        )}
      </form>

      {!crear && (
        <a
          href="/recuperar"
          className="text-sm text-center text-rotary-azure hover:underline"
        >
          Olvidé mi contraseña
        </a>
      )}

      <p className="text-sm text-center text-rotary-ink/75">
        {crear ? "¿Ya tenés cuenta? " : "¿Todavía no tenés cuenta? "}
        {/* Los links de esta pantalla son <a> pelados y no <Link>, por lo
            mismo que los de MenuDeCuenta: un <Link> que se cuelga esperando
            al servidor no mueve la pantalla ni avisa, y esta es justo la
            pantalla del que esta tratando de entrar. */}
        <a
          href={crear ? "/entrar" : "/crear-cuenta"}
          className="text-rotary-azure font-semibold hover:underline"
        >
          {crear ? "Entrar" : "Crear una"}
        </a>
      </p>

      <a href="/" className="self-center text-sm text-rotary-azure hover:underline">
        ‹ Volver a la página principal
      </a>
    </div>
  );
}

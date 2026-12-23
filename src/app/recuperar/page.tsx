import { LARGO_MINIMO } from "@/lib/clave";
import { HORAS_DEL_LINK, cuentaDelCodigo } from "@/lib/recuperar-clave";

export const metadata = { title: "Recuperar la contraseña · Distrito Rotary 4921" };

/*
 * "Olvidé mi contraseña", las dos mitades en una sola pantalla.
 *
 * Sin `?c=` pide el correo; con `?c=` —el link que llego por mail— pide la
 * contraseña nueva. Son una sola ruta y no dos porque es un solo tramite,
 * y porque el que vuelve a abrir el mail viejo tiene que caer en algun
 * lado que le explique que el link vencio, no en un 404.
 *
 * **Se dibuja en el servidor y los formularios son nativos**, sin
 * `use client`: es la pantalla a la que se llega cuando ya no se puede
 * entrar, asi que no puede depender de que cargue el javascript. Es la
 * misma regla que el ingreso, un escalon mas abajo.
 */
export const dynamic = "force-dynamic";

const CAMPO =
  "border border-rotary-ink/15 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-rotary-azure";
const BOTON =
  "bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark transition-colors";

export default async function Recuperar({ searchParams }: PageProps<"/recuperar">) {
  const params = await searchParams;
  const codigo = typeof params.c === "string" ? params.c : "";
  const error = typeof params.error === "string" ? params.error : "";
  const listo = params.listo === "1";

  const cuenta = codigo ? await cuentaDelCodigo(codigo) : null;

  return (
    <main className="flex-1 w-full max-w-md mx-auto px-4 py-12 flex flex-col gap-6">
      <h1 className="text-2xl font-extrabold text-rotary-ink">
        {codigo ? "Elegí tu contraseña nueva" : "Olvidé mi contraseña"}
      </h1>

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {error}
        </p>
      )}

      {/* Pidió el link y ya salió el correo. */}
      {listo && !codigo && (
        <>
          <p className="text-sm bg-rotary-azure/5 border border-rotary-azure/30 rounded-xl px-4 py-3 text-rotary-ink/80 text-pretty">
            Si hay una cuenta con ese correo, te mandamos un link para elegir
            una contraseña nueva. Puede tardar unos minutos; mirá también el
            correo no deseado.
          </p>
          <p className="text-sm text-rotary-ink/75 text-pretty">
            ¿No te llegó? Pedile a alguien del comité con acceso al panel que te
            resetee la contraseña desde <strong>Ajustes → Usuarios</strong>: te
            va a pasar una provisoria y la cambiás al entrar.
          </p>
          <a href="/entrar" className="text-sm text-rotary-azure font-semibold">
            ‹ Volver a entrar
          </a>
        </>
      )}

      {/* El link venció, se usó o nunca fue bueno. */}
      {codigo && !cuenta && (
        <>
          <p className="text-sm text-rotary-ink/80 text-pretty">
            Este link ya no sirve: vale {HORAS_DEL_LINK} hora y se usa una sola
            vez. Pedí uno nuevo y te mandamos otro.
          </p>
          <a href="/recuperar" className={`${BOTON} self-start`}>
            Pedir otro link
          </a>
        </>
      )}

      {/* El link vale: la contraseña nueva. */}
      {cuenta && (
        <>
          <p className="text-sm text-rotary-ink/75 text-pretty">
            Hola {cuenta.nombre}. Elegí una contraseña de al menos{" "}
            {LARGO_MINIMO} caracteres. Al guardarla se cierran todas tus
            sesiones abiertas, así que vas a tener que entrar de nuevo.
          </p>
          <form
            method="post"
            action="/api/recuperar/cambiar"
            className="flex flex-col gap-4"
          >
            <input type="hidden" name="codigo" value={codigo} />
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-rotary-ink">
                Contraseña nueva
              </span>
              <input
                type="password"
                name="clave"
                required
                minLength={LARGO_MINIMO}
                autoComplete="new-password"
                className={CAMPO}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-rotary-ink">
                Repetila
              </span>
              <input
                type="password"
                name="repetida"
                required
                minLength={LARGO_MINIMO}
                autoComplete="new-password"
                className={CAMPO}
              />
            </label>
            <button type="submit" className={BOTON}>
              Guardar y entrar
            </button>
          </form>
        </>
      )}

      {/* El formulario del correo. */}
      {!codigo && !listo && (
        <>
          <p className="text-sm text-rotary-ink/75 text-pretty">
            Escribí el correo de tu cuenta y te mandamos un link para elegir una
            contraseña nueva. El link vale {HORAS_DEL_LINK} hora.
          </p>
          <form method="post" action="/api/recuperar" className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-rotary-ink">Correo</span>
              <input
                type="email"
                name="email"
                required
                autoComplete="email"
                className={CAMPO}
              />
            </label>
            <button type="submit" className={BOTON}>
              Mandarme el link
            </button>
          </form>
          <p className="text-xs text-rotary-ink/75 text-pretty">
            Si tu cuenta no tiene correo cargado —pasa con las que creó el
            panel— esto no te va a llegar. En ese caso pedile a alguien del
            comité que te la resetee desde el panel.
          </p>
          <a href="/entrar" className="text-sm text-rotary-azure font-semibold">
            ‹ Volver a entrar
          </a>
        </>
      )}
    </main>
  );
}

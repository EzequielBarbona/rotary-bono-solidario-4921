"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SubirFoto } from "@/components/admin/SubirFoto";
import { PROVINCIAS, faltaEnElPerfil, iniciales, type Perfil } from "@/lib/perfil-tipos";

/*
 * Los datos de la persona: nombre, foto, contacto, cumpleaños y, para el
 * que es de la casa, el id de My Rotary y el cargo en su club.
 *
 * **Nada es obligatorio salvo el nombre.** La persona entro a comprar un
 * bono, no a llenar una ficha: si el formulario no deja guardar hasta
 * completarlo, no se completa ninguno. Lo que si hace la pantalla es
 * decir que falta y para que sirve cada cosa.
 *
 * Esta partido en tres bloques con titulo porque de corrido son once
 * campos, y once campos seguidos en un celular es una pantalla que se
 * cierra.
 */

const CAMPO =
  "border border-rotary-ink/20 rounded-lg px-3 py-2 w-full bg-white text-rotary-ink";

export function MisDatos({
  inicial,
  foto,
  /** Si es de Rotary, Rotaract o Interact: decide si se piden club y cargo. */
  deLaCasa,
  /** Si todavia espera que le confirmen la pertenencia. */
  esperando,
}: {
  inicial: Perfil;
  foto: string | null;
  deLaCasa: boolean;
  esperando: boolean;
}) {
  const router = useRouter();
  const [datos, setDatos] = useState<Perfil>(inicial);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cambiar = (campo: keyof Perfil) => (valor: string) =>
    setDatos((d) => ({ ...d, [campo]: valor }));

  const falta = faltaEnElPerfil(datos);

  async function guardarLaFoto(url: string | null) {
    setError(null);
    const r = await fetch("/api/cuenta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "foto", url }),
    }).catch(() => null);
    if (!r?.ok) {
      setError("La foto subió pero no se pudo guardar. Probá de nuevo.");
      return;
    }
    router.refresh();
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    setAviso(null);
    try {
      const r = await fetch("/api/cuenta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "perfil", ...datos }),
      });
      const respuesta = await r.json().catch(() => null);
      if (!r.ok) {
        setError(respuesta?.error ?? "No se pudo guardar.");
        return;
      }
      setAviso(
        respuesta?.confirmado
          ? "Guardado. Con tu número de socio te encontramos en el padrón: tu pertenencia quedó confirmada."
          : "Guardado."
      );
      router.refresh();
    } catch {
      setError("No se pudo guardar. Fijate la conexión.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-6">
      {/* ----------------------------------------------------- la foto */}
      <div className="flex items-center gap-4">
        <div className="w-20 h-20 rounded-full overflow-hidden bg-rotary-azure/10 flex items-center justify-center shrink-0">
          {foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto} alt="" className="w-full h-full object-cover" />
          ) : (
            <span className="text-xl font-extrabold text-rotary-azure">
              {iniciales(datos.nombre)}
            </span>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <SubirFoto
            url={foto}
            onCambio={guardarLaFoto}
            etiqueta="Poner una foto"
            alto="h-0"
            endpoint="/api/cuenta/foto"
          />
        </div>
      </div>

      {/* --------------------------------------------- quien sos y contacto */}
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold text-rotary-ink/80">Nombre y apellido</span>
          <input
            required
            value={datos.nombre}
            onChange={(e) => cambiar("nombre")(e.target.value)}
            maxLength={120}
            className={CAMPO}
          />
        </label>

        <div className="grid sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-rotary-ink/80">Teléfono</span>
            <input
              type="tel"
              inputMode="tel"
              value={datos.telefono}
              onChange={(e) => cambiar("telefono")(e.target.value)}
              maxLength={40}
              placeholder="299 123 4567"
              className={CAMPO}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-rotary-ink/80">DNI</span>
            <input
              inputMode="numeric"
              value={datos.documento}
              onChange={(e) => cambiar("documento")(e.target.value)}
              maxLength={20}
              className={CAMPO}
            />
          </label>
        </div>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold text-rotary-ink/80">Cumpleaños</span>
          <input
            type="date"
            value={datos.nacimiento}
            onChange={(e) => cambiar("nacimiento")(e.target.value)}
            className={CAMPO}
          />
        </label>
        <p className="text-xs text-rotary-ink/75 -mt-1">
          El teléfono y el DNI son para no tener que escribirlos cada vez que
          comprás un bono o hacés una oferta.
        </p>
      </div>

      {/* -------------------------------------------------------- domicilio */}
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-bold text-rotary-ink">Dónde te mandamos</h3>
        <p className="text-xs text-rotary-ink/75 -mt-2">
          Solo hace falta si alguna vez comprás algo de la tienda que se manda
          por correo.
        </p>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold text-rotary-ink/80">Domicilio</span>
          <input
            value={datos.domicilio}
            onChange={(e) => cambiar("domicilio")(e.target.value)}
            maxLength={160}
            className={CAMPO}
          />
        </label>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-rotary-ink/80">Localidad</span>
            <input
              value={datos.localidad}
              onChange={(e) => cambiar("localidad")(e.target.value)}
              maxLength={80}
              className={CAMPO}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-rotary-ink/80">Provincia</span>
            <select
              value={datos.provincia}
              onChange={(e) => cambiar("provincia")(e.target.value)}
              className={CAMPO}
            >
              <option value="">Elegí una</option>
              {PROVINCIAS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* ------------------------------------------------ lo de la casa */}
      {deLaCasa && (
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-bold text-rotary-ink">En tu club</h3>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-rotary-ink/80">
              Número de socio de My Rotary
            </span>
            <input
              value={datos.rotaryId}
              onChange={(e) => cambiar("rotaryId")(e.target.value)}
              maxLength={40}
              inputMode="numeric"
              className={CAMPO}
            />
            <span className="text-xs text-rotary-ink/75">
              {esperando
                ? "Lo encontrás en My Rotary, en tu perfil. Si coincide con el padrón de tu club, te confirmamos la pertenencia en el acto y no tenés que esperar a nadie."
                : "Lo encontrás en My Rotary, en tu perfil."}
            </span>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-rotary-ink/80">
              Cargo este año (opcional)
            </span>
            <input
              value={datos.cargo}
              onChange={(e) => cambiar("cargo")(e.target.value)}
              maxLength={60}
              placeholder="Presidente, secretaria, tesorero…"
              className={CAMPO}
            />
            <span className="text-xs text-rotary-ink/75">
              Es para que se sepa a quién escribirle. No te da ningún permiso en
              el panel: eso lo da quien administra las cuentas.
            </span>
          </label>
        </div>
      )}

      {falta.length > 0 && (
        <p className="text-sm text-rotary-ink/75">
          Te falta cargar {falta.join(", ").replace(/, ([^,]*)$/, " y $1")}. Podés
          dejarlo para después.
        </p>
      )}
      {error && (
        <p role="alert" className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm">
          {error}
        </p>
      )}
      {aviso && (
        <p className="bg-rotary-azure/5 border border-rotary-azure/20 rounded-xl px-4 py-3 text-sm text-rotary-ink">
          {aviso}
        </p>
      )}

      <button
        type="submit"
        disabled={guardando}
        className="self-start bg-rotary-azure text-white font-bold px-8 py-3 rounded-full hover:bg-rotary-azure-dark transition-colors disabled:opacity-50"
      >
        {guardando ? "Guardando…" : "Guardar mis datos"}
      </button>
    </form>
  );
}

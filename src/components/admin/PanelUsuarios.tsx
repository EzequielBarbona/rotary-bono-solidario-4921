"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  aConcesiones,
  ClaveProvisoriaCartel,
  desdeConcesiones,
  EditorPermisos,
  estadoVacio,
  resumirPermisos,
  type EstadoPermisos,
} from "@/components/admin/EditorPermisos";

/*
 * La pantalla de usuarios del panel.
 *
 * Una tarjeta por persona, con lo que hace falta para la pregunta que se
 * hace de verdad: "¿quien tiene acceso a esto y desde cuando?". De ahi
 * que la tarjeta muestre la ultima entrada y las sesiones abiertas y no
 * solo el nombre: una cuenta que no se usa desde agosto es una cuenta
 * para dar de baja, y eso no se ve en una lista de nombres.
 */

export type UsuarioDeLaLista = {
  id: number;
  /** Vacio en la cuenta que entra con Google y nunca eligio uno. */
  usuario: string | null;
  nombre: string;
  email: string | null;
  activo: boolean;
  debeCambiarClave: boolean;
  bloqueadoHasta: string | null;
  ultimoIngresoAt: string | null;
  creadoAt: string;
  creadoPor: string | null;
  permisos: { permiso: string; alcance: string }[];
  sesiones: { abiertas: number; ultimoUso: string | null };
};

const fecha = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("es-AR", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

const cuandoFue = (iso: string | null) => {
  if (!iso) return null;
  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (dias === 0) return "hoy";
  if (dias === 1) return "ayer";
  if (dias < 30) return `hace ${dias} días`;
  return fecha(iso);
};

export function PanelUsuarios({
  usuarios,
  puedeAdministrar,
  usuarioPropio,
  campanias,
  clubes,
}: {
  usuarios: UsuarioDeLaLista[];
  puedeAdministrar: boolean;
  /** Para no ofrecerle darse de baja a si mismo. */
  usuarioPropio: number | null;
  campanias: { slug: string; nombre: string }[];
  clubes: string[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [claveNueva, setClaveNueva] = useState<{ clave: string; nombre: string } | null>(
    null
  );

  // Cual tarjeta tiene abierto el editor de permisos, y con que estado.
  const [editando, setEditando] = useState<number | null>(null);
  const [permisosEditados, setPermisosEditados] = useState<EstadoPermisos>(estadoVacio());

  // El alta.
  const [dandoAlta, setDandoAlta] = useState(false);
  const [nuevo, setNuevo] = useState({ usuario: "", nombre: "", email: "" });
  const [permisosNuevo, setPermisosNuevo] = useState<EstadoPermisos>(estadoVacio());

  async function pedir(cuerpo: Record<string, unknown>) {
    setTrabajando(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/usuarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const datos = await res.json().catch(() => null);
      if (!res.ok) {
        setError(datos?.error ?? "No se pudo completar la operación.");
        return null;
      }
      router.refresh();
      return datos as { ok: true; clave?: string };
    } catch {
      setError("Error de conexión. Intentá de nuevo.");
      return null;
    } finally {
      setTrabajando(false);
    }
  }

  async function crear() {
    const datos = await pedir({
      op: "crear",
      ...nuevo,
      permisos: aConcesiones(permisosNuevo),
    });
    if (!datos) return;
    if (datos.clave) {
      setClaveNueva({ clave: datos.clave, nombre: nuevo.nombre || nuevo.usuario });
    }
    setDandoAlta(false);
    setNuevo({ usuario: "", nombre: "", email: "" });
    setPermisosNuevo(estadoVacio());
  }

  async function guardarPermisos(u: UsuarioDeLaLista) {
    const datos = await pedir({
      op: "permisos",
      id: u.id,
      permisos: aConcesiones(permisosEditados),
    });
    if (datos) setEditando(null);
  }

  async function conClave(op: string, u: UsuarioDeLaLista) {
    const datos = await pedir({ op, id: u.id });
    if (datos?.clave) setClaveNueva({ clave: datos.clave, nombre: u.nombre });
  }

  const campo =
    "border border-rotary-ink/15 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rotary-azure";

  return (
    <div className="flex flex-col gap-5">
      {error && (
        <p
          role="alert"
          className="border-2 border-red-600 bg-red-50 text-red-800 rounded-lg px-4 py-3 text-sm font-semibold"
        >
          {error}
        </p>
      )}

      {claveNueva && (
        <ClaveProvisoriaCartel
          clave={claveNueva.clave}
          nombre={claveNueva.nombre}
          onCerrar={() => setClaveNueva(null)}
        />
      )}

      {/* ------------------------------------------------------- el alta */}
      {puedeAdministrar && !dandoAlta && (
        <button
          type="button"
          onClick={() => setDandoAlta(true)}
          className="self-start bg-rotary-azure text-white font-bold px-6 py-2.5 rounded-full hover:bg-rotary-azure-dark transition-colors"
        >
          Dar de alta una cuenta
        </button>
      )}

      {dandoAlta && (
        <div className="border-2 border-rotary-azure/30 rounded-xl p-4 flex flex-col gap-4">
          <h2 className="font-extrabold text-rotary-ink">Cuenta nueva</h2>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-rotary-ink/80">Nombre</span>
              <input
                value={nuevo.nombre}
                onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
                placeholder="Marcela Gómez"
                className={campo}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-rotary-ink/80">Usuario</span>
              <input
                value={nuevo.usuario}
                onChange={(e) => setNuevo({ ...nuevo, usuario: e.target.value })}
                placeholder="mgomez"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className={campo}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-rotary-ink/80">
                Correo{" "}
                <span className="font-normal text-rotary-ink/50">(opcional)</span>
              </span>
              <input
                type="email"
                value={nuevo.email}
                onChange={(e) => setNuevo({ ...nuevo, email: e.target.value })}
                autoCapitalize="none"
                className={campo}
              />
            </label>
          </div>
          <p className="text-xs text-rotary-ink/60 -mt-2">
            El correo también sirve para entrar. Es opcional porque no todos
            tienen uno que usen, y obligar a inventar uno es peor.
          </p>

          <EditorPermisos
            estado={permisosNuevo}
            onCambio={setPermisosNuevo}
            campanias={campanias}
            clubes={clubes}
          />

          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              disabled={trabajando}
              onClick={crear}
              className="bg-rotary-azure text-white font-bold px-6 py-2.5 rounded-full hover:bg-rotary-azure-dark disabled:opacity-50 transition-colors"
            >
              {trabajando ? "Creando..." : "Crear la cuenta"}
            </button>
            <button
              type="button"
              onClick={() => setDandoAlta(false)}
              className="text-sm font-semibold text-rotary-ink/60 px-4 hover:underline"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------- las cuentas */}
      {usuarios.length === 0 ? (
        <p className="text-sm text-rotary-ink/60 border border-dashed border-rotary-ink/20 rounded-lg p-6 text-center">
          Todavía no hay ninguna cuenta. Mientras no haya, al panel se entra con
          la clave del sitio.
        </p>
      ) : (
        usuarios.map((u) => {
          const bloqueada = u.bloqueadoHasta && new Date(u.bloqueadoHasta) > new Date();
          return (
            <div
              key={u.id}
              className={`border rounded-xl p-4 flex flex-col gap-3 ${
                u.activo ? "border-rotary-ink/10" : "border-rotary-ink/10 bg-rotary-ink/5"
              }`}
            >
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-extrabold text-rotary-ink flex items-center gap-2 flex-wrap">
                    {u.nombre}
                    {u.id === usuarioPropio && (
                      <span className="text-[10px] uppercase tracking-wide font-bold bg-rotary-azure/10 text-rotary-azure-dark rounded-full px-2 py-0.5">
                        vos
                      </span>
                    )}
                    {!u.activo && (
                      <span className="text-[10px] uppercase tracking-wide font-bold bg-rotary-ink/15 text-rotary-ink/70 rounded-full px-2 py-0.5">
                        dada de baja
                      </span>
                    )}
                    {u.debeCambiarClave && u.activo && (
                      <span className="text-[10px] uppercase tracking-wide font-bold bg-amber-100 text-amber-800 rounded-full px-2 py-0.5">
                        clave provisoria
                      </span>
                    )}
                    {bloqueada && (
                      <span className="text-[10px] uppercase tracking-wide font-bold bg-red-100 text-red-800 rounded-full px-2 py-0.5">
                        bloqueada por intentos
                      </span>
                    )}
                  </span>
                  {/* break-all porque un correo es una palabra sola: el de
                      un club es largo y empujaba la ficha al costado. */}
                  <span className="break-all text-sm text-rotary-ink/60">
                    {[u.usuario, u.email].filter(Boolean).join(" · ")}
                  </span>
                </div>

                {u.sesiones.abiertas > 0 && (
                  <span className="text-xs text-green-800 bg-green-50 border border-green-600/30 rounded-full px-2.5 py-1 whitespace-nowrap">
                    {u.sesiones.abiertas} sesión
                    {u.sesiones.abiertas > 1 ? "es" : ""} abierta
                    {u.sesiones.abiertas > 1 ? "s" : ""}
                  </span>
                )}
              </div>

              <p className="text-sm text-rotary-ink/70">
                {resumirPermisos(u.permisos)}
              </p>

              <p className="text-xs text-rotary-ink/50">
                {u.ultimoIngresoAt
                  ? `Última entrada ${cuandoFue(u.ultimoIngresoAt)}.`
                  : "Todavía no entró nunca."}{" "}
                Cuenta creada el {fecha(u.creadoAt)}
                {u.creadoPor ? ` por ${u.creadoPor}` : ""}.
              </p>

              {puedeAdministrar && (
                <div className="flex gap-2 flex-wrap border-t border-rotary-ink/10 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (editando === u.id) {
                        setEditando(null);
                      } else {
                        setEditando(u.id);
                        setPermisosEditados(desdeConcesiones(u.permisos));
                      }
                    }}
                    className="text-xs font-bold border border-rotary-azure text-rotary-azure rounded-full px-3 py-1.5 hover:bg-rotary-azure/10 transition-colors"
                  >
                    {editando === u.id ? "Cerrar permisos" : "Editar permisos"}
                  </button>

                  <button
                    type="button"
                    disabled={trabajando}
                    onClick={() => conClave("resetear", u)}
                    className="text-xs font-bold border border-rotary-ink/20 text-rotary-ink/70 rounded-full px-3 py-1.5 hover:bg-rotary-ink/5 disabled:opacity-50 transition-colors"
                  >
                    Resetear contraseña
                  </button>

                  {u.sesiones.abiertas > 0 && (
                    <button
                      type="button"
                      disabled={trabajando}
                      onClick={() => pedir({ op: "cerrar-sesiones", id: u.id })}
                      className="text-xs font-bold border border-rotary-ink/20 text-rotary-ink/70 rounded-full px-3 py-1.5 hover:bg-rotary-ink/5 disabled:opacity-50 transition-colors"
                    >
                      Cerrar sus sesiones
                    </button>
                  )}

                  {u.activo ? (
                    u.id !== usuarioPropio && (
                      <button
                        type="button"
                        disabled={trabajando}
                        onClick={() => pedir({ op: "desactivar", id: u.id })}
                        className="text-xs font-bold border border-red-600/40 text-red-700 rounded-full px-3 py-1.5 hover:bg-red-50 disabled:opacity-50 transition-colors"
                      >
                        Dar de baja
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={trabajando}
                      onClick={() => conClave("reactivar", u)}
                      className="text-xs font-bold border border-green-700/40 text-green-800 rounded-full px-3 py-1.5 hover:bg-green-50 disabled:opacity-50 transition-colors"
                    >
                      Reactivar
                    </button>
                  )}
                </div>
              )}

              {editando === u.id && (
                <div className="border-t border-rotary-ink/10 pt-4 flex flex-col gap-4">
                  <EditorPermisos
                    estado={permisosEditados}
                    onCambio={setPermisosEditados}
                    campanias={campanias}
                    clubes={clubes}
                  />
                  <button
                    type="button"
                    disabled={trabajando}
                    onClick={() => guardarPermisos(u)}
                    className="self-start bg-rotary-azure text-white font-bold px-6 py-2.5 rounded-full hover:bg-rotary-azure-dark disabled:opacity-50 transition-colors"
                  >
                    {trabajando ? "Guardando..." : "Guardar los permisos"}
                  </button>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

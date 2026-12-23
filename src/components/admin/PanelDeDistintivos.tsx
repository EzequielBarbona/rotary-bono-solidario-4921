"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  COLORES_DE_CHAPITA,
  clasesDeColor,
  inicialesDeChapita,
} from "@/lib/distintivos-tipos";
import { useIrAlFormulario } from "@/components/admin/useIrAlFormulario";

/*
 * Las chapitas del perfil: crearlas, corregirlas y ponerselas a alguien.
 *
 * Son dos cosas distintas en la misma pantalla porque se usan juntas:
 * se crea "Socio Paul Harris" y lo primero que se quiere hacer es
 * ponersela a los cuatro que la tienen. Separarlas en dos secciones del
 * panel obligaria a ir y venir.
 *
 * El descuento vive en la chapita y no en el codigo de la tienda: el
 * 10% de hoy puede ser 15% en marzo, y eso lo decide una persona.
 */

export type DistintivoEnPanel = {
  id: number;
  slug: string;
  nombre: string;
  detalle: string;
  color: string;
  icono: string | null;
  descuentoPorciento: number;
  activo: boolean;
  orden: number;
  /** A cuantas cuentas se le puso, incluidas las vencidas. */
  cuantos: number;
};

export type PuestoEnPanel = {
  id: number;
  slug: string;
  distintivo: string;
  usuarioId: number;
  persona: string;
  email: string | null;
  club: string | null;
  desde: string;
  hasta: string | null;
  puestoPor: string | null;
  nota: string | null;
};

type Formulario = {
  slug: string;
  nombre: string;
  detalle: string;
  color: string;
  descuentoPorciento: string;
  activo: boolean;
  orden: string;
};

const VACIO: Formulario = {
  slug: "",
  nombre: "",
  detalle: "",
  color: "azure",
  descuentoPorciento: "0",
  activo: true,
  orden: "0",
};

function aFormulario(c: DistintivoEnPanel): Formulario {
  return {
    slug: c.slug,
    nombre: c.nombre,
    detalle: c.detalle,
    color: c.color,
    descuentoPorciento: String(c.descuentoPorciento),
    activo: c.activo,
    orden: String(c.orden),
  };
}

export function Chapita({
  nombre,
  color,
  icono,
  chica,
}: {
  nombre: string;
  color: string;
  icono?: string | null;
  chica?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-extrabold ${clasesDeColor(
        color
      )} ${chica ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"}`}
    >
      {icono ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={icono} alt="" className="size-4 rounded-full object-cover" />
      ) : (
        <span aria-hidden className="opacity-70">
          {inicialesDeChapita(nombre)}
        </span>
      )}
      {nombre}
    </span>
  );
}

export function PanelDeDistintivos({
  chapitas,
  puestas,
}: {
  chapitas: DistintivoEnPanel[];
  puestas: PuestoEnPanel[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<Formulario>(VACIO);
  /** El slug que se esta editando, o null cuando es una chapita nueva. */
  const [editando, setEditando] = useState<string | null>(null);
  const alFormulario = useIrAlFormulario<HTMLElement>(editando);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Para ponersela a alguien.
  const [aQuien, setAQuien] = useState("");
  const [cualSlug, setCualSlug] = useState(chapitas[0]?.slug ?? "");

  const cambiar = <K extends keyof Formulario>(k: K, v: Formulario[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  async function mandar(cuerpo: Record<string, unknown>) {
    setTrabajando(true);
    setError(null);
    try {
      const r = await fetch("/api/admin/distintivos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const datos = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(datos.error ?? "No se pudo guardar.");
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError("No se pudo conectar.");
      return false;
    } finally {
      setTrabajando(false);
    }
  }

  async function guardar() {
    const ok = await mandar({
      op: editando ? "editar" : "crear",
      distintivo: {
        ...form,
        descuentoPorciento: Number(form.descuentoPorciento) || 0,
        orden: Number(form.orden) || 0,
      },
    });
    if (ok) {
      setForm(VACIO);
      setEditando(null);
    }
  }

  async function otorgar() {
    const ok = await mandar({ op: "otorgar", slug: cualSlug, aQuien: aQuien.trim() });
    if (ok) setAQuien("");
  }

  return (
    <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold text-rotary-azure-dark">
          Distintivos
        </h1>
        <p className="text-foreground/75 text-pretty max-w-2xl">
          Las chapitas que lleva una cuenta en su perfil. La de Socio PolioPlus
          la pone sola el alta de un socio; las demás se ponen acá. Si la
          chapita tiene descuento, se lo hace en la tienda a todo producto que
          lo acepte.
        </p>
      </header>

      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 border border-red-200 text-red-800 px-4 py-3 font-semibold">
          {error}
        </p>
      )}

      {/* ------------------------------------------------ el catalogo */}
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-extrabold text-rotary-azure-dark">
          Las chapitas que hay
        </h2>
        {chapitas.length === 0 && (
          <p className="text-foreground/75">
            Todavía no hay ninguna. La primera que conviene crear es la de
            Socio PolioPlus, con el slug <code>socio-polioplus</code>: es la
            que busca el alta de un socio.
          </p>
        )}
        <ul className="flex flex-col gap-3">
          {chapitas.map((c) => (
            <li
              key={c.id}
              className={`rounded-2xl border p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between ${
                c.activo
                  ? "bg-white border-rotary-ink/10"
                  : "bg-rotary-ink/5 border-rotary-ink/10"
              }`}
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Chapita nombre={c.nombre} color={c.color} icono={c.icono} />
                  {c.descuentoPorciento > 0 && (
                    <span className="text-sm font-extrabold text-rotary-azure">
                      {c.descuentoPorciento}% en la tienda
                    </span>
                  )}
                  {!c.activo && (
                    <span className="text-sm font-semibold text-foreground/75">
                      desactivada
                    </span>
                  )}
                </div>
                {c.detalle && (
                  <p className="text-sm text-foreground/75 text-pretty">
                    {c.detalle}
                  </p>
                )}
                <p className="text-xs text-foreground/75">
                  <code>{c.slug}</code> · {c.cuantos}{" "}
                  {c.cuantos === 1 ? "persona" : "personas"}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={trabajando}
                  onClick={() => {
                    setEditando(c.slug);
                    setForm(aFormulario(c));
                  }}
                  className="rounded-full border border-rotary-azure text-rotary-azure px-4 py-1.5 text-sm font-bold hover:bg-rotary-azure/10 disabled:opacity-50"
                >
                  Corregir
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* --------------------------------------------- crear o corregir */}
      <section
        ref={alFormulario}
        className="rounded-3xl bg-white border border-rotary-ink/10 p-5 flex flex-col gap-4"
      >
        <h2 className="text-xl font-extrabold text-rotary-azure-dark">
          {editando ? `Corregir "${form.nombre}"` : "Una chapita nueva"}
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Nombre</span>
            <input
              value={form.nombre}
              onChange={(e) => cambiar("nombre", e.target.value)}
              placeholder="Socio PolioPlus"
              className="rounded-xl border border-rotary-ink/20 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">
              Slug{" "}
              <span className="font-normal text-foreground/75">
                (no se cambia después)
              </span>
            </span>
            <input
              value={form.slug}
              disabled={editando !== null}
              onChange={(e) => cambiar("slug", e.target.value)}
              placeholder="socio-polioplus"
              className="rounded-xl border border-rotary-ink/20 px-3 py-2 disabled:bg-rotary-ink/5"
            />
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-sm font-semibold">Qué dice</span>
            <input
              value={form.detalle}
              onChange={(e) => cambiar("detalle", e.target.value)}
              placeholder="Se comprometió a aportar 100 dólares por año hasta erradicar la polio."
              className="rounded-xl border border-rotary-ink/20 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Color</span>
            <select
              value={form.color}
              onChange={(e) => cambiar("color", e.target.value)}
              className="rounded-xl border border-rotary-ink/20 px-3 py-2"
            >
              {COLORES_DE_CHAPITA.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">
              Descuento en la tienda (%)
            </span>
            <input
              type="number"
              min={0}
              max={100}
              value={form.descuentoPorciento}
              onChange={(e) => cambiar("descuentoPorciento", e.target.value)}
              className="rounded-xl border border-rotary-ink/20 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Orden</span>
            <input
              type="number"
              value={form.orden}
              onChange={(e) => cambiar("orden", e.target.value)}
              className="rounded-xl border border-rotary-ink/20 px-3 py-2"
            />
          </label>
          <label className="flex items-center gap-2 sm:col-span-2">
            <input
              type="checkbox"
              checked={form.activo}
              onChange={(e) => cambiar("activo", e.target.checked)}
              className="size-4 accent-rotary-azure"
            />
            <span className="text-sm font-semibold">
              Activa{" "}
              <span className="font-normal text-foreground/75">
                — desactivada deja de descontar y no se puede otorgar, pero las
                que ya se dieron quedan.
              </span>
            </span>
          </label>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-sm text-foreground/75">Se va a ver así:</span>
          <Chapita nombre={form.nombre || "Nombre"} color={form.color} />
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            disabled={trabajando || form.nombre.trim().length < 2}
            onClick={guardar}
            className="rounded-full bg-rotary-azure text-white px-5 py-2 font-extrabold hover:bg-rotary-azure-dark disabled:opacity-50"
          >
            {editando ? "Guardar los cambios" : "Crear la chapita"}
          </button>
          {editando && (
            <button
              type="button"
              disabled={trabajando}
              onClick={() => {
                setEditando(null);
                setForm(VACIO);
              }}
              className="rounded-full border border-rotary-ink/20 px-5 py-2 font-bold hover:bg-rotary-ink/5"
            >
              Cancelar
            </button>
          )}
        </div>
      </section>

      {/* --------------------------------------------- ponersela a alguien */}
      <section className="rounded-3xl bg-white border border-rotary-ink/10 p-5 flex flex-col gap-4">
        <h2 className="text-xl font-extrabold text-rotary-azure-dark">
          Ponérsela a alguien
        </h2>
        <p className="text-sm text-foreground/75 text-pretty">
          Se busca por correo o por nombre de usuario, que es lo que la persona
          usa para entrar. Tiene que tener cuenta.
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <select
            aria-label="Qué chapita"
            value={cualSlug}
            onChange={(e) => setCualSlug(e.target.value)}
            className="rounded-xl border border-rotary-ink/20 px-3 py-2"
          >
            {chapitas
              .filter((c) => c.activo)
              .map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.nombre}
                </option>
              ))}
          </select>
          <input
            value={aQuien}
            onChange={(e) => setAQuien(e.target.value)}
            placeholder="correo@ejemplo.org"
            className="flex-1 rounded-xl border border-rotary-ink/20 px-3 py-2"
          />
          <button
            type="button"
            disabled={trabajando || aQuien.trim().length < 3 || !cualSlug}
            onClick={otorgar}
            className="rounded-full bg-rotary-azure text-white px-5 py-2 font-extrabold hover:bg-rotary-azure-dark disabled:opacity-50"
          >
            Ponérsela
          </button>
        </div>
      </section>

      {/* ------------------------------------------------- quien la tiene */}
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-extrabold text-rotary-azure-dark">
          Quién tiene cada una
        </h2>
        {puestas.length === 0 && (
          <p className="text-foreground/75">Todavía no se le puso a nadie.</p>
        )}
        <ul className="flex flex-col gap-2">
          {puestas.map((p) => (
            <li
              key={p.id}
              className="rounded-2xl bg-white border border-rotary-ink/10 px-4 py-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-col gap-0.5">
                <span className="font-bold">
                  {p.persona}
                  {p.club && (
                    <span className="font-normal text-foreground/75">
                      {" "}
                      · {p.club}
                    </span>
                  )}
                </span>
                <span className="text-sm text-foreground/75">
                  {p.distintivo}
                  {p.hasta && " · vencida"}
                  {p.puestoPor && ` · la puso ${p.puestoPor}`}
                </span>
              </div>
              {!p.hasta && (
                <button
                  type="button"
                  disabled={trabajando}
                  onClick={() =>
                    mandar({ op: "sacar", slug: p.slug, usuarioId: p.usuarioId })
                  }
                  className="self-start rounded-full border border-red-300 text-red-700 px-4 py-1.5 text-sm font-bold hover:bg-red-50 disabled:opacity-50"
                >
                  Sacársela
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

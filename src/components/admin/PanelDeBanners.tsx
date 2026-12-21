"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useIrAlAviso } from "@/components/admin/AvisoAca";
import { SubirFoto } from "@/components/admin/SubirFoto";
import { useIrAlFormulario } from "@/components/admin/useIrAlFormulario";
import {
  BOTON_POR_OMISION,
  type BannerEnPanel,
  faltaParaPublicar,
} from "@/lib/banners-tipos";

/*
 * Las publicidades de la portada.
 *
 * Lo que va arriba de todo en el inicio no se escribe en el codigo: el
 * distrito decide qué promociona esta semana y eso cambia mas seguido
 * que este repositorio. Es la misma idea que las piezas de difusion,
 * pero al reves: aquellas salen solas de lo que esta publicado, y estas
 * las elige una persona.
 *
 * La pantalla corre la misma `faltaParaPublicar` que la ruta, por lo de
 * siempre: dice qué falta antes de apretar, y la ruta lo vuelve a
 * chequear porque el formulario se puede saltear.
 */

type Formulario = {
  titulo: string;
  bajada: string;
  imagen: string | null;
  imagenAlt: string;
  destino: string;
  boton: string;
  orden: string;
};

const VACIO: Formulario = {
  titulo: "",
  bajada: "",
  imagen: null,
  imagenAlt: "",
  destino: "",
  boton: "",
  orden: "0",
};

const aFormulario = (b: BannerEnPanel): Formulario => ({
  titulo: b.titulo,
  bajada: b.bajada,
  imagen: b.imagen,
  // El alt se guarda vacio y se lee como el titulo: si el formulario
  // mostrara el titulo copiado ahi, cambiar el titulo dejaria el alt
  // viejo sin que nadie se entere.
  imagenAlt: b.imagenAlt === b.titulo ? "" : b.imagenAlt,
  destino: b.destino,
  boton: b.boton,
  orden: String(b.orden),
});

const campo = "rounded-xl border border-rotary-ink/20 px-3 py-2";

export function PanelDeBanners({ banners }: { banners: BannerEnPanel[] }) {
  const router = useRouter();
  const [form, setForm] = useState<Formulario>(VACIO);
  /** Cuál se está corrigiendo, o null cuando es una nueva. */
  const [editando, setEditando] = useState<number | null>(null);
  const alFormulario = useIrAlFormulario<HTMLElement>(editando);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const cajaDelAviso = useIrAlAviso(aviso);

  const cambiar = <K extends keyof Formulario>(k: K, v: Formulario[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const falta = faltaParaPublicar(form);

  async function mandar(cuerpo: Record<string, unknown>) {
    setTrabajando(true);
    setError(null);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/banners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const datos = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(datos.error ?? "No se pudo guardar.");
        return null;
      }
      router.refresh();
      return datos as Record<string, unknown>;
    } catch {
      setError("No se pudo conectar.");
      return null;
    } finally {
      setTrabajando(false);
    }
  }

  async function guardar() {
    const datos = await mandar({
      op: editando === null ? "crear" : "editar",
      id: editando,
      banner: {
        titulo: form.titulo,
        bajada: form.bajada,
        imagen: form.imagen,
        imagenAlt: form.imagenAlt,
        destino: form.destino,
        boton: form.boton,
        orden: Number(form.orden) || 0,
      },
    });
    if (!datos) return;
    if (datos.despublicada) {
      setAviso(
        "Quedó incompleta, así que salió de la portada. Completala y volvé a publicarla."
      );
    }
    setForm(VACIO);
    setEditando(null);
  }

  async function borrar(b: BannerEnPanel) {
    if (!confirm(`¿Borrar "${b.titulo}"? No se puede deshacer.`)) return;
    const ok = await mandar({ op: "borrar", id: b.id });
    if (ok && editando === b.id) {
      setForm(VACIO);
      setEditando(null);
    }
  }

  return (
    <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold text-rotary-azure-dark">Publicidades</h1>
        <p className="text-foreground/75 text-pretty max-w-2xl">
          Las franjas con imagen que se ven arriba de todo en el inicio. Sirven
          para lo que el distrito quiera destacar esta semana: un bono, una
          colecta, un evento, algo del Rotashop. Van en el orden que se les
          ponga y no aparecen hasta que se las publica.
        </p>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 text-red-800 px-4 py-3 font-semibold"
        >
          {error}
        </p>
      )}
      {aviso && (
        <p ref={cajaDelAviso} className="rounded-2xl bg-rotary-gold/20 border border-rotary-gold px-4 py-3 font-semibold text-rotary-ink">
          {aviso}
        </p>
      )}

      {/* ------------------------------------------------- las que hay */}
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-extrabold text-rotary-azure-dark">
          Las que hay
        </h2>
        {banners.length === 0 && (
          <p className="text-foreground/70 text-pretty">
            Todavía no hay ninguna. Mientras no haya ninguna publicada, el
            inicio arranca directo con lo que se está vendiendo.
          </p>
        )}
        <ul className="flex flex-col gap-3">
          {banners.map((b) => {
            const leFalta = faltaParaPublicar(b);
            return (
              <li
                key={b.id}
                className={`rounded-2xl border p-4 flex flex-col gap-3 sm:flex-row sm:items-center ${
                  b.publicado
                    ? "bg-white border-rotary-ink/10"
                    : "bg-rotary-ink/5 border-rotary-ink/10"
                }`}
              >
                {b.imagen ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={b.imagen}
                    alt=""
                    className="w-full sm:w-40 h-24 object-cover rounded-xl border border-rotary-ink/10"
                  />
                ) : (
                  <div className="w-full sm:w-40 h-24 rounded-xl bg-rotary-azure/5 grid place-items-center text-sm text-rotary-azure/50">
                    sin imagen
                  </div>
                )}

                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-rotary-azure-dark">
                      {b.titulo}
                    </span>
                    {b.publicado ? (
                      <span className="rounded-full bg-rotary-azure text-white px-2.5 py-0.5 text-xs font-extrabold">
                        En la portada
                      </span>
                    ) : (
                      <span className="rounded-full bg-rotary-ink/10 px-2.5 py-0.5 text-xs font-extrabold text-foreground/70">
                        Sin publicar
                      </span>
                    )}
                  </div>
                  {b.bajada && (
                    <p className="text-sm text-foreground/70 text-pretty">{b.bajada}</p>
                  )}
                  <p className="text-xs text-foreground/55 break-all">
                    orden {b.orden}
                    {b.destino ? ` · lleva a ${b.destino}` : " · todavía no lleva a ningún lado"}
                  </p>
                  {leFalta.length > 0 && (
                    <p className="text-xs font-semibold text-amber-800">
                      Para publicarla falta {leFalta.join(", ")}.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 sm:flex-col">
                  <button
                    type="button"
                    disabled={trabajando}
                    onClick={() => {
                      setEditando(b.id);
                      setForm(aFormulario(b));
                    }}
                    className="rounded-full border border-rotary-azure text-rotary-azure px-4 py-1.5 text-sm font-bold hover:bg-rotary-azure/10 disabled:opacity-50"
                  >
                    Corregir
                  </button>
                  <button
                    type="button"
                    disabled={trabajando || (!b.publicado && leFalta.length > 0)}
                    onClick={() =>
                      mandar({ op: b.publicado ? "despublicar" : "publicar", id: b.id })
                    }
                    className="rounded-full bg-rotary-azure text-white px-4 py-1.5 text-sm font-bold hover:bg-rotary-azure-dark disabled:opacity-40"
                  >
                    {b.publicado ? "Sacar de la portada" : "Publicar"}
                  </button>
                  <button
                    type="button"
                    disabled={trabajando}
                    onClick={() => borrar(b)}
                    className="rounded-full border border-red-300 text-red-700 px-4 py-1.5 text-sm font-bold hover:bg-red-50 disabled:opacity-50"
                  >
                    Borrar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* --------------------------------------------- crear o corregir */}
      <section
        ref={alFormulario}
        className="rounded-3xl bg-white border border-rotary-ink/10 p-5 flex flex-col gap-4"
      >
        <h2 className="text-xl font-extrabold text-rotary-azure-dark">
          {editando === null ? "Una publicidad nueva" : `Corregir "${form.titulo}"`}
        </h2>

        <SubirFoto
          url={form.imagen}
          onCambio={(url) => cambiar("imagen", url)}
          etiqueta="Subir la imagen"
          endpoint="/api/admin/banners/foto"
        />
        <p className="text-sm text-foreground/60 text-pretty">
          Se ve apaisada y ancha: una foto horizontal queda mejor que una
          vertical. El texto va encima, así que conviene que no tenga letras.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-sm font-semibold">Título</span>
            <input
              value={form.titulo}
              onChange={(e) => cambiar("titulo", e.target.value)}
              placeholder="Bono solidario del Rotary Club de Cipolletti"
              className={campo}
            />
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-sm font-semibold">
              Bajada <span className="font-normal text-foreground/55">(opcional)</span>
            </span>
            <input
              value={form.bajada}
              onChange={(e) => cambiar("bajada", e.target.value)}
              placeholder="$2.500 el número. Se sortea el 19 de diciembre."
              className={campo}
            />
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-sm font-semibold">A dónde lleva</span>
            <input
              value={form.destino}
              onChange={(e) => cambiar("destino", e.target.value)}
              placeholder="/rotashop"
              className={campo}
            />
            <span className="text-xs text-foreground/55 text-pretty">
              Una pantalla del sitio, escrita desde la barra (
              <code>/rotashop</code>, <code>/bonos</code>,{" "}
              <code>/calendario</code>), o una dirección completa que empiece
              con <code>https://</code>.
            </span>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">
              Lo que dice el botón{" "}
              <span className="font-normal text-foreground/55">(opcional)</span>
            </span>
            <input
              value={form.boton}
              onChange={(e) => cambiar("boton", e.target.value)}
              placeholder={BOTON_POR_OMISION}
              className={campo}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Orden</span>
            <input
              type="number"
              value={form.orden}
              onChange={(e) => cambiar("orden", e.target.value)}
              className={campo}
            />
            <span className="text-xs text-foreground/55">
              Más chico va primero.
            </span>
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-sm font-semibold">
              Qué muestra la imagen{" "}
              <span className="font-normal text-foreground/55">(opcional)</span>
            </span>
            <input
              value={form.imagenAlt}
              onChange={(e) => cambiar("imagenAlt", e.target.value)}
              placeholder="Vacío: se usa el título"
              className={campo}
            />
            <span className="text-xs text-foreground/55 text-pretty">
              Es lo que le lee el teléfono a quien no ve la pantalla.
            </span>
          </label>
        </div>

        {falta.length > 0 && (
          <p className="text-sm font-semibold text-amber-800 text-pretty">
            Se puede guardar así, pero para que aparezca en la portada falta{" "}
            {falta.join(", ")}.
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={trabajando || form.titulo.trim().length < 2}
            onClick={guardar}
            className="rounded-full bg-rotary-azure text-white px-6 py-2.5 font-extrabold hover:bg-rotary-azure-dark disabled:opacity-50"
          >
            {trabajando ? "Guardando..." : "Guardar"}
          </button>
          {editando !== null && (
            <button
              type="button"
              disabled={trabajando}
              onClick={() => {
                setForm(VACIO);
                setEditando(null);
              }}
              className="rounded-full border border-rotary-ink/20 px-6 py-2.5 font-bold hover:bg-rotary-ink/5 disabled:opacity-50"
            >
              Dejar de corregir
            </button>
          )}
        </div>
      </section>
    </main>
  );
}

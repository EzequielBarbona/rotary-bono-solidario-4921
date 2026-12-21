"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useIrAlAviso } from "@/components/admin/AvisoAca";
import { SubirFoto } from "@/components/admin/SubirFoto";
import {
  CARAS,
  MARCA_DISTRITO,
  type CaraId,
  type Marca,
} from "@/lib/marca-tipos";

/*
 * La cara del sitio segun la rama.
 *
 * Tres pestañas y no una pantalla por rama: lo que se carga en las tres
 * es lo mismo, y puestas una al lado de la otra se ve de un vistazo
 * cual falta.
 *
 * **Lo que se deja vacio no queda vacio: queda como el distrito.** Es la
 * regla de las secciones —lo que no esta configurado esta abierto— y es
 * lo que hace que se pueda cargar de a poco: el que consiguio el logo de
 * Rotaract lo sube hoy y escribe la portada el mes que viene, sin que en
 * el medio un rotaractiano entre a una pantalla a medio hacer.
 */

export type MarcaEnPanel = Marca & { cara: CaraId };

const CAJA =
  "w-full min-w-0 border border-rotary-ink/25 rounded-lg px-3 py-2 text-base text-rotary-ink focus:outline-none focus:ring-2 focus:ring-rotary-azure/40";

/** Lo que mide el logo, preguntandoselo al navegador. */
function medir(url: string): Promise<{ ancho: number; alto: number }> {
  return new Promise((resolver) => {
    const img = new window.Image();
    img.onload = () =>
      resolver({ ancho: img.naturalWidth || 640, alto: img.naturalHeight || 286 });
    img.onerror = () => resolver({ ancho: 640, alto: 286 });
    img.src = url;
  });
}

export function PanelDeApariencia({ marcas }: { marcas: MarcaEnPanel[] }) {
  const router = useRouter();
  const [cual, setCual] = useState<CaraId>("rotary");
  const [formularios, setFormularios] = useState<Record<string, Marca>>(() =>
    Object.fromEntries(marcas.map((m) => [m.cara, { ...m }]))
  );
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const cajaDelAviso = useIrAlAviso(aviso);

  const form = formularios[cual] ?? { ...MARCA_DISTRITO };
  const cambiar = <C extends keyof Marca>(campo: C, valor: Marca[C]) =>
    setFormularios((f) => ({ ...f, [cual]: { ...f[cual], [campo]: valor } }));

  async function ponerLogo(url: string | null) {
    if (!url) {
      cambiar("logo", null);
      return;
    }
    const medidas = await medir(url);
    setFormularios((f) => ({
      ...f,
      [cual]: { ...f[cual], logo: url, logoAncho: medidas.ancho, logoAlto: medidas.alto },
    }));
  }

  async function guardar() {
    setGuardando(true);
    setError(null);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/apariencia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cara: cual, ...form }),
      });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setError(datos?.error ?? "No se pudo guardar.");
        return;
      }
      setAviso(
        "Guardado. En el sitio se ve dentro de medio minuto, y cada persona lo ve recién cuando vuelve a cargar la página."
      );
      router.refresh();
    } catch {
      setError("No se pudo guardar. Fijate la conexión.");
    } finally {
      setGuardando(false);
    }
  }

  const laCara = CARAS.find((c) => c.id === cual) ?? CARAS[0];

  return (
    <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold text-rotary-ink">La cara del sitio</h1>
        <p className="text-rotary-ink/70">
          El sitio ya se pinta con los colores de cada rama. Acá se carga lo
          demás: el logo del encabezado y el encabezado de la portada que ve
          cada una.
        </p>
        <p className="text-sm text-rotary-ink/60">
          <strong>Lo que se deja vacío queda como el distrito.</strong> Se puede
          cargar de a poco: primero el logo, la portada otro día. Y esto no
          cambia quién entra a qué sección: eso se configura en Secciones.
        </p>
      </header>

      {error && (
        <p
          role="alert"
          className="bg-red-50 border border-red-300 text-red-800 rounded-lg px-4 py-3 text-sm font-semibold"
        >
          {error}
        </p>
      )}
      {aviso && (
        <p
          ref={cajaDelAviso}
          role="status"
          className="bg-rotary-teal/10 border border-rotary-teal/40 text-rotary-ink rounded-lg px-4 py-3 text-sm font-semibold"
        >
          {aviso}
        </p>
      )}

      {/* Las tres ramas, una al lado de la otra. */}
      <div className="flex flex-wrap gap-2" role="tablist">
        {CARAS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={cual === c.id}
            onClick={() => {
              setError(null);
              setAviso(null);
              setCual(c.id);
            }}
            className={
              cual === c.id
                ? "rounded-full bg-rotary-azure text-white font-bold px-5 py-2.5"
                : "rounded-full border border-rotary-ink/25 text-rotary-ink font-bold px-5 py-2.5 hover:border-rotary-azure"
            }
          >
            {c.nombre}
          </button>
        ))}
      </div>

      <p className="text-sm text-rotary-ink/60">{laCara.quienLaVe}</p>

      <section className="min-w-0 border border-rotary-ink/15 rounded-xl p-4 flex flex-col gap-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-rotary-ink/50">
          El logo del encabezado
        </h2>
        <SubirFoto
          url={form.logo}
          onCambio={ponerLogo}
          etiqueta="Subir el logo"
          alto="h-28"
          endpoint="/api/admin/apariencia/logo"
        />
        <p className="text-xs text-rotary-ink/55">
          En PNG con fondo transparente, bajado del Brand Center de My Rotary.
          Nada de SVG: se dibuja en todas las pantallas y un SVG puede traer
          código adentro. Sin logo cargado, va el del distrito.
        </p>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold text-rotary-ink">
            Qué dice el logo
          </span>
          <input
            className={CAJA}
            value={form.logoAlt}
            onChange={(e) => cambiar("logoAlt", e.target.value)}
          />
          <span className="text-xs text-rotary-ink/55">
            Lo lee en voz alta el celular de quien no ve la pantalla, y es lo
            que se muestra si la imagen no carga.
          </span>
        </label>
      </section>

      <section className="min-w-0 border border-rotary-ink/15 rounded-xl p-4 flex flex-col gap-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-rotary-ink/50">
          El encabezado de la portada
        </h2>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold text-rotary-ink">
            La línea chica de arriba
          </span>
          <input
            className={CAJA}
            value={form.volanta}
            onChange={(e) => cambiar("volanta", e.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold text-rotary-ink">El título grande</span>
          <input
            className={CAJA}
            value={form.titulo}
            onChange={(e) => cambiar("titulo", e.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold text-rotary-ink">El párrafo de abajo</span>
          <textarea
            className={`${CAJA} min-h-28`}
            value={form.bajada}
            onChange={(e) => cambiar("bajada", e.target.value)}
          />
        </label>
      </section>

      {/* Como va a quedar, con los colores de esa rama. */}
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-bold uppercase tracking-wide text-rotary-ink/50">
          Cómo se va a ver
        </h2>
        <div
          data-rama={cual}
          className="rounded-xl overflow-hidden bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white px-4 py-8 flex flex-col items-center gap-3 text-center"
        >
          {form.logo && (
            <span className="bg-white rounded-xl px-4 py-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={form.logo} alt={form.logoAlt} className="h-10 w-auto" />
            </span>
          )}
          <span className="uppercase tracking-widest text-xs font-semibold text-rotary-gold">
            {form.volanta || MARCA_DISTRITO.volanta}
          </span>
          <strong className="text-2xl font-extrabold leading-tight text-balance">
            {form.titulo || MARCA_DISTRITO.titulo}
          </strong>
          <p className="text-sm opacity-90 text-pretty max-w-xl">
            {form.bajada || MARCA_DISTRITO.bajada}
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={guardar}
          disabled={guardando}
          className="bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark transition-colors disabled:opacity-50"
        >
          Guardar {laCara.nombre}
        </button>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setAviso(null);
            setFormularios((f) => ({ ...f, [cual]: { ...MARCA_DISTRITO } }));
          }}
          className="text-sm font-bold text-rotary-ink/70 underline"
        >
          Dejarla como la del distrito
        </button>
      </div>
    </main>
  );
}

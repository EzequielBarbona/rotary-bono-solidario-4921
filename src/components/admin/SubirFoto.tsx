"use client";

import { useRef, useState } from "react";

/**
 * Elegir una foto y subirla, con la foto a la vista.
 *
 * Se usa en los cuatro lugares del Informativo que llevan imagen —la
 * tapa, cada foto de un proyecto, las placas de campania y la foto de
 * cada integrante del comite—, y por eso muestra siempre lo mismo: el
 * boton, la barra mientras sube, y la foto ya subida con la opcion de
 * sacarla.
 *
 * Sube ni bien se elige el archivo, sin esperar a que se guarde la
 * edicion. Es a proposito: quien carga la revista desde el celular elige
 * la foto, ve que entro, y sigue. Guardar al final una foto de cinco
 * megas con el formulario entero es lo que hace que el guardado se caiga
 * a los dos minutos y se pierda todo el texto escrito.
 */
export function SubirFoto({
  url,
  onCambio,
  etiqueta = "Subir una foto",
  alto = "h-40",
  // A donde se sube. Cada seccion tiene la suya porque el permiso que se
  // pide no es el mismo: el Informativo no lo carga el mismo que la tienda.
  endpoint = "/api/admin/informativo/foto",
}: {
  url: string | null;
  onCambio: (url: string | null) => void;
  etiqueta?: string;
  alto?: string;
  endpoint?: string;
}) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);

  async function elegida(archivo: File | undefined) {
    if (!archivo) return;
    setError(null);
    setSubiendo(true);
    try {
      const cuerpo = new FormData();
      cuerpo.append("archivo", archivo);
      const r = await fetch(endpoint, { method: "POST", body: cuerpo });
      const datos = await r.json().catch(() => null);
      if (!r.ok || !datos?.url) {
        setError(datos?.error ?? "No se pudo subir la foto.");
        return;
      }
      onCambio(datos.url);
    } catch {
      setError("No se pudo subir la foto. Fijate la conexión.");
    } finally {
      setSubiendo(false);
      // Sin esto, elegir el mismo archivo otra vez despues de un error no
      // dispara el evento y parece que el boton dejo de andar.
      if (entrada.current) entrada.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {url && (
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt="Vista previa de la foto subida"
            className={`w-full ${alto} object-cover rounded-lg border border-rotary-ink/15 bg-rotary-ink/5`}
          />
          <button
            type="button"
            onClick={() => onCambio(null)}
            className="absolute top-2 right-2 bg-white/95 text-red-700 border border-red-300 rounded-full px-3 py-1 text-xs font-bold hover:bg-red-50"
          >
            Sacar
          </button>
        </div>
      )}

      <input
        ref={entrada}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={(e) => elegida(e.target.files?.[0])}
        className="hidden"
        id={`foto-${etiqueta.replace(/\s+/g, "-")}-${url ?? "vacia"}`}
      />
      <button
        type="button"
        disabled={subiendo}
        onClick={() => entrada.current?.click()}
        className="self-start border-2 border-rotary-azure text-rotary-azure-dark font-bold px-4 py-2 rounded-full text-sm hover:bg-rotary-azure/10 disabled:opacity-50"
      >
        {subiendo ? "Subiendo..." : url ? "Cambiar la foto" : etiqueta}
      </button>

      {error && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

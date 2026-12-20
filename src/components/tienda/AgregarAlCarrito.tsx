"use client";

import { useState } from "react";
import Link from "next/link";
import { pesos } from "@/lib/pesos";
import { MAX_POR_LINEA } from "@/lib/carrito";
import { useCarrito } from "@/components/tienda/useCarrito";

export type VarianteParaElegir = {
  id: number;
  nombre: string;
  precioArs: number;
  quedan: number;
};

/**
 * Elegir el talle, la cantidad, y agregar.
 *
 * El precio se dibuja de nuevo acá aunque ya esté arriba: con variantes
 * de distinto precio, el que elige "Talle XL" tiene que ver el número que
 * va a pagar sin volver a mirar la tabla.
 */
export function AgregarAlCarrito({
  variantes,
  mostrarVariantes,
}: {
  variantes: VarianteParaElegir[];
  mostrarVariantes: boolean;
}) {
  const { agregar, listo } = useCarrito();
  const conStock = variantes.filter((v) => v.quedan > 0);
  const [elegida, setElegida] = useState<number | null>(conStock[0]?.id ?? null);
  const [cuantas, setCuantas] = useState(1);
  const [agregado, setAgregado] = useState(false);

  const variante = variantes.find((v) => v.id === elegida) ?? null;
  const tope = Math.min(MAX_POR_LINEA, variante?.quedan ?? 0);

  if (conStock.length === 0) {
    return (
      <p className="rounded-2xl border border-rotary-ink/15 bg-rotary-ink/[0.03] px-4 py-3 text-sm font-semibold text-foreground/70">
        Por ahora no queda stock. El club puede reponer: volvé a mirar en unos días.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {mostrarVariantes && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold mb-1">Elegí cuál</legend>
          <div className="flex flex-wrap gap-2">
            {variantes.map((v) => {
              const sinStock = v.quedan === 0;
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={sinStock}
                  aria-pressed={v.id === elegida}
                  onClick={() => {
                    setElegida(v.id);
                    setCuantas(1);
                    setAgregado(false);
                  }}
                  className={`px-4 py-2 rounded-full border text-sm font-semibold transition ${
                    v.id === elegida
                      ? "border-rotary-azure bg-rotary-azure text-white"
                      : "border-rotary-ink/20 hover:border-rotary-azure"
                  } ${sinStock ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  {/*
                    Agotado se dice con la palabra y no solo con el
                    tachado: en un celular, un talle apenas mas gris se
                    toca igual y lo que se lee es que el boton no anda.
                  */}
                  <span className={sinStock ? "line-through" : ""}>{v.nombre}</span>
                  {sinStock && <span className="font-normal"> · agotado</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {variante && (
        <>
          <p className="text-3xl font-extrabold text-rotary-azure">
            {pesos(variante.precioArs)}
          </p>
          {/* Solo cuando queda poco: "quedan 47" no le dice nada a nadie,
              "queda 1" es lo que hace que lo compre ahora. */}
          {variante.quedan <= 5 && (
            <p className="text-sm font-semibold text-amber-700">
              Queda{variante.quedan === 1 ? "" : "n"} {variante.quedan}.
            </p>
          )}
        </>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Cantidad
          <input
            type="number"
            min={1}
            max={tope}
            value={cuantas}
            onChange={(e) => {
              const n = Number(e.target.value);
              setCuantas(Number.isFinite(n) ? Math.min(tope, Math.max(1, Math.floor(n))) : 1);
              setAgregado(false);
            }}
            className="w-24 rounded-xl border border-rotary-ink/20 px-3 py-2 font-normal"
          />
        </label>

        <button
          type="button"
          disabled={!variante || !listo}
          onClick={() => {
            if (!variante) return;
            agregar(variante.id, cuantas);
            setAgregado(true);
          }}
          className="bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark disabled:opacity-50"
        >
          Agregar al carrito
        </button>
      </div>

      {agregado && (
        <p className="rounded-2xl border-2 border-green-700 bg-green-50 text-green-900 px-4 py-3 text-sm font-semibold">
          Listo, lo agregamos.{" "}
          <Link href="/carrito" className="underline">
            Ir al carrito
          </Link>{" "}
          o seguí mirando.
        </p>
      )}
    </div>
  );
}

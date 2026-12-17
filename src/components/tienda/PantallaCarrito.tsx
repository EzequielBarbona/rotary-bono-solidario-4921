"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { pesos } from "@/lib/pesos";
import { soloLasQueExisten } from "@/lib/carrito";
import { descuentoDelPedido, type Chapita } from "@/lib/distintivos-tipos";
import { AvisoPolioPlus } from "@/components/tienda/AvisoPolioPlus";
import type { GrupoSerializado, RespuestaCarrito } from "@/lib/tienda-respuesta";
import { useCarrito } from "@/components/tienda/useCarrito";

/*
 * El carrito.
 *
 * **Un bloque por club, y cada bloque es un pedido.** Mercado Pago cobra
 * un pago en una cuenta, asi que un carrito con cosas de dos clubes no se
 * puede pagar junto. La tienda no lo prohibe: lo parte sola y se paga de
 * a uno.
 *
 * Lo que hay adentro sale del navegador, pero los precios, el stock y
 * quien vende salen de la base en cada dibujado: un precio guardado en el
 * localStorage es un precio viejo esperando a que alguien lo descubra en
 * la pantalla de pagar.
 */
export function PantallaCarrito() {
  const { lineas, listo, poner, sacar, guardar } = useCarrito();
  const [grupos, setGrupos] = useState<GrupoSerializado[] | null>(null);
  const [chapita, setChapita] = useState<Chapita | null>(null);
  const [polioPorciento, setPolioPorciento] = useState(0);
  const [fallo, setFallo] = useState(false);
  // Lo que se le pidio al servidor la ultima vez, para no volver a pedir
  // lo mismo en cada dibujado.
  const ultimo = useRef<string>("");

  const resolver = useCallback(async () => {
    const clave = JSON.stringify(lineas);
    ultimo.current = clave;
    try {
      const r = await fetch("/api/tienda/carrito", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lineas }),
      });
      if (!r.ok) throw new Error(String(r.status));
      const datos: RespuestaCarrito = await r.json();
      setGrupos(datos.grupos);
      setChapita(datos.chapita);
      setPolioPorciento(datos.polioPorciento);
      setFallo(false);

      /*
       * Lo que el servidor no reconoce se saca del navegador: el club
       * despublico el producto o desactivo el talle mientras estaba en
       * el carrito. Un renglon fantasma hace que el total no cierre con
       * lo que se ve.
       */
      const limpias = soloLasQueExisten(lineas, datos.vivas);
      if (limpias.length !== lineas.length) guardar(limpias);
    } catch {
      setFallo(true);
    }
  }, [lineas, guardar]);

  useEffect(() => {
    // Con el carrito vacio no hay nada que preguntarle al servidor, y
    // tampoco hace falta guardar el resultado: se deriva al dibujar, mas
    // abajo. Llamar a setState aca encadena dibujados.
    if (!listo || lineas.length === 0) return;
    if (ultimo.current === JSON.stringify(lineas)) return;
    void resolver();
  }, [listo, lineas, resolver]);

  // Lo que se muestra: el carrito vacio no espera ninguna respuesta.
  const loQueHay = listo && lineas.length === 0 ? [] : grupos;

  if (!listo || loQueHay === null) {
    return <p className="text-foreground/60">Buscando lo que tenés en el carrito…</p>;
  }

  if (fallo) {
    return (
      <p className="rounded-2xl border-2 border-red-700 bg-red-50 text-red-900 px-4 py-3">
        No pudimos leer el carrito. Probá de nuevo en un momento.
      </p>
    );
  }

  if (loQueHay.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-foreground/70">Tu carrito está vacío.</p>
        <Link
          href="/rotashop"
          className="self-start bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark"
        >
          Ver Rotashop
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <AvisoPolioPlus porciento={polioPorciento} chapita={chapita} />

      {loQueHay.length > 1 && (
        <p className="rounded-2xl border border-rotary-ink/15 bg-rotary-ink/[0.03] px-4 py-3 text-sm text-pretty">
          Tenés cosas de {loQueHay.length} clubes. Cada club cobra en su propia cuenta, así que
          se paga por separado: un pedido por club.
        </p>
      )}

      {loQueHay.map((g) => (
        <section
          key={g.titular}
          className="rounded-3xl border border-rotary-ink/10 bg-white overflow-hidden"
        >
          <h2 className="bg-rotary-azure/5 px-5 py-3 font-extrabold text-rotary-azure">
            {g.vendedor.nombre}
          </h2>

          <ul className="divide-y divide-rotary-ink/10">
            {g.items.map((i) => (
              <li key={i.varianteId} className="flex gap-4 p-4 items-start">
                {i.foto ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={i.foto}
                    alt=""
                    className="size-20 rounded-xl object-cover shrink-0"
                    loading="lazy"
                  />
                ) : (
                  <div className="size-20 rounded-xl bg-rotary-azure/5 shrink-0" />
                )}

                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <Link href={`/tienda/${i.slug}`} className="font-bold hover:underline">
                    {i.nombreProducto}
                  </Link>
                  {i.mostrarVariante && (
                    <p className="text-sm text-foreground/70">{i.nombreVariante}</p>
                  )}
                  <p className="text-sm text-foreground/70">{pesos(i.precioUnitarioArs)} c/u</p>

                  {i.quedan < i.cantidad && (
                    <p className="text-sm font-semibold text-amber-700">
                      {i.quedan === 0
                        ? "Se agotó mientras lo tenías en el carrito."
                        : `Queda${i.quedan === 1 ? "" : "n"} ${i.quedan}: bajá la cantidad para poder pagar.`}
                    </p>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <label className="text-sm font-semibold">
                      <span className="sr-only">Cantidad de {i.nombreProducto}</span>
                      <input
                        type="number"
                        min={1}
                        value={i.cantidad}
                        onChange={(e) => poner(i.varianteId, Number(e.target.value))}
                        className="w-20 rounded-xl border border-rotary-ink/20 px-3 py-1.5 font-normal"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => sacar(i.varianteId)}
                      className="text-sm font-semibold text-red-700 hover:underline"
                    >
                      Sacar
                    </button>
                  </div>
                </div>

                <p className="font-extrabold shrink-0">{pesos(i.subtotalArs)}</p>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-rotary-ink/[0.02]">
            <div>
              <p className="text-sm text-foreground/70">
                {g.unidades} {g.unidades === 1 ? "unidad" : "unidades"}
              </p>
              {(() => {
                const dto = descuentoDelPedido(g.baseDescontableArs, chapita);
                if (!dto) return <p className="text-lg font-extrabold">{pesos(g.subtotalArs)}</p>;
                return (
                  <>
                    <p className="text-sm text-foreground/60 line-through">
                      {pesos(g.subtotalArs)}
                    </p>
                    <p className="text-lg font-extrabold text-rotary-azure">
                      {pesos(g.subtotalArs - dto.montoArs)}
                    </p>
                    <p className="text-xs font-bold text-rotary-azure">
                      {dto.nombre}: −{dto.porciento}% ({pesos(dto.montoArs)})
                    </p>
                  </>
                );
              })()}
              <p className="text-xs text-foreground/60">
                El envío se calcula en el paso siguiente.
              </p>
            </div>
            {g.problemas.length > 0 ? (
              <p className="text-sm font-semibold text-amber-700 max-w-xs text-pretty">
                {g.problemas[0]} Corregí la cantidad para seguir.
              </p>
            ) : (
              <Link
                href={`/tienda/comprar/${encodeURIComponent(g.titular)}`}
                className="bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark"
              >
                Comprar lo de este club
              </Link>
            )}
          </div>
        </section>
      ))}

      <Link href="/rotashop" className="text-sm font-semibold text-rotary-azure hover:underline">
        ← Seguir mirando Rotashop
      </Link>
    </div>
  );
}

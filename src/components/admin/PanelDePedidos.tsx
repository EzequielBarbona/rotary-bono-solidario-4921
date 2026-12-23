"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { pesos } from "@/lib/pesos";

export type ArrepentimientoEnPanel = {
  id: number;
  motivo: string;
  /** "9/12/2026 18:40", armado en el servidor. */
  cuando: string;
  atendido: boolean;
  resolucion: string;
};

export type PedidoEnPanel = {
  id: number;
  titular: string;
  /** "Rotary Club de Neuquén". */
  vendedor: string;
  estado: string;
  medioPago: string;
  comprador: string;
  email: string;
  telefono: string;
  documento: string;
  /** "Envío a domicilio", "Retira en …", ya armado. */
  entrega: string;
  /** La direccion en una linea, o vacio. */
  domicilio: string;
  notasDelComprador: string;
  items: { que: string; cantidad: number; cuanto: number }[];
  subtotalArs: number;
  descuentoArs: number;
  descuentoMotivo: string | null;
  envioArs: number;
  recargoArs: number;
  totalArs: number;
  tieneComprobante: boolean;
  /** "9/12/2026 18:40". */
  cuando: string;
  /** Lo que hay que hacer, en una frase, o vacio. */
  espera: string;
  seguimiento: string;
  transportista: string;
  notasInternas: string;
  arrepentimientos: ArrepentimientoEnPanel[];
};

const campo =
  "w-full rounded-xl border border-rotary-ink/20 px-3 py-2 text-sm focus:border-rotary-azure focus:outline-none focus:ring-2 focus:ring-rotary-azure";

const boton = "rounded-full px-4 py-1.5 text-sm font-bold disabled:opacity-50";

/*
 * La cola de pedidos.
 *
 * Esta ordenada por fecha pero lo primero que se ve de cada uno es que
 * esta esperando: el que entra al panel viene a mirar un comprobante o a
 * despachar algo, no a leer la lista. Los que no esperan nada se dibujan
 * cerrados.
 */
export function PanelDePedidos({ pedidos }: { pedidos: PedidoEnPanel[] }) {
  const [soloPendientes, setSoloPendientes] = useState(true);
  const hayQueHacer = pedidos.filter((p) => p.espera);
  const lista =
    soloPendientes && hayQueHacer.length > 0 ? hayQueHacer : pedidos;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-rotary-ink/75">
          {hayQueHacer.length === 0
            ? "No hay nada esperando."
            : `${hayQueHacer.length} ${hayQueHacer.length === 1 ? "pedido espera" : "pedidos esperan"} algo.`}
        </p>
        {hayQueHacer.length > 0 && (
          <label className="flex items-center gap-2 text-sm font-semibold text-rotary-ink/75">
            <input
              type="checkbox"
              checked={soloPendientes}
              onChange={(e) => setSoloPendientes(e.target.checked)}
              className="size-4 accent-rotary-azure"
            />
            Solo lo que espera algo
          </label>
        )}
      </div>

      {lista.length === 0 && (
        <p className="rounded-2xl border border-rotary-ink/15 bg-white px-4 py-6 text-center text-sm text-rotary-ink/75">
          Todavía no entró ningún pedido.
        </p>
      )}

      {lista.map((p) => (
        <Pedido key={p.id} p={p} />
      ))}
    </div>
  );
}

function Pedido({ p }: { p: PedidoEnPanel }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(Boolean(p.espera));
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seguimiento, setSeguimiento] = useState(p.seguimiento);
  const [transportista, setTransportista] = useState(p.transportista);
  const [notas, setNotas] = useState(p.notasInternas);

  async function mandar(datos: Record<string, unknown>) {
    setTrabajando(true);
    setError(null);
    try {
      const r = await fetch("/api/admin/tienda/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...datos, pedidoId: p.id }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => null);
        setError(d?.error ?? "No se pudo.");
        return;
      }
      router.refresh();
    } catch {
      setError("No se pudo. Probá de nuevo.");
    } finally {
      setTrabajando(false);
    }
  }

  const sinAtender = p.arrepentimientos.filter((a) => !a.atendido);

  return (
    <section className="rounded-2xl border border-rotary-ink/15 bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="w-full text-left px-4 py-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 hover:bg-rotary-ink/[0.02]"
      >
        <span className="font-extrabold">#{p.id}</span>
        <span className="font-semibold">{p.comprador}</span>
        <span className="text-sm text-rotary-ink/75">{p.vendedor}</span>
        <span className="ml-auto font-bold">{pesos(p.totalArs)}</span>
        <span className="w-full flex flex-wrap items-center gap-2 text-xs">
          <Chapa texto={p.estado.replace("_", " ").toLowerCase()} />
          <Chapa
            texto={
              p.medioPago === "MERCADO_PAGO" ? "Mercado Pago" : "transferencia"
            }
          />
          {p.espera && (
            <span className="rounded-full bg-rotary-gold/25 px-2 py-0.5 font-bold text-rotary-ink">
              {p.espera}
            </span>
          )}
          <span className="text-rotary-ink/75">{p.cuando}</span>
        </span>
      </button>

      {abierto && (
        <div className="border-t border-rotary-ink/10 px-4 py-4 flex flex-col gap-4 text-sm">
          <ul className="flex flex-col gap-1">
            {p.items.map((i, n) => (
              <li key={n} className="flex justify-between gap-4">
                <span>
                  {i.cantidad} × {i.que}
                </span>
                <span className="font-semibold">{pesos(i.cuanto)}</span>
              </li>
            ))}
            {p.descuentoArs > 0 && (
              <li className="flex justify-between gap-4 text-rotary-azure font-semibold">
                <span>{p.descuentoMotivo ?? "Descuento"}</span>
                <span>− {pesos(p.descuentoArs)}</span>
              </li>
            )}
            {p.envioArs > 0 && (
              <li className="flex justify-between gap-4 text-rotary-ink/75">
                <span>Envío</span>
                <span>{pesos(p.envioArs)}</span>
              </li>
            )}
            {p.recargoArs > 0 && (
              <li className="flex justify-between gap-4 text-rotary-ink/75">
                <span>Recargo de Mercado Pago</span>
                <span>{pesos(p.recargoArs)}</span>
              </li>
            )}
          </ul>

          <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
            <dt className="font-semibold">Contacto</dt>
            <dd>
              {p.telefono} · {p.email} · DNI {p.documento}
            </dd>
            <dt className="font-semibold">Entrega</dt>
            <dd>{p.entrega}</dd>
            {p.domicilio && (
              <>
                <dt className="font-semibold">Dirección</dt>
                <dd>{p.domicilio}</dd>
              </>
            )}
            {p.notasDelComprador && (
              <>
                <dt className="font-semibold">Aclaró</dt>
                <dd>{p.notasDelComprador}</dd>
              </>
            )}
          </dl>

          {p.tieneComprobante && (
            <a
              href={`/api/admin/tienda/pedidos/${p.id}/comprobante`}
              target="_blank"
              rel="noopener noreferrer"
              className="self-start font-bold text-rotary-azure hover:underline"
            >
              Ver el comprobante de la transferencia →
            </a>
          )}

          {sinAtender.map((a) => (
            <Arrepentimiento
              key={a.id}
              a={a}
              trabajando={trabajando}
              onContestar={(resolucion, devolver) =>
                mandar({
                  op: "arrepentimiento",
                  arrepentimientoId: a.id,
                  resolucion,
                  devolver,
                })
              }
            />
          ))}

          {p.arrepentimientos
            .filter((a) => a.atendido)
            .map((a) => (
              <p key={a.id} className="text-rotary-ink/75">
                Se arrepintió el {a.cuando} y se resolvió: {a.resolucion}
              </p>
            ))}

          <div className="flex flex-col gap-3 border-t border-rotary-ink/10 pt-4">
            {p.estado === "PENDIENTE" && p.medioPago === "TRANSFERENCIA" && (
              <button
                type="button"
                disabled={trabajando}
                onClick={() => mandar({ op: "confirmar" })}
                className={`${boton} self-start bg-rotary-teal-dark text-white`}
              >
                Llegó la transferencia: confirmar
              </button>
            )}

            {["PAGADO", "EN_PREPARACION", "ENVIADO"].includes(p.estado) && (
              <div className="flex flex-col gap-2">
                {p.estado !== "ENVIADO" && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      className={campo}
                      value={seguimiento}
                      onChange={(e) => setSeguimiento(e.target.value)}
                      placeholder="Número de seguimiento (si hay)"
                    />
                    <input
                      className={campo}
                      value={transportista}
                      onChange={(e) => setTransportista(e.target.value)}
                      placeholder="Correo Argentino, Andreani…"
                    />
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {p.estado === "PAGADO" && (
                    <button
                      type="button"
                      disabled={trabajando}
                      onClick={() =>
                        mandar({ op: "estado", estado: "EN_PREPARACION" })
                      }
                      className={`${boton} bg-rotary-azure text-white`}
                    >
                      Lo estoy preparando
                    </button>
                  )}
                  {p.estado !== "ENVIADO" && (
                    <button
                      type="button"
                      disabled={trabajando}
                      onClick={() =>
                        mandar({
                          op: "estado",
                          estado: "ENVIADO",
                          seguimiento,
                          transportista,
                        })
                      }
                      className={`${boton} bg-rotary-azure text-white`}
                    >
                      Ya salió
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={trabajando}
                    onClick={() =>
                      mandar({ op: "estado", estado: "ENTREGADO" })
                    }
                    className={`${boton} bg-rotary-azure text-white`}
                  >
                    Lo recibió
                  </button>
                </div>
              </div>
            )}

            <label className="flex flex-col gap-1 font-semibold text-rotary-ink/80">
              Notas internas{" "}
              <span className="font-normal text-rotary-ink/75">
                (no las ve el comprador)
              </span>
              <textarea
                rows={2}
                className={campo}
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                onBlur={() =>
                  notas !== p.notasInternas && mandar({ op: "notas", notas })
                }
              />
            </label>

            {["PENDIENTE", "PAGADO", "EN_PREPARACION"].includes(p.estado) && (
              <button
                type="button"
                disabled={trabajando}
                onClick={() => {
                  const motivo = window.prompt(
                    "¿Por qué se cancela? Queda anotado.",
                  );
                  if (motivo === null) return;
                  mandar({ op: "cancelar", motivo });
                }}
                className={`${boton} self-start border border-red-700 text-red-700`}
              >
                Cancelar el pedido
              </button>
            )}
          </div>

          {error && <p role="alert" className="font-semibold text-red-700">{error}</p>}
        </div>
      )}
    </section>
  );
}

function Arrepentimiento({
  a,
  trabajando,
  onContestar,
}: {
  a: ArrepentimientoEnPanel;
  trabajando: boolean;
  onContestar: (resolucion: string, devolver: boolean) => void;
}) {
  const [resolucion, setResolucion] = useState("");
  const [devolver, setDevolver] = useState(true);

  return (
    <div className="rounded-2xl border-2 border-red-700 bg-red-50 p-4 flex flex-col gap-2 text-red-900">
      <p className="font-extrabold">Se arrepintió el {a.cuando}</p>
      {a.motivo && <p className="italic">“{a.motivo}”</p>}
      <p className="text-xs">
        Hay 10 días corridos para devolverle la plata, y el envío de la
        devolución lo paga el club.
      </p>
      <input
        className={campo}
        value={resolucion}
        onChange={(e) => setResolucion(e.target.value)}
        placeholder="Cómo se resolvió: le transferimos el 10/12, retiró en la sede…"
      />
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          checked={devolver}
          onChange={(e) => setDevolver(e.target.checked)}
          className="size-4"
        />
        Volvió el producto: devolverlo al stock
      </label>
      <button
        type="button"
        disabled={trabajando || !resolucion.trim()}
        onClick={() => onContestar(resolucion, devolver)}
        className={`${boton} self-start bg-red-700 text-white`}
      >
        Queda resuelto
      </button>
    </div>
  );
}

function Chapa({ texto }: { texto: string }) {
  return (
    <span className="rounded-full bg-rotary-ink/10 px-2 py-0.5 font-semibold text-rotary-ink/75">
      {texto}
    </span>
  );
}

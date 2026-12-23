"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useIrAlAviso } from "@/components/admin/AvisoAca";
import { conRecargo } from "@/lib/recargo";

export type RifaEnPagos = {
  slug: string;
  nombre: string;
  alias: string;
  precio: number;
  puedeConectar: boolean;
  cuenta: {
    apodo: string | null;
    mpUserId: string;
    recargoPorciento: number;
    conectadaPor: string;
    conectadaAt: string;
  } | null;
};

const pesos = (n: number) =>
  n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

export function PanelDePagos({
  rifas,
  listoParaConectar,
}: {
  rifas: RifaEnPagos[];
  listoParaConectar: boolean;
}) {
  const router = useRouter();
  const parametros = useSearchParams();
  const [trabajando, setTrabajando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; bien: boolean } | null>(() => {
    // Los mensajes con los que vuelve /api/mercadopago/autorizar.
    const listo = parametros.get("listo");
    const error = parametros.get("error");
    if (listo) return { texto: listo, bien: true };
    if (error) return { texto: error, bien: false };
    return null;
  });
  const cajaDelAviso = useIrAlAviso(aviso);

  async function pedir(slug: string, cuerpo: Record<string, unknown>) {
    setTrabajando(slug);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/pagos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campania: slug, ...cuerpo }),
      });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setAviso({ texto: datos?.error ?? "No se pudo.", bien: false });
        return null;
      }
      return datos;
    } catch {
      setAviso({ texto: "No se pudo conectar con el servidor.", bien: false });
      return null;
    } finally {
      setTrabajando(null);
    }
  }

  async function conectar(slug: string) {
    const datos = await pedir(slug, { op: "empezar" });
    // Se sale del sitio: el club tiene que ver la pantalla de MP con su
    // propia sesion para poder autorizar.
    if (datos?.irA) window.location.href = datos.irA;
  }

  async function desconectar(slug: string, nombre: string) {
    if (
      !confirm(
        `¿Desconectar Mercado Pago de ${nombre}?\n\nDesde ahora ese bono va a cobrar solo por transferencia. Las compras que ya están en curso no se tocan.`
      )
    ) {
      return;
    }
    const datos = await pedir(slug, { op: "desconectar" });
    if (datos?.ok) {
      setAviso({ texto: datos.aviso ?? "Listo.", bien: true });
      router.refresh();
    }
  }

  async function guardarRecargo(slug: string, porciento: number) {
    const datos = await pedir(slug, { op: "recargo", porciento });
    if (datos?.ok) {
      setAviso({ texto: "Recargo guardado.", bien: true });
      router.refresh();
    }
  }

  return (
    <main className="max-w-3xl w-full mx-auto px-4 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold text-rotary-azure-dark">Cómo se cobra</h1>
        <p className="text-sm text-rotary-ink/75 text-pretty">
          Todo bono cobra por transferencia al alias, que no paga comisión y la confirma
          una persona mirando el comprobante. Además puede aceptar Mercado Pago, que se
          confirma solo: la plata cae en la cuenta del club, nunca en una del distrito.
        </p>
      </header>

      {aviso && (
        <p
          ref={cajaDelAviso}
          role="status"
          className={`rounded-2xl border p-4 text-sm font-semibold ${
            aviso.bien
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {aviso.texto}
        </p>
      )}

      {!listoParaConectar && (
        <p className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
          Todavía no se puede conectar ninguna cuenta: falta configurar la aplicación de
          Mercado Pago en Vercel (<code>MP_CLIENT_ID</code>, <code>MP_CLIENT_SECRET</code>{" "}
          y <code>PAGOS_CLAVE</code>). Mientras tanto los bonos cobran por transferencia,
          como siempre.
        </p>
      )}

      {rifas.map((rifa) => (
        <Rifa
          key={rifa.slug}
          rifa={rifa}
          listoParaConectar={listoParaConectar}
          trabajando={trabajando === rifa.slug}
          onConectar={() => conectar(rifa.slug)}
          onDesconectar={() => desconectar(rifa.slug, rifa.nombre)}
          onRecargo={(p) => guardarRecargo(rifa.slug, p)}
        />
      ))}
    </main>
  );
}

function Rifa({
  rifa,
  listoParaConectar,
  trabajando,
  onConectar,
  onDesconectar,
  onRecargo,
}: {
  rifa: RifaEnPagos;
  listoParaConectar: boolean;
  trabajando: boolean;
  onConectar: () => void;
  onDesconectar: () => void;
  onRecargo: (porciento: number) => void;
}) {
  const [recargo, setRecargo] = useState(
    rifa.cuenta ? String(rifa.cuenta.recargoPorciento) : "0"
  );
  const numero = Number(recargo.replace(",", "."));
  const valido = Number.isFinite(numero) && numero >= 0 && numero <= 15;

  return (
    <section className="rounded-2xl bg-white border border-rotary-ink/10 p-5 flex flex-col gap-4">
      <h2 className="font-extrabold text-rotary-azure-dark">{rifa.nombre}</h2>

      <p className="text-sm text-rotary-ink/75">
        Transferencia a <strong>{rifa.alias}</strong> — {pesos(rifa.precio)} el número, sin
        comisión.
      </p>

      {rifa.cuenta ? (
        <>
          <p className="text-sm">
            Mercado Pago: <strong>{rifa.cuenta.apodo ?? rifa.cuenta.mpUserId}</strong>
            <span className="text-rotary-ink/75">
              {" "}
              · la conectó {rifa.cuenta.conectadaPor}
            </span>
          </p>

          <div className="flex flex-col gap-2 border-t border-rotary-ink/10 pt-4">
            <label htmlFor={`recargo-${rifa.slug}`} className="text-sm font-semibold">
              Recargo por pagar con Mercado Pago
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                id={`recargo-${rifa.slug}`}
                type="number"
                step="0.01"
                min="0"
                max="15"
                value={recargo}
                onChange={(e) => setRecargo(e.target.value)}
                disabled={!rifa.puedeConectar || trabajando}
                className="w-24 rounded-xl border border-rotary-ink/20 px-3 py-2"
              />
              <span className="text-sm">%</span>
              {rifa.puedeConectar && (
                <button
                  type="button"
                  onClick={() => onRecargo(numero)}
                  disabled={!valido || trabajando}
                  className="rounded-full bg-rotary-azure text-white font-semibold px-4 py-2 text-sm disabled:opacity-50"
                >
                  Guardar
                </button>
              )}
            </div>
            <p className="text-xs text-rotary-ink/75 text-pretty">
              {numero > 0 && valido ? (
                <>
                  Por Mercado Pago el número sale{" "}
                  <strong>{pesos(conRecargo(rifa.precio, numero))}</strong>. En 0 sale lo
                  mismo que por transferencia y el bono absorbe la comisión.
                </>
              ) : (
                <>En 0 el número sale lo mismo por los dos medios y el bono absorbe la comisión.</>
              )}{" "}
              El valor por omisión cubre el costo de pagar con saldo en cuenta. A quien
              pague con tarjeta de crédito, la diferencia la absorbe el club.
            </p>
          </div>

          {rifa.puedeConectar && (
            <div className="flex gap-3 flex-wrap border-t border-rotary-ink/10 pt-4">
              <button
                type="button"
                onClick={onConectar}
                disabled={trabajando}
                className="rounded-full border border-rotary-ink/20 font-semibold px-4 py-2 text-sm disabled:opacity-50"
              >
                Conectar otra cuenta
              </button>
              <button
                type="button"
                onClick={onDesconectar}
                disabled={trabajando}
                className="rounded-full border border-red-300 text-red-700 font-semibold px-4 py-2 text-sm disabled:opacity-50"
              >
                Desconectar
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-3 border-t border-rotary-ink/10 pt-4">
          <p className="text-sm text-rotary-ink/75">
            Este bono todavía no acepta Mercado Pago.
          </p>
          {rifa.puedeConectar ? (
            <button
              type="button"
              onClick={onConectar}
              disabled={!listoParaConectar || trabajando}
              className="self-start rounded-full bg-rotary-azure text-white font-semibold px-5 py-2.5 disabled:opacity-50"
            >
              {trabajando ? "Abriendo Mercado Pago…" : "Conectar Mercado Pago"}
            </button>
          ) : (
            <p className="text-xs text-rotary-ink/75">
              No tenés permiso para conectar la cuenta de este bono.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

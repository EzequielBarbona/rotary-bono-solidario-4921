"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { pesos } from "@/lib/pesos";
import { anioRotarioDe } from "@/lib/distintivos-tipos";

/*
 * Lo que el socio ve de lo suyo: cuanto lleva del año y la caja para
 * subir la captura de cada transferencia.
 *
 * La barra cuenta **solo lo aceptado**, y lo que subio y nadie miro
 * todavia va aparte y dicho con todas las letras. Una barra que llega a
 * cien con comprobantes sin revisar es alguien esperando un pin que
 * nadie pidio.
 */

export type AnioEnPantalla = {
  anioRotario: string;
  aceptadoUsd: number;
  pendienteUsd: number;
  aceptadoArs: number;
  faltaUsd: number;
  enviado: boolean;
};

export type AporteEnPantalla = {
  id: number;
  fecha: string;
  montoArs: number;
  montoUsd: number | null;
  aceptado: boolean;
  nota: string | null;
};

export type EnvioEnPantalla = {
  id: number;
  anioRotario: string;
  montoUsd: number;
  recibido: boolean;
  entregado: boolean;
};

function diaCorto(iso: string) {
  const d = new Date(iso);
  // Con huso argentino, como el resto del sitio.
  const art = new Date(d.getTime() - 3 * 60 * 60 * 1000);
  return `${art.getUTCDate()}/${art.getUTCMonth() + 1}/${art.getUTCFullYear()}`;
}

export function MisAportesPolioPlus({
  compromisoUsd,
  anios,
  aportes,
  envios,
}: {
  compromisoUsd: number;
  anios: AnioEnPantalla[];
  aportes: AporteEnPantalla[];
  envios: EnvioEnPantalla[];
}) {
  const router = useRouter();
  const hoy = new Date();
  const [fecha, setFecha] = useState(
    `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(
      hoy.getDate()
    ).padStart(2, "0")}`
  );
  const [montoArs, setMontoArs] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const esteAnio =
    anios.find((a) => a.anioRotario === anioRotarioDe(new Date())) ?? anios[0];

  async function subir() {
    if (!archivo) return;
    setTrabajando(true);
    setError(null);
    try {
      const cuerpo = new FormData();
      cuerpo.set("fecha", fecha);
      cuerpo.set("montoArs", String(Math.round(Number(montoArs) || 0)));
      cuerpo.set("comprobante", archivo);
      const r = await fetch("/api/polioplus/aporte", { method: "POST", body: cuerpo });
      const resp = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(resp.error ?? "No se pudo subir el comprobante.");
        return;
      }
      setArchivo(null);
      setMontoArs("");
      router.refresh();
    } catch {
      setError("No se pudo conectar. Probá de nuevo.");
    } finally {
      setTrabajando(false);
    }
  }

  const listo = archivo !== null && Number(montoArs) > 0;

  return (
    <div className="flex flex-col gap-6">
      {/* ------------------------------------------- como viene el año */}
      <section className="rounded-3xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-2xl font-extrabold text-rotary-azure-dark">
            Sos Socio PolioPlus
          </h2>
          <span className="text-sm font-semibold text-foreground/75">
            Año rotario {esteAnio?.anioRotario}
          </span>
        </div>

        {esteAnio && (
          <>
            <div className="h-4 rounded-full bg-rotary-ink/10 overflow-hidden">
              <div
                className="h-full bg-rotary-gold"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((esteAnio.aceptadoUsd / compromisoUsd) * 100)
                  )}%`,
                }}
              />
            </div>
            <p className="font-bold text-lg">
              US$ {esteAnio.aceptadoUsd} de {compromisoUsd}
              {esteAnio.faltaUsd > 0 ? (
                <span className="font-normal text-foreground/75">
                  {" "}
                  · faltan US$ {esteAnio.faltaUsd}
                </span>
              ) : (
                <span className="font-normal text-foreground/75">
                  {" "}
                  · ya está completo
                </span>
              )}
            </p>
            {esteAnio.pendienteUsd > 0 && (
              <p className="text-sm text-foreground/75 text-pretty">
                Hay comprobantes tuyos que todavía nadie revisó: no suman hasta
                que los mire quien gestiona PolioPlus.
              </p>
            )}
          </>
        )}
      </section>

      {/* ----------------------------------------- subir un comprobante */}
      <section className="rounded-3xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-4">
        <h2 className="text-xl font-extrabold text-rotary-azure-dark">
          Subir un comprobante
        </h2>
        <p className="text-sm text-foreground/75 text-pretty">
          La captura de la transferencia. A cuántos dólares equivale lo anota
          quien gestiona, con la cotización que le reconoce Rotary ese mes.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Fecha de la transferencia</span>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="rounded-xl border border-rotary-ink/20 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Cuánto transferiste ($)</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={montoArs}
              onChange={(e) => setMontoArs(e.target.value)}
              className="rounded-xl border border-rotary-ink/20 px-3 py-2"
            />
          </label>
        </div>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
          className="text-sm"
        />
        {error && (
          <p role="alert" className="rounded-2xl bg-red-50 border border-red-200 text-red-800 px-4 py-3 font-semibold">
            {error}
          </p>
        )}
        <button
          type="button"
          disabled={!listo || trabajando}
          onClick={subir}
          className="self-start rounded-full bg-rotary-azure text-white px-6 py-2.5 font-extrabold hover:bg-rotary-azure-dark disabled:opacity-50"
        >
          {trabajando ? "Subiendo…" : "Subir el comprobante"}
        </button>
      </section>

      {/* --------------------------------------------- lo ya cargado */}
      {aportes.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-extrabold text-rotary-azure-dark">
            Tus aportes
          </h2>
          <ul className="flex flex-col gap-2">
            {aportes.map((a) => (
              <li
                key={a.id}
                className="rounded-2xl bg-white border border-rotary-ink/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <span className="font-semibold">
                  {diaCorto(a.fecha)} · {pesos(a.montoArs)}
                </span>
                <span className="text-sm">
                  {a.aceptado ? (
                    <span className="font-bold text-rotary-azure">
                      US$ {a.montoUsd ?? 0} contados
                    </span>
                  ) : (
                    <span className="text-foreground/75">
                      todavía sin revisar
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ------------------------------------------------ pin y certificado */}
      {envios.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-extrabold text-rotary-azure-dark">
            Tu pin y tu certificado
          </h2>
          <ul className="flex flex-col gap-2">
            {envios.map((e) => (
              <li
                key={e.id}
                className="rounded-2xl bg-white border border-rotary-ink/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <span className="font-semibold">
                  {e.anioRotario} · US$ {e.montoUsd}
                </span>
                <span className="text-sm text-foreground/75">
                  {e.entregado
                    ? "ya te lo entregaron"
                    : e.recibido
                      ? "llegó al distrito, falta entregártelo"
                      : "se mandó al coordinador de zona"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

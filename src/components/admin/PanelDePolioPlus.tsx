"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { pesos } from "@/lib/pesos";
import { anioRotarioDe } from "@/lib/distintivos-tipos";

/*
 * Los socios PolioPlus en el panel.
 *
 * Esta pantalla reemplaza un cuaderno: alguien junta comprobantes todos
 * los meses y tiene que saber, de un vistazo, a quien le falta cuanto y
 * quien ya completo los cien. Por eso arranca filtrada en "lo que
 * espera algo" y las fichas vienen cerradas, igual que los pedidos: con
 * cuarenta socios cargados, lo unico que importa es cual tiene algo sin
 * hacer.
 *
 * Los dolares los escribe una persona al aceptar el comprobante y no se
 * calculan con una cotizacion: el dolar que vale es el que le reconoce
 * Rotary ese mes, que no es el del dia ni el del banco.
 */

export type AnioEnPanel = {
  anioRotario: string;
  aceptadoUsd: number;
  pendienteUsd: number;
  aceptadoArs: number;
  faltaUsd: number;
  enviado: boolean;
};

export type AporteEnPanel = {
  id: number;
  fecha: string;
  montoArs: number;
  montoUsd: number | null;
  aceptado: boolean;
  cargadoPor: string | null;
  nota: string | null;
  tieneComprobante: boolean;
};

export type EnvioEnPanel = {
  id: number;
  anioRotario: string;
  montoUsd: number;
  enviadoPor: string | null;
  recibido: boolean;
  entregado: boolean;
};

export type SocioEnPanel = {
  id: number;
  nombre: string;
  email: string | null;
  telefono: string | null;
  documento: string | null;
  club: string | null;
  estado: "PENDIENTE" | "ACTIVO" | "RECHAZADO" | "BAJA";
  compromisoUsd: number;
  desde: string;
  cartaAceptada: boolean;
  decididoPor: string | null;
  notas: string;
  espera: string | null;
  anios: AnioEnPanel[];
  aportes: AporteEnPanel[];
  envios: EnvioEnPanel[];
};

function diaCorto(iso: string) {
  const d = new Date(new Date(iso).getTime() - 3 * 60 * 60 * 1000);
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`;
}

const ETIQUETA_ESTADO: Record<SocioEnPanel["estado"], string> = {
  PENDIENTE: "sin aprobar",
  ACTIVO: "activo",
  RECHAZADO: "rechazado",
  BAJA: "dado de baja",
};

export function PanelDePolioPlus({
  socios,
  clubes,
}: {
  socios: SocioEnPanel[];
  /** Los clubes que le tocan, o null si le tocan todos. */
  clubes: string[] | null;
}) {
  const router = useRouter();
  const [soloPendientes, setSoloPendientes] = useState(true);
  /*
   * Que ficha esta abierta a mano. Las que esperan algo se abren solas,
   * asi que hace falta recordar las dos cosas: sin `cerrado`, la ficha de
   * alguien que espera no se puede cerrar, y sin `abierto` se cierra sola
   * en la cara del que acaba de aceptar el ultimo comprobante.
   */
  const [abierto, setAbierto] = useState<number | null>(null);
  const [cerrado, setCerrado] = useState<number | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hayQueHacer = socios.filter((s) => s.espera !== null);
  const lista =
    soloPendientes && hayQueHacer.length > 0 ? hayQueHacer : socios;

  async function pedir(init: RequestInit) {
    setTrabajando(true);
    setError(null);
    try {
      const r = await fetch("/api/admin/polioplus", {
        method: "POST",
        ...init,
      });
      const datos = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(datos.error ?? "No se pudo hacer.");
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

  /*
   * Lo que se toca queda abierto: cada operacion puede dejar al socio sin
   * nada esperando, y entonces su ficha se cerraria justo cuando la
   * persona esta mirando el resultado.
   */
  const dejarAbierto = (id: unknown) => {
    if (typeof id === "number") {
      setAbierto(id);
      setCerrado(null);
    }
  };

  const mandar = (cuerpo: Record<string, unknown>) => {
    dejarAbierto(cuerpo.id);
    return pedir({
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
  };

  // La captura va como formulario; el resto como JSON. El `fetch` no lleva
  // Content-Type a proposito: lo pone el navegador con el separador.
  const subir = (datos: FormData) => {
    dejarAbierto(Number(datos.get("id")));
    return pedir({ body: datos });
  };

  return (
    <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold text-rotary-azure-dark">
          Socios PolioPlus
        </h1>
        <p className="text-foreground/75 text-pretty max-w-2xl">
          Acá se aprueban las inscripciones, se revisan los comprobantes de
          cada transferencia y se lleva la cuenta hasta los cien dólares del
          año. Cuando un socio los completa, la ficha lo avisa: ahí se le manda
          la tanda al coordinador de zona.
        </p>
        {clubes !== null && clubes.length <= 3 && (
          <p className="text-sm text-foreground/75">
            Estás viendo {clubes.length === 1 ? "el club" : "los clubes"}{" "}
            {clubes.join(", ")}.
          </p>
        )}
      </header>

      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 border border-red-200 text-red-800 px-4 py-3 font-semibold">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">
          {socios.length === 0
            ? "Todavía no se inscribió nadie."
            : hayQueHacer.length === 0
              ? `${socios.length} ${socios.length === 1 ? "socio" : "socios"}. No hay nada esperando.`
              : `${hayQueHacer.length} ${hayQueHacer.length === 1 ? "socio espera" : "socios esperan"} algo.`}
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

      <ul className="flex flex-col gap-4">
        {lista.map((s) => (
          <FichaDeSocio
            key={s.id}
            socio={s}
            abierta={
              cerrado === s.id ? false : abierto === s.id || s.espera !== null
            }
            alAbrir={() => {
              const estaAbierta =
                cerrado === s.id ? false : abierto === s.id || s.espera !== null;
              setAbierto(estaAbierta ? null : s.id);
              setCerrado(estaAbierta ? s.id : null);
            }}
            trabajando={trabajando}
            mandar={mandar}
            subir={subir}
          />
        ))}
      </ul>
    </main>
  );
}

function FichaDeSocio({
  socio,
  abierta,
  alAbrir,
  trabajando,
  mandar,
  subir,
}: {
  socio: SocioEnPanel;
  abierta: boolean;
  alAbrir: () => void;
  trabajando: boolean;
  mandar: (cuerpo: Record<string, unknown>) => Promise<boolean>;
  subir: (datos: FormData) => Promise<boolean>;
}) {
  const [notas, setNotas] = useState(socio.notas);
  // Lo que se escribe para cargar un aporte a mano, por el socio.
  const hoy = new Date();
  const [fecha, setFecha] = useState(
    `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(
      hoy.getDate()
    ).padStart(2, "0")}`
  );
  const [montoArs, setMontoArs] = useState("");
  const [montoUsd, setMontoUsd] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  // Remonta el campo del archivo al guardar: sin esto sigue mostrando el
  // nombre de la captura anterior y el gestor la vuelve a mandar.
  const [vuelta, setVuelta] = useState(0);
  /** Los dolares que se le ponen a cada comprobante al aceptarlo. */
  const [usdPorAporte, setUsdPorAporte] = useState<Record<number, string>>({});

  const esteAnio =
    socio.anios.find((a) => a.anioRotario === anioRotarioDe(new Date())) ??
    socio.anios[0];

  return (
    <li className="rounded-3xl bg-white border border-rotary-ink/10 overflow-hidden">
      <button
        type="button"
        onClick={alAbrir}
        className="w-full text-left px-5 py-4 flex flex-col gap-1 hover:bg-rotary-ink/5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-lg font-extrabold">{socio.nombre}</span>
          {esteAnio && (
            <span className="font-extrabold text-rotary-azure">
              US$ {esteAnio.aceptadoUsd} / {socio.compromisoUsd}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {socio.club && (
            <span className="text-foreground/75">{socio.club}</span>
          )}
          <span className="rounded-full bg-rotary-ink/10 px-2 py-0.5 font-semibold">
            {ETIQUETA_ESTADO[socio.estado]}
          </span>
          {socio.espera && (
            <span className="rounded-full bg-rotary-gold text-rotary-ink px-2 py-0.5 font-extrabold">
              {socio.espera}
            </span>
          )}
          <span className="text-foreground/75">desde {diaCorto(socio.desde)}</span>
        </div>
      </button>

      {abierta && (
        <div className="border-t border-rotary-ink/10 px-5 py-4 flex flex-col gap-5">
          {/* ------------------------------------------------ contacto */}
          <div className="flex flex-col gap-1">
            <h3 className="text-sm uppercase tracking-wide font-semibold text-foreground/75">
              Contacto
            </h3>
            <p className="text-pretty">
              {[socio.telefono, socio.email, socio.documento]
                .filter(Boolean)
                .join(" · ") || "Sin datos de contacto."}
            </p>
            {socio.cartaAceptada && (
              <p className="text-sm text-foreground/75">
                Firmó la carta compromiso por US$ {socio.compromisoUsd} al año.
              </p>
            )}
          </div>

          {/* -------------------------------------------- sin aprobar */}
          {socio.estado === "PENDIENTE" && (
            <div className="rounded-2xl bg-rotary-gold/15 p-4 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={trabajando}
                onClick={() => mandar({ op: "aprobar", id: socio.id })}
                className="rounded-full bg-rotary-azure text-white px-5 py-2 font-extrabold hover:bg-rotary-azure-dark disabled:opacity-50"
              >
                Aprobarlo y ponerle el distintivo
              </button>
              <button
                type="button"
                disabled={trabajando}
                onClick={() => {
                  const motivo = window.prompt("¿Por qué no se aprueba?");
                  if (motivo === null) return;
                  mandar({ op: "rechazar", id: socio.id, motivo });
                }}
                className="rounded-full border border-red-300 text-red-700 px-5 py-2 font-bold hover:bg-red-50 disabled:opacity-50"
              >
                No aprobarlo
              </button>
            </div>
          )}

          {/* ----------------------------------------------- los años */}
          {socio.estado === "ACTIVO" && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm uppercase tracking-wide font-semibold text-foreground/75">
                Año por año
              </h3>
              <ul className="flex flex-col gap-2">
                {socio.anios.map((a) => (
                  <li
                    key={a.anioRotario}
                    className="rounded-2xl bg-rotary-ink/5 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="font-semibold">
                      {a.anioRotario} · US$ {a.aceptadoUsd} de{" "}
                      {socio.compromisoUsd}
                      {a.aceptadoArs > 0 && (
                        <span className="font-normal text-foreground/75">
                          {" "}
                          ({pesos(a.aceptadoArs)} transferidos)
                        </span>
                      )}
                    </span>
                    {a.faltaUsd === 0 && !a.enviado && (
                      <button
                        type="button"
                        disabled={trabajando}
                        onClick={() =>
                          mandar({
                            op: "enviar",
                            id: socio.id,
                            anioRotario: a.anioRotario,
                            montoUsd: a.aceptadoUsd,
                          })
                        }
                        className="rounded-full bg-rotary-azure text-white px-4 py-1.5 text-sm font-extrabold hover:bg-rotary-azure-dark disabled:opacity-50"
                      >
                        Se lo mandé al coordinador
                      </button>
                    )}
                    {a.faltaUsd > 0 && (
                      <span className="text-sm text-foreground/75">
                        faltan US$ {a.faltaUsd}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* --------------------------------------------- los aportes */}
          {socio.estado === "ACTIVO" && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm uppercase tracking-wide font-semibold text-foreground/75">
                Comprobantes
              </h3>
              {socio.aportes.length === 0 && (
                <p className="text-foreground/75">Todavía no cargó ninguno.</p>
              )}
              <ul className="flex flex-col gap-2">
                {socio.aportes.map((a) => (
                  <li
                    key={a.id}
                    className={`rounded-2xl px-4 py-3 flex flex-col gap-2 ${
                      a.aceptado ? "bg-rotary-ink/5" : "bg-rotary-gold/15"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        {diaCorto(a.fecha)} · {pesos(a.montoArs)}
                        {a.cargadoPor && (
                          <span className="font-normal text-foreground/75">
                            {" "}
                            · lo cargó {a.cargadoPor}
                          </span>
                        )}
                      </span>
                      {a.tieneComprobante && (
                        <a
                          href={`/api/admin/polioplus/aporte/${a.id}/comprobante`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-bold text-rotary-azure hover:underline"
                        >
                          Ver el comprobante
                        </a>
                      )}
                    </div>
                    {a.aceptado ? (
                      <span className="text-sm font-bold text-rotary-azure">
                        Contado: US$ {a.montoUsd ?? 0}
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-2 text-sm">
                          <span className="font-semibold">Son US$</span>
                          <input
                            type="number"
                            min={0}
                            value={usdPorAporte[a.id] ?? ""}
                            onChange={(e) =>
                              setUsdPorAporte((u) => ({
                                ...u,
                                [a.id]: e.target.value,
                              }))
                            }
                            className="w-24 rounded-xl border border-rotary-ink/20 px-2 py-1"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={
                            trabajando || !(Number(usdPorAporte[a.id]) > 0)
                          }
                          onClick={() =>
                            mandar({
                              op: "aceptar-aporte",
                              id: socio.id,
                              aporteId: a.id,
                              montoUsd: Number(usdPorAporte[a.id]),
                            })
                          }
                          className="rounded-full bg-rotary-azure text-white px-4 py-1.5 text-sm font-extrabold hover:bg-rotary-azure-dark disabled:opacity-50"
                        >
                          Aceptarlo
                        </button>
                        <button
                          type="button"
                          disabled={trabajando}
                          onClick={() => {
                            const motivo = window.prompt(
                              "¿Qué pasa con este comprobante?"
                            );
                            if (motivo === null) return;
                            mandar({
                              op: "rechazar-aporte",
                              id: socio.id,
                              aporteId: a.id,
                              motivo,
                            });
                          }}
                          className="rounded-full border border-red-300 text-red-700 px-4 py-1.5 text-sm font-bold hover:bg-red-50 disabled:opacity-50"
                        >
                          No sirve
                        </button>
                      </div>
                    )}
                    {a.nota && (
                      <p className="text-sm text-foreground/75">{a.nota}</p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* -------------------------------- cargar un aporte por el socio */}
          {socio.estado === "ACTIVO" && (
            <div className="rounded-2xl border border-dashed border-rotary-ink/20 p-4 flex flex-col gap-3">
              <h3 className="text-sm uppercase tracking-wide font-semibold text-foreground/75">
                Cargar un aporte por él
              </h3>
              <p className="text-sm text-foreground/75 text-pretty">
                Para cuando te mandó la captura por WhatsApp. Queda aceptado en
                el acto, porque lo estás mirando vos.
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className="rounded-xl border border-rotary-ink/20 px-3 py-2"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Pesos"
                  value={montoArs}
                  onChange={(e) => setMontoArs(e.target.value)}
                  className="rounded-xl border border-rotary-ink/20 px-3 py-2"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Dólares"
                  value={montoUsd}
                  onChange={(e) => setMontoUsd(e.target.value)}
                  className="rounded-xl border border-rotary-ink/20 px-3 py-2"
                />
              </div>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-semibold text-foreground/75">
                  La captura, si la tenés
                </span>
                <input
                  key={vuelta}
                  type="file"
                  accept="image/*"
                  onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
                  className="text-sm"
                />
              </label>
              <button
                type="button"
                disabled={
                  trabajando || !(Number(montoArs) > 0) || !(Number(montoUsd) > 0)
                }
                onClick={async () => {
                  const datos = new FormData();
                  datos.set("op", "cargar-aporte");
                  datos.set("id", String(socio.id));
                  datos.set("fecha", fecha);
                  datos.set("montoArs", String(Math.round(Number(montoArs))));
                  datos.set("montoUsd", String(Math.round(Number(montoUsd))));
                  if (archivo) datos.set("comprobante", archivo);
                  const ok = await subir(datos);
                  if (ok) {
                    setMontoArs("");
                    setMontoUsd("");
                    setArchivo(null);
                    setVuelta((v) => v + 1);
                  }
                }}
                className="self-start rounded-full bg-rotary-azure text-white px-5 py-2 font-extrabold hover:bg-rotary-azure-dark disabled:opacity-50"
              >
                Cargarlo
              </button>
            </div>
          )}

          {/* ------------------------------------------- pin y certificado */}
          {socio.envios.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm uppercase tracking-wide font-semibold text-foreground/75">
                Pin y certificado
              </h3>
              <ul className="flex flex-col gap-2">
                {socio.envios.map((e) => (
                  <li
                    key={e.id}
                    className="rounded-2xl bg-rotary-ink/5 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="font-semibold">
                      {e.anioRotario} · US$ {e.montoUsd}
                      {e.enviadoPor && (
                        <span className="font-normal text-foreground/75">
                          {" "}
                          · lo mandó {e.enviadoPor}
                        </span>
                      )}
                    </span>
                    {!e.recibido && (
                      <button
                        type="button"
                        disabled={trabajando}
                        onClick={() =>
                          mandar({ op: "pin-recibido", id: socio.id, envioId: e.id })
                        }
                        className="rounded-full border border-rotary-azure text-rotary-azure px-4 py-1.5 text-sm font-bold hover:bg-rotary-azure/10 disabled:opacity-50"
                      >
                        Llegó el pin
                      </button>
                    )}
                    {e.recibido && !e.entregado && (
                      <button
                        type="button"
                        disabled={trabajando}
                        onClick={() =>
                          mandar({ op: "pin-entregado", id: socio.id, envioId: e.id })
                        }
                        className="rounded-full bg-rotary-azure text-white px-4 py-1.5 text-sm font-extrabold hover:bg-rotary-azure-dark disabled:opacity-50"
                      >
                        Se lo entregué
                      </button>
                    )}
                    {e.entregado && (
                      <span className="text-sm text-foreground/75">
                        entregado
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* ------------------------------------------------- notas y baja */}
          <label className="flex flex-col gap-1">
            <span className="text-sm uppercase tracking-wide font-semibold text-foreground/75">
              Notas internas{" "}
              <span className="normal-case font-normal">(no las ve el socio)</span>
            </span>
            <textarea
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              onBlur={() => {
                if (notas !== socio.notas) {
                  mandar({ op: "notas", id: socio.id, notas });
                }
              }}
              rows={2}
              className="rounded-xl border border-rotary-ink/20 px-3 py-2"
            />
          </label>

          {socio.estado === "ACTIVO" && (
            <button
              type="button"
              disabled={trabajando}
              onClick={() => {
                const motivo = window.prompt("¿Por qué se da de baja?");
                if (motivo === null) return;
                mandar({ op: "baja", id: socio.id, motivo });
              }}
              className="self-start rounded-full border border-red-300 text-red-700 px-5 py-2 font-bold hover:bg-red-50 disabled:opacity-50"
            >
              Darlo de baja
            </button>
          )}
        </div>
      )}
    </li>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useIrAlAviso } from "@/components/admin/AvisoAca";
import { pesos } from "@/lib/pesos";
import { ESTADOS_INSCRIPCION, conGuiones } from "@/lib/inscripciones-tipos";
import type { EstadoInscripcion } from "@/lib/inscripciones-tipos";

export type InscriptoEnPanel = {
  id: number;
  nombre: string;
  email: string;
  telefono: string;
  documento: string;
  club: string | null;
  respuesta: string | null;
  cantidad: number;
  totalArs: number;
  estado: EstadoInscripcion;
  medioPago: "TRANSFERENCIA" | "MERCADO_PAGO";
  codigo: string;
  tieneComprobante: boolean;
  acreditada: boolean;
  notasInternas: string;
  /** "12/05 a las 14:30", armado en el servidor con el huso argentino. */
  cuando: string;
  /** Que le falta a esta inscripcion, o null. Lo decide queEsperaLaInscripcion. */
  espera: string | null;
};

/*
 * Los anotados a un evento.
 *
 * Dos modos en la misma pantalla, porque son dos momentos distintos:
 * antes del evento se miran comprobantes y se confirma; el dia del
 * evento se busca a alguien y se marca que llegó. El buscador y el
 * contador de acreditados son para lo segundo, que se hace parado en la
 * puerta con un telefono en la mano.
 */
export function PanelDeInscripciones({
  eventoSlug,
  eventoTitulo,
  inscriptos,
  cupo,
  puedeTocar,
}: {
  eventoSlug: string;
  eventoTitulo: string;
  inscriptos: InscriptoEnPanel[];
  cupo: number | null;
  puedeTocar: boolean;
}) {
  const router = useRouter();
  const [trabajando, setTrabajando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; bien: boolean } | null>(null);
  const cajaDelAviso = useIrAlAviso(aviso);
  const [buscado, setBuscado] = useState("");
  const [soloEspera, setSoloEspera] = useState(false);
  const [abierta, setAbierta] = useState<number | null>(null);

  async function mandar(cuerpo: Record<string, unknown>) {
    setTrabajando(true);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/calendario/inscripciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setAviso({ texto: datos?.error ?? "No se pudo.", bien: false });
      } else {
        router.refresh();
      }
    } catch {
      setAviso({ texto: "No se pudo. Probá de nuevo.", bien: false });
    } finally {
      setTrabajando(false);
    }
  }

  const texto = buscado.trim().toLowerCase();
  const visibles = inscriptos.filter((i) => {
    if (soloEspera && !i.espera) return false;
    if (!texto) return true;
    return (
      i.nombre.toLowerCase().includes(texto) ||
      i.codigo.toLowerCase().includes(texto.replace(/-/g, "")) ||
      i.documento.includes(texto) ||
      (i.club ?? "").toLowerCase().includes(texto)
    );
  });

  const confirmadas = inscriptos.filter((i) => i.estado === "CONFIRMADA");
  const lugares = confirmadas.reduce((suma, i) => suma + i.cantidad, 0);
  const llegaron = confirmadas
    .filter((i) => i.acreditada)
    .reduce((suma, i) => suma + i.cantidad, 0);
  const recaudado = confirmadas.reduce((suma, i) => suma + i.totalArs, 0);
  const esperando = inscriptos.filter((i) => i.espera).length;

  return (
    <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold text-rotary-ink">Anotados</h1>
        <p className="text-foreground/75">{eventoTitulo}</p>
        <a
          href={`/calendario/${eventoSlug}`}
          className="self-start text-sm font-semibold text-rotary-azure hover:underline"
        >
          Ver el evento ›
        </a>
      </header>

      <dl className="grid gap-3 sm:grid-cols-4">
        <Numero titulo="Lugares confirmados" valor={cupo ? `${lugares} de ${cupo}` : String(lugares)} />
        <Numero titulo="Llegaron" valor={String(llegaron)} />
        <Numero titulo="Esperan algo" valor={String(esperando)} />
        <Numero titulo="Cobrado" valor={pesos(recaudado)} />
      </dl>

      {aviso && (
        <p
          ref={cajaDelAviso}
          className={`rounded-2xl border-2 px-4 py-3 text-sm font-semibold ${
            aviso.bien
              ? "border-rotary-azure bg-rotary-azure/10 text-rotary-azure-dark"
              : "border-red-700 bg-red-50 text-red-900"
          }`}
        >
          {aviso.texto}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="search"
          value={buscado}
          onChange={(e) => setBuscado(e.target.value)}
          placeholder="Buscar por nombre, código, DNI o club"
          className="w-full rounded-xl border border-rotary-ink/20 px-3 py-2 text-sm"
        />
        <label className="flex items-center gap-2 text-sm font-semibold text-rotary-ink/80 whitespace-nowrap">
          <input
            type="checkbox"
            checked={soloEspera}
            onChange={(e) => setSoloEspera(e.target.checked)}
          />
          Solo lo que espera algo
        </label>
      </div>

      {visibles.length === 0 ? (
        <p className="text-foreground/75">
          {inscriptos.length === 0
            ? "Todavía no se anotó nadie."
            : "No hay nadie que coincida con eso."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {visibles.map((i) => (
            <li
              key={i.id}
              className={`rounded-2xl border bg-white p-4 flex flex-col gap-3 ${
                i.espera ? "border-rotary-gold" : "border-rotary-ink/10"
              }`}
            >
              <button
                type="button"
                onClick={() => setAbierta(abierta === i.id ? null : i.id)}
                className="flex flex-wrap items-center justify-between gap-2 text-left"
              >
                <span className="flex flex-col">
                  <span className="font-bold text-rotary-ink">
                    {i.nombre}
                    {i.cantidad > 1 && (
                      <span className="font-normal text-foreground/75">
                        {" "}
                        · {i.cantidad} lugares
                      </span>
                    )}
                  </span>
                  <span className="text-sm text-foreground/75">
                    {conGuiones(i.codigo)} · {ESTADOS_INSCRIPCION[i.estado]}
                    {i.totalArs > 0 && ` · ${pesos(i.totalArs)}`}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  {i.acreditada && (
                    <span className="rounded-full bg-rotary-azure px-3 py-1 text-xs font-bold text-white">
                      Llegó
                    </span>
                  )}
                  {i.espera && (
                    <span className="rounded-full bg-rotary-gold px-3 py-1 text-xs font-bold text-rotary-ink">
                      {i.espera}
                    </span>
                  )}
                </span>
              </button>

              {abierta === i.id && (
                <div className="flex flex-col gap-3 border-t border-rotary-ink/10 pt-3 text-sm">
                  <dl className="grid gap-1 sm:grid-cols-2">
                    <Dato titulo="Correo" valor={i.email} />
                    <Dato titulo="Teléfono" valor={i.telefono} />
                    <Dato titulo="DNI" valor={i.documento} />
                    <Dato titulo="Club" valor={i.club ?? "—"} />
                    <Dato titulo="Se anotó" valor={i.cuando} />
                    <Dato
                      titulo="Paga con"
                      valor={i.medioPago === "MERCADO_PAGO" ? "Mercado Pago" : "Transferencia"}
                    />
                  </dl>

                  {i.respuesta && (
                    <p className="rounded-xl bg-rotary-azure/5 px-3 py-2">
                      <span className="font-semibold">Contestó: </span>
                      {i.respuesta}
                    </p>
                  )}

                  {i.tieneComprobante && (
                    <a
                      href={`/api/admin/calendario/inscripciones/${i.id}/comprobante`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="self-start font-semibold text-rotary-azure hover:underline"
                    >
                      Ver el comprobante ›
                    </a>
                  )}

                  {puedeTocar && (
                    <div className="flex flex-wrap gap-2">
                      {i.estado === "PENDIENTE" && (
                        <button
                          type="button"
                          disabled={trabajando}
                          onClick={() => mandar({ op: "confirmar", id: i.id })}
                          className="rounded-full bg-rotary-azure px-4 py-2 text-sm font-bold text-white hover:bg-rotary-azure-dark disabled:opacity-50"
                        >
                          Confirmar el pago
                        </button>
                      )}
                      {i.estado === "CONFIRMADA" && (
                        <button
                          type="button"
                          disabled={trabajando}
                          onClick={() =>
                            mandar({ op: "acreditar", id: i.id, llego: !i.acreditada })
                          }
                          className="rounded-full border-2 border-rotary-azure px-4 py-2 text-sm font-bold text-rotary-azure hover:bg-rotary-azure/10 disabled:opacity-50"
                        >
                          {i.acreditada ? "No llegó" : "Llegó"}
                        </button>
                      )}
                      {i.estado !== "CANCELADA" && (
                        <button
                          type="button"
                          disabled={trabajando}
                          onClick={() => mandar({ op: "cancelar", id: i.id })}
                          className="rounded-full border-2 border-red-700 px-4 py-2 text-sm font-bold text-red-800 hover:bg-red-50 disabled:opacity-50"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  )}

                  {puedeTocar && <Notas inscripcion={i} alGuardar={mandar} trabajando={trabajando} />}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function Numero({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="rounded-2xl border border-rotary-ink/10 bg-white p-4">
      <dt className="text-xs uppercase tracking-wide text-foreground/75">{titulo}</dt>
      <dd className="text-xl font-extrabold text-rotary-ink tabular-nums">{valor}</dd>
    </div>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="flex gap-2">
      <dt className="text-foreground/75">{titulo}</dt>
      <dd className="font-semibold break-all">{valor}</dd>
    </div>
  );
}

/*
 * La nota queda guardada aparte y no se manda con cada click: es lo que
 * alguien escribe mientras habla por telefono, y perderla porque
 * apretaron "confirmar" es la forma de que nadie vuelva a escribir una.
 */
function Notas({
  inscripcion,
  alGuardar,
  trabajando,
}: {
  inscripcion: InscriptoEnPanel;
  alGuardar: (cuerpo: Record<string, unknown>) => Promise<void>;
  trabajando: boolean;
}) {
  const [texto, setTexto] = useState(inscripcion.notasInternas);
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm font-semibold text-rotary-ink/80">
        Notas
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={2}
          className="w-full rounded-xl border border-rotary-ink/20 px-3 py-2 text-sm font-normal"
        />
      </label>
      <button
        type="button"
        disabled={trabajando || texto === inscripcion.notasInternas}
        onClick={() => alGuardar({ op: "notas", id: inscripcion.id, notas: texto })}
        className="self-start rounded-full border border-rotary-ink/20 px-4 py-1.5 text-sm font-bold hover:bg-rotary-azure/10 disabled:opacity-40"
      >
        Guardar la nota
      </button>
    </div>
  );
}

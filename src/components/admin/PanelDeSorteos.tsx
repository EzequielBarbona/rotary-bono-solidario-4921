"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CIFRAS_QUINIELA,
  MODALIDADES_QUINIELA,
  modalidadQuiniela,
} from "@/lib/quiniela-tipos";
import { useIrAlAviso } from "@/components/admin/AvisoAca";
import { conCeros, faltaParaSortear, LOTERIAS } from "@/lib/sorteos-tipos";

/*
 * El sorteo de cada bono: por donde se sortea y quien gano.
 *
 * **El sitio propone y una persona confirma.** Arriba de cada tarjeta se
 * configura por que loteria y que quiniela se sortea; el dia del sorteo,
 * la pantalla trae el extracto y dice "salio el 347, el bono es de
 * Fulano". Publicar es un boton. Es la misma regla que las subastas, que
 * se cierran solas y no se adjudican solas: un sorteo que publica solo
 * pone el nombre de un vecino en la pagina del distrito sin que nadie
 * haya mirado.
 *
 * **El numero se puede corregir antes de publicar.** Si el que salio no
 * se vendio, cada bono tiene su regla —el inmediato superior, el siguiente
 * vendido, volver a sortear— y eso no lo decide el codigo. El campo llega
 * cargado con lo que dijo la loteria y se puede pisar; en la auditoria
 * queda que lo cambio una persona.
 */

export type SorteoEnPanel = {
  slug: string;
  nombreCorto: string;
  ruta: string;
  digitos: number;
  primerNumero: number;
  totalNumeros: number;
  /** El texto del sorteo que ya trae la campaña ("3 últimas cifras de…"). */
  sorteoTexto: string;
  loteria: string;
  modalidad: string;
  fecha: string;
  cifras: number;
  configurado: boolean;
  sorteoNumero: number | null;
  cabeza: string | null;
  propuesto: string | null;
  duenio: {
    nombre: string;
    telefono: string;
    club: string | null;
    mostrado: string;
  } | null;
  publicado: {
    numero: string;
    ganador: string | null;
    nombre: string | null;
    telefono: string | null;
    cuando: string;
    quien: string;
  } | null;
  puedeConfigurar: boolean;
  puedePublicar: boolean;
};

const CAJA =
  "w-full min-w-0 border border-rotary-ink/25 rounded-lg px-3 py-2 text-base text-rotary-ink focus:outline-none focus:ring-2 focus:ring-rotary-azure/40";

type Form = {
  loteria: string;
  modalidad: string;
  fecha: string;
  cifras: string;
};

export function PanelDeSorteos({ sorteos }: { sorteos: SorteoEnPanel[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const cajaDelAviso = useIrAlAviso(aviso);
  const [trabajando, setTrabajando] = useState<string | null>(null);

  async function mandar(cuerpo: Record<string, unknown>, ok: string) {
    setError(null);
    setAviso(null);
    setTrabajando(String(cuerpo.campania));
    try {
      const r = await fetch("/api/admin/sorteos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setError(datos?.error ?? "No se pudo.");
        return null;
      }
      setAviso(ok);
      router.refresh();
      return datos as Record<string, unknown>;
    } catch {
      setError("No se pudo. Fijate la conexión.");
      return null;
    } finally {
      setTrabajando(null);
    }
  }

  return (
    <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold text-rotary-ink">Sorteos</h1>
        <p className="text-rotary-ink/75">
          Acá se dice por qué lotería y qué quiniela se sortea cada bono. El
          día del sorteo, esta pantalla va a buscar el extracto y propone el
          número ganador.
        </p>
        <p className="text-sm text-rotary-ink/75">
          <strong>El número no se publica solo.</strong> El sitio lo trae, lo
          revisa una persona y lo publica apretando el botón. Hasta ahí, en la
          página del bono no aparece nada.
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

      {sorteos.length === 0 && (
        <p className="text-rotary-ink/75">
          No hay ningún bono sobre el que puedas configurar el sorteo.
        </p>
      )}

      <div className="flex flex-col gap-4">
        {sorteos.map((s) => (
          <Tarjeta
            key={s.slug}
            sorteo={s}
            trabajando={trabajando === s.slug}
            onGuardar={(form) =>
              mandar(
                {
                  op: "guardar",
                  campania: s.slug,
                  loteria: form.loteria,
                  modalidad: form.modalidad,
                  fecha: form.fecha,
                  cifras: Number(form.cifras),
                },
                "Quedó guardado por dónde se sortea."
              )
            }
            onBuscar={() =>
              mandar(
                { op: "buscar", campania: s.slug },
                "Se le volvió a preguntar a la lotería."
              )
            }
            onPublicar={(numero) =>
              mandar(
                { op: "publicar", campania: s.slug, numero },
                "Publicado. En la página del bono aparece dentro de medio minuto."
              )
            }
            onDespublicar={() =>
              mandar(
                { op: "despublicar", campania: s.slug },
                "Se sacó de la página del bono."
              )
            }
          />
        ))}
      </div>
    </main>
  );
}

/* ------------------------------------------------------------ tarjeta */

function Tarjeta({
  sorteo,
  trabajando,
  onGuardar,
  onBuscar,
  onPublicar,
  onDespublicar,
}: {
  sorteo: SorteoEnPanel;
  trabajando: boolean;
  onGuardar: (form: Form) => void;
  onBuscar: () => void;
  onPublicar: (numero: string) => void;
  onDespublicar: () => void;
}) {
  const [form, setForm] = useState<Form>({
    loteria: sorteo.loteria,
    modalidad: sorteo.modalidad,
    fecha: sorteo.fecha,
    cifras: String(sorteo.cifras),
  });
  // Arranca con lo que dijo la loteria y se puede pisar: es la correccion
  // que hace una persona cuando el numero que salio no se vendio.
  const [numero, setNumero] = useState(sorteo.propuesto ?? "");

  const cambiar = <C extends keyof Form>(clave: C, valor: Form[C]) =>
    setForm((f) => ({ ...f, [clave]: valor }));

  const falta = faltaParaSortear(
    {
      loteria: form.loteria,
      modalidad: form.modalidad,
      fecha: form.fecha,
      cifras: Number(form.cifras),
    },
    sorteo.digitos
  );

  const quiniela = modalidadQuiniela(sorteo.modalidad);
  const ultimo = sorteo.primerNumero + sorteo.totalNumeros - 1;

  return (
    <article className="border border-rotary-ink/15 rounded-xl p-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-extrabold text-rotary-ink">{sorteo.nombreCorto}</h2>
        <a
          href={sorteo.ruta}
          className="text-sm font-bold text-rotary-azure underline"
        >
          Ver la página
        </a>
      </div>

      {sorteo.sorteoTexto && (
        <p className="text-sm text-rotary-ink/75">
          En la página dice: “{sorteo.sorteoTexto}”.
        </p>
      )}

      {/* ---------------------------------------------- lo ya publicado */}
      {sorteo.publicado ? (
        <div className="bg-rotary-teal/10 border border-rotary-teal/40 rounded-lg px-4 py-3 flex flex-col gap-1">
          <p className="font-extrabold text-rotary-ink text-lg">
            Ganó el {sorteo.publicado.numero}
            {sorteo.publicado.ganador ? ` · ${sorteo.publicado.ganador}` : ""}
          </p>
          {sorteo.publicado.nombre ? (
            <p className="text-sm text-rotary-ink/75">
              Es {sorteo.publicado.nombre}
              {sorteo.publicado.telefono ? (
                <>
                  {" · "}
                  <a
                    className="font-bold text-rotary-azure underline"
                    href={`https://wa.me/${sorteo.publicado.telefono.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    escribirle por WhatsApp
                  </a>
                </>
              ) : null}
            </p>
          ) : (
            <p className="text-sm text-rotary-ink/75">
              Ese número no se vendió: en la página dice el número y que quedó
              sin dueño.
            </p>
          )}
          <p className="text-xs text-rotary-ink/75">
            Lo publicó {sorteo.publicado.quien}.
          </p>
          {sorteo.puedePublicar && (
            <button
              type="button"
              onClick={onDespublicar}
              disabled={trabajando}
              className="self-start mt-1 text-sm font-bold text-red-700 underline disabled:opacity-50"
            >
              Sacarlo de la página
            </button>
          )}
        </div>
      ) : (
        <>
          {/* ------------------------------------------ la configuracion */}
          {sorteo.puedeConfigurar ? (
            <fieldset className="min-w-0 flex flex-col gap-3">
              <legend className="text-sm font-bold uppercase tracking-wide text-rotary-ink/75">
                Por dónde se sortea
              </legend>

              <label className="flex flex-col gap-1">
                <span className="text-sm font-bold text-rotary-ink">La lotería</span>
                <select
                  className={CAJA}
                  value={form.loteria}
                  onChange={(e) => cambiar("loteria", e.target.value)}
                >
                  {LOTERIAS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-sm font-bold text-rotary-ink">La quiniela</span>
                <select
                  className={CAJA}
                  value={form.modalidad}
                  onChange={(e) => cambiar("modalidad", e.target.value)}
                >
                  <option value="">Elegí una…</option>
                  {MODALIDADES_QUINIELA.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre} (sale {m.hora})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-sm font-bold text-rotary-ink">El día del sorteo</span>
                <input
                  type="date"
                  className={CAJA}
                  value={form.fecha}
                  onChange={(e) => cambiar("fecha", e.target.value)}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-sm font-bold text-rotary-ink">
                  Por cuántas cifras
                </span>
                <select
                  className={CAJA}
                  value={form.cifras}
                  onChange={(e) => cambiar("cifras", e.target.value)}
                >
                  {CIFRAS_QUINIELA.map((c) => (
                    <option key={c} value={String(c)}>
                      {c === 1 ? "La última cifra" : `Las últimas ${c} cifras`}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-rotary-ink/75">
                  De la cabeza del extracto. Este bono tiene números del{" "}
                  {conCeros(sorteo.primerNumero, sorteo.digitos)} al{" "}
                  {conCeros(ultimo, sorteo.digitos)}.
                </span>
              </label>

              {falta.length > 0 && (
                <p className="text-sm text-rotary-ink/75">Falta {falta.join(", ")}.</p>
              )}

              <button
                type="button"
                onClick={() => onGuardar(form)}
                disabled={trabajando || falta.length > 0}
                className="self-start bg-rotary-azure text-white font-bold px-5 py-2.5 rounded-full hover:bg-rotary-azure-dark transition-colors disabled:opacity-50"
              >
                Guardar
              </button>
            </fieldset>
          ) : (
            <p className="text-sm text-rotary-ink/75">
              {sorteo.configurado
                ? `Se sortea por ${quiniela ? quiniela.nombre : sorteo.modalidad} del ${sorteo.fecha}, por las últimas ${sorteo.cifras} cifras.`
                : "Todavía no está configurado por dónde se sortea, y no tenés permiso para configurarlo."}
            </p>
          )}

          {/* ---------------------------------------------- la propuesta */}
          {sorteo.configurado && (
            <div className="border-t border-rotary-ink/10 pt-3 flex flex-col gap-2">
              <h3 className="text-sm font-bold uppercase tracking-wide text-rotary-ink/75">
                Lo que trajo la lotería
              </h3>

              {sorteo.cabeza ? (
                <>
                  <p className="text-rotary-ink">
                    Sorteo Nº {sorteo.sorteoNumero}: la cabeza salió{" "}
                    <strong>{sorteo.cabeza}</strong>, así que el número es{" "}
                    <strong className="text-lg">{sorteo.propuesto}</strong>.
                  </p>
                  {sorteo.duenio ? (
                    <p className="text-rotary-ink/80">
                      Ese bono es de <strong>{sorteo.duenio.nombre}</strong>
                      {sorteo.duenio.club ? ` (${sorteo.duenio.club})` : ""}. En la
                      página va a decir “{sorteo.duenio.mostrado}”.{" "}
                      <a
                        className="font-bold text-rotary-azure underline"
                        href={`https://wa.me/${sorteo.duenio.telefono.replace(/\D/g, "")}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Escribirle por WhatsApp
                      </a>
                      .
                    </p>
                  ) : (
                    <p className="text-rotary-ink/80">
                      <strong>Ese número no se vendió.</strong> Si el bono tiene
                      otra regla —el inmediato superior, el siguiente vendido—
                      cambiá el número acá abajo antes de publicar.
                    </p>
                  )}
                </>
              ) : (
                <p className="text-rotary-ink/75">
                  Todavía no está el extracto
                  {quiniela ? ` de ${quiniela.nombre} (sale ${quiniela.hora})` : ""}.
                </p>
              )}

              <button
                type="button"
                onClick={onBuscar}
                disabled={trabajando}
                className="self-start text-sm font-bold text-rotary-azure underline disabled:opacity-50"
              >
                Volver a preguntarle a la lotería
              </button>

              {sorteo.puedePublicar && (
                <div className="flex flex-wrap items-end gap-3 mt-1">
                  <label className="flex flex-col gap-1">
                    <span className="text-sm font-bold text-rotary-ink">
                      El número que ganó
                    </span>
                    <input
                      inputMode="numeric"
                      className={`${CAJA} w-28`}
                      value={numero}
                      onChange={(e) =>
                        setNumero(e.target.value.replace(/\D/g, "").slice(0, 4))
                      }
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => onPublicar(numero)}
                    disabled={trabajando || numero.trim().length === 0}
                    className="bg-rotary-azure text-white font-bold px-5 py-2.5 rounded-full hover:bg-rotary-azure-dark transition-colors disabled:opacity-50"
                  >
                    Publicar el ganador
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </article>
  );
}

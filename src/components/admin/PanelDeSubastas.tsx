"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useIrAlAviso } from "@/components/admin/AvisoAca";
import { SubirFoto } from "@/components/admin/SubirFoto";
import { MODALIDADES, pesos, type Modalidad } from "@/lib/subastas-tipos";
import { useIrAlFormulario } from "@/components/admin/useIrAlFormulario";

export type OfertaEnPanel = {
  id: number;
  montoArs: number;
  nombre: string;
  email: string;
  telefono: string;
  documento: string;
  mensaje: string;
  anulada: boolean;
  motivoAnulada: string;
  ganadora: boolean;
  aPagarArs: number | null;
  /** "19/12 a las 21:04", armado en el servidor. */
  cuando: string;
};

export type SubastaEnPanel = {
  id: number;
  slug: string;
  titular: string;
  vendedor: string;
  titulo: string;
  descripcion: string;
  destino: string;
  modalidad: Modalidad;
  estado: "BORRADOR" | "PUBLICADA" | "CERRADA" | "ADJUDICADA" | "CANCELADA";
  baseArs: number;
  reservaArs: number | null;
  compraYaArs: number | null;
  incrementoArs: number;
  pisoArs: number | null;
  bajaCadaMin: number | null;
  bajaArs: number | null;
  unidades: number;
  fechaAbre: string;
  horaAbre: string;
  fechaCierra: string;
  horaCierra: string;
  comoSeEntrega: string;
  fotos: { url: string; alt: string }[];
  /** "cierra el sábado 19/12 a las 21:00", armado en el servidor. */
  cuando: string;
  ofertas: OfertaEnPanel[];
  mejorArs: number | null;
  /** Quién ganaría si se adjudicara ahora. Null mientras está abierta. */
  resultado: { ganadoras: { id: number; aPagarArs: number }[]; desiertaPorque: string | null } | null;
};

type FotoEnForm = { url: string; alt: string };

type Formulario = {
  id?: number;
  titular: string;
  titulo: string;
  descripcion: string;
  destino: string;
  modalidad: Modalidad;
  baseArs: string;
  reservaArs: string;
  compraYaArs: string;
  incrementoArs: string;
  pisoArs: string;
  bajaCadaMin: string;
  bajaArs: string;
  unidades: string;
  fechaAbre: string;
  horaAbre: string;
  fechaCierra: string;
  horaCierra: string;
  comoSeEntrega: string;
  fotos: FotoEnForm[];
};

const VACIO: Formulario = {
  titular: "",
  titulo: "",
  descripcion: "",
  destino: "",
  modalidad: "ABIERTA",
  baseArs: "",
  reservaArs: "",
  compraYaArs: "",
  incrementoArs: "",
  pisoArs: "",
  bajaCadaMin: "",
  bajaArs: "",
  unidades: "2",
  fechaAbre: "",
  horaAbre: "",
  fechaCierra: "",
  horaCierra: "",
  comoSeEntrega: "",
  fotos: [],
};

const numero = (n: number | null) => (n === null || n === 0 ? "" : String(n));

const deSubasta = (s: SubastaEnPanel): Formulario => ({
  id: s.id,
  titular: s.titular,
  titulo: s.titulo,
  descripcion: s.descripcion,
  destino: s.destino,
  modalidad: s.modalidad,
  baseArs: String(s.baseArs),
  reservaArs: numero(s.reservaArs),
  compraYaArs: numero(s.compraYaArs),
  incrementoArs: numero(s.incrementoArs),
  pisoArs: numero(s.pisoArs),
  bajaCadaMin: numero(s.bajaCadaMin),
  bajaArs: numero(s.bajaArs),
  unidades: String(s.unidades),
  fechaAbre: s.fechaAbre,
  horaAbre: s.horaAbre,
  fechaCierra: s.fechaCierra,
  horaCierra: s.horaCierra,
  comoSeEntrega: s.comoSeEntrega,
  fotos: s.fotos.map((f) => ({ ...f })),
});

const aNumero = (texto: string) => {
  const n = Number(texto.replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

const campo =
  "w-full rounded-xl border border-rotary-ink/20 px-3 py-2 text-sm focus:border-rotary-azure focus:outline-none focus:ring-2 focus:ring-rotary-azure";
const etiqueta = "flex flex-col gap-1 text-sm font-semibold text-rotary-ink/80";
const caja = "flex flex-col gap-4 rounded-xl border border-rotary-ink/15 p-4";

const ESTADOS = {
  BORRADOR: { texto: "Borrador", clase: "bg-rotary-ink/10 text-rotary-ink/75" },
  PUBLICADA: { texto: "Abierta", clase: "bg-rotary-azure/15 text-rotary-azure-dark" },
  CERRADA: { texto: "Cerrada", clase: "bg-rotary-gold/25 text-rotary-ink" },
  ADJUDICADA: { texto: "Adjudicada", clase: "bg-green-100 text-green-800" },
  CANCELADA: { texto: "Cancelada", clase: "bg-rotary-ink/10 text-rotary-ink/75" },
};

export function PanelDeSubastas({
  subastas,
  vendedores,
}: {
  subastas: SubastaEnPanel[];
  vendedores: { titular: string; nombre: string }[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<Formulario | null>(null);
  const alFormulario = useIrAlFormulario<HTMLFormElement>(form ? (form.id ?? "nuevo") : null);
  const [abierta, setAbierta] = useState<number | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; bien: boolean } | null>(null);
  const cajaDelAviso = useIrAlAviso(aviso);

  const cambiar = <C extends keyof Formulario>(clave: C, valor: Formulario[C]) =>
    setForm((f) => (f ? { ...f, [clave]: valor } : f));

  async function pedir(cuerpo: Record<string, unknown>) {
    setTrabajando(true);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/tienda/subastas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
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
      setTrabajando(false);
    }
  }

  async function guardar() {
    if (!form) return;
    const subasta = {
      id: form.id,
      titular: form.titular,
      titulo: form.titulo,
      descripcion: form.descripcion,
      destino: form.destino,
      modalidad: form.modalidad,
      baseArs: aNumero(form.baseArs),
      reservaArs: aNumero(form.reservaArs),
      compraYaArs: form.modalidad === "HOLANDESA" ? 0 : aNumero(form.compraYaArs),
      incrementoArs: aNumero(form.incrementoArs),
      pisoArs: aNumero(form.pisoArs),
      bajaCadaMin: aNumero(form.bajaCadaMin),
      bajaArs: aNumero(form.bajaArs),
      unidades: Math.max(1, aNumero(form.unidades)),
      fechaAbre: form.fechaAbre,
      horaAbre: form.horaAbre,
      fechaCierra: form.fechaCierra,
      horaCierra: form.horaCierra,
      comoSeEntrega: form.comoSeEntrega,
      fotos: form.fotos,
    };
    const datos = await pedir({ op: "guardar", subasta });
    if (datos?.ok) {
      setForm(null);
      setAviso({
        texto: form.id
          ? "Subasta guardada."
          : "Subasta cargada. Todavía no se ve: hay que publicarla.",
        bien: true,
      });
      router.refresh();
    }
  }

  async function operar(op: string, s: SubastaEnPanel, texto: string) {
    const datos = await pedir({ op, id: s.id });
    if (datos?.ok) {
      setAviso({ texto, bien: true });
      router.refresh();
    }
  }

  async function anular(o: OfertaEnPanel) {
    const motivo = prompt(
      `¿Por qué se anula la oferta de ${pesos(o.montoArs)}?\n\nLa oferta no se borra: queda anotada con este motivo.`
    );
    if (!motivo) return;
    const datos = await pedir({ op: "anular", ofertaId: o.id, motivo });
    if (datos?.ok) {
      setAviso({ texto: "Oferta anulada.", bien: true });
      router.refresh();
    }
  }

  const laModalidad = MODALIDADES.find((m) => m.id === form?.modalidad) ?? MODALIDADES[0];
  const esHolandesa = form?.modalidad === "HOLANDESA";
  const esMultiple = form?.modalidad === "MULTIPLE";
  // En las de sobre cerrado nadie ve la oferta de al lado, asi que no hay
  // nada que superar: preguntar un incremento seria pedir un dato que no
  // se usa en ningun lado.
  const puja = form?.modalidad === "ABIERTA" || esMultiple;

  return (
    <main className="max-w-3xl w-full mx-auto px-4 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold text-rotary-azure-dark">Subastas</h1>
        <p className="text-sm text-rotary-ink/75 text-pretty">
          El sitio junta las ofertas y dice quién ganó. El pago y la entrega
          los arregla el club con el ganador: acá quedan su teléfono y su
          correo.
        </p>
      </header>

      {aviso && (
        <p
          ref={cajaDelAviso}
          className={`rounded-xl px-4 py-3 text-sm ${
            aviso.bien
              ? "bg-rotary-azure/10 text-rotary-azure-dark"
              : "bg-red-50 text-red-700"
          }`}
        >
          {aviso.texto}
        </p>
      )}

      {vendedores.length === 0 && (
        <p className="rounded-xl bg-rotary-gold/15 px-4 py-3 text-sm text-rotary-ink">
          Tu club todavía no está cargado como vendedor. Eso lo hace el
          distrito, en “Quiénes venden”.
        </p>
      )}

      {vendedores.length > 0 && !form && (
        <button
          type="button"
          onClick={() =>
            setForm({
              ...VACIO,
              titular: vendedores.length === 1 ? vendedores[0].titular : "",
            })
          }
          className="self-start rounded-full bg-rotary-azure px-5 py-2 text-sm font-bold text-white"
        >
          Cargar una subasta
        </button>
      )}

      {form && (
        <form
          ref={alFormulario}
          onSubmit={(e) => {
            e.preventDefault();
            guardar();
          }}
          className="flex flex-col gap-4 rounded-2xl border border-rotary-ink/15 bg-white p-4 sm:p-6"
        >
          <h2 className="text-lg font-bold text-rotary-ink">
            {form.id ? `Corregir ${form.titulo}` : "Una subasta nueva"}
          </h2>

          {!form.id && vendedores.length > 1 && (
            <label className={etiqueta}>
              Qué club la hace
              <select
                required
                className={campo}
                value={form.titular}
                onChange={(e) => cambiar("titular", e.target.value)}
              >
                <option value="">Elegir…</option>
                {vendedores.map((v) => (
                  <option key={v.titular} value={v.titular}>
                    {v.nombre}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className={etiqueta}>
            Qué se subasta
            <input
              required
              className={campo}
              value={form.titulo}
              onChange={(e) => cambiar("titulo", e.target.value)}
              placeholder="Camiseta firmada por el plantel"
            />
          </label>

          <label className={etiqueta}>
            Descripción{" "}
            <span className="font-normal text-rotary-ink/75">(opcional)</span>
            <textarea
              rows={4}
              className={campo}
              value={form.descripcion}
              onChange={(e) => cambiar("descripcion", e.target.value)}
            />
          </label>

          <label className={etiqueta}>
            A dónde va lo recaudado{" "}
            <span className="font-normal text-rotary-ink/75">(opcional)</span>
            <input
              className={campo}
              value={form.destino}
              onChange={(e) => cambiar("destino", e.target.value)}
              placeholder="comprar un ecógrafo para el hospital"
            />
            <span className="text-xs font-normal text-rotary-ink/75">
              Completa la frase “lo que se junte va a…”. Se muestra: es la razón
              por la que alguien ofrece de más.
            </span>
          </label>

          {/* ------------------------------------------------- modalidad */}
          <fieldset className={caja}>
            <legend className="px-2 text-sm font-bold text-rotary-ink">
              Cómo funciona
            </legend>
            <label className={etiqueta}>
              Modalidad
              <select
                className={campo}
                value={form.modalidad}
                onChange={(e) => cambiar("modalidad", e.target.value as Modalidad)}
              >
                {MODALIDADES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </label>
            <p className="rounded-lg bg-rotary-azure/5 px-3 py-2 text-sm text-rotary-ink/80">
              {laModalidad.comoFunciona}
              <span className="block text-xs text-rotary-ink/75">
                {laModalidad.paraQue}
              </span>
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className={etiqueta}>
                {esHolandesa ? "Precio de arranque" : "Se oferta desde"}
                <input
                  required
                  className={campo}
                  value={form.baseArs}
                  onChange={(e) => cambiar("baseArs", e.target.value)}
                  inputMode="numeric"
                  placeholder="50000"
                />
              </label>

              {puja && (
                <label className={etiqueta}>
                  Hay que superar por
                  <input
                    className={campo}
                    value={form.incrementoArs}
                    onChange={(e) => cambiar("incrementoArs", e.target.value)}
                    inputMode="numeric"
                    placeholder="1000"
                  />
                  <span className="text-xs font-normal text-rotary-ink/75">
                    Vacío: con un peso más alcanza.
                  </span>
                </label>
              )}

              {esMultiple && (
                <label className={etiqueta}>
                  Cuántas unidades hay
                  <input
                    required
                    className={campo}
                    value={form.unidades}
                    onChange={(e) => cambiar("unidades", e.target.value)}
                    inputMode="numeric"
                  />
                </label>
              )}

              <label className={etiqueta}>
                Precio de reserva{" "}
                <span className="font-normal text-rotary-ink/75">(opcional)</span>
                <input
                  className={campo}
                  value={form.reservaArs}
                  onChange={(e) => cambiar("reservaArs", e.target.value)}
                  inputMode="numeric"
                />
                <span className="text-xs font-normal text-rotary-ink/75">
                  No se muestra. Si la mejor oferta no llega, no se adjudica.
                </span>
              </label>

              {!esHolandesa && (
                <label className={etiqueta}>
                  “Lo compro ya”{" "}
                  <span className="font-normal text-rotary-ink/75">(opcional)</span>
                  <input
                    className={campo}
                    value={form.compraYaArs}
                    onChange={(e) => cambiar("compraYaArs", e.target.value)}
                    inputMode="numeric"
                  />
                  <span className="text-xs font-normal text-rotary-ink/75">
                    El que lo pone se lo lleva y la subasta cierra ahí.
                  </span>
                </label>
              )}
            </div>

            {esHolandesa && (
              <div className="grid gap-3 sm:grid-cols-3">
                <label className={etiqueta}>
                  Baja cada (minutos)
                  <input
                    required
                    className={campo}
                    value={form.bajaCadaMin}
                    onChange={(e) => cambiar("bajaCadaMin", e.target.value)}
                    inputMode="numeric"
                    placeholder="60"
                  />
                </label>
                <label className={etiqueta}>
                  Y baja
                  <input
                    required
                    className={campo}
                    value={form.bajaArs}
                    onChange={(e) => cambiar("bajaArs", e.target.value)}
                    inputMode="numeric"
                    placeholder="5000"
                  />
                </label>
                <label className={etiqueta}>
                  Hasta
                  <input
                    className={campo}
                    value={form.pisoArs}
                    onChange={(e) => cambiar("pisoArs", e.target.value)}
                    inputMode="numeric"
                    placeholder="20000"
                  />
                </label>
              </div>
            )}
          </fieldset>

          {/* --------------------------------------------------- cuándo */}
          <fieldset className={caja}>
            <legend className="px-2 text-sm font-bold text-rotary-ink">Cuándo</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={etiqueta}>
                Abre
                <input
                  required
                  type="date"
                  className={campo}
                  value={form.fechaAbre}
                  onChange={(e) => cambiar("fechaAbre", e.target.value)}
                />
              </label>
              <label className={etiqueta}>
                A las
                <input
                  type="time"
                  className={campo}
                  value={form.horaAbre}
                  onChange={(e) => cambiar("horaAbre", e.target.value)}
                />
              </label>
              <label className={etiqueta}>
                Cierra
                <input
                  required
                  type="date"
                  className={campo}
                  value={form.fechaCierra}
                  onChange={(e) => cambiar("fechaCierra", e.target.value)}
                />
              </label>
              <label className={etiqueta}>
                A las
                <input
                  type="time"
                  className={campo}
                  value={form.horaCierra}
                  onChange={(e) => cambiar("horaCierra", e.target.value)}
                />
                <span className="text-xs font-normal text-rotary-ink/75">
                  Sin hora, cierra a las 23:59 de ese día.
                </span>
              </label>
            </div>
          </fieldset>

          <label className={etiqueta}>
            Cómo se entrega lo que se gana{" "}
            <span className="font-normal text-rotary-ink/75">(opcional)</span>
            <textarea
              rows={2}
              className={campo}
              value={form.comoSeEntrega}
              onChange={(e) => cambiar("comoSeEntrega", e.target.value)}
              placeholder="Lo coordinamos por teléfono. Se puede retirar por la sede."
            />
          </label>

          {/* ----------------------------------------------------- fotos */}
          <fieldset className={caja}>
            <legend className="px-2 text-sm font-bold text-rotary-ink">Fotos</legend>
            {form.fotos.map((f, i) => (
              <div key={f.url} className="flex flex-col gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={f.url}
                  alt={f.alt || "Foto de lo que se subasta"}
                  className="h-40 w-full rounded-lg border border-rotary-ink/15 object-cover"
                />
                <label className={etiqueta}>
                  Qué se ve en la foto
                  <input
                    className={campo}
                    value={f.alt}
                    onChange={(e) =>
                      setForm((x) =>
                        x
                          ? {
                              ...x,
                              fotos: x.fotos.map((y, j) =>
                                j === i ? { ...y, alt: e.target.value } : y
                              ),
                            }
                          : x
                      )
                    }
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setForm((x) =>
                      x ? { ...x, fotos: x.fotos.filter((_, j) => j !== i) } : x
                    )
                  }
                  className="self-start text-sm font-bold text-red-700 hover:underline"
                >
                  Sacar esta foto
                </button>
              </div>
            ))}
            {form.fotos.length < 12 && (
              <SubirFoto
                url={null}
                etiqueta={form.fotos.length === 0 ? "Subir una foto" : "Subir otra foto"}
                endpoint="/api/admin/tienda/foto"
                onCambio={(url) =>
                  url &&
                  setForm((x) => (x ? { ...x, fotos: [...x.fotos, { url, alt: "" }] } : x))
                }
              />
            )}
          </fieldset>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={trabajando}
              className="rounded-full bg-rotary-azure px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              {trabajando ? "Guardando…" : "Guardar"}
            </button>
            <button
              type="button"
              onClick={() => setForm(null)}
              className="rounded-full border border-rotary-ink/20 px-5 py-2 text-sm font-bold text-rotary-ink/75"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-rotary-ink">
          {subastas.length === 1 ? "1 subasta" : `${subastas.length} subastas`}
        </h2>

        {subastas.length === 0 && (
          <p className="text-sm text-rotary-ink/75">Todavía no hay ninguna.</p>
        )}

        {subastas.map((s) => {
          const validas = s.ofertas.filter((o) => !o.anulada);
          const verOfertas = abierta === s.id;
          return (
            <article
              key={s.id}
              className="flex flex-col gap-2 rounded-2xl border border-rotary-ink/15 bg-white p-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-bold text-rotary-ink">{s.titulo}</h3>
                <span
                  className={`rounded-full px-3 py-0.5 text-xs font-bold uppercase tracking-wide ${ESTADOS[s.estado].clase}`}
                >
                  {ESTADOS[s.estado].texto}
                </span>
              </div>

              <p className="text-sm text-rotary-ink/75">
                {MODALIDADES.find((m) => m.id === s.modalidad)?.nombre}
                {" · desde "}
                {pesos(s.baseArs)}
                {s.modalidad === "MULTIPLE" && ` · ${s.unidades} unidades`}
                <br />
                {s.cuando} · {s.vendedor}
              </p>

              <p className="text-sm text-rotary-ink">
                {validas.length === 0
                  ? "Sin ofertas todavía."
                  : `${validas.length} ${validas.length === 1 ? "oferta" : "ofertas"}, la mejor de ${pesos(s.mejorArs ?? 0)}.`}
                {s.reservaArs !== null &&
                  s.mejorArs !== null &&
                  s.mejorArs < s.reservaArs && (
                    <span className="block text-rotary-ink/75">
                      Todavía no llega al precio de reserva ({pesos(s.reservaArs)}).
                    </span>
                  )}
              </p>

              {s.resultado && s.estado === "CERRADA" && (
                <p className="rounded-xl bg-rotary-gold/15 px-3 py-2 text-sm text-rotary-ink">
                  {s.resultado.desiertaPorque
                    ? `Quedaría desierta: ${s.resultado.desiertaPorque}`
                    : `Si se adjudica ahora gana${s.resultado.ganadoras.length === 1 ? "" : "n"} ${s.resultado.ganadoras
                        .map((g) => {
                          const o = s.ofertas.find((x) => x.id === g.id);
                          return `${o?.nombre ?? "?"} (paga ${pesos(g.aPagarArs)})`;
                        })
                        .join(", ")}.`}
                </p>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                {s.estado === "BORRADOR" && (
                  <button
                    type="button"
                    onClick={() => operar("publicar", s, "Publicada: ya se puede ofertar.")}
                    disabled={trabajando}
                    className="text-sm font-bold text-rotary-azure hover:underline disabled:opacity-50"
                  >
                    Publicar
                  </button>
                )}
                {s.estado === "PUBLICADA" && (
                  <button
                    type="button"
                    onClick={() =>
                      confirm(
                        `¿Cerrar "${s.titulo}" ahora?\n\nDeja de recibir ofertas. Después se adjudica.`
                      ) && operar("cerrar", s, "Subasta cerrada.")
                    }
                    disabled={trabajando}
                    className="text-sm font-bold text-rotary-azure hover:underline disabled:opacity-50"
                  >
                    Cerrar ahora
                  </button>
                )}
                {s.estado === "CERRADA" && (
                  <button
                    type="button"
                    onClick={() =>
                      confirm(
                        `¿Adjudicar "${s.titulo}"?\n\nQueda anotado quién ganó y cuánto paga. Después hay que llamarlo.`
                      ) && operar("adjudicar", s, "Adjudicada.")
                    }
                    disabled={trabajando}
                    className="text-sm font-bold text-rotary-azure hover:underline disabled:opacity-50"
                  >
                    Adjudicar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setForm(deSubasta(s))}
                  className="text-sm font-bold text-rotary-azure hover:underline"
                >
                  Corregir
                </button>
                {s.ofertas.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAbierta(verOfertas ? null : s.id)}
                    className="text-sm font-bold text-rotary-ink/75 hover:underline"
                  >
                    {verOfertas ? "Ocultar las ofertas" : "Ver las ofertas"}
                  </button>
                )}
                {(s.estado === "PUBLICADA" || s.estado === "BORRADOR") && (
                  <button
                    type="button"
                    onClick={() =>
                      confirm(`¿Cancelar "${s.titulo}"?\n\nSale de la pantalla pública.`) &&
                      operar("cancelar", s, "Subasta cancelada.")
                    }
                    disabled={trabajando}
                    className="text-sm font-bold text-rotary-ink/75 hover:underline disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                )}
                {s.ofertas.length === 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      confirm(`¿Borrar "${s.titulo}"?\n\nNo se puede deshacer.`) &&
                      operar("borrar", s, "Subasta borrada.")
                    }
                    disabled={trabajando}
                    className="text-sm font-bold text-red-700 hover:underline disabled:opacity-50"
                  >
                    Borrar
                  </button>
                )}
              </div>

              {verOfertas && (
                <div className="flex flex-col gap-2 rounded-xl bg-rotary-ink/5 p-3">
                  <p className="text-xs text-rotary-ink/75">
                    Estos datos son de quien ofertó y no se muestran en ninguna
                    pantalla pública.
                  </p>
                  {s.ofertas.map((o) => (
                    <div
                      key={o.id}
                      className={`flex flex-col gap-1 rounded-lg bg-white p-3 text-sm ${
                        o.anulada ? "opacity-60" : ""
                      }`}
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <strong className="text-rotary-ink">{pesos(o.montoArs)}</strong>
                        <span className="text-xs text-rotary-ink/75">{o.cuando}</span>
                      </div>
                      <span className="text-rotary-ink/80">
                        {o.nombre} · DNI {o.documento}
                        <br />
                        {o.telefono} · {o.email}
                      </span>
                      {o.mensaje && (
                        <span className="text-rotary-ink/75 italic">“{o.mensaje}”</span>
                      )}
                      {o.ganadora && (
                        <span className="font-bold text-green-800">
                          Ganó. Paga {pesos(o.aPagarArs ?? o.montoArs)}.
                        </span>
                      )}
                      {o.anulada ? (
                        <span className="text-xs text-red-700">
                          Anulada: {o.motivoAnulada}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => anular(o)}
                          disabled={trabajando}
                          className="self-start text-xs font-bold text-red-700 hover:underline disabled:opacity-50"
                        >
                          Anular esta oferta
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </section>
    </main>
  );
}

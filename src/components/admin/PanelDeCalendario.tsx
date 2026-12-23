"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  MODALIDADES,
  RAMAS,
  TIPOS,
  type Modalidad,
  type Rama,
  type TipoEvento,
} from "@/lib/calendario-tipos";
import { useIrAlAviso } from "@/components/admin/AvisoAca";
import { MODOS_INSCRIPCION, type ModoInscripcion } from "@/lib/inscripciones-tipos";
import { useIrAlFormulario } from "@/components/admin/useIrAlFormulario";

export type RenglonEnPanel = {
  fecha: string;
  hora: string;
  horaFin: string;
  titulo: string;
  detalle: string;
};

export type EventoEnPanel = {
  id: number;
  slug: string;
  titulo: string;
  descripcion: string | null;
  /** Ya separadas para los inputs: la conversion de huso la hizo el servidor. */
  fechaInicio: string;
  horaInicio: string;
  fechaFin: string;
  horaFin: string;
  todoElDia: boolean;
  lugar: string;
  direccion: string;
  localidad: string;
  provincia: string;
  habilitaRetiro: boolean;
  fechaRetiroHasta: string;
  inscripcion: ModoInscripcion;
  inscripcionUrl: string;
  fechaInscripcionDesde: string;
  fechaInscripcionHasta: string;
  cupo: string;
  precioArs: string;
  titularCobro: string;
  preguntaExtra: string;
  ramas: Rama[];
  tipo: TipoEvento;
  modalidad: Modalidad;
  enlace: string;
  cronograma: RenglonEnPanel[];
  publicado: boolean;
  /** "sábado 14 de mayo", armado en el servidor con el huso argentino. */
  cuando: string;
  yaPaso: boolean;
  /** Cuantos pedidos de la tienda eligieron retirar acá. */
  pedidos: number;
  /** Lugares tomados: los confirmados mas los que estan pagando. */
  anotados: number;
  /**
   * Filas de inscripcion de cualquier estado. Es lo que decide si el
   * evento se puede borrar: la clave foranea es Restrict, asi que una
   * inscripcion cancelada tambien lo traba, y un boton que falla se lee
   * como que la pantalla se colgo.
   */
  inscriptos: number;
  /** Comprobantes subidos que nadie miro todavia. */
  esperando: number;
};

type Formulario = {
  id?: number;
  titulo: string;
  descripcion: string;
  fechaInicio: string;
  horaInicio: string;
  fechaFin: string;
  horaFin: string;
  todoElDia: boolean;
  lugar: string;
  direccion: string;
  localidad: string;
  provincia: string;
  habilitaRetiro: boolean;
  fechaRetiroHasta: string;
  inscripcion: ModoInscripcion;
  inscripcionUrl: string;
  fechaInscripcionDesde: string;
  fechaInscripcionHasta: string;
  cupo: string;
  precioArs: string;
  titularCobro: string;
  preguntaExtra: string;
  ramas: Rama[];
  tipo: TipoEvento;
  modalidad: Modalidad;
  enlace: string;
  cronograma: RenglonEnPanel[];
};

const VACIO: Formulario = {
  titulo: "",
  descripcion: "",
  fechaInicio: "",
  horaInicio: "",
  fechaFin: "",
  horaFin: "",
  todoElDia: false,
  lugar: "",
  direccion: "",
  localidad: "",
  provincia: "",
  habilitaRetiro: false,
  fechaRetiroHasta: "",
  inscripcion: "NINGUNA",
  inscripcionUrl: "",
  fechaInscripcionDesde: "",
  fechaInscripcionHasta: "",
  cupo: "",
  precioArs: "",
  titularCobro: "",
  preguntaExtra: "",
  ramas: [],
  tipo: "EVENTO",
  modalidad: "PRESENCIAL",
  enlace: "",
  cronograma: [],
};

const deEvento = (e: EventoEnPanel): Formulario => ({
  id: e.id,
  titulo: e.titulo,
  descripcion: e.descripcion ?? "",
  fechaInicio: e.fechaInicio,
  horaInicio: e.horaInicio,
  fechaFin: e.fechaFin,
  horaFin: e.horaFin,
  todoElDia: e.todoElDia,
  lugar: e.lugar,
  direccion: e.direccion,
  localidad: e.localidad,
  provincia: e.provincia,
  habilitaRetiro: e.habilitaRetiro,
  fechaRetiroHasta: e.fechaRetiroHasta,
  inscripcion: e.inscripcion,
  inscripcionUrl: e.inscripcionUrl,
  fechaInscripcionDesde: e.fechaInscripcionDesde,
  fechaInscripcionHasta: e.fechaInscripcionHasta,
  cupo: e.cupo,
  precioArs: e.precioArs,
  titularCobro: e.titularCobro,
  preguntaExtra: e.preguntaExtra,
  ramas: e.ramas,
  tipo: e.tipo,
  modalidad: e.modalidad,
  enlace: e.enlace,
  cronograma: e.cronograma,
});

const campo =
  "w-full rounded-xl border border-rotary-ink/20 px-3 py-2 text-sm focus:border-rotary-azure focus:outline-none focus:ring-2 focus:ring-rotary-azure";
const etiqueta = "flex flex-col gap-1 text-sm font-semibold text-rotary-ink/80";

export function PanelDeCalendario({
  eventos,
  titulares,
  puedeEditar,
  puedePublicar,
  puedeInscripciones,
}: {
  eventos: EventoEnPanel[];
  /** Quienes tienen ficha para cobrar: los mismos que venden en la tienda. */
  titulares: { titular: string; nombre: string }[];
  puedeEditar: boolean;
  puedePublicar: boolean;
  puedeInscripciones: boolean;
}) {
  const router = useRouter();
  const [form, setForm] = useState<Formulario | null>(null);
  const alFormulario = useIrAlFormulario<HTMLFormElement>(form ? (form.id ?? "nuevo") : null);
  const [trabajando, setTrabajando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; bien: boolean } | null>(null);
  const cajaDelAviso = useIrAlAviso(aviso);

  const cambiar = <C extends keyof Formulario>(clave: C, valor: Formulario[C]) =>
    setForm((f) => (f ? { ...f, [clave]: valor } : f));

  const tildarRama = (rama: Rama, tildada: boolean) =>
    setForm((f) =>
      f
        ? {
            ...f,
            ramas: tildada ? [...f.ramas, rama] : f.ramas.filter((r) => r !== rama),
          }
        : f
    );

  const cambiarRenglon = (i: number, clave: keyof RenglonEnPanel, valor: string) =>
    setForm((f) =>
      f
        ? {
            ...f,
            cronograma: f.cronograma.map((r, j) => (j === i ? { ...r, [clave]: valor } : r)),
          }
        : f
    );

  const sumarRenglon = () =>
    setForm((f) =>
      f
        ? {
            ...f,
            cronograma: [
              ...f.cronograma,
              {
                // El dia del evento, o el del renglon anterior: en una
                // conferencia de un solo dia no hay que escribir la fecha
                // una vez por renglon.
                fecha: f.cronograma[f.cronograma.length - 1]?.fecha ?? f.fechaInicio,
                hora: "",
                horaFin: "",
                titulo: "",
                detalle: "",
              },
            ],
          }
        : f
    );

  const sacarRenglon = (i: number) =>
    setForm((f) => (f ? { ...f, cronograma: f.cronograma.filter((_, j) => j !== i) } : f));

  async function pedir(cuerpo: Record<string, unknown>) {
    setTrabajando(true);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/calendario", {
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
    const datos = await pedir({ op: "guardar", evento: form });
    if (datos?.ok) {
      setForm(null);
      setAviso({
        texto: form.id
          ? "Evento guardado."
          : "Evento cargado. Todavía no se ve en el calendario: hay que publicarlo.",
        bien: true,
      });
      router.refresh();
    }
  }

  async function publicar(e: EventoEnPanel) {
    const datos = await pedir({ op: e.publicado ? "despublicar" : "publicar", id: e.id });
    if (datos?.ok) {
      setAviso({
        texto: e.publicado
          ? "Sacado del calendario. Los datos quedan cargados."
          : "Publicado: ya se ve en el calendario.",
        bien: true,
      });
      router.refresh();
    }
  }

  async function borrar(e: EventoEnPanel) {
    if (!confirm(`¿Borrar "${e.titulo}"?\n\nNo se puede deshacer.`)) return;
    const datos = await pedir({ op: "borrar", id: e.id });
    if (datos?.ok) {
      setAviso({ texto: "Evento borrado.", bien: true });
      router.refresh();
    }
  }

  /*
   * Una fecha limite no tiene lugar, ni dura, ni tiene cronograma: es un
   * dia y una hora en que algo se termina. Preguntarle todo eso es
   * pedirle a quien carga que deje seis campos vacios y dude de si los
   * dejo vacios por error.
   */
  const esEvento = form?.tipo === "EVENTO";

  const proximos = eventos.filter((e) => !e.yaPaso);
  const pasados = eventos.filter((e) => e.yaPaso);

  return (
    <main className="max-w-3xl w-full mx-auto px-4 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold text-rotary-azure-dark">
          Calendario del distrito
        </h1>
        <p className="text-sm text-rotary-ink/75 text-pretty">
          Las conferencias, capacitaciones, asambleas y fechas importantes del distrito.
          Un evento recién cargado no se ve hasta que se publica. En los que marques
          &ldquo;acá se puede retirar&rdquo;, la tienda va a ofrecer ese evento como lugar
          de entrega.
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

      {puedeEditar && !form && (
        <button
          type="button"
          onClick={() => setForm({ ...VACIO })}
          className="self-start rounded-full bg-rotary-azure px-5 py-2.5 text-sm font-bold text-white hover:bg-rotary-azure-dark"
        >
          Cargar un evento
        </button>
      )}

      {form && (
        <form
          ref={alFormulario}
          className="flex flex-col gap-4 rounded-2xl border border-rotary-ink/15 bg-white p-4 sm:p-5"
          onSubmit={(ev) => {
            ev.preventDefault();
            void guardar();
          }}
        >
          <h2 className="text-lg font-bold text-rotary-azure-dark">
            {form.id ? "Editar el evento" : "Un evento nuevo"}
          </h2>

          <label className={etiqueta}>
            Qué clase de cosa es
            <select
              className={campo}
              value={form.tipo}
              onChange={(e) => cambiar("tipo", e.target.value as TipoEvento)}
            >
              <option value="EVENTO">Un evento al que se va</option>
              <option value="CIERRE">Una fecha límite (hasta cuándo se puede algo)</option>
              <option value="APERTURA">Una fecha de apertura (desde cuándo se puede algo)</option>
            </select>
            <span className="text-xs font-normal text-rotary-ink/75">
              Las fechas límite y de apertura van al mismo calendario, pero no preguntan
              lugar ni cronograma.
            </span>
          </label>

          <label className={etiqueta}>
            Qué es
            <input
              className={campo}
              value={form.titulo}
              onChange={(e) => cambiar("titulo", e.target.value)}
              placeholder="Conferencia de Distrito 2027"
              required
              maxLength={160}
            />
          </label>

          <label className="flex items-start gap-2 text-sm text-rotary-ink/80">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.todoElDia}
              onChange={(e) => cambiar("todoElDia", e.target.checked)}
            />
            <span>
              Dura todo el día (o varios) y no tiene hora
              <span className="block text-xs text-rotary-ink/75">
                Si lo marcás, el calendario no muestra ninguna hora.
              </span>
            </span>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className={etiqueta}>
              Empieza
              <input
                type="date"
                className={campo}
                value={form.fechaInicio}
                onChange={(e) => cambiar("fechaInicio", e.target.value)}
                required
              />
            </label>
            {!form.todoElDia && (
              <label className={etiqueta}>
                A las
                <input
                  type="time"
                  className={campo}
                  value={form.horaInicio}
                  onChange={(e) => cambiar("horaInicio", e.target.value)}
                />
              </label>
            )}
            {esEvento && (
            <label className={etiqueta}>
              Termina <span className="font-normal text-rotary-ink/75">(opcional)</span>
              <input
                type="date"
                className={campo}
                value={form.fechaFin}
                onChange={(e) => cambiar("fechaFin", e.target.value)}
              />
            </label>
            )}
            {esEvento && !form.todoElDia && (
              <label className={etiqueta}>
                A las <span className="font-normal text-rotary-ink/75">(opcional)</span>
                <input
                  type="time"
                  className={campo}
                  value={form.horaFin}
                  onChange={(e) => cambiar("horaFin", e.target.value)}
                />
              </label>
            )}
          </div>

          <fieldset className="rounded-xl border border-rotary-ink/15 p-3 flex flex-col gap-2">
            <legend className="px-1 text-sm font-bold text-rotary-azure-dark">
              Para quién es
            </legend>
            <p className="text-xs text-rotary-ink/75">
              Se puede marcar más de uno. Si no marcás ninguno, el evento figura como
              abierto a todos.
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {RAMAS.map((rama) => (
                <label
                  key={rama.id}
                  className="flex items-center gap-2 text-sm text-rotary-ink/80"
                >
                  <input
                    type="checkbox"
                    checked={form.ramas.includes(rama.id)}
                    onChange={(e) => tildarRama(rama.id, e.target.checked)}
                  />
                  {rama.nombre}
                </label>
              ))}
            </div>
          </fieldset>

          {esEvento && (
          <label className={etiqueta}>
            Cómo se participa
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
          )}

          {esEvento && form.modalidad !== "VIRTUAL" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={etiqueta}>
              Dónde <span className="font-normal text-rotary-ink/75">(opcional)</span>
              <input
                className={campo}
                value={form.lugar}
                onChange={(e) => cambiar("lugar", e.target.value)}
                placeholder="Hotel del Comahue"
                maxLength={160}
              />
            </label>
            <label className={etiqueta}>
              Dirección <span className="font-normal text-rotary-ink/75">(opcional)</span>
              <input
                className={campo}
                value={form.direccion}
                onChange={(e) => cambiar("direccion", e.target.value)}
                placeholder="Av. Argentina 377"
                maxLength={200}
              />
            </label>
            <label className={etiqueta}>
              Localidad <span className="font-normal text-rotary-ink/75">(opcional)</span>
              <input
                className={campo}
                value={form.localidad}
                onChange={(e) => cambiar("localidad", e.target.value)}
                placeholder="Neuquén"
                maxLength={120}
              />
            </label>
            <label className={etiqueta}>
              Provincia <span className="font-normal text-rotary-ink/75">(opcional)</span>
              <input
                className={campo}
                value={form.provincia}
                onChange={(e) => cambiar("provincia", e.target.value)}
                placeholder="Neuquén"
                maxLength={120}
              />
            </label>
          </div>
          )}

          <label className={etiqueta}>
            Link <span className="font-normal text-rotary-ink/75">(opcional)</span>
            <input
              type="url"
              className={campo}
              value={form.enlace}
              onChange={(e) => cambiar("enlace", e.target.value)}
              placeholder="https://..."
              maxLength={500}
            />
            <span className="text-xs font-normal text-rotary-ink/75">
              {!esEvento
                ? "A dónde manda esta fecha: el formulario, las bases, lo que haya."
                : form.modalidad === "PRESENCIAL"
                  ? "El formulario de inscripción, si hay."
                  : "Por dónde se entra, o el formulario de inscripción."}
            </span>
          </label>

          <label className={etiqueta}>
            Detalles <span className="font-normal text-rotary-ink/75">(opcional)</span>
            <textarea
              className={`${campo} min-h-24`}
              value={form.descripcion}
              onChange={(e) => cambiar("descripcion", e.target.value)}
              placeholder="Quién puede ir, cómo se inscribe, qué hay que llevar."
              maxLength={4000}
            />
          </label>

          {esEvento && (
          <fieldset className="rounded-xl border border-rotary-ink/15 p-3 flex flex-col gap-3">
            <legend className="px-1 text-sm font-bold text-rotary-azure-dark">
              Cronograma
            </legend>
            <p className="text-xs text-rotary-ink/75">
              Qué pasa y a qué hora. No hace falta cargarlo ahora: se puede volver y
              agregarlo cuando esté armado.
            </p>
            {form.cronograma.map((renglon, i) => (
              <div
                key={i}
                className="rounded-xl bg-rotary-ink/[0.03] p-3 flex flex-col gap-2"
              >
                <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                  <label className={etiqueta}>
                    Día
                    <input
                      type="date"
                      className={campo}
                      value={renglon.fecha}
                      onChange={(e) => cambiarRenglon(i, "fecha", e.target.value)}
                      required
                    />
                  </label>
                  <label className={etiqueta}>
                    Desde
                    <input
                      type="time"
                      className={campo}
                      value={renglon.hora}
                      onChange={(e) => cambiarRenglon(i, "hora", e.target.value)}
                    />
                  </label>
                  <label className={etiqueta}>
                    Hasta
                    <input
                      type="time"
                      className={campo}
                      value={renglon.horaFin}
                      onChange={(e) => cambiarRenglon(i, "horaFin", e.target.value)}
                    />
                  </label>
                </div>
                <label className={etiqueta}>
                  Qué pasa
                  <input
                    className={campo}
                    value={renglon.titulo}
                    onChange={(e) => cambiarRenglon(i, "titulo", e.target.value)}
                    placeholder="Acreditación"
                    required
                    maxLength={200}
                  />
                </label>
                <label className={etiqueta}>
                  Detalle <span className="font-normal text-rotary-ink/75">(opcional)</span>
                  <input
                    className={campo}
                    value={renglon.detalle}
                    onChange={(e) => cambiarRenglon(i, "detalle", e.target.value)}
                    placeholder="En el hall, con la credencial impresa."
                    maxLength={1000}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => sacarRenglon(i)}
                  className="self-start text-sm font-semibold text-red-700 hover:underline"
                >
                  Sacar este renglón
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={sumarRenglon}
              className="self-start rounded-full border border-rotary-azure/40 px-4 py-1.5 text-sm font-semibold text-rotary-azure-dark hover:bg-rotary-azure/10"
            >
              {form.cronograma.length === 0 ? "Agregar un cronograma" : "Agregar otro renglón"}
            </button>
          </fieldset>
          )}

          <fieldset className="rounded-xl border border-rotary-ink/15 p-3 flex flex-col gap-3">
            <legend className="px-1 text-sm font-bold text-rotary-azure-dark">
              La inscripción
            </legend>
            <div className="flex flex-col gap-2">
              {MODOS_INSCRIPCION.map((m) => (
                <label key={m.id} className="flex items-start gap-2 text-sm text-rotary-ink/80">
                  <input
                    type="radio"
                    name="inscripcion"
                    className="mt-1"
                    checked={form.inscripcion === m.id}
                    onChange={() => cambiar("inscripcion", m.id)}
                  />
                  <span>
                    {m.nombre}
                    <span className="block text-xs text-rotary-ink/75">{m.detalle}</span>
                  </span>
                </label>
              ))}
            </div>

            {form.inscripcion === "EXTERNA" && (
              <label className={etiqueta}>
                El link del formulario
                <input
                  type="url"
                  className={campo}
                  placeholder="https://forms.gle/…"
                  value={form.inscripcionUrl}
                  onChange={(e) => cambiar("inscripcionUrl", e.target.value)}
                />
              </label>
            )}

            {form.inscripcion === "PROPIA" && (
              <div className="flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={etiqueta}>
                    Cupo{" "}
                    <span className="font-normal text-rotary-ink/75">(opcional)</span>
                    <input
                      type="number"
                      min={1}
                      className={campo}
                      value={form.cupo}
                      onChange={(e) => cambiar("cupo", e.target.value)}
                    />
                    <span className="text-xs font-normal text-rotary-ink/75">
                      Vacío es sin límite.
                    </span>
                  </label>
                  <label className={etiqueta}>
                    Precio de la entrada
                    <input
                      type="number"
                      min={0}
                      className={campo}
                      value={form.precioArs}
                      onChange={(e) => cambiar("precioArs", e.target.value)}
                    />
                    <span className="text-xs font-normal text-rotary-ink/75">
                      Vacío o 0 es gratis: se anotan y listo, sin pagar nada.
                    </span>
                  </label>
                </div>

                {Number(form.precioArs) > 0 && (
                  <label className={etiqueta}>
                    Quién cobra
                    <select
                      className={campo}
                      value={form.titularCobro}
                      onChange={(e) => cambiar("titularCobro", e.target.value)}
                    >
                      <option value="">Elegí quién cobra</option>
                      {titulares.map((t) => (
                        <option key={t.titular} value={t.titular}>
                          {t.nombre}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs font-normal text-rotary-ink/75">
                      La plata cae en su cuenta, igual que en la tienda. Si todavía no
                      tiene ficha, se carga en Vendedores.
                    </span>
                  </label>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={etiqueta}>
                    Se abre el{" "}
                    <span className="font-normal text-rotary-ink/75">(opcional)</span>
                    <input
                      type="date"
                      className={campo}
                      value={form.fechaInscripcionDesde}
                      onChange={(e) => cambiar("fechaInscripcionDesde", e.target.value)}
                    />
                  </label>
                  <label className={etiqueta}>
                    Cierra el{" "}
                    <span className="font-normal text-rotary-ink/75">(opcional)</span>
                    <input
                      type="date"
                      className={campo}
                      value={form.fechaInscripcionHasta}
                      onChange={(e) => cambiar("fechaInscripcionHasta", e.target.value)}
                    />
                    <span className="text-xs font-normal text-rotary-ink/75">
                      Si lo dejás vacío, se cierra cuando empieza el evento.
                    </span>
                  </label>
                </div>

                <label className={etiqueta}>
                  Una pregunta más{" "}
                  <span className="font-normal text-rotary-ink/75">(opcional)</span>
                  <input
                    type="text"
                    className={campo}
                    placeholder="¿Alguna restricción alimentaria?"
                    value={form.preguntaExtra}
                    onChange={(e) => cambiar("preguntaExtra", e.target.value)}
                  />
                  <span className="text-xs font-normal text-rotary-ink/75">
                    El nombre, el correo, el teléfono y el DNI salen del perfil: no se
                    vuelven a preguntar.
                  </span>
                </label>
              </div>
            )}
          </fieldset>

          <fieldset className="rounded-xl border border-rotary-ink/15 p-3 flex flex-col gap-3">
            <legend className="px-1 text-sm font-bold text-rotary-azure-dark">
              La tienda
            </legend>
            <label className="flex items-start gap-2 text-sm text-rotary-ink/80">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.habilitaRetiro}
                onChange={(e) => cambiar("habilitaRetiro", e.target.checked)}
              />
              <span>
                Acá se puede retirar lo que se compró en la tienda
                <span className="block text-xs text-rotary-ink/75">
                  Después, cada club elige si ofrece este evento para sus productos.
                </span>
              </span>
            </label>
            {form.habilitaRetiro && (
              <label className={etiqueta}>
                Se puede elegir el retiro hasta{" "}
                <span className="font-normal text-rotary-ink/75">(opcional)</span>
                <input
                  type="date"
                  className={campo}
                  value={form.fechaRetiroHasta}
                  onChange={(e) => cambiar("fechaRetiroHasta", e.target.value)}
                />
                <span className="text-xs font-normal text-rotary-ink/75">
                  Unos días antes del evento, para que el club llegue a preparar los
                  pedidos. Si lo dejás vacío, se puede elegir hasta el día del evento.
                </span>
              </label>
            )}
          </fieldset>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={trabajando}
              className="rounded-full bg-rotary-azure px-5 py-2.5 text-sm font-bold text-white hover:bg-rotary-azure-dark disabled:opacity-50"
            >
              {trabajando ? "Guardando…" : "Guardar"}
            </button>
            <button
              type="button"
              onClick={() => setForm(null)}
              className="rounded-full border border-rotary-ink/20 px-5 py-2.5 text-sm font-semibold text-rotary-ink/80 hover:bg-rotary-ink/5"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <Lista
        titulo="Lo que viene"
        eventos={proximos}
        vacio="Todavía no hay ningún evento cargado para adelante."
        puedeEditar={puedeEditar}
        puedePublicar={puedePublicar}
        puedeInscripciones={puedeInscripciones}
        trabajando={trabajando}
        alEditar={(e) => setForm(deEvento(e))}
        alPublicar={publicar}
        alBorrar={borrar}
      />
      {pasados.length > 0 && (
        <Lista
          titulo="Ya pasaron"
          eventos={pasados}
          vacio=""
          puedeEditar={puedeEditar}
          puedePublicar={puedePublicar}
          puedeInscripciones={puedeInscripciones}
          trabajando={trabajando}
          alEditar={(e) => setForm(deEvento(e))}
          alPublicar={publicar}
          alBorrar={borrar}
        />
      )}
    </main>
  );
}

function Lista({
  titulo,
  eventos,
  vacio,
  puedeEditar,
  puedePublicar,
  puedeInscripciones,
  trabajando,
  alEditar,
  alPublicar,
  alBorrar,
}: {
  titulo: string;
  eventos: EventoEnPanel[];
  vacio: string;
  puedeEditar: boolean;
  puedePublicar: boolean;
  puedeInscripciones: boolean;
  trabajando: boolean;
  alEditar: (e: EventoEnPanel) => void;
  alPublicar: (e: EventoEnPanel) => void;
  alBorrar: (e: EventoEnPanel) => void;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold text-rotary-azure-dark">{titulo}</h2>
      {eventos.length === 0 ? (
        <p className="text-sm text-rotary-ink/75">{vacio}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {eventos.map((e) => (
            <li
              key={e.id}
              className="rounded-2xl border border-rotary-ink/15 bg-white p-4 flex flex-col gap-2"
            >
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <h3 className="font-bold text-rotary-ink">{e.titulo}</h3>
                {!e.publicado && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                    sin publicar
                  </span>
                )}
                {e.habilitaRetiro && (
                  <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-800">
                    se puede retirar
                  </span>
                )}
                {e.inscripcion === "PROPIA" && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                    se anotan acá
                  </span>
                )}
                {e.inscripcion === "EXTERNA" && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                    formulario de afuera
                  </span>
                )}
              </div>
              <p className="text-sm text-rotary-ink/75">
                {e.cuando}
                {e.lugar ? ` · ${e.lugar}` : ""}
                {e.localidad ? `, ${e.localidad}` : ""}
              </p>
              {e.inscripcion === "PROPIA" && (
                <p className="text-sm font-semibold text-rotary-ink/80">
                  {e.anotados === 1 ? "1 lugar tomado" : `${e.anotados} lugares tomados`}
                  {e.cupo ? ` de ${e.cupo}` : ""}
                  {e.esperando > 0
                    ? ` · ${e.esperando === 1 ? "1 comprobante" : `${e.esperando} comprobantes`} para mirar`
                    : ""}
                </p>
              )}
              {e.pedidos > 0 && (
                <p className="text-sm font-semibold text-rotary-ink/80">
                  {e.pedidos === 1
                    ? "1 pedido para retirar acá"
                    : `${e.pedidos} pedidos para retirar acá`}
                </p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                {puedeInscripciones && e.inscripcion === "PROPIA" && (
                  <a
                    href={`/admin/calendario/${e.slug}/inscripciones`}
                    className="rounded-full border border-emerald-300 px-4 py-1.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
                  >
                    Ver los anotados
                  </a>
                )}
                {puedeEditar && (
                  <button
                    type="button"
                    onClick={() => alEditar(e)}
                    className="rounded-full border border-rotary-ink/20 px-4 py-1.5 text-sm font-semibold text-rotary-ink/80 hover:bg-rotary-ink/5"
                  >
                    Editar
                  </button>
                )}
                {puedePublicar && (
                  <button
                    type="button"
                    disabled={trabajando}
                    onClick={() => alPublicar(e)}
                    className="rounded-full border border-rotary-azure/40 px-4 py-1.5 text-sm font-semibold text-rotary-azure-dark hover:bg-rotary-azure/10 disabled:opacity-50"
                  >
                    {e.publicado ? "Sacar del calendario" : "Publicar"}
                  </button>
                )}
                {puedeEditar && e.pedidos === 0 && e.inscriptos === 0 && (
                  <button
                    type="button"
                    disabled={trabajando}
                    onClick={() => alBorrar(e)}
                    className="rounded-full border border-red-200 px-4 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Borrar
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

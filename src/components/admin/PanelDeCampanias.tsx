"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useIrAlAviso } from "@/components/admin/AvisoAca";
import { SubirFoto } from "@/components/admin/SubirFoto";
import { DOCUMENTOS, type TipoDocumento } from "@/lib/campanias";
import { pesos } from "@/lib/pesos";
import { useIrAlFormulario } from "@/components/admin/useIrAlFormulario";

/*
 * Dar de alta un bono desde el panel.
 *
 * Es el formulario mas largo del sitio y no hay forma de que sea corto:
 * un bono necesita premio, precio, numeracion, cierre, sorteo, cuenta
 * bancaria y a quien le escribe el que se traba. Lo que si se puede es
 * que se entienda sola, asi que va partido en bloques con un titulo en
 * castellano cada uno, en el orden en que la gente lo piensa: primero que
 * se sortea, al final los colores.
 *
 * **Se guarda incompleta y no se publica incompleta**, igual que la ficha
 * de un vendedor de la tienda. Nadie tiene el CBU a mano el dia que se le
 * ocurre el bono, y un formulario que no deja guardar hasta completarlo
 * es un formulario que se abandona. Lo que falta se lista en la tarjeta,
 * y el boton de publicar lo vuelve a chequear en el servidor.
 */

export type FilaEnPanel = {
  id: number;
  slug: string;
  ruta: string;
  titulo: string;
  nombreCorto: string;
  bajada: string;
  premio: string;
  premioDetalle: string;
  precioArs: number;
  documento: string;
  pideClub: boolean;
  totalNumeros: number;
  primerNumero: number;
  digitos: number;
  fechaCierre: string;
  horaCierre: string;
  sorteo: string;
  cuentaTitular: string;
  cuentaCbu: string;
  cuentaAlias: string;
  cuentaCuit: string;
  cuentaNumero: string;
  soporte: { quien: string; wa: string; texto: string }[];
  fotos: { src: string; alt: string; ancho: number; alto: number }[];
  logos: { nombre: string; logo: string; ancho: number; alto: number }[];
  paletaFondo: string;
  paletaTexto: string;
  paletaAcento: string;
  paletaAcentoTexto: string;
  publicada: boolean;
  /** "Rotary Club de Neuquén" o "el Distrito 4921", ya en castellano. */
  organiza: string;
  vendidos: number;
  numerosEnLaBase: number;
  /** Lo que hay que cargar antes de poder ponerla a la venta. */
  falta: string[];
  puedeEditar: boolean;
  puedePublicar: boolean;
};

/** El formulario, que es la fila con todo como texto. */
type Form = Omit<
  FilaEnPanel,
  | "id"
  | "slug"
  | "ruta"
  | "publicada"
  | "organiza"
  | "vendidos"
  | "numerosEnLaBase"
  | "falta"
  | "puedeEditar"
  | "puedePublicar"
  | "precioArs"
  | "totalNumeros"
  | "primerNumero"
  | "digitos"
> & {
  id: number | null;
  club: string;
  precioArs: string;
  totalNumeros: string;
  primerNumero: string;
  digitos: string;
};

/*
 * Los fondos que se ofrecen, en vez de un campo donde escribir CSS.
 *
 * Quien carga el bono es el tesorero de un club, no un diseñador: una
 * caja de texto que pide "linear-gradient(...)" se llena mal o se deja
 * vacia. Son los colores del brand center de Rotary, que son los que
 * corresponden igual.
 */
const FONDOS: { nombre: string; valor: string; texto: string }[] = [
  { nombre: "Azul Rotary", valor: "#17458F", texto: "#FFFFFF" },
  {
    nombre: "Azul a dorado",
    valor: "linear-gradient(135deg, #17458F 0%, #0067C8 55%, #F7A81B 100%)",
    texto: "#FFFFFF",
  },
  { nombre: "Cranberry (Rotaract)", valor: "#D41367", texto: "#FFFFFF" },
  { nombre: "Celeste (Interact)", valor: "#00A2E0", texto: "#FFFFFF" },
  { nombre: "Turquesa", valor: "#00A2A8", texto: "#FFFFFF" },
  { nombre: "Dorado", valor: "#F7A81B", texto: "#17458F" },
];

const VACIO: Form = {
  id: null,
  club: "",
  titulo: "",
  nombreCorto: "",
  bajada: "",
  premio: "",
  premioDetalle: "",
  precioArs: "",
  documento: "dni",
  pideClub: false,
  totalNumeros: "1000",
  primerNumero: "0",
  digitos: "3",
  fechaCierre: "",
  horaCierre: "",
  sorteo: "",
  cuentaTitular: "",
  cuentaCbu: "",
  cuentaAlias: "",
  cuentaCuit: "",
  cuentaNumero: "",
  soporte: [{ quien: "", wa: "", texto: "" }],
  fotos: [],
  logos: [],
  paletaFondo: "#17458F",
  paletaTexto: "#FFFFFF",
  paletaAcento: "#F7A81B",
  paletaAcentoTexto: "#17458F",
};

const desdeFila = (f: FilaEnPanel): Form => ({
  id: f.id,
  club: "",
  titulo: f.titulo,
  nombreCorto: f.nombreCorto,
  bajada: f.bajada,
  premio: f.premio,
  premioDetalle: f.premioDetalle,
  precioArs: String(f.precioArs),
  documento: f.documento,
  pideClub: f.pideClub,
  totalNumeros: String(f.totalNumeros),
  primerNumero: String(f.primerNumero),
  digitos: String(f.digitos),
  fechaCierre: f.fechaCierre,
  horaCierre: f.horaCierre,
  sorteo: f.sorteo,
  cuentaTitular: f.cuentaTitular,
  cuentaCbu: f.cuentaCbu,
  cuentaAlias: f.cuentaAlias,
  cuentaCuit: f.cuentaCuit,
  cuentaNumero: f.cuentaNumero,
  soporte: f.soporte.length > 0 ? f.soporte.map((s) => ({ ...s })) : [{ quien: "", wa: "", texto: "" }],
  fotos: f.fotos.map((x) => ({ ...x })),
  logos: f.logos.map((x) => ({ ...x })),
  paletaFondo: f.paletaFondo,
  paletaTexto: f.paletaTexto,
  paletaAcento: f.paletaAcento,
  paletaAcentoTexto: f.paletaAcentoTexto,
});

/**
 * Cuanto mide una imagen, preguntandole al navegador.
 *
 * `next/image` necesita el ancho y el alto para reservar el lugar antes de
 * que la foto baje; sin eso la pagina salta cuando entra cada imagen. La
 * subida devuelve la URL nada mas, asi que las medidas se leen aca, en la
 * maquina de quien carga, y viajan con el formulario. Si falla, van unas
 * medidas cuadradas: una foto con la proporcion equivocada se ve rara, una
 * foto sin medidas no se dibuja.
 */
function medir(url: string): Promise<{ ancho: number; alto: number }> {
  return new Promise((resolver) => {
    const img = new window.Image();
    img.onload = () =>
      resolver({ ancho: img.naturalWidth || 1200, alto: img.naturalHeight || 1200 });
    img.onerror = () => resolver({ ancho: 1200, alto: 1200 });
    img.src = url;
  });
}

export function PanelDeCampanias({
  campanias,
  fijas,
  clubes,
  puedeDistrito,
  puedeCrear,
}: {
  campanias: FilaEnPanel[];
  /** Las dos que viven en el repositorio, para nombrarlas y que nadie las busque acá. */
  fijas: { nombreCorto: string; ruta: string }[];
  /** Los clubes para los que esta persona puede crear un bono. */
  clubes: string[];
  /** Si además puede crear una del distrito, que no es un club. */
  puedeDistrito: boolean;
  puedeCrear: boolean;
}) {
  const router = useRouter();
  const [form, setForm] = useState<Form | null>(null);
  const alFormulario = useIrAlFormulario<HTMLDivElement>(form ? (form.id ?? "nuevo") : null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const cajaDelAviso = useIrAlAviso(aviso);

  const cambiar = <C extends keyof Form>(clave: C, valor: Form[C]) =>
    setForm((f) => (f ? { ...f, [clave]: valor } : f));

  async function guardar() {
    if (!form) return;
    setGuardando(true);
    setError(null);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/campanias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "guardar",
          campania: {
            ...(form.id ? { id: form.id } : {}),
            ...(form.id ? {} : { club: form.club || undefined }),
            titulo: form.titulo,
            nombreCorto: form.nombreCorto,
            bajada: form.bajada,
            premio: form.premio,
            premioDetalle: form.premioDetalle,
            precioArs: Number(form.precioArs),
            documento: form.documento,
            pideClub: form.pideClub,
            totalNumeros: Number(form.totalNumeros),
            primerNumero: Number(form.primerNumero),
            digitos: Number(form.digitos),
            fechaCierre: form.fechaCierre,
            horaCierre: form.horaCierre,
            sorteo: form.sorteo,
            cuentaTitular: form.cuentaTitular,
            cuentaCbu: form.cuentaCbu,
            cuentaAlias: form.cuentaAlias,
            cuentaCuit: form.cuentaCuit,
            cuentaNumero: form.cuentaNumero,
            // Los renglones vacios no se mandan: alguien aprieta "otro
            // WhatsApp", no lo llena y guarda.
            soporte: form.soporte.filter((s) => s.wa.trim().length > 0),
            fotos: form.fotos,
            logos: form.logos,
            paletaFondo: form.paletaFondo,
            paletaTexto: form.paletaTexto,
            paletaAcento: form.paletaAcento,
            paletaAcentoTexto: form.paletaAcentoTexto,
          },
        }),
      });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setError(datos?.error ?? "No se pudo guardar.");
        return;
      }
      if (datos?.numeros) {
        setAviso(
          `Quedó dada de alta con ${datos.numeros.toLocaleString("es-AR")} números. ` +
            (datos.hayQueVolverAEntrar
              ? "Para ver sus compras, salí y volvé a entrar: los permisos se leen al entrar."
              : "Ya podés ver sus compras en Ventas.")
        );
      } else {
        setAviso("Los cambios quedaron guardados.");
      }
      setForm(null);
      router.refresh();
    } catch {
      setError("No se pudo guardar. Fijate la conexión.");
    } finally {
      setGuardando(false);
    }
  }

  async function publicar(fila: FilaEnPanel, publicada: boolean) {
    setError(null);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/campanias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: publicada ? "publicar" : "despublicar", id: fila.id }),
      });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setError(datos?.error ?? "No se pudo cambiar.");
        return;
      }
      setAviso(
        publicada
          ? `${fila.nombreCorto} ya está a la venta.`
          : `${fila.nombreCorto} salió de la venta. Lo vendido sigue en pie.`
      );
      router.refresh();
    } catch {
      setError("No se pudo cambiar. Fijate la conexión.");
    }
  }

  async function agregarFoto(url: string) {
    const medidas = await medir(url);
    setForm((f) => (f ? { ...f, fotos: [...f.fotos, { src: url, alt: "", ...medidas }] } : f));
  }

  async function agregarLogo(url: string) {
    const medidas = await medir(url);
    setForm((f) => (f ? { ...f, logos: [...f.logos, { nombre: "", logo: url, ...medidas }] } : f));
  }

  return (
    <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold text-rotary-ink">Campañas de bonos</h1>
        <p className="text-rotary-ink/70">
          Acá se da de alta un bono nuevo: el premio, el precio, cuántos
          números tiene y en qué cuenta se transfiere. Los números se crean
          solos al darlo de alta.
        </p>
        <p className="text-sm text-rotary-ink/60">
          Un bono recién dado de alta <strong>no está a la venta</strong>: no lo
          ve nadie hasta que se aprieta “Poner a la venta”. Hasta ahí se puede
          cargar a medias y seguir otro día.
        </p>
      </header>

      {error && (
        <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg px-4 py-3 text-sm font-semibold">
          {error}
        </p>
      )}
      {aviso && (
        <p ref={cajaDelAviso} role="status" className="bg-rotary-teal/10 border border-rotary-teal/40 text-rotary-ink rounded-lg px-4 py-3 text-sm font-semibold">
          {aviso}
        </p>
      )}

      {/* ------------------------------------------------- el formulario */}
      {form ? (
        <div ref={alFormulario}>
          <Formulario
            form={form}
            cambiar={cambiar}
            clubes={clubes}
            puedeDistrito={puedeDistrito}
            guardando={guardando}
            onGuardar={guardar}
            onCancelar={() => setForm(null)}
            onFoto={agregarFoto}
            onLogo={agregarLogo}
          />
        </div>
      ) : (
        <>
          {puedeCrear && (
            <button
              type="button"
              onClick={() => setForm({ ...VACIO, club: clubes.length === 1 ? clubes[0] : "" })}
              className="self-start bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark transition-colors"
            >
              Dar de alta un bono
            </button>
          )}

          {campanias.length === 0 && (
            <p className="text-rotary-ink/60">
              Todavía no hay ningún bono cargado desde el panel.
            </p>
          )}

          <div className="flex flex-col gap-4">
            {campanias.map((c) => (
              <Tarjeta
                key={c.id}
                fila={c}
                onEditar={() => {
                  setError(null);
                  setAviso(null);
                  setForm(desdeFila(c));
                }}
                onPublicar={(v) => publicar(c, v)}
              />
            ))}
          </div>

          {fijas.length > 0 && (
            <section className="border-t border-rotary-ink/10 pt-5 flex flex-col gap-1">
              <h2 className="text-sm font-bold uppercase tracking-wide text-rotary-ink/50">
                Las que no se editan acá
              </h2>
              <p className="text-sm text-rotary-ink/60">
                {fijas.map((f) => f.nombreCorto).join(" y ")}{" "}
                {fijas.length > 1 ? "están escritas" : "está escrita"} en el
                repositorio, con una página hecha a medida cada una. Para
                cambiarles algo —una fecha, un precio— hay que tocar el código.
              </p>
            </section>
          )}
        </>
      )}
    </main>
  );
}

/* ------------------------------------------------------------ tarjeta */

function Tarjeta({
  fila,
  onEditar,
  onPublicar,
}: {
  fila: FilaEnPanel;
  onEditar: () => void;
  onPublicar: (publicada: boolean) => void;
}) {
  const restan = fila.numerosEnLaBase - fila.vendidos;
  return (
    <article className="border border-rotary-ink/15 rounded-xl p-4 flex flex-col gap-3 bg-white">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-extrabold text-rotary-ink">{fila.nombreCorto}</h2>
          <p className="text-sm text-rotary-ink/70">{fila.premio}</p>
          <p className="text-xs text-rotary-ink/50">
            Organiza {fila.organiza} · {pesos(fila.precioArs)} el número
          </p>
        </div>
        <span
          className={`shrink-0 text-xs font-bold px-3 py-1 rounded-full ${
            fila.publicada
              ? "bg-rotary-teal/15 text-rotary-teal-dark"
              : "bg-rotary-gold/20 text-rotary-ink"
          }`}
        >
          {fila.publicada ? "A la venta" : "Borrador"}
        </span>
      </div>

      <p className="text-sm text-rotary-ink/70">
        {fila.vendidos.toLocaleString("es-AR")} vendidos ·{" "}
        {restan.toLocaleString("es-AR")} disponibles de{" "}
        {fila.numerosEnLaBase.toLocaleString("es-AR")}
      </p>

      {/* Los numeros se siembran al dar de alta. Si la cuenta no cierra, lo
          dice en vez de dejar una grilla a la que le faltan numeros. */}
      {fila.numerosEnLaBase !== fila.totalNumeros && (
        <p className="text-sm font-semibold text-red-700">
          Dice {fila.totalNumeros.toLocaleString("es-AR")} números y en la base
          hay {fila.numerosEnLaBase.toLocaleString("es-AR")}. Avisale a quien
          administra el sitio antes de ponerla a la venta.
        </p>
      )}

      {fila.falta.length > 0 && (
        <p className="text-sm text-rotary-ink/70 bg-rotary-gold/10 border border-rotary-gold/30 rounded-lg px-3 py-2">
          Para ponerla a la venta falta cargar: {fila.falta.join(", ")}.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {fila.puedeEditar && (
          <button
            type="button"
            onClick={onEditar}
            className="border-2 border-rotary-azure text-rotary-azure-dark font-bold px-4 py-2 rounded-full text-sm hover:bg-rotary-azure/10"
          >
            Editar
          </button>
        )}
        {fila.puedePublicar && fila.falta.length === 0 && !fila.publicada && (
          <button
            type="button"
            onClick={() => onPublicar(true)}
            className="bg-rotary-teal text-white font-bold px-4 py-2 rounded-full text-sm hover:bg-rotary-teal-dark"
          >
            Poner a la venta
          </button>
        )}
        {fila.puedePublicar && fila.publicada && (
          <button
            type="button"
            onClick={() => onPublicar(false)}
            className="border-2 border-red-300 text-red-700 font-bold px-4 py-2 rounded-full text-sm hover:bg-red-50"
          >
            Sacar de la venta
          </button>
        )}
        <a
          href={fila.ruta}
          target="_blank"
          rel="noreferrer"
          className="text-sm font-semibold text-rotary-azure-dark hover:underline"
        >
          Ver la página
        </a>
      </div>
    </article>
  );
}

/* --------------------------------------------------------- formulario */

function Campo({
  etiqueta,
  ayuda,
  children,
}: {
  etiqueta: string;
  ayuda?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-bold text-rotary-ink">{etiqueta}</span>
      {children}
      {ayuda && <span className="text-xs text-rotary-ink/55">{ayuda}</span>}
    </label>
  );
}

const CAJA =
  "w-full min-w-0 border border-rotary-ink/25 rounded-lg px-3 py-2 text-base text-rotary-ink focus:outline-none focus:ring-2 focus:ring-rotary-azure/40";

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0 border border-rotary-ink/15 rounded-xl p-4 flex flex-col gap-3">
      <legend className="px-2 text-sm font-bold uppercase tracking-wide text-rotary-ink/60">
        {titulo}
      </legend>
      {children}
    </fieldset>
  );
}

function Formulario({
  form,
  cambiar,
  clubes,
  puedeDistrito,
  guardando,
  onGuardar,
  onCancelar,
  onFoto,
  onLogo,
}: {
  form: Form;
  cambiar: <C extends keyof Form>(clave: C, valor: Form[C]) => void;
  clubes: string[];
  puedeDistrito: boolean;
  guardando: boolean;
  onGuardar: () => void;
  onCancelar: () => void;
  onFoto: (url: string) => void;
  onLogo: (url: string) => void;
}) {
  const esNueva = form.id === null;
  const total = Number(form.totalNumeros) || 0;
  const primero = Number(form.primerNumero) || 0;
  const digitos = Number(form.digitos) || 1;
  const ultimo = primero + total - 1;
  const escribir = (n: number) => String(n).padStart(digitos, "0");
  // Lo mismo que chequea el servidor, dicho antes de apretar guardar.
  const digitosCortos = total > 0 && String(ultimo).length > digitos;

  return (
    <div className="flex flex-col gap-5">
      <h2 className="text-xl font-extrabold text-rotary-ink">
        {esNueva ? "Un bono nuevo" : `Editar ${form.nombreCorto}`}
      </h2>

      <Bloque titulo="Qué se sortea">
        <Campo etiqueta="El premio" ayuda="Lo que se lee grande en la tarjeta de WhatsApp.">
          <input
            className={CAJA}
            value={form.premio}
            onChange={(e) => cambiar("premio", e.target.value)}
            placeholder="Camiseta del Club Cipolletti firmada por los jugadores"
          />
        </Campo>
        <Campo etiqueta="La letra chica del premio" ayuda="Talle, color, condiciones. Opcional.">
          <input
            className={CAJA}
            value={form.premioDetalle}
            onChange={(e) => cambiar("premioDetalle", e.target.value)}
            placeholder="Talle S"
          />
        </Campo>

        <div className="flex flex-col gap-3">
          <span className="text-sm font-bold text-rotary-ink">Fotos del premio</span>
          {form.fotos.length === 0 && (
            <p className="text-xs text-rotary-ink/55">
              Un bono se vende mostrando lo que se sortea. Se puede guardar sin
              fotos y agregarlas después.
            </p>
          )}
          {form.fotos.map((f, i) => (
            <div key={f.src} className="flex flex-col gap-2 border-l-2 border-rotary-ink/10 pl-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={f.src}
                alt="Vista previa"
                className="w-full h-40 object-cover rounded-lg border border-rotary-ink/15"
              />
              <Campo
                etiqueta="Qué se ve en la foto"
                ayuda="Lo lee en voz alta el teléfono de quien no ve la foto."
              >
                <input
                  className={CAJA}
                  value={f.alt}
                  onChange={(e) =>
                    cambiar(
                      "fotos",
                      form.fotos.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x))
                    )
                  }
                />
              </Campo>
              <button
                type="button"
                onClick={() => cambiar("fotos", form.fotos.filter((_, j) => j !== i))}
                className="self-start text-xs font-bold text-red-700 hover:underline"
              >
                Sacar esta foto
              </button>
            </div>
          ))}
          {form.fotos.length < 8 && (
            <SubirFoto
              url={null}
              etiqueta={form.fotos.length === 0 ? "Subir una foto" : "Subir otra foto"}
              endpoint="/api/admin/campanias/foto"
              onCambio={(url) => url && onFoto(url)}
            />
          )}
        </div>
      </Bloque>

      <Bloque titulo="Cómo se llama">
        <Campo etiqueta="Nombre corto" ayuda="Dos o tres palabras. Es lo que se ve en el panel y en el menú del sitio.">
          <input
            className={CAJA}
            value={form.nombreCorto}
            onChange={(e) => cambiar("nombreCorto", e.target.value)}
            placeholder="Bono del Rotaract"
            maxLength={40}
          />
        </Campo>
        <Campo etiqueta="El título de la página" ayuda="La frase grande, arriba de todo.">
          <input
            className={CAJA}
            value={form.titulo}
            onChange={(e) => cambiar("titulo", e.target.value)}
            placeholder="Un bono, muchas causas, un mismo compromiso."
          />
        </Campo>
        <Campo etiqueta="La línea de abajo del título">
          <input
            className={CAJA}
            value={form.bajada}
            onChange={(e) => cambiar("bajada", e.target.value)}
            placeholder="Lo que juntemos va al comedor del barrio."
          />
        </Campo>
      </Bloque>

      {esNueva && (clubes.length > 1 || puedeDistrito) && (
        <Bloque titulo="Quién la organiza">
          <Campo
            etiqueta="A quién se le acredita"
            ayuda="No se puede cambiar después: los números y las órdenes quedan colgados de la campaña."
          >
            <select
              className={CAJA}
              value={form.club}
              onChange={(e) => cambiar("club", e.target.value)}
            >
              {puedeDistrito && <option value="">El Distrito 4921</option>}
              {clubes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Campo>
        </Bloque>
      )}

      <Bloque titulo="Los números">
        <Campo etiqueta="Precio de un número" ayuda="En pesos, sin puntos ni centavos.">
          <input
            className={CAJA}
            type="number"
            inputMode="numeric"
            min={1}
            value={form.precioArs}
            onChange={(e) => cambiar("precioArs", e.target.value)}
            placeholder="2500"
          />
        </Campo>

        {esNueva ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Campo etiqueta="Cuántos números">
                <input
                  className={CAJA}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={form.totalNumeros}
                  onChange={(e) => cambiar("totalNumeros", e.target.value)}
                />
              </Campo>
              <Campo etiqueta="Empieza en">
                <input
                  className={CAJA}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={form.primerNumero}
                  onChange={(e) => cambiar("primerNumero", e.target.value)}
                />
              </Campo>
              <Campo etiqueta="Cifras">
                <input
                  className={CAJA}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={7}
                  value={form.digitos}
                  onChange={(e) => cambiar("digitos", e.target.value)}
                />
              </Campo>
            </div>
            <p className="text-sm text-rotary-ink/70">
              Van del <strong>{escribir(primero)}</strong> al{" "}
              <strong>{escribir(ultimo)}</strong>.
            </p>
            {digitosCortos && (
              <p role="alert" className="text-sm font-semibold text-red-700">
                Con {total} números desde el {primero}, el último es el {ultimo}:
                hacen falta {String(ultimo).length} cifras y pusiste {digitos}.
              </p>
            )}
            <p className="text-xs text-rotary-ink/55">
              Si el sorteo es por las últimas 3 cifras de la lotería, van 1.000
              números del 000 al 999. Esto <strong>no se puede cambiar
              después</strong>: los números se crean ahora y alguno puede
              quedar vendido.
            </p>
          </>
        ) : (
          <p className="text-sm text-rotary-ink/70">
            {total.toLocaleString("es-AR")} números, del {escribir(primero)} al{" "}
            {escribir(ultimo)}. La numeración no se edita: las filas ya están
            creadas y alguna puede estar vendida.
          </p>
        )}

        <Campo etiqueta="Qué documento se le pide al comprador" ayuda="Sirve para cruzar la transferencia con la compra.">
          <select
            className={CAJA}
            value={form.documento}
            onChange={(e) => cambiar("documento", e.target.value)}
          >
            {(Object.keys(DOCUMENTOS) as TipoDocumento[]).map((d) => (
              <option key={d} value={d}>
                {DOCUMENTOS[d].etiqueta}
              </option>
            ))}
          </select>
        </Campo>

        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={form.pideClub}
            onChange={(e) => cambiar("pideClub", e.target.checked)}
          />
          <span className="text-sm text-rotary-ink">
            Preguntarle al comprador qué club lo invitó
            <span className="block text-xs text-rotary-ink/55">
              Solo tiene sentido si la venden varios clubes y hay que repartir
              el mérito. En una venta directa es una pregunta más antes de
              pagar.
            </span>
          </span>
        </label>
      </Bloque>

      <Bloque titulo="Cuándo cierra y cómo se sortea">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Campo etiqueta="Cierra la venta el">
            <input
              className={CAJA}
              type="date"
              value={form.fechaCierre}
              onChange={(e) => cambiar("fechaCierre", e.target.value)}
            />
          </Campo>
          <Campo etiqueta="A las" ayuda="Vacío: a las 23:59 de ese día.">
            <input
              className={CAJA}
              type="time"
              value={form.horaCierre}
              onChange={(e) => cambiar("horaCierre", e.target.value)}
            />
          </Campo>
        </div>
        <p className="text-xs text-rotary-ink/55">
          Conviene cerrar unas horas antes del sorteo: entre medio hay que
          terminar de confirmar las transferencias que entraron.
        </p>
        <Campo etiqueta="Cómo se sortea" ayuda="Tal cual se anuncia, para que nadie pregunte.">
          <input
            className={CAJA}
            value={form.sorteo}
            onChange={(e) => cambiar("sorteo", e.target.value)}
            placeholder="Por las 3 últimas cifras de la Lotería de la Ciudad · nocturna del sábado 19/12"
          />
        </Campo>
      </Bloque>

      <Bloque titulo="Dónde se transfiere">
        <p className="text-xs text-rotary-ink/55">
          Es la cuenta que el comprador copia de la pantalla, así que no es un
          secreto: va a estar a la vista. Mercado Pago se conecta aparte, en
          “Cómo cobra el bono”.
        </p>
        <Campo etiqueta="Titular de la cuenta">
          <input
            className={CAJA}
            value={form.cuentaTitular}
            onChange={(e) => cambiar("cuentaTitular", e.target.value)}
            placeholder="ROTARY CLUB DE NEUQUEN AC"
          />
        </Campo>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Campo etiqueta="CBU">
            <input
              className={CAJA}
              inputMode="numeric"
              value={form.cuentaCbu}
              onChange={(e) => cambiar("cuentaCbu", e.target.value)}
            />
          </Campo>
          <Campo etiqueta="Alias">
            <input
              className={CAJA}
              value={form.cuentaAlias}
              onChange={(e) => cambiar("cuentaAlias", e.target.value)}
              placeholder="rotarydeneuquen"
            />
          </Campo>
          <Campo etiqueta="CUIT del titular" ayuda="Opcional.">
            <input
              className={CAJA}
              value={form.cuentaCuit}
              onChange={(e) => cambiar("cuentaCuit", e.target.value)}
            />
          </Campo>
          <Campo etiqueta="Número de cuenta" ayuda="Opcional, como lo imprime el banco.">
            <input
              className={CAJA}
              value={form.cuentaNumero}
              onChange={(e) => cambiar("cuentaNumero", e.target.value)}
            />
          </Campo>
        </div>
      </Bloque>

      <Bloque titulo="A quién le escribe el que se traba">
        <p className="text-xs text-rotary-ink/55">
          Un número equivocado acá es peor que ninguno: el comprador escribe y
          nadie contesta.
        </p>
        {form.soporte.map((s, i) => (
          <div key={i} className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-l-2 border-rotary-ink/10 pl-3">
            <Campo etiqueta="Quién contesta">
              <input
                className={CAJA}
                value={s.quien}
                onChange={(e) =>
                  cambiar(
                    "soporte",
                    form.soporte.map((x, j) => (j === i ? { ...x, quien: e.target.value } : x))
                  )
                }
                placeholder="Rotary Club de Neuquén"
              />
            </Campo>
            <Campo etiqueta="WhatsApp" ayuda="Solo números: 5492994567773">
              <input
                className={CAJA}
                inputMode="numeric"
                value={s.wa}
                onChange={(e) =>
                  cambiar(
                    "soporte",
                    form.soporte.map((x, j) =>
                      j === i ? { ...x, wa: e.target.value.replace(/\D+/g, "") } : x
                    )
                  )
                }
              />
            </Campo>
            <Campo etiqueta="Cómo se lee en pantalla">
              <input
                className={CAJA}
                value={s.texto}
                onChange={(e) =>
                  cambiar(
                    "soporte",
                    form.soporte.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x))
                  )
                }
                placeholder="+54 9 299 456-7773"
              />
            </Campo>
            {form.soporte.length > 1 && (
              <button
                type="button"
                onClick={() => cambiar("soporte", form.soporte.filter((_, j) => j !== i))}
                className="self-start text-xs font-bold text-red-700 hover:underline"
              >
                Sacar este teléfono
              </button>
            )}
          </div>
        ))}
        {form.soporte.length < 6 && (
          <button
            type="button"
            onClick={() => cambiar("soporte", [...form.soporte, { quien: "", wa: "", texto: "" }])}
            className="self-start border-2 border-rotary-azure text-rotary-azure-dark font-bold px-4 py-2 rounded-full text-sm hover:bg-rotary-azure/10"
          >
            Otro teléfono
          </button>
        )}
      </Bloque>

      <Bloque titulo="Los logos de arriba">
        <p className="text-xs text-rotary-ink/55">
          El del club, y el de la institución con la que se hace el bono si hay
          dos. Sin ninguno va el del distrito.
        </p>
        {form.logos.map((l, i) => (
          <div key={l.logo} className="flex flex-col gap-2 border-l-2 border-rotary-ink/10 pl-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={l.logo}
              alt="Vista previa del logo"
              className="h-16 w-auto object-contain self-start"
            />
            <Campo etiqueta="De quién es el logo">
              <input
                className={CAJA}
                value={l.nombre}
                onChange={(e) =>
                  cambiar(
                    "logos",
                    form.logos.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x))
                  )
                }
                placeholder="Rotary Club de Neuquén"
              />
            </Campo>
            <button
              type="button"
              onClick={() => cambiar("logos", form.logos.filter((_, j) => j !== i))}
              className="self-start text-xs font-bold text-red-700 hover:underline"
            >
              Sacar este logo
            </button>
          </div>
        ))}
        {form.logos.length < 4 && (
          <SubirFoto
            url={null}
            etiqueta="Subir un logo"
            endpoint="/api/admin/campanias/foto"
            onCambio={(url) => url && onLogo(url)}
          />
        )}
      </Bloque>

      <Bloque titulo="Los colores">
        <div
          className="rounded-xl p-5 flex flex-col gap-3"
          style={{ background: form.paletaFondo, color: form.paletaTexto }}
        >
          <p className="text-xs uppercase tracking-wide opacity-80">Así se va a ver</p>
          <p className="text-xl font-extrabold leading-tight">
            {form.premio || "El premio del bono"}
          </p>
          <span
            className="self-start font-bold px-5 py-2 rounded-full text-sm"
            style={{ background: form.paletaAcento, color: form.paletaAcentoTexto }}
          >
            {form.precioArs ? `${pesos(Number(form.precioArs))} el número` : "Comprar"}
          </span>
        </div>

        <span className="text-sm font-bold text-rotary-ink">Fondo</span>
        <div className="flex flex-wrap gap-2">
          {FONDOS.map((f) => (
            <button
              key={f.nombre}
              type="button"
              onClick={() => {
                cambiar("paletaFondo", f.valor);
                cambiar("paletaTexto", f.texto);
              }}
              className={`text-xs font-bold px-3 py-2 rounded-full border-2 ${
                form.paletaFondo === f.valor
                  ? "border-rotary-ink"
                  : "border-rotary-ink/20 hover:border-rotary-ink/50"
              }`}
              style={{ background: f.valor, color: f.texto }}
            >
              {f.nombre}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Campo etiqueta="Texto sobre el fondo">
            <input
              type="color"
              className="h-10 w-full rounded-lg border border-rotary-ink/25"
              value={soloHex(form.paletaTexto)}
              onChange={(e) => cambiar("paletaTexto", e.target.value)}
            />
          </Campo>
          <Campo etiqueta="El acento" ayuda="El color del botón y del precio.">
            <input
              type="color"
              className="h-10 w-full rounded-lg border border-rotary-ink/25"
              value={soloHex(form.paletaAcento)}
              onChange={(e) => cambiar("paletaAcento", e.target.value)}
            />
          </Campo>
          <Campo etiqueta="Texto sobre el acento">
            <input
              type="color"
              className="h-10 w-full rounded-lg border border-rotary-ink/25"
              value={soloHex(form.paletaAcentoTexto)}
              onChange={(e) => cambiar("paletaAcentoTexto", e.target.value)}
            />
          </Campo>
        </div>
      </Bloque>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={guardando || digitosCortos}
          onClick={onGuardar}
          className="bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark disabled:opacity-50"
        >
          {guardando ? "Guardando..." : esNueva ? "Dar de alta el bono" : "Guardar los cambios"}
        </button>
        <button
          type="button"
          onClick={onCancelar}
          className="font-bold text-rotary-ink/70 hover:text-rotary-ink"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

/*
 * El `<input type="color">` solo entiende hexadecimal.
 *
 * Los tres colores que elige con el selector son siempre hex, pero una
 * campaña vieja puede tener guardado un nombre de color o un degradado:
 * pasarselo al input lo deja en negro y, peor, al abrirlo y cerrarlo lo
 * pisa con negro de verdad. Con un hex de respaldo se ve algo parecido y
 * no se pierde nada hasta que la persona elija otro.
 */
const soloHex = (valor: string) => (/^#[0-9a-fA-F]{6}$/.test(valor) ? valor : "#17458F");

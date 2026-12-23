"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SubirFoto } from "@/components/admin/SubirFoto";
import { useIrAlFormulario } from "@/components/admin/useIrAlFormulario";
import { AvisoAca, AvisoArriba, type Aviso } from "@/components/admin/AvisoAca";

export type VarianteEnPanel = {
  id: number;
  nombre: string;
  codigo: string;
  stock: number;
  reservado: number;
  precioArs: number | null;
  pesoGramos: number | null;
};

export type ProductoEnPanel = {
  id: number;
  slug: string;
  titular: string;
  vendedor: string;
  nombre: string;
  descripcion: string;
  precioArs: number;
  estado: "BORRADOR" | "PUBLICADO" | "PAUSADO";
  aceptaDescuentos: boolean;
  esFisico: boolean;
  pesoGramos: number | null;
  largoCm: number | null;
  anchoCm: number | null;
  altoCm: number | null;
  localidadOrigen: string;
  provinciaOrigen: string;
  codigoPostalOrigen: string;
  aceptaEnvio: boolean;
  aceptaRetiroEnEventos: boolean;
  aceptaRetiroAcordado: boolean;
  detalleRetiro: string;
  envioFijoArs: number | null;
  envioGratisDesdeArs: number | null;
  fotos: { url: string; alt: string }[];
  variantes: VarianteEnPanel[];
  eventos: number[];
  /** Verdadero cuando no hay nada que elegir: una sola variante "Único". */
  simple: boolean;
  stock: number;
  /** Lo que falta para poder publicarlo, en palabras. */
  falta: string[];
  puedePublicar: boolean;
  vendidos: number;
};

export type VendedorElegible = {
  titular: string;
  nombre: string;
};

export type EventoDeRetiro = {
  id: number;
  titulo: string;
  /** "sábado 14 de mayo, en Neuquén", armado en el servidor. */
  cuando: string;
};

type FotoEnForm = { url: string; alt: string };
type VarianteEnForm = {
  id?: number;
  nombre: string;
  codigo: string;
  stock: string;
  precioArs: string;
  pesoGramos: string;
  reservado: number;
};

type Formulario = {
  id?: number;
  titular: string;
  nombre: string;
  descripcion: string;
  precioArs: string;
  aceptaDescuentos: boolean;
  esFisico: boolean;
  pesoGramos: string;
  largoCm: string;
  anchoCm: string;
  altoCm: string;
  localidadOrigen: string;
  provinciaOrigen: string;
  codigoPostalOrigen: string;
  aceptaEnvio: boolean;
  aceptaRetiroEnEventos: boolean;
  aceptaRetiroAcordado: boolean;
  detalleRetiro: string;
  envioFijoArs: string;
  envioGratisDesdeArs: string;
  fotos: FotoEnForm[];
  /** Si el producto tiene talles o colores. Apagado: un solo stock. */
  conVariantes: boolean;
  variantes: VarianteEnForm[];
  eventos: number[];
};

const UNICA: VarianteEnForm = {
  nombre: "Único",
  codigo: "",
  stock: "0",
  precioArs: "",
  pesoGramos: "",
  reservado: 0,
};

const VACIO: Formulario = {
  titular: "",
  nombre: "",
  descripcion: "",
  precioArs: "",
  aceptaDescuentos: true,
  esFisico: true,
  pesoGramos: "",
  largoCm: "",
  anchoCm: "",
  altoCm: "",
  localidadOrigen: "",
  provinciaOrigen: "",
  codigoPostalOrigen: "",
  aceptaEnvio: true,
  aceptaRetiroEnEventos: false,
  aceptaRetiroAcordado: false,
  detalleRetiro: "",
  envioFijoArs: "",
  envioGratisDesdeArs: "",
  fotos: [],
  conVariantes: false,
  variantes: [{ ...UNICA }],
  eventos: [],
};

const numero = (n: number | null) => (n === null ? "" : String(n));

const deProducto = (p: ProductoEnPanel): Formulario => ({
  id: p.id,
  titular: p.titular,
  nombre: p.nombre,
  descripcion: p.descripcion,
  precioArs: String(p.precioArs),
  aceptaDescuentos: p.aceptaDescuentos,
  esFisico: p.esFisico,
  pesoGramos: numero(p.pesoGramos),
  largoCm: numero(p.largoCm),
  anchoCm: numero(p.anchoCm),
  altoCm: numero(p.altoCm),
  localidadOrigen: p.localidadOrigen,
  provinciaOrigen: p.provinciaOrigen,
  codigoPostalOrigen: p.codigoPostalOrigen,
  aceptaEnvio: p.aceptaEnvio,
  aceptaRetiroEnEventos: p.aceptaRetiroEnEventos,
  aceptaRetiroAcordado: p.aceptaRetiroAcordado,
  detalleRetiro: p.detalleRetiro,
  envioFijoArs: numero(p.envioFijoArs),
  envioGratisDesdeArs: numero(p.envioGratisDesdeArs),
  fotos: p.fotos.map((f) => ({ ...f })),
  conVariantes: !p.simple,
  variantes: p.variantes.map((v) => ({
    id: v.id,
    nombre: v.nombre,
    codigo: v.codigo,
    stock: String(v.stock),
    precioArs: numero(v.precioArs),
    pesoGramos: numero(v.pesoGramos),
    reservado: v.reservado,
  })),
  eventos: [...p.eventos],
});

const pesos = (n: number) =>
  n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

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
  PUBLICADO: { texto: "En la tienda", clase: "bg-rotary-azure/15 text-rotary-azure-dark" },
  PAUSADO: { texto: "Pausado", clase: "bg-rotary-gold/25 text-rotary-ink" },
};

export function PanelDeProductos({
  productos,
  vendedores,
  eventos,
}: {
  productos: ProductoEnPanel[];
  /** Los clubes para los que esta persona puede cargar productos. */
  vendedores: VendedorElegible[];
  /** Los eventos del calendario donde se puede retirar. */
  eventos: EventoDeRetiro[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<Formulario | null>(null);
  const alFormulario = useIrAlFormulario<HTMLFormElement>(form ? (form.id ?? "nuevo") : null);
  const [trabajando, setTrabajando] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const cambiar = <C extends keyof Formulario>(clave: C, valor: Formulario[C]) =>
    setForm((f) => (f ? { ...f, [clave]: valor } : f));

  const cambiarVariante = (i: number, clave: keyof VarianteEnForm, valor: string) =>
    setForm((f) =>
      f
        ? {
            ...f,
            variantes: f.variantes.map((v, j) => (j === i ? { ...v, [clave]: valor } : v)),
          }
        : f
    );

  /*
   * Prender las variantes no agrega una fila vacia al lado de "Único": le
   * cambia el nombre a la que ya hay. Esa fila es la que tiene el stock
   * cargado, y si se la dejara como una variante mas, el club terminaria
   * con un talle fantasma llamado "Único" arriba de los talles de verdad.
   */
  const conVariantes = (prendido: boolean) =>
    setForm((f) => {
      if (!f) return f;
      if (prendido) {
        const primera = f.variantes[0] ?? { ...UNICA };
        return {
          ...f,
          conVariantes: true,
          variantes: [
            { ...primera, nombre: primera.nombre === UNICA.nombre ? "" : primera.nombre },
          ],
        };
      }
      return {
        ...f,
        conVariantes: false,
        variantes: [{ ...(f.variantes[0] ?? UNICA), nombre: UNICA.nombre }],
      };
    });

  const sumarVariante = () =>
    setForm((f) => (f ? { ...f, variantes: [...f.variantes, { ...UNICA, nombre: "" }] } : f));

  const sacarVariante = (i: number) =>
    setForm((f) => (f ? { ...f, variantes: f.variantes.filter((_, j) => j !== i) } : f));

  const cambiarFoto = (i: number, clave: keyof FotoEnForm, valor: string) =>
    setForm((f) =>
      f ? { ...f, fotos: f.fotos.map((x, j) => (j === i ? { ...x, [clave]: valor } : x)) } : f
    );

  const sacarFoto = (i: number) =>
    setForm((f) => (f ? { ...f, fotos: f.fotos.filter((_, j) => j !== i) } : f));

  const tildarEvento = (id: number, tildado: boolean) =>
    setForm((f) =>
      f
        ? {
            ...f,
            eventos: tildado ? [...f.eventos, id] : f.eventos.filter((x) => x !== id),
          }
        : f
    );

  async function pedir(cuerpo: Record<string, unknown>) {
    setTrabajando(true);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/tienda/productos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        /*
         * La ruta dice de que parte del formulario es el error y el
         * cartel se dibuja ahi, no arriba de todo: con un formulario de
         * dos pantallas de alto, un renglon arriba es un renglon que
         * nadie ve.
         */
        setAviso({
          texto: datos?.error ?? "No se pudo.",
          bien: false,
          parte: typeof datos?.parte === "string" ? datos.parte : undefined,
        });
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
    const producto = {
      id: form.id,
      titular: form.titular,
      nombre: form.nombre,
      descripcion: form.descripcion,
      precioArs: aNumero(form.precioArs),
      aceptaDescuentos: form.aceptaDescuentos,
      esFisico: form.esFisico,
      pesoGramos: aNumero(form.pesoGramos),
      largoCm: aNumero(form.largoCm),
      anchoCm: aNumero(form.anchoCm),
      altoCm: aNumero(form.altoCm),
      localidadOrigen: form.localidadOrigen,
      provinciaOrigen: form.provinciaOrigen,
      codigoPostalOrigen: form.codigoPostalOrigen,
      // Lo que no es fisico no se envia ni se retira: no hay nada que mover.
      aceptaEnvio: form.esFisico && form.aceptaEnvio,
      aceptaRetiroEnEventos: form.esFisico && form.aceptaRetiroEnEventos,
      aceptaRetiroAcordado: form.esFisico && form.aceptaRetiroAcordado,
      detalleRetiro: form.detalleRetiro,
      envioFijoArs: aNumero(form.envioFijoArs),
      envioGratisDesdeArs: aNumero(form.envioGratisDesdeArs),
      fotos: form.fotos,
      variantes: form.variantes.map((v) => ({
        id: v.id,
        nombre: v.nombre,
        codigo: v.codigo,
        stock: aNumero(v.stock),
        precioArs: aNumero(v.precioArs),
        pesoGramos: aNumero(v.pesoGramos),
      })),
      eventos: form.esFisico && form.aceptaRetiroEnEventos ? form.eventos : [],
    };
    const datos = await pedir({ op: "guardar", producto });
    if (datos?.ok) {
      setForm(null);
      setAviso({
        texto: datos.pausado
          ? "Guardado, pero salió de la tienda: así como quedó no se puede entregar."
          : form.id
            ? "Producto guardado."
            : "Producto cargado. Todavía no se ve en la tienda: hay que publicarlo.",
        bien: !datos.pausado,
      });
      router.refresh();
    }
  }

  async function publicar(p: ProductoEnPanel) {
    const publicando = p.estado !== "PUBLICADO";
    const datos = await pedir({ op: publicando ? "publicar" : "pausar", id: p.id });
    if (datos?.ok) {
      setAviso({
        texto: publicando
          ? "Publicado: ya se puede comprar."
          : "Pausado. Sale de la tienda y los datos quedan.",
        bien: true,
      });
      router.refresh();
    }
  }

  async function borrar(p: ProductoEnPanel) {
    if (!confirm(`¿Borrar "${p.nombre}"?\n\nNo se puede deshacer.`)) return;
    const datos = await pedir({ op: "borrar", id: p.id });
    if (datos?.ok) {
      setAviso({ texto: "Producto borrado.", bien: true });
      router.refresh();
    }
  }

  const puedeCargar = vendedores.length > 0;

  return (
    <main className="max-w-3xl w-full mx-auto px-4 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold text-rotary-azure-dark">
          Lo que vende tu club
        </h1>
        <p className="text-sm text-rotary-ink/75 text-pretty">
          Un producto cargado no se ve en la tienda hasta que se publica. El
          precio y el stock se pueden corregir cuando quieras; lo que ya se
          vendió queda con el precio que tenía ese día.
        </p>
      </header>

      {/*
        * Arriba van los que no son de ningun campo: "guardado", "borrado",
        * el servidor que no contesta. Los del formulario se dibujan
        * adentro, al lado de lo que hay que corregir.
        */}
      <AvisoArriba aviso={aviso} />

      {!puedeCargar && (
        <p className="rounded-xl bg-rotary-gold/15 px-4 py-3 text-sm text-rotary-ink">
          Tu club todavía no está cargado como vendedor. Eso lo hace el
          distrito, en “Quiénes venden”.
        </p>
      )}

      {puedeCargar && !form && (
        <button
          type="button"
          onClick={() =>
            setForm({
              ...VACIO,
              variantes: [{ ...UNICA }],
              // Con un solo club no tiene sentido preguntarlo.
              titular: vendedores.length === 1 ? vendedores[0].titular : "",
            })
          }
          className="self-start rounded-full bg-rotary-azure px-5 py-2 text-sm font-bold text-white"
        >
          Cargar un producto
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
            {form.id ? `Corregir ${form.nombre}` : "Un producto nuevo"}
          </h2>

          <AvisoAca aviso={aviso} parte="club" />

          {!form.id && vendedores.length > 1 && (
            <label className={etiqueta}>
              Qué club lo vende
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
            Qué es
            <input
              required
              className={campo}
              value={form.nombre}
              onChange={(e) => cambiar("nombre", e.target.value)}
              placeholder="Taza del Distrito 4921"
            />
          </label>
          <AvisoAca aviso={aviso} parte="nombre" />

          <label className={etiqueta}>
            Descripción{" "}
            <span className="font-normal text-rotary-ink/75">(opcional)</span>
            <textarea
              rows={4}
              className={campo}
              value={form.descripcion}
              onChange={(e) => cambiar("descripcion", e.target.value)}
              placeholder="De cerámica, 350 ml. Lo que se junta va al fondo de becas."
            />
          </label>
          <AvisoAca aviso={aviso} parte="descripcion" />

          <label className={etiqueta}>
            Precio
            <input
              required
              className={campo}
              value={form.precioArs}
              onChange={(e) => cambiar("precioArs", e.target.value)}
              placeholder="12000"
              inputMode="numeric"
            />
            <span className="text-xs font-normal text-rotary-ink/75">
              En pesos, sin centavos. El envío se suma aparte.
            </span>
          </label>
          <AvisoAca aviso={aviso} parte="precio" />

          {/* ----------------------------------------------------- fotos */}
          <fieldset className={caja}>
            <legend className="px-2 text-sm font-bold text-rotary-ink">Fotos</legend>
            <AvisoAca aviso={aviso} parte="fotos" />
            {form.fotos.length === 0 && (
              <p className="text-xs text-rotary-ink/75">
                Todavía no hay ninguna. Se puede publicar sin foto, pero no se
                vende igual.
              </p>
            )}
            {form.fotos.map((f, i) => (
              <div key={f.url} className="flex flex-col gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={f.url}
                  alt={f.alt || "Foto del producto"}
                  className="h-40 w-full rounded-lg border border-rotary-ink/15 object-cover"
                />
                <label className={etiqueta}>
                  Qué se ve en la foto
                  <input
                    className={campo}
                    value={f.alt}
                    onChange={(e) => cambiarFoto(i, "alt", e.target.value)}
                    placeholder="La taza blanca con el logo de Rotary"
                  />
                  <span className="text-xs font-normal text-rotary-ink/75">
                    Lo lee en voz alta el teléfono de quien no ve la foto.
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => sacarFoto(i)}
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
                  setForm((f) => (f ? { ...f, fotos: [...f.fotos, { url, alt: "" }] } : f))
                }
              />
            )}
          </fieldset>

          {/* --------------------------------------------- stock y variantes */}
          <fieldset className={caja}>
            <legend className="px-2 text-sm font-bold text-rotary-ink">
              Cuántos hay
            </legend>
            <AvisoAca aviso={aviso} parte="variantes" />

            {!form.conVariantes ? (
              <>
                <label className={etiqueta}>
                  Stock
                  <input
                    required
                    className={campo}
                    value={form.variantes[0]?.stock ?? "0"}
                    onChange={(e) => cambiarVariante(0, "stock", e.target.value)}
                    inputMode="numeric"
                  />
                  {(form.variantes[0]?.reservado ?? 0) > 0 && (
                    <span className="text-xs font-normal text-rotary-ink/75">
                      Hay {form.variantes[0].reservado} reservados por compras
                      sin terminar de pagar.
                    </span>
                  )}
                </label>
                <button
                  type="button"
                  onClick={() => conVariantes(true)}
                  className="self-start text-sm font-bold text-rotary-azure hover:underline"
                >
                  Tiene talles, colores o medidas
                </button>
              </>
            ) : (
              <>
                <p className="text-xs text-rotary-ink/75 text-pretty">
                  Cada fila lleva su propio stock. El precio y el peso se
                  completan solo si esa variante vale o pesa distinto que el
                  producto.
                </p>
                {form.variantes.map((v, i) => (
                  <div
                    key={v.id ?? `nueva-${i}`}
                    className="flex flex-col gap-3 rounded-lg bg-rotary-ink/5 p-3"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className={etiqueta}>
                        Cuál
                        <input
                          required
                          className={campo}
                          value={v.nombre}
                          onChange={(e) => cambiarVariante(i, "nombre", e.target.value)}
                          placeholder="Talle M"
                        />
                      </label>
                      <label className={etiqueta}>
                        Stock
                        <input
                          required
                          className={campo}
                          value={v.stock}
                          onChange={(e) => cambiarVariante(i, "stock", e.target.value)}
                          inputMode="numeric"
                        />
                      </label>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className={etiqueta}>
                        Código{" "}
                        <span className="font-normal text-rotary-ink/75">(opcional)</span>
                        <input
                          className={campo}
                          value={v.codigo}
                          onChange={(e) => cambiarVariante(i, "codigo", e.target.value)}
                        />
                      </label>
                      <label className={etiqueta}>
                        Otro precio
                        <input
                          className={campo}
                          value={v.precioArs}
                          onChange={(e) => cambiarVariante(i, "precioArs", e.target.value)}
                          inputMode="numeric"
                        />
                      </label>
                      <label className={etiqueta}>
                        Otro peso (g)
                        <input
                          className={campo}
                          value={v.pesoGramos}
                          onChange={(e) => cambiarVariante(i, "pesoGramos", e.target.value)}
                          inputMode="numeric"
                        />
                      </label>
                    </div>
                    {v.reservado > 0 && (
                      <p className="text-xs text-rotary-ink/75">
                        {v.reservado} reservados por compras sin terminar de pagar.
                      </p>
                    )}
                    {form.variantes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => sacarVariante(i)}
                        className="self-start text-sm font-bold text-red-700 hover:underline"
                      >
                        Sacar
                      </button>
                    )}
                  </div>
                ))}
                <div className="flex flex-wrap gap-4">
                  <button
                    type="button"
                    onClick={sumarVariante}
                    className="text-sm font-bold text-rotary-azure hover:underline"
                  >
                    Agregar otra
                  </button>
                  {form.variantes.length === 1 && (
                    <button
                      type="button"
                      onClick={() => conVariantes(false)}
                      className="text-sm font-bold text-rotary-ink/75 hover:underline"
                    >
                      No tiene variantes
                    </button>
                  )}
                </div>
              </>
            )}
          </fieldset>

          <label className="flex items-start gap-2 text-sm text-rotary-ink">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.aceptaDescuentos}
              onChange={(e) => cambiar("aceptaDescuentos", e.target.checked)}
            />
            <span>
              Los socios con distintivo pagan menos
              <span className="block text-xs text-rotary-ink/75">
                Los Socios PolioPlus tienen descuento en la tienda. Destildalo
                si este producto se vende al costo y no lo banca.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2 text-sm text-rotary-ink">
            <input
              type="checkbox"
              className="mt-1"
              checked={!form.esFisico}
              onChange={(e) => cambiar("esFisico", !e.target.checked)}
            />
            <span>
              No hay nada que entregar
              <span className="block text-xs text-rotary-ink/75">
                Una inscripción, una colaboración. No pregunta envío ni
                domicilio.
              </span>
            </span>
          </label>

          {form.esFisico && (
            <>
              <fieldset className={caja}>
                <legend className="px-2 text-sm font-bold text-rotary-ink">
                  Cuánto pesa y cuánto ocupa
                </legend>
                <p className="text-xs text-rotary-ink/75 text-pretty">
                  El correo cobra por el mayor entre el peso real y el que sale
                  de las medidas. Sin medidas, una caja grande y liviana sale
                  más barata acá que en la ventanilla.
                </p>
                <div className="grid gap-3 sm:grid-cols-4">
                  <label className={etiqueta}>
                    Peso (g)
                    <input
                      className={campo}
                      value={form.pesoGramos}
                      onChange={(e) => cambiar("pesoGramos", e.target.value)}
                      inputMode="numeric"
                    />
                  </label>
                  <label className={etiqueta}>
                    Largo (cm)
                    <input
                      className={campo}
                      value={form.largoCm}
                      onChange={(e) => cambiar("largoCm", e.target.value)}
                      inputMode="numeric"
                    />
                  </label>
                  <label className={etiqueta}>
                    Ancho (cm)
                    <input
                      className={campo}
                      value={form.anchoCm}
                      onChange={(e) => cambiar("anchoCm", e.target.value)}
                      inputMode="numeric"
                    />
                  </label>
                  <label className={etiqueta}>
                    Alto (cm)
                    <input
                      className={campo}
                      value={form.altoCm}
                      onChange={(e) => cambiar("altoCm", e.target.value)}
                      inputMode="numeric"
                    />
                  </label>
                </div>
              </fieldset>

              <fieldset className={caja}>
                <legend className="px-2 text-sm font-bold text-rotary-ink">
                  Dónde está guardado{" "}
                  <span className="font-normal text-rotary-ink/75">(opcional)</span>
                </legend>
                <p className="text-xs text-rotary-ink/75 text-pretty">
                  Solo si no sale del domicilio del club. Desde acá se calcula
                  el envío.
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className={etiqueta}>
                    Localidad
                    <input
                      className={campo}
                      value={form.localidadOrigen}
                      onChange={(e) => cambiar("localidadOrigen", e.target.value)}
                    />
                  </label>
                  <label className={etiqueta}>
                    Provincia
                    <input
                      className={campo}
                      value={form.provinciaOrigen}
                      onChange={(e) => cambiar("provinciaOrigen", e.target.value)}
                    />
                  </label>
                  <label className={etiqueta}>
                    Código postal
                    <input
                      className={campo}
                      value={form.codigoPostalOrigen}
                      onChange={(e) => cambiar("codigoPostalOrigen", e.target.value)}
                      inputMode="numeric"
                    />
                  </label>
                </div>
              </fieldset>

              <fieldset className={caja}>
                <legend className="px-2 text-sm font-bold text-rotary-ink">
                  Cómo se entrega
                </legend>
                <AvisoAca aviso={aviso} parte="entrega" />

                <label className="flex items-start gap-2 text-sm text-rotary-ink">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={form.aceptaEnvio}
                    onChange={(e) => cambiar("aceptaEnvio", e.target.checked)}
                  />
                  <span>Se manda por correo a domicilio</span>
                </label>

                {form.aceptaEnvio && (
                  <div className="grid gap-3 pl-6 sm:grid-cols-2">
                    <label className={etiqueta}>
                      Cuánto cobra el envío
                      <input
                        className={campo}
                        value={form.envioFijoArs}
                        onChange={(e) => cambiar("envioFijoArs", e.target.value)}
                        inputMode="numeric"
                        placeholder="8000"
                      />
                      <span className="text-xs font-normal text-rotary-ink/75">
                        Vacío: lo que esté configurado para toda la tienda.
                      </span>
                    </label>
                    <label className={etiqueta}>
                      Gratis a partir de
                      <input
                        className={campo}
                        value={form.envioGratisDesdeArs}
                        onChange={(e) => cambiar("envioGratisDesdeArs", e.target.value)}
                        inputMode="numeric"
                        placeholder="50000"
                      />
                      <span className="text-xs font-normal text-rotary-ink/75">
                        Vacío: nunca.
                      </span>
                    </label>
                  </div>
                )}

                <label className="flex items-start gap-2 text-sm text-rotary-ink">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={form.aceptaRetiroEnEventos}
                    onChange={(e) => cambiar("aceptaRetiroEnEventos", e.target.checked)}
                  />
                  <span>
                    Se retira en un evento del distrito
                    <span className="block text-xs text-rotary-ink/75">
                      Los del calendario que están marcados para retirar.
                    </span>
                  </span>
                </label>

                {form.aceptaRetiroEnEventos && (
                  <div className="flex flex-col gap-2 pl-6">
                    <AvisoAca aviso={aviso} parte="eventos" />
                    {eventos.length === 0 ? (
                      <p className="text-sm text-rotary-ink/75">
                        No hay ningún evento marcado para retirar. Se marcan en
                        el calendario.
                      </p>
                    ) : (
                      eventos.map((e) => (
                        <label
                          key={e.id}
                          className="flex items-start gap-2 text-sm text-rotary-ink"
                        >
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={form.eventos.includes(e.id)}
                            onChange={(ev) => tildarEvento(e.id, ev.target.checked)}
                          />
                          <span>
                            {e.titulo}
                            <span className="block text-xs text-rotary-ink/75">
                              {e.cuando}
                            </span>
                          </span>
                        </label>
                      ))
                    )}
                  </div>
                )}

                <label className="flex items-start gap-2 text-sm text-rotary-ink">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={form.aceptaRetiroAcordado}
                    onChange={(e) => cambiar("aceptaRetiroAcordado", e.target.checked)}
                  />
                  <span>Se retira coordinando con el club</span>
                </label>

                {form.aceptaRetiroAcordado && (
                  <label className={`${etiqueta} pl-6`}>
                    Dónde y cuándo
                    <textarea
                      rows={2}
                      className={campo}
                      value={form.detalleRetiro}
                      onChange={(e) => cambiar("detalleRetiro", e.target.value)}
                      placeholder="En la sede, martes y jueves de 18 a 20."
                    />
                  </label>
                )}
              </fieldset>
            </>
          )}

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
          {productos.length === 1 ? "1 producto" : `${productos.length} productos`}
        </h2>

        {productos.length === 0 && (
          <p className="text-sm text-rotary-ink/75">
            Todavía no hay ninguno cargado.
          </p>
        )}

        {productos.map((p) => (
          <article
            key={p.id}
            className="flex flex-col gap-2 rounded-2xl border border-rotary-ink/15 bg-white p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-bold text-rotary-ink">{p.nombre}</h3>
              <span
                className={`rounded-full px-3 py-0.5 text-xs font-bold uppercase tracking-wide ${ESTADOS[p.estado].clase}`}
              >
                {ESTADOS[p.estado].texto}
              </span>
            </div>

            <p className="text-sm text-rotary-ink/75">
              {pesos(p.precioArs)}
              {" · "}
              {p.esFisico
                ? p.stock === 0
                  ? "sin stock"
                  : `${p.stock} disponible${p.stock === 1 ? "" : "s"}`
                : "sin stock que llevar"}
              {!p.simple && ` en ${p.variantes.length} variantes`}
              {" · "}
              {p.vendedor}
            </p>

            {p.falta.length > 0 && (
              <p className="rounded-xl bg-rotary-gold/15 px-3 py-2 text-sm text-rotary-ink">
                No se puede publicar todavía: {p.falta.join("; ")}.
              </p>
            )}

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => setForm(deProducto(p))}
                className="text-sm font-bold text-rotary-azure hover:underline"
              >
                Corregir
              </button>
              {p.puedePublicar && (
                <button
                  type="button"
                  onClick={() => publicar(p)}
                  disabled={trabajando || (p.estado !== "PUBLICADO" && p.falta.length > 0)}
                  className="text-sm font-bold text-rotary-azure hover:underline disabled:opacity-40 disabled:no-underline"
                >
                  {p.estado === "PUBLICADO" ? "Pausar" : "Publicar"}
                </button>
              )}
              {p.vendidos === 0 && (
                <button
                  type="button"
                  onClick={() => borrar(p)}
                  disabled={trabajando}
                  className="text-sm font-bold text-red-700 hover:underline disabled:opacity-50"
                >
                  Borrar
                </button>
              )}
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useIrAlAviso } from "@/components/admin/AvisoAca";
import { cuitValido, formatearCuit, soloDigitos } from "@/lib/cuit";
import { useIrAlFormulario } from "@/components/admin/useIrAlFormulario";

export type VendedorEnPanel = {
  titular: string;
  nombre: string;
  razonSocial: string;
  cuit: string;
  domicilio: string;
  localidad: string;
  provincia: string;
  codigoPostal: string;
  contactoEmail: string;
  contactoTelefono: string;
  politicaCambios: string;
  cbu: string;
  alias: string;
  activo: boolean;
  /** Lo que falta para poder publicar, en palabras: "el CUIT", "el domicilio". */
  falta: string[];
  productos: number;
  publicados: number;
  pedidos: number;
  /** "Cargado por Marcela el 9/12/2026", armado en el servidor. */
  cargado: string;
};

type Formulario = {
  titular: string;
  /** Verdadero cuando la ficha ya existe: el titular deja de poder cambiar. */
  existe: boolean;
  nombre: string;
  razonSocial: string;
  cuit: string;
  domicilio: string;
  localidad: string;
  provincia: string;
  codigoPostal: string;
  contactoEmail: string;
  contactoTelefono: string;
  politicaCambios: string;
  cbu: string;
  alias: string;
};

const VACIO: Formulario = {
  titular: "",
  existe: false,
  nombre: "",
  razonSocial: "",
  cuit: "",
  domicilio: "",
  localidad: "",
  provincia: "",
  codigoPostal: "",
  contactoEmail: "",
  contactoTelefono: "",
  politicaCambios: "",
  cbu: "",
  alias: "",
};

const deVendedor = (v: VendedorEnPanel): Formulario => ({
  titular: v.titular,
  existe: true,
  nombre: v.nombre,
  razonSocial: v.razonSocial,
  cuit: v.cuit,
  domicilio: v.domicilio,
  localidad: v.localidad,
  provincia: v.provincia,
  codigoPostal: v.codigoPostal,
  contactoEmail: v.contactoEmail,
  contactoTelefono: v.contactoTelefono,
  politicaCambios: v.politicaCambios,
  cbu: v.cbu,
  alias: v.alias,
});

const campo =
  "w-full rounded-xl border border-rotary-ink/20 px-3 py-2 text-sm focus:border-rotary-azure focus:outline-none focus:ring-2 focus:ring-rotary-azure";
const etiqueta = "flex flex-col gap-1 text-sm font-semibold text-rotary-ink/80";

export function PanelDeVendedores({
  vendedores,
  libres,
  puedeEditar,
  tarifaEnvio,
}: {
  vendedores: VendedorEnPanel[];
  /** Los clubes (y el distrito) que todavía no tienen ficha. */
  libres: { titular: string; nombre: string }[];
  puedeEditar: boolean;
  /** Lo que cobra el envío cuando el producto no trae tarifa propia. */
  tarifaEnvio: number | null;
}) {
  const router = useRouter();
  const [form, setForm] = useState<Formulario | null>(null);
  const alFormulario = useIrAlFormulario<HTMLFormElement>(form ? (form.titular || "nuevo") : null);
  const [envio, setEnvio] = useState(tarifaEnvio === null ? "" : String(tarifaEnvio));
  const [trabajando, setTrabajando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; bien: boolean } | null>(null);
  const cajaDelAviso = useIrAlAviso(aviso);

  const cambiar = <C extends keyof Formulario>(clave: C, valor: Formulario[C]) =>
    setForm((f) => (f ? { ...f, [clave]: valor } : f));

  async function pedir(cuerpo: Record<string, unknown>) {
    setTrabajando(true);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/tienda/vendedores", {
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
    const { existe, ...vendedor } = form;
    const datos = await pedir({ op: "guardar", vendedor });
    if (datos?.ok) {
      setForm(null);
      setAviso({
        texto: existe
          ? "Datos guardados."
          : "Club dado de alta. Ya puede cargar productos.",
        bien: true,
      });
      router.refresh();
    }
  }

  async function cambiarActivo(v: VendedorEnPanel) {
    if (v.activo) {
      const conProductos = v.publicados
        ? `\n\nSus ${v.publicados} ${v.publicados === 1 ? "producto" : "productos"} publicados salen de la tienda.`
        : "";
      if (
        !confirm(
          `¿${v.nombre} deja de vender?${conProductos}\n\nNo se borra nada: los pedidos que ya hizo siguen en pie y se puede volver a activar.`
        )
      ) {
        return;
      }
    }
    const datos = await pedir({
      op: v.activo ? "desactivar" : "activar",
      titular: v.titular,
    });
    if (datos?.ok) {
      setAviso({
        texto: v.activo
          ? "Sacado de la tienda. Los datos quedan cargados."
          : "Vuelve a vender.",
        bien: true,
      });
      router.refresh();
    }
  }

  async function guardarEnvio() {
    const limpio = envio.replace(/[^\d]/g, "");
    const datos = await pedir({ op: "envio", ars: limpio === "" ? null : Number(limpio) });
    if (datos?.ok) {
      setAviso({
        texto:
          limpio === ""
            ? "Sin tarifa de envío: la tienda va a ofrecer solo retiro."
            : "Tarifa de envío guardada.",
        bien: true,
      });
      router.refresh();
    }
  }

  // El CUIT se avisa mientras se escribe, pero no traba el guardado: es
  // opcional, y once digitos a medio escribir no son un error todavia.
  const cuitEscrito = soloDigitos(form?.cuit ?? "");
  const cuitMal = cuitEscrito.length === 11 && !cuitValido(cuitEscrito);

  return (
    <main className="max-w-3xl w-full mx-auto px-4 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold text-rotary-azure-dark">
          Quiénes venden en la tienda
        </h1>
        <p className="text-sm text-rotary-ink/75 text-pretty">
          Cada club que vende tiene su ficha. Lo que se carga acá es lo que el
          comprador ve antes de pagar —a quién le compra y a dónde reclamar—,
          así que tiene que estar completo y bien escrito. La factura la hace
          cada club por fuera del sitio.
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

      {puedeEditar && !form && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setForm({ ...VACIO })}
            disabled={libres.length === 0}
            className="self-start rounded-full bg-rotary-azure px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            Dar de alta un club
          </button>
          {libres.length === 0 && (
            <p className="text-xs text-rotary-ink/75">
              Ya están todos los clubes del distrito cargados.
            </p>
          )}
        </div>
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
            {form.existe ? `Datos de ${form.nombre}` : "Un club nuevo en la tienda"}
          </h2>

          {form.existe ? (
            <p className="text-sm text-rotary-ink/75">
              El club no se cambia después del alta: sus productos y sus pedidos
              están atados a él.
            </p>
          ) : (
            <label className={etiqueta}>
              Qué club
              <select
                required
                className={campo}
                value={form.titular}
                onChange={(e) => {
                  const titular = e.target.value;
                  const nombre =
                    libres.find((l) => l.titular === titular)?.nombre ?? "";
                  // El nombre con el que se muestra arranca igual al del
                  // padron y se puede acortar despues: "Rotary Club de
                  // Neuquen" entra en una pantalla, el nombre completo de
                  // algunos clubes no.
                  setForm((f) => (f ? { ...f, titular, nombre } : f));
                }}
              >
                <option value="">Elegir…</option>
                {libres.map((l) => (
                  <option key={l.titular} value={l.titular}>
                    {l.nombre}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className={etiqueta}>
            Cómo se muestra en la tienda
            <input
              required
              className={campo}
              value={form.nombre}
              onChange={(e) => cambiar("nombre", e.target.value)}
              placeholder="Rotary Club de Neuquén"
            />
          </label>

          <fieldset className="flex flex-col gap-4 rounded-xl border border-rotary-ink/15 p-4">
            <legend className="px-2 text-sm font-bold text-rotary-ink">
              A quién le compra
            </legend>
            <p className="text-xs text-rotary-ink/75 text-pretty">
              Lo pide la Ley de Defensa del Consumidor. Se puede guardar la ficha
              sin estos tres datos, pero hasta que estén no se puede publicar
              ningún producto.
            </p>
            <label className={etiqueta}>
              Razón social
              <input
                className={campo}
                value={form.razonSocial}
                onChange={(e) => cambiar("razonSocial", e.target.value)}
                placeholder="Asociación Civil Rotary Club de Neuquén"
              />
            </label>
            <label className={etiqueta}>
              CUIT
              <input
                className={campo}
                value={form.cuit}
                onChange={(e) => cambiar("cuit", e.target.value)}
                placeholder="30-12345678-9"
                inputMode="numeric"
              />
              {cuitMal && (
                <span className="text-xs font-normal text-red-700">
                  Ese CUIT no cierra: revisá los números.
                </span>
              )}
            </label>
            <label className={etiqueta}>
              Domicilio
              <input
                className={campo}
                value={form.domicilio}
                onChange={(e) => cambiar("domicilio", e.target.value)}
                placeholder="Av. Argentina 123"
              />
            </label>
          </fieldset>

          <fieldset className="flex flex-col gap-4 rounded-xl border border-rotary-ink/15 p-4">
            <legend className="px-2 text-sm font-bold text-rotary-ink">
              Desde dónde despacha
            </legend>
            <p className="text-xs text-rotary-ink/75 text-pretty">
              Es el punto de partida del cálculo del envío. Un producto guardado
              en otro lado puede tener el suyo.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={etiqueta}>
                Localidad
                <input
                  required
                  className={campo}
                  value={form.localidad}
                  onChange={(e) => cambiar("localidad", e.target.value)}
                  placeholder="Neuquén"
                />
              </label>
              <label className={etiqueta}>
                Provincia
                <input
                  required
                  className={campo}
                  value={form.provincia}
                  onChange={(e) => cambiar("provincia", e.target.value)}
                  placeholder="Neuquén"
                />
              </label>
            </div>
            <label className={etiqueta}>
              Código postal
              <input
                required
                className={campo}
                value={form.codigoPostal}
                onChange={(e) => cambiar("codigoPostal", e.target.value)}
                placeholder="8300"
                inputMode="numeric"
              />
            </label>
          </fieldset>

          <fieldset className="flex flex-col gap-4 rounded-xl border border-rotary-ink/15 p-4">
            <legend className="px-2 text-sm font-bold text-rotary-ink">
              Por dónde reclama el comprador
            </legend>
            <p className="text-xs text-rotary-ink/75 text-pretty">
              También es obligatorio publicarlo, y es a dónde van a escribirle
              cuando algo no llegue. Que sea un correo y un teléfono que alguien
              mire.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={etiqueta}>
                Correo
                <input
                  required
                  type="email"
                  className={campo}
                  value={form.contactoEmail}
                  onChange={(e) => cambiar("contactoEmail", e.target.value)}
                  placeholder="tienda@rotaryneuquen.org"
                />
              </label>
              <label className={etiqueta}>
                Teléfono
                <input
                  required
                  className={campo}
                  value={form.contactoTelefono}
                  onChange={(e) => cambiar("contactoTelefono", e.target.value)}
                  placeholder="299 123 4567"
                />
              </label>
            </div>
          </fieldset>

          <label className={etiqueta}>
            Cambios y devoluciones{" "}
            <span className="font-normal text-rotary-ink/75">(opcional)</span>
            <textarea
              rows={3}
              className={campo}
              value={form.politicaCambios}
              onChange={(e) => cambiar("politicaCambios", e.target.value)}
              placeholder="Los cambios se hacen en la sede, los martes de 18 a 20."
            />
            <span className="text-xs font-normal text-rotary-ink/75">
              Va arriba de lo que ya dice la ley, no en su lugar: los 10 días
              para arrepentirse corren igual.
            </span>
          </label>

          <fieldset className="flex flex-col gap-3">
            <legend className="text-sm font-extrabold text-rotary-azure">
              A dónde transfiere el comprador
            </legend>
            <p className="text-xs text-rotary-ink/75">
              La plata cae en la cuenta del club, igual que con Mercado Pago. Si no se
              carga ninguno de los dos, el sitio no ofrece transferencia y el club solo
              cobra con Mercado Pago.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={etiqueta}>
                Alias <span className="font-normal text-rotary-ink/75">(opcional)</span>
                <input
                  className={campo}
                  value={form.alias}
                  onChange={(e) => cambiar("alias", e.target.value)}
                  placeholder="club.rotary.4921"
                />
              </label>
              <label className={etiqueta}>
                CBU <span className="font-normal text-rotary-ink/75">(opcional)</span>
                <input
                  className={campo}
                  value={form.cbu}
                  onChange={(e) => cambiar("cbu", e.target.value)}
                  inputMode="numeric"
                  placeholder="0000000000000000000000"
                />
              </label>
            </div>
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

      {puedeEditar && !form && (
        <section className="flex flex-col gap-3 rounded-2xl border border-rotary-ink/15 bg-white p-4">
          <h2 className="text-lg font-bold text-rotary-ink">Cuánto sale el envío</h2>
          <p className="text-sm text-rotary-ink/75 text-pretty">
            Es lo que se cobra cuando el producto no trae su propia tarifa.
            Vacío quiere decir que todavía no hay: mientras tanto, la tienda
            ofrece solo retiro. Cero es otra cosa: es envío gratis, y lo paga
            el club.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <label className={etiqueta}>
              Tarifa en pesos
              <input
                className={`${campo} max-w-40`}
                value={envio}
                onChange={(e) => setEnvio(e.target.value)}
                placeholder="8000"
                inputMode="numeric"
              />
            </label>
            <button
              type="button"
              onClick={guardarEnvio}
              disabled={trabajando}
              className="rounded-full bg-rotary-azure px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              Guardar
            </button>
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-rotary-ink">
          {vendedores.length === 1 ? "1 club cargado" : `${vendedores.length} clubes cargados`}
        </h2>

        {vendedores.length === 0 && (
          <p className="text-sm text-rotary-ink/75">
            Todavía no hay ninguno. La tienda no muestra nada hasta que un club
            esté cargado y tenga un producto publicado.
          </p>
        )}

        {vendedores.map((v) => (
          <article
            key={v.titular}
            className={`flex flex-col gap-2 rounded-2xl border p-4 ${
              v.activo ? "border-rotary-ink/15 bg-white" : "border-rotary-ink/10 bg-rotary-ink/5"
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-bold text-rotary-ink">{v.nombre}</h3>
              {!v.activo && (
                <span className="rounded-full bg-rotary-ink/10 px-3 py-0.5 text-xs font-bold uppercase tracking-wide text-rotary-ink/75">
                  No vende
                </span>
              )}
            </div>

            <p className="text-sm text-rotary-ink/75">
              {v.razonSocial || "Sin razón social"}
              {v.cuit && ` · CUIT ${formatearCuit(v.cuit)}`}
              <br />
              {v.domicilio && `${v.domicilio}, `}
              {v.localidad}, {v.provincia} ({v.codigoPostal})
              <br />
              {v.contactoEmail} · {v.contactoTelefono}
            </p>

            {v.falta.length > 0 && (
              <p className="rounded-xl bg-rotary-gold/15 px-3 py-2 text-sm text-rotary-ink">
                No puede publicar nada hasta que se cargue {v.falta.join(", ")}.
              </p>
            )}

            <p className="text-xs text-rotary-ink/75">
              {v.productos === 0
                ? "Sin productos"
                : `${v.productos} ${v.productos === 1 ? "producto" : "productos"}, ${v.publicados} publicado${v.publicados === 1 ? "" : "s"}`}
              {v.pedidos > 0 &&
                ` · ${v.pedidos} ${v.pedidos === 1 ? "pedido" : "pedidos"}`}
              {" · "}
              {v.cargado}
            </p>

            {puedeEditar && (
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setForm(deVendedor(v))}
                  className="text-sm font-bold text-rotary-azure hover:underline"
                >
                  Corregir los datos
                </button>
                <button
                  type="button"
                  onClick={() => cambiarActivo(v)}
                  disabled={trabajando}
                  className="text-sm font-bold text-rotary-ink/75 hover:underline disabled:opacity-50"
                >
                  {v.activo ? "Que deje de vender" : "Que vuelva a vender"}
                </button>
              </div>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}

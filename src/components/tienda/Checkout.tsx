"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { pesos } from "@/lib/pesos";
import { PROVINCIAS } from "@/lib/perfil-tipos";
import { conRecargo } from "@/lib/recargo";
import type { Cotizacion } from "@/lib/envio";
import type { GrupoSerializado, RespuestaCarrito } from "@/lib/tienda-respuesta";
import { descuentoDelPedido, type Chapita } from "@/lib/distintivos-tipos";
import { AvisoPolioPlus } from "@/components/tienda/AvisoPolioPlus";
import type { VendedorPublico } from "@/lib/tienda-publica";
import { useCarrito } from "@/components/tienda/useCarrito";
import { DatosDelVendedor } from "@/components/tienda/DatosDelVendedor";

type Modo = "ENVIO_DOMICILIO" | "RETIRO_EVENTO" | "RETIRO_ACORDADO";

const campo =
  "w-full rounded-xl border border-rotary-ink/20 px-3 py-2 focus:border-rotary-azure focus:outline-none focus:ring-2 focus:ring-rotary-azure";

/*
 * El ultimo paso: como lo recibe, a donde, y con que paga.
 *
 * Todo lo que decide el precio se vuelve a calcular en el servidor
 * cuando se aprieta el boton. Lo de aca es para que el comprador vea el
 * total **antes** de pagar, que ademas es lo que pide la ley: precio
 * final con envio incluido y a quien le esta comprando.
 */
export function Checkout({
  titular,
  vendedor,
  comprador,
  domicilioDelPerfil,
  aceptaTransferencia,
  aceptaMercadoPago,
  recargoPorciento,
}: {
  titular: string;
  vendedor: VendedorPublico;
  comprador: { nombre: string; email: string; telefono: string; documento: string };
  domicilioDelPerfil: { calle: string; localidad: string; provincia: string };
  /** El club cargo alias o CBU. A donde transferir se ve en el comprobante. */
  aceptaTransferencia: boolean;
  aceptaMercadoPago: boolean;
  recargoPorciento: number;
}) {
  const { lineas, listo, guardar } = useCarrito();
  // Lo que contesto el servidor: el grupo de este club, o "no esta" si ya
  // no hay nada de el en el carrito.
  const [traido, setTraido] = useState<GrupoSerializado | null | "no-esta">(null);

  const [modo, setModo] = useState<Modo | null>(null);
  const [eventoId, setEventoId] = useState<number | null>(null);
  const [calle, setCalle] = useState(domicilioDelPerfil.calle);
  const [numero, setNumero] = useState("");
  const [pisoDepto, setPisoDepto] = useState("");
  const [localidad, setLocalidad] = useState(domicilioDelPerfil.localidad);
  const [provincia, setProvincia] = useState(domicilioDelPerfil.provincia);
  const [codigoPostal, setCodigoPostal] = useState("");
  const [notas, setNotas] = useState("");

  const [medioPago, setMedioPago] = useState<"TRANSFERENCIA" | "MERCADO_PAGO">(
    aceptaTransferencia ? "TRANSFERENCIA" : "MERCADO_PAGO"
  );
  const [acepto, setAcepto] = useState(false);
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);
  const [chapita, setChapita] = useState<Chapita | null>(null);
  const [polioPorciento, setPolioPorciento] = useState(0);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pedido = useRef(false);

  // ------------------------------------------------ traer el carrito
  useEffect(() => {
    // Con el carrito vacio no hay nada que preguntar, y el estado no se
    // toca: lo que se muestra se deriva al dibujar, mas abajo.
    if (!listo || lineas.length === 0) return;
    if (pedido.current) return;
    pedido.current = true;
    void (async () => {
      try {
        const r = await fetch("/api/tienda/carrito", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lineas }),
        });
        const datos: RespuestaCarrito = await r.json();
        const mio = datos.grupos.find((g) => g.titular === titular) ?? null;
        setTraido(mio ?? "no-esta");
        setChapita(datos.chapita);
        setPolioPorciento(datos.polioPorciento);
        // El primer modo que el pedido acepte queda elegido: es el que
        // el comprador iba a tocar igual.
        if (mio) {
          setModo(
            mio.aceptaEnvio
              ? "ENVIO_DOMICILIO"
              : mio.eventosEnComun.length > 0
                ? "RETIRO_EVENTO"
                : "RETIRO_ACORDADO"
          );
          if (mio.eventosEnComun.length > 0) setEventoId(mio.eventosEnComun[0].id);
        }
      } catch {
        setError("No pudimos leer tu carrito. Probá de nuevo.");
      }
    })();
  }, [listo, lineas, titular]);

  // ------------------------------------------------ cotizar el envio
  const cotizar = useCallback(async () => {
    if (modo !== "ENVIO_DOMICILIO" || !codigoPostal.trim()) {
      setCotizacion(null);
      return;
    }
    try {
      const r = await fetch("/api/tienda/cotizar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lineas, titular, provincia, codigoPostal }),
      });
      setCotizacion(await r.json());
    } catch {
      setCotizacion({ sePuede: false, motivo: "No pudimos calcular el envío ahora." });
    }
  }, [modo, codigoPostal, provincia, lineas, titular]);

  useEffect(() => {
    // Medio segundo de espera: sin eso se cotiza una vez por tecla
    // mientras se escribe el codigo postal.
    const t = setTimeout(() => void cotizar(), 500);
    return () => clearTimeout(t);
  }, [cotizar]);

  /*
   * El grupo que se dibuja. "vacio" es las dos formas de no tener nada de
   * este club: el carrito entero vacio, o el servidor que ya no reconoce
   * ninguno de sus renglones.
   */
  const grupo: GrupoSerializado | null | "vacio" =
    !listo ? null : lineas.length === 0 || traido === "no-esta" ? "vacio" : traido;

  if (grupo === null) return <p className="text-foreground/75">Cargando…</p>;

  if (grupo === "vacio") {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-foreground/75">No tenés nada de este club en el carrito.</p>
        <Link href="/rotashop" className="font-semibold text-rotary-azure hover:underline">
          Ver Rotashop
        </Link>
      </div>
    );
  }

  const envioArs = modo === "ENVIO_DOMICILIO" && cotizacion?.sePuede ? cotizacion.costoArs : 0;
  /*
   * El descuento se saca antes del envio y antes del recargo: el envio lo
   * paga el correo y no el club, y el recargo de Mercado Pago se calcula
   * sobre lo que de verdad se le cobra a la tarjeta.
   */
  const descuento = descuentoDelPedido(grupo.baseDescontableArs, chapita);
  const descuentoArs = descuento?.montoArs ?? 0;
  const base = grupo.subtotalArs - descuentoArs + envioArs;
  const recargoArs = medioPago === "MERCADO_PAGO" ? conRecargo(base, recargoPorciento) - base : 0;
  const totalArs = base + recargoArs;

  const faltaEnvio =
    modo === "ENVIO_DOMICILIO" &&
    (!calle.trim() || !numero.trim() || !localidad.trim() || !provincia.trim() || !codigoPostal.trim());
  const envioImposible = modo === "ENVIO_DOMICILIO" && cotizacion !== null && !cotizacion.sePuede;
  const sePuedeComprar =
    acepto &&
    !trabajando &&
    (aceptaTransferencia || aceptaMercadoPago) &&
    modo !== null &&
    grupo.problemas.length === 0 &&
    !faltaEnvio &&
    !envioImposible &&
    (modo !== "ENVIO_DOMICILIO" || cotizacion?.sePuede === true) &&
    (modo !== "RETIRO_EVENTO" || eventoId !== null);

  async function comprar() {
    if (grupo === null || grupo === "vacio") return;
    setTrabajando(true);
    setError(null);
    try {
      const r = await fetch("/api/tienda/pedido", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lineas,
          titular,
          modoEntrega: modo,
          eventoId,
          envioCalle: calle,
          envioNumero: numero,
          envioPisoDepto: pisoDepto,
          envioLocalidad: localidad,
          envioProvincia: provincia,
          envioCodigoPostal: codigoPostal,
          envioNotas: notas,
          medioPago,
          aceptoTerminos: acepto,
        }),
      });
      const datos = await r.json();
      if (!r.ok) {
        setError(datos?.error ?? "No pudimos tomar el pedido.");
        setTrabajando(false);
        return;
      }
      /*
       * El carrito se vacia de lo de este club recien cuando el pedido
       * existe: si se vaciara antes y el servidor rechazara la compra, la
       * persona se queda sin carrito y sin pedido.
       */
      const comprados = new Set(grupo.items.map((i) => i.varianteId));
      guardar(lineas.filter((l) => !comprados.has(l.v)));
      window.location.href = datos.irA ?? `/pedido/${datos.pedidoId}`;
    } catch {
      setError("No pudimos tomar el pedido. Probá de nuevo.");
      setTrabajando(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* ------------------------------------------------- que lleva */}
      <section className="rounded-3xl border border-rotary-ink/10 bg-white overflow-hidden">
        <h2 className="bg-rotary-azure/5 px-5 py-3 font-extrabold text-rotary-azure">
          {vendedor.nombre}
        </h2>
        <ul className="divide-y divide-rotary-ink/10 text-sm">
          {grupo.items.map((i) => (
            <li key={i.varianteId} className="flex justify-between gap-4 px-5 py-3">
              <span>
                {i.cantidad} × {i.nombreProducto}
                {i.mostrarVariante ? ` · ${i.nombreVariante}` : ""}
              </span>
              <span className="font-bold shrink-0">{pesos(i.subtotalArs)}</span>
            </li>
          ))}
        </ul>
      </section>

      {grupo.problemas.length > 0 && (
        <p className="rounded-2xl border-2 border-amber-600 bg-amber-50 text-amber-900 px-4 py-3 text-sm">
          {grupo.problemas[0]}{" "}
          <Link href="/carrito" className="underline font-semibold">
            Corregilo en el carrito
          </Link>
          .
        </p>
      )}

      {/* --------------------------------------------- como lo recibe */}
      <section className="rounded-3xl border border-rotary-ink/10 bg-white p-5 flex flex-col gap-4">
        <h2 className="font-extrabold">Cómo lo recibís</h2>

        <div className="flex flex-col gap-2">
          {grupo.aceptaEnvio && (
            <Opcion
              valor="ENVIO_DOMICILIO"
              elegido={modo}
              onElegir={setModo}
              titulo="Envío a domicilio"
              detalle="Te lo manda el club por correo."
            />
          )}
          {grupo.eventosEnComun.length > 0 && (
            <Opcion
              valor="RETIRO_EVENTO"
              elegido={modo}
              onElegir={setModo}
              titulo="Retirar en un evento del distrito"
              detalle="Sin costo de envío."
            />
          )}
          {grupo.aceptaRetiroAcordado && (
            <Opcion
              valor="RETIRO_ACORDADO"
              elegido={modo}
              onElegir={setModo}
              titulo={grupo.nadaQueEnviar ? "El club se contacta con vos" : "Retirar, a coordinar con el club"}
              detalle={grupo.detalleRetiro ?? "El club te dice dónde y cuándo."}
            />
          )}
        </div>

        {modo === "RETIRO_EVENTO" && (
          <label className="flex flex-col gap-1 text-sm font-semibold">
            En qué evento
            <select
              value={eventoId ?? ""}
              onChange={(e) => setEventoId(Number(e.target.value))}
              className={campo}
            >
              {grupo.eventosEnComun.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.titulo}
                  {e.lugar ? ` · ${e.lugar}` : ""}
                  {e.localidad ? `, ${e.localidad}` : ""}
                </option>
              ))}
            </select>
          </label>
        )}

        {modo === "ENVIO_DOMICILIO" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">
              Calle
              <input value={calle} onChange={(e) => setCalle(e.target.value)} className={campo} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Número
              <input value={numero} onChange={(e) => setNumero(e.target.value)} className={campo} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Piso y depto <span className="font-normal text-foreground/75">(si hay)</span>
              <input
                value={pisoDepto}
                onChange={(e) => setPisoDepto(e.target.value)}
                className={campo}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Localidad
              <input
                value={localidad}
                onChange={(e) => setLocalidad(e.target.value)}
                className={campo}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Provincia
              <select
                value={provincia}
                onChange={(e) => setProvincia(e.target.value)}
                className={campo}
              >
                <option value="">Elegí una</option>
                {PROVINCIAS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Código postal
              <input
                value={codigoPostal}
                onChange={(e) => setCodigoPostal(e.target.value)}
                inputMode="numeric"
                className={campo}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">
              Algo más para el que entrega{" "}
              <span className="font-normal text-foreground/75">(opcional)</span>
              <input value={notas} onChange={(e) => setNotas(e.target.value)} className={campo} />
            </label>
            {cotizacion && !cotizacion.sePuede && (
              <p className="sm:col-span-2 text-sm font-semibold text-amber-700">
                {cotizacion.motivo}
              </p>
            )}
            {cotizacion?.sePuede && (
              <p className="sm:col-span-2 text-sm text-foreground/75">{cotizacion.porque}</p>
            )}
          </div>
        )}
      </section>

      {/* ------------------------------------------------- a nombre de */}
      <section className="rounded-3xl border border-rotary-ink/10 bg-white p-5 flex flex-col gap-2 text-sm">
        <h2 className="font-extrabold">A nombre tuyo</h2>
        <p className="text-foreground/80">
          {comprador.nombre} · DNI {comprador.documento} · {comprador.telefono} ·{" "}
          {comprador.email}
        </p>
        <p className="text-xs text-foreground/75">
          Sale de tu cuenta.{" "}
          <Link href="/mi-cuenta" className="text-rotary-azure hover:underline">
            Corregirlo
          </Link>
        </p>
      </section>

      {/* --------------------------------------------------- con que paga */}
      <section className="rounded-3xl border border-rotary-ink/10 bg-white p-5 flex flex-col gap-3">
        <h2 className="font-extrabold">Con qué pagás</h2>
        {!aceptaTransferencia && !aceptaMercadoPago && (
          <p className="rounded-2xl border-2 border-amber-600 bg-amber-50 text-amber-900 px-4 py-3 text-sm">
            {vendedor.nombre} todavía no tiene cargada ninguna forma de cobrar, así que la
            compra no se puede terminar. Escribile y avisale: su contacto está más abajo.
          </p>
        )}
        {aceptaTransferencia && (
          <Opcion
            valor="TRANSFERENCIA"
            elegido={medioPago}
            onElegir={setMedioPago}
            titulo="Transferencia"
            detalle="Sin recargo. Te damos el alias al terminar, subís el comprobante y el club lo confirma."
          />
        )}
        {aceptaMercadoPago && (
          <Opcion
            valor="MERCADO_PAGO"
            elegido={medioPago}
            onElegir={setMedioPago}
            titulo="Mercado Pago"
            detalle={
              recargoPorciento > 0
                ? `Se acredita solo. Tiene ${recargoPorciento}% de recargo, que es lo que cobra Mercado Pago.`
                : "Se acredita solo."
            }
          />
        )}
      </section>

      {/* ------------------------------------------------------ el total */}
      <AvisoPolioPlus porciento={polioPorciento} chapita={chapita} />

      <section className="rounded-3xl border-2 border-rotary-azure bg-white p-5 flex flex-col gap-2">
        <Renglon que="Productos" cuanto={grupo.subtotalArs} />
        {descuento && (
          <Renglon
            que={`${descuento.nombre} (−${descuento.porciento}%)`}
            cuanto={descuento.montoArs}
            resta
          />
        )}
        {modo === "ENVIO_DOMICILIO" && (
          <Renglon
            que="Envío"
            cuanto={envioArs}
            /*
             * Sin cotizacion todavia no se sabe: decir "sin cargo" se lee
             * como que el envio es gratis, y el total de abajo seria el
             * precio final que la ley obliga a mostrar, pero no lo es.
             */
            enVezDelMonto={
              cotizacion === null
                ? "falta tu código postal"
                : !cotizacion.sePuede
                  ? "no se puede calcular"
                  : undefined
            }
          />
        )}
        {recargoArs > 0 && <Renglon que="Recargo de Mercado Pago" cuanto={recargoArs} />}
        <div className="flex justify-between items-baseline border-t border-rotary-ink/15 pt-2 mt-1">
          <span className="font-extrabold">Total</span>
          <span className="text-2xl font-extrabold text-rotary-azure">{pesos(totalArs)}</span>
        </div>
        {modo === "ENVIO_DOMICILIO" && cotizacion?.sePuede !== true && (
          <p className="text-xs text-foreground/75">Falta sumarle el envío.</p>
        )}
      </section>

      <DatosDelVendedor v={vendedor} />

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={acepto}
          onChange={(e) => setAcepto(e.target.checked)}
          className="mt-1 size-4 accent-rotary-azure"
        />
        <span className="text-pretty">
          Leí y acepto las{" "}
          <Link href="/terminos" target="_blank" className="text-rotary-azure underline">
            condiciones de compra
          </Link>
          : quién me vende, el precio final con el envío incluido y que tengo 10 días corridos
          para arrepentirme desde que lo recibo.
        </span>
      </label>

      {error && (
        <p role="alert" className="rounded-2xl border-2 border-red-700 bg-red-50 text-red-900 px-4 py-3 text-sm font-semibold">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={!sePuedeComprar}
        onClick={() => void comprar()}
        className="bg-rotary-azure text-white font-bold px-6 py-4 rounded-full text-lg hover:bg-rotary-azure-dark disabled:opacity-50"
      >
        {trabajando
          ? "Un momento…"
          : medioPago === "MERCADO_PAGO"
            ? "Pagar con Mercado Pago"
            : "Hacer el pedido"}
      </button>

      <Link href="/carrito" className="text-sm font-semibold text-rotary-azure hover:underline">
        ← Volver al carrito
      </Link>
    </div>
  );
}

function Renglon({
  que,
  cuanto,
  enVezDelMonto,
  resta,
}: {
  que: string;
  cuanto: number;
  /** Lo que va en lugar del monto cuando todavia no hay monto. */
  enVezDelMonto?: string;
  /** Un renglon que baja el total: se escribe en positivo con un menos. */
  resta?: boolean;
}) {
  return (
    <div className="flex justify-between items-baseline gap-4 text-sm">
      <span className="text-foreground/80">{que}</span>
      {enVezDelMonto ? (
        <span className="text-right text-foreground/75">{enVezDelMonto}</span>
      ) : resta ? (
        <span className="font-bold text-rotary-azure">− {pesos(cuanto)}</span>
      ) : (
        <span className="font-bold">{cuanto === 0 ? "sin cargo" : pesos(cuanto)}</span>
      )}
    </div>
  );
}

function Opcion<T extends string>({
  valor,
  elegido,
  onElegir,
  titulo,
  detalle,
}: {
  valor: T;
  elegido: T | null;
  onElegir: (v: T) => void;
  titulo: string;
  detalle: string;
}) {
  const puesto = valor === elegido;
  return (
    <button
      type="button"
      onClick={() => onElegir(valor)}
      aria-pressed={puesto}
      className={`text-left rounded-2xl border-2 px-4 py-3 transition ${
        puesto ? "border-rotary-azure bg-rotary-azure/5" : "border-rotary-ink/15 hover:border-rotary-azure/50"
      }`}
    >
      <span className="block font-bold">{titulo}</span>
      <span className="block text-sm text-foreground/75 text-pretty">{detalle}</span>
    </button>
  );
}

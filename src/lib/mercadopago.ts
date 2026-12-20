import { prisma } from "@/lib/prisma";
import type { CadenaTitular } from "@/lib/titular";
import { cifrar, descifrar } from "@/lib/secreto";
import { raffleConfig } from "@/lib/config";

/**
 * Cobrar con Mercado Pago, con la cuenta de cada rifa.
 *
 * La idea de fondo: **la plata nunca pasa por una cuenta nuestra.** Cada
 * club autoriza la aplicacion del distrito (OAuth) y desde ahi el sitio
 * puede crear cobros *a nombre del club*, que caen en la cuenta del club.
 * Dos rifas de dos clubes distintos pueden estar vendiendo el mismo dia y
 * cada una cobra en su cuenta.
 *
 * La alternativa —cobrar todo en una cuenta del distrito y repartir
 * despues— seria mucho mas facil de programar y un problema contable para
 * el distrito, que pasaria a recibir plata que no es suya. Por eso no se
 * hizo asi.
 */

/*
 * La API de MP. MP_API_BASE existe para poder probar el webhook contra un
 * servidor de mentira, y **se ignora en produccion a proposito**: una
 * variable mal puesta en Vercel mandaria los tokens de los clubes a otro
 * lado, y eso no puede depender de que nadie se equivoque.
 */
const API =
  process.env.NODE_ENV !== "production" && process.env.MP_API_BASE
    ? process.env.MP_API_BASE
    : "https://api.mercadopago.com";

/*
 * El authorize es del dominio argentino a proposito. MP tiene uno por
 * pais y si se usa el de otro, el club ve la pantalla de otro pais y la
 * autorizacion no vale.
 */
const AUTORIZAR = "https://auth.mercadopago.com.ar/authorization";

/** Cuanto antes de que venza el token se lo renueva. */
const MARGEN_DIAS = 15;

export function hayAplicacion(): boolean {
  return Boolean(process.env.MP_CLIENT_ID && process.env.MP_CLIENT_SECRET);
}

function credenciales() {
  const id = process.env.MP_CLIENT_ID;
  const secreto = process.env.MP_CLIENT_SECRET;
  if (!id || !secreto) {
    throw new Error(
      "Faltan MP_CLIENT_ID y MP_CLIENT_SECRET: hay que crear la aplicacion en el panel de desarrolladores de Mercado Pago."
    );
  }
  return { id, secreto };
}

/** A donde vuelve MP despues de que el club autoriza. */
export function urlDeVuelta(): string {
  return `${raffleConfig.siteUrl}/api/mercadopago/autorizar`;
}

/**
 * La pantalla de MP donde el club autoriza.
 *
 * El `state` no es decorativo: es lo que ata la vuelta de MP a la persona
 * que apreto el boton. Sin el, cualquiera podria hacerle abrir a un admin
 * un enlace de vuelta con *su* codigo y quedarse con la campaña.
 */
export function urlDeAutorizacion(state: string): string {
  const { id } = credenciales();
  const p = new URLSearchParams({
    client_id: id,
    response_type: "code",
    platform_id: "mp",
    state,
    redirect_uri: urlDeVuelta(),
  });
  return `${AUTORIZAR}?${p}`;
}

/*
 * El `state` que va y vuelve de Mercado Pago.
 *
 * Se cifra con la misma clave que los tokens, que ademas autentica: asi
 * no hace falta guardarlo en ningun lado ni confiar en que vuelva
 * intacto. Lleva la campaña, quien lo pidio y hasta cuando vale.
 *
 * Que lleve el usuario no es de mas. Sin eso, alguien podria hacerle
 * abrir a un admin una URL de vuelta con *su* codigo de autorizacion y
 * quedarse con el cobro de una campaña del distrito.
 */
export function armarEstado(titular: CadenaTitular, usuarioId: number | null): string {
  return cifrar(
    JSON.stringify({ titular, usuarioId, vence: Date.now() + 15 * 60 * 1000 })
  );
}

export function leerEstado(
  state: string
): { titular: CadenaTitular; usuarioId: number | null } | null {
  try {
    const d = JSON.parse(descifrar(state));
    if (typeof d?.titular !== "string" || typeof d?.vence !== "number") return null;
    if (d.vence < Date.now()) return null;
    return { titular: d.titular, usuarioId: d.usuarioId ?? null };
  } catch {
    return null;
  }
}

type Token = {
  accessToken: string;
  refreshToken: string;
  vence: Date;
  mpUserId: string;
};

async function pedirToken(cuerpo: Record<string, string>): Promise<Token> {
  const { id, secreto } = credenciales();
  const respuesta = await fetch(`${API}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ client_id: id, client_secret: secreto, ...cuerpo }),
  });
  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok || !datos?.access_token) {
    // El mensaje de MP se pasa tal cual: cuando esto falla, lo que sirve
    // es su palabra ("invalid_grant", "invalid_client") y no una
    // traduccion nuestra.
    throw new Error(
      `Mercado Pago rechazo la autorizacion (${respuesta.status}): ${
        datos?.message ?? datos?.error ?? "sin detalle"
      }`
    );
  }
  return {
    accessToken: datos.access_token,
    refreshToken: datos.refresh_token,
    // expires_in viene en segundos.
    vence: new Date(Date.now() + Number(datos.expires_in ?? 0) * 1000),
    mpUserId: String(datos.user_id),
  };
}

export const canjearCodigo = (code: string) =>
  pedirToken({ grant_type: "authorization_code", code, redirect_uri: urlDeVuelta() });

const renovar = (refreshToken: string) =>
  pedirToken({ grant_type: "refresh_token", refresh_token: refreshToken });

/** El apodo de la cuenta que autorizo, para mostrarlo en el panel. */
export async function apodoDeCuenta(accessToken: string): Promise<string | null> {
  const r = await fetch(`${API}/users/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!r.ok) return null;
  const datos = await r.json().catch(() => null);
  return datos?.nickname ?? datos?.email ?? null;
}

export type CuentaDeCobro = {
  titular: CadenaTitular;
  mpUserId: string;
  apodo: string | null;
  accessToken: string;
  /** Lo que se le suma al precio al pagar por MP. 0 = la rifa lo absorbe. */
  recargoPorciento: number;
};

/**
 * La cuenta con la que cobra una campaña, con el token ya usable.
 *
 * Renueva el token **antes** de que venza, no cuando ya fallo: un cobro
 * que se cae porque el token vencio es una venta perdida y nadie se
 * enteraria hasta que alguien revise por que no entro la plata.
 */
export async function cuentaDeCobro(titular: CadenaTitular): Promise<CuentaDeCobro | null> {
  const fila = await prisma.cuentaMercadoPago.findUnique({ where: { titular } });
  if (!fila) return null;

  let accessToken = descifrar(fila.accessToken);
  const limite = new Date(Date.now() + MARGEN_DIAS * 24 * 60 * 60 * 1000);

  if (fila.vencimientoToken < limite) {
    const token = await renovar(descifrar(fila.refreshToken));
    await prisma.cuentaMercadoPago.update({
      where: { titular },
      data: {
        accessToken: cifrar(token.accessToken),
        refreshToken: cifrar(token.refreshToken),
        vencimientoToken: token.vence,
      },
    });
    accessToken = token.accessToken;
  }

  return {
    // El cast es seguro: la fila se busco por este mismo titular.
    titular: fila.titular as CadenaTitular,
    mpUserId: fila.mpUserId,
    apodo: fila.apodo,
    accessToken,
    recargoPorciento: Number(fila.recargoPorciento),
  };
}

/**
 * Si una rifa acepta Mercado Pago y con cuanto recargo.
 *
 * Es lo que pregunta la pantalla publica de compra. No descifra ni renueva
 * nada a proposito: `cuentaDeCobro` puede salir a hablar con MP para
 * renovar el token, y eso no puede pasar en una pagina que abre cualquiera.
 */
export async function comoCobra(
  titular: CadenaTitular
): Promise<{ aceptaMercadoPago: boolean; recargoPorciento: number }> {
  const fila = await prisma.cuentaMercadoPago.findUnique({
    where: { titular },
    select: { recargoPorciento: true },
  });
  return {
    aceptaMercadoPago: Boolean(fila),
    recargoPorciento: fila ? Number(fila.recargoPorciento) : 0,
  };
}

/** Lo que el panel necesita saber sin tener que descifrar ningun token. */
export async function cuentasConectadas() {
  const filas = await prisma.cuentaMercadoPago.findMany({ orderBy: { titular: "asc" } });
  return filas.map((c) => ({
    titular: c.titular,
    mpUserId: c.mpUserId,
    apodo: c.apodo,
    recargoPorciento: Number(c.recargoPorciento),
    conectadaPor: c.conectadaPor,
    conectadaAt: c.conectadaAt,
    vencimientoToken: c.vencimientoToken,
  }));
}

export async function guardarCuenta(opciones: {
  titular: CadenaTitular;
  token: Token;
  apodo: string | null;
  quien: string;
}) {
  const { titular, token, apodo, quien } = opciones;
  const datos = {
    mpUserId: token.mpUserId,
    apodo,
    accessToken: cifrar(token.accessToken),
    refreshToken: cifrar(token.refreshToken),
    vencimientoToken: token.vence,
  };
  await prisma.cuentaMercadoPago.upsert({
    where: { titular },
    // Al reconectar se deja el recargo como estaba: es una decision de
    // quien arma la rifa y no tiene nada que ver con el token.
    update: { ...datos, editadaPor: quien, editadaAt: new Date() },
    create: { titular, ...datos, conectadaPor: quien },
  });
}

/**
 * Crea el cobro en MP y devuelve a donde hay que mandar al comprador.
 *
 * Se excluyen los pagos en efectivo (Rapipago, Pago Facil) y los cajeros:
 * quedan pendientes dias y mientras tanto los numeros estarian reservados
 * sin que nadie sepa si se van a pagar. En una rifa con fecha de sorteo
 * eso no sirve. Tambien se fija una sola cuota, que es lo que mantiene la
 * comision en el piso.
 */
export async function crearPreferencia(opciones: {
  cuenta: CuentaDeCobro;
  ordenId: number;
  titulo: string;
  monto: number;
  nombre: string;
  email: string;
  vence: Date;
  /**
   * Que es lo que se esta cobrando. Por omision es una orden de la rifa,
   * que es como nacio esto; la tienda manda "pedido", las entradas de un
   * evento mandan "inscripcion", y el webhook sabe en que tabla buscar.
   * Sin esto, el id 7 de un pedido y el id 7 de una orden serian el mismo
   * `external_reference` y el aviso acreditaria la que encontrara
   * primero.
   */
  tipo?: "orden" | "pedido" | "inscripcion";
  /** A donde vuelve el comprador. Por omision, el comprobante de la orden. */
  volverA?: string;
}): Promise<{ id: string; irA: string }> {
  const { cuenta, ordenId, titulo, monto, nombre, email, vence } = opciones;
  const tipo = opciones.tipo ?? "orden";
  const base = raffleConfig.siteUrl;
  const vuelve = `${base}${opciones.volverA ?? `/orden/${ordenId}`}`;
  // La rifa quedo con el numero pelado porque ya habia pagos hechos asi.
  const referencia = tipo === "orden" ? String(ordenId) : `${tipo}:${ordenId}`;

  const respuesta = await fetch(`${API}/checkout/preferences`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cuenta.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      items: [
        {
          id: String(ordenId),
          title: titulo,
          quantity: 1,
          unit_price: monto,
          currency_id: "ARS",
        },
      ],
      // Con esto el webhook sabe de que orden habla el pago. Es la unica
      // forma de atarlos: el id de MP se conoce despues.
      external_reference: referencia,
      payer: { name: nombre, email },
      back_urls: { success: vuelve, pending: vuelve, failure: vuelve },
      auto_return: "approved",
      notification_url: `${base}/api/mercadopago/webhook`,
      payment_methods: {
        excluded_payment_types: [{ id: "ticket" }, { id: "atm" }],
        installments: 1,
      },
      expires: true,
      expiration_date_to: vence.toISOString(),
    }),
  });

  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok || !datos?.id) {
    throw new Error(
      `Mercado Pago no acepto el cobro (${respuesta.status}): ${
        datos?.message ?? "sin detalle"
      }`
    );
  }
  return { id: String(datos.id), irA: datos.init_point };
}

export type PagoDeMp = {
  id: string;
  estado: string;
  monto: number;
  /** El numero de orden de la rifa, o null si el pago no es de una. */
  ordenId: number | null;
  /** El numero de pedido de la tienda, o null si el pago no es de uno. */
  pedidoId: number | null;
  /** El numero de inscripcion a un evento, o null si el pago no es de una. */
  inscripcionId: number | null;
  cobradoPor: string | null;
};

/**
 * Le pregunta a MP por un pago.
 *
 * **Este es el unico lugar del que sale la verdad sobre un pago.** La
 * vuelta del comprador al sitio no sirve como prueba: es una URL que
 * cualquiera puede escribir a mano con el numero de orden de otro.
 */
export async function traerPago(
  accessToken: string,
  pagoId: string
): Promise<PagoDeMp | null> {
  const r = await fetch(`${API}/v1/payments/${encodeURIComponent(pagoId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!r.ok) return null;
  const d = await r.json().catch(() => null);
  if (!d?.id) return null;

  const cruda = String(d.external_reference ?? "");
  const dePedido = /^pedido:(\d+)$/.exec(cruda);
  const deInscripcion = /^inscripcion:(\d+)$/.exec(cruda);
  const deOrden = Number(cruda);
  const conPrefijo = Boolean(dePedido || deInscripcion);
  return {
    id: String(d.id),
    estado: String(d.status),
    monto: Number(d.transaction_amount),
    ordenId: !conPrefijo && Number.isInteger(deOrden) && cruda !== "" ? deOrden : null,
    pedidoId: dePedido ? Number(dePedido[1]) : null,
    inscripcionId: deInscripcion ? Number(deInscripcion[1]) : null,
    cobradoPor: d.collector_id != null ? String(d.collector_id) : null,
  };
}

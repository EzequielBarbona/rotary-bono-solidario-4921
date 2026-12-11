import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { raffleConfig } from "@/lib/config";

/*
 * Entrar con Google.
 *
 * A mano y sin libreria, como el OAuth de Mercado Pago: son dos pedidos
 * HTTP y una cuenta de validaciones, y una libreria de autenticacion
 * traeria su propio modelo de usuarios y sesiones justo donde ya hay uno
 * que funciona y guarda las sesiones en la base.
 *
 * Tres decisiones que no son obvias:
 *
 * **La cuenta se reconoce por el `sub` de Google, no por el correo.** El
 * `sub` no cambia nunca; el correo si. Atar la cuenta al correo seria
 * perderla el dia que la persona lo cambia, y peor: en un dominio propio
 * —los clubes usan varios— ese correo puede quedar libre y terminar en
 * manos de otro, que entraria a la cuenta del anterior.
 *
 * **El correo solo se usa una vez, para enganchar.** Si alguien ya tiene
 * cuenta del panel con ese correo y entra con Google por primera vez, se
 * enganchan las dos en vez de crear una cuenta nueva: es la misma
 * persona, y dos cuentas significan permisos en una y compras en la
 * otra. Pero solo si Google dice que el correo esta verificado; si no,
 * cualquiera que ponga ese correo en su cuenta de Google se quedaria con
 * los permisos del otro.
 *
 * **El id_token no se verifica con la firma de Google** y esta bien: no
 * llega por el navegador sino de contestar nosotros al endpoint de
 * token, por TLS y con nuestro secreto. Es lo que el propio OpenID
 * Connect permite para este caso. Igual se chequean `aud`, `iss` y
 * `exp`, que es lo que atrapa un token de otra aplicacion.
 */

const AUTORIZAR = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";

/** Si estan las credenciales. Sin ellas el boton de Google no se dibuja. */
export const hayGoogle = (): boolean =>
  Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/**
 * A donde vuelve Google. Tiene que coincidir **exactamente** con la que
 * se carga en la consola de Google Cloud, incluido el http de local.
 */
export const urlDeVuelta = (): string =>
  `${(process.env.NEXT_PUBLIC_SITE_URL ?? raffleConfig.siteUrl).replace(/\/$/, "")}/api/entrar/google/vuelta`;

/** La cookie que prueba que el que vuelve es el que se fue. Diez minutos. */
export const COOKIE_ESTADO = "google_estado";

export const OPCIONES_ESTADO = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  // Lax y no Strict: la vuelta la hace Google con un redirect desde otro
  // sitio, y con Strict el navegador no manda la cookie y no se puede
  // entrar.
  sameSite: "lax" as const,
  path: "/",
  maxAge: 10 * 60,
};

/**
 * El `state` que va y vuelve: un azar que se compara con la cookie, y a
 * donde mandar a la persona cuando termine.
 *
 * El azar es lo que evita que alguien arme un link de vuelta con su
 * propio `code` y deje al que lo abre dentro de **su** cuenta. Y va en
 * la cookie y no cifrado porque no hace falta guardar nada: alcanza con
 * que los dos lados tengan el mismo valor.
 */
export function armarEstado(volverA: string): { state: string; azar: string } {
  const azar = randomBytes(24).toString("base64url");
  return { state: `${azar}.${Buffer.from(volverA).toString("base64url")}`, azar };
}

export function leerEstado(
  state: string | null,
  azarDeLaCookie: string | null | undefined
): { volverA: string } | null {
  if (!state || !azarDeLaCookie) return null;
  const corte = state.indexOf(".");
  if (corte < 1) return null;
  const azar = state.slice(0, corte);

  // Comparacion de largo fijo: el hash iguala los tamaños y evita que el
  // tiempo de la comparacion cuente de a cuantos caracteres se acerto.
  const a = createHash("sha256").update(azar).digest();
  const b = createHash("sha256").update(azarDeLaCookie).digest();
  if (!timingSafeEqual(a, b)) return null;

  const volverA = Buffer.from(state.slice(corte + 1), "base64url").toString();
  return { volverA: destinoSeguro(volverA) };
}

/**
 * Que la vuelta sea a una pantalla de este sitio.
 *
 * Sin esto, `?volverA=https://otro-sitio` convierte al login en un
 * trampolin: la persona ve el dominio de Rotary, aprueba, y termina en
 * otro lado. Dos barras al principio tambien son una direccion de
 * afuera ("//otro-sitio"), que es el caso que se olvida siempre.
 */
export function destinoSeguro(destino: string | null | undefined): string {
  if (!destino) return "/mi-cuenta";
  if (!destino.startsWith("/") || destino.startsWith("//")) return "/mi-cuenta";
  return destino;
}

/** La pantalla de Google a la que se manda a la persona. */
export function urlDeAutorizacion(state: string): string {
  const url = new URL(AUTORIZAR);
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!);
  url.searchParams.set("redirect_uri", urlDeVuelta());
  url.searchParams.set("response_type", "code");
  // Lo minimo: quien es y como se llama. Nada de contactos ni de correo.
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  // Que muestre el selector aunque ya haya una sesion de Google abierta:
  // en el celular del club suele haber dos cuentas y la que viene puesta
  // no es la de la persona que esta por entrar.
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

export type Identidad = {
  sujeto: string;
  email: string | null;
  emailVerificado: boolean;
  nombre: string | null;
  foto: string | null;
};

/** Canjea el codigo por la identidad. Tira si algo no cuadra. */
export async function identidadDelCodigo(code: string): Promise<Identidad> {
  const respuesta = await fetch(TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: urlDeVuelta(),
      grant_type: "authorization_code",
    }),
  });
  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok || !datos?.id_token) {
    throw new Error(
      `Google no entregó la identidad (${datos?.error ?? respuesta.status}).`
    );
  }

  const partes = String(datos.id_token).split(".");
  if (partes.length !== 3) throw new Error("El id_token de Google no se entiende.");
  const cuerpo = JSON.parse(Buffer.from(partes[1], "base64url").toString());

  if (cuerpo.aud !== process.env.GOOGLE_CLIENT_ID) {
    throw new Error("Ese token no es para esta aplicación.");
  }
  if (!["accounts.google.com", "https://accounts.google.com"].includes(cuerpo.iss)) {
    throw new Error("Ese token no lo emitió Google.");
  }
  if (typeof cuerpo.exp !== "number" || cuerpo.exp * 1000 < Date.now()) {
    throw new Error("Ese token ya venció.");
  }
  if (!cuerpo.sub) throw new Error("Google no dijo quién es.");

  return {
    sujeto: String(cuerpo.sub),
    email: cuerpo.email ? String(cuerpo.email).toLowerCase() : null,
    emailVerificado: cuerpo.email_verified === true,
    nombre: cuerpo.name ? String(cuerpo.name) : null,
    foto: cuerpo.picture ? String(cuerpo.picture) : null,
  };
}

export type Entrada = {
  usuarioId: number;
  /** Para saber si hay que mandarla a completar quien es. */
  reciencreada: boolean;
  /** Se engancho con una cuenta que ya existia con ese correo. */
  enganchada: boolean;
  nombre: string;
};

/**
 * De una identidad de Google a una cuenta del sitio.
 *
 * Tres caminos, en este orden: la cuenta de Google ya esta enganchada;
 * hay una cuenta con ese correo (verificado) y se enganchan; no hay
 * nada y se crea una.
 */
export async function entrarConGoogle(identidad: Identidad): Promise<Entrada> {
  const yaEsta = await prisma.cuentaExterna.findUnique({
    where: { proveedor_sujeto: { proveedor: "google", sujeto: identidad.sujeto } },
    select: { id: true, usuario: { select: { id: true, nombre: true, activo: true } } },
  });

  if (yaEsta) {
    if (!yaEsta.usuario.activo) throw new Error("Esa cuenta está dada de baja.");
    await prisma.cuentaExterna.update({
      where: { id: yaEsta.id },
      data: {
        ultimoIngresoAt: new Date(),
        email: identidad.email,
        nombre: identidad.nombre,
        foto: identidad.foto,
      },
    });
    return {
      usuarioId: yaEsta.usuario.id,
      reciencreada: false,
      enganchada: false,
      nombre: yaEsta.usuario.nombre,
    };
  }

  const porCorreo =
    identidad.email && identidad.emailVerificado
      ? await prisma.usuario.findUnique({
          where: { email: identidad.email },
          select: { id: true, nombre: true, activo: true },
        })
      : null;

  if (porCorreo) {
    if (!porCorreo.activo) throw new Error("Esa cuenta está dada de baja.");
    await prisma.cuentaExterna.create({
      data: {
        usuarioId: porCorreo.id,
        proveedor: "google",
        sujeto: identidad.sujeto,
        email: identidad.email,
        nombre: identidad.nombre,
        foto: identidad.foto,
        ultimoIngresoAt: new Date(),
      },
    });
    return {
      usuarioId: porCorreo.id,
      reciencreada: false,
      enganchada: true,
      nombre: porCorreo.nombre,
    };
  }

  /*
   * Cuenta nueva: sin nombre de usuario y sin contraseña. No arranca con
   * ningun permiso ni con ninguna pertenencia, asi que lo unico que abre
   * es lo que ya era publico mas sus propias compras. Lo demas se lo da
   * despues una persona.
   */
  const creada = await prisma.usuario.create({
    data: {
      nombre: identidad.nombre?.trim() || identidad.email || "Sin nombre",
      email: identidad.email,
      creadoPor: "google",
      externas: {
        create: {
          proveedor: "google",
          sujeto: identidad.sujeto,
          email: identidad.email,
          nombre: identidad.nombre,
          foto: identidad.foto,
          ultimoIngresoAt: new Date(),
        },
      },
    },
    select: { id: true, nombre: true },
  });

  return {
    usuarioId: creada.id,
    reciencreada: true,
    enganchada: false,
    nombre: creada.nombre,
  };
}

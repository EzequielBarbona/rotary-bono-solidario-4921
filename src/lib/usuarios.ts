import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  claveProvisoria,
  hashearClave,
  motivoClaveDebil,
  verificarClave,
} from "@/lib/clave";
import { esPermiso, type Permiso } from "@/lib/permisos";
import { cerrarTodasLasSesiones } from "@/lib/sesion-usuario";

/*
 * Las cuentas del panel: alta, baja, claves y el ingreso.
 *
 * Lo que decide quien ve que son los permisos (src/lib/permisos.ts); aca
 * esta lo otro: como se guarda una persona, como se comprueba que es
 * quien dice, y los frenos para que el panel no se pueda abrir probando.
 */

/*
 * Cinco intentos seguidos y la cuenta se cierra un rato. La cuenta de
 * intentos no se reinicia con el bloqueo: se sigue sumando, y el castigo
 * crece. Asi el que se equivoco dos veces no espera nada y el que esta
 * probando claves se queda afuera cada vez mas tiempo.
 */
const INTENTOS_ANTES_DE_BLOQUEAR = 5;

/** Cuanto dura el bloqueo segun cuantos intentos fallidos lleva. */
function minutosDeBloqueo(intentosFallidos: number): number {
  if (intentosFallidos < INTENTOS_ANTES_DE_BLOQUEAR) return 0;
  if (intentosFallidos < 10) return 15;
  if (intentosFallidos < 20) return 60;
  return 240;
}

/**
 * El usuario, siempre igual.
 *
 * Minuscula y sin espacios alrededor: el teclado del celular pone
 * mayuscula a la primera letra sin que nadie se lo pida, y una persona
 * que no puede entrar porque su teclado escribio "Jperez" es una llamada
 * al telefono de soporte.
 */
export const normalizarUsuario = (texto: string) =>
  texto.trim().toLowerCase().replace(/\s+/g, "");

export const normalizarEmail = (texto: string) => texto.trim().toLowerCase();

/** Si el usuario tiene una forma que podamos guardar. */
export function motivoUsuarioInvalido(usuario: string): string | null {
  if (usuario.length < 3) return "El usuario tiene que tener al menos 3 caracteres.";
  if (usuario.length > 40) return "El usuario no puede pasar de 40 caracteres.";
  if (!/^[a-z0-9._-]+$/.test(usuario)) {
    return "El usuario solo puede llevar letras sin acento, números, puntos, guiones y guiones bajos.";
  }
  return null;
}

/*
 * Un hash senuelo, de una clave al azar que nadie conoce.
 *
 * Cuando alguien prueba un usuario que no existe, se verifica la clave
 * contra este hash igual. Sin eso, el usuario inexistente contesta al
 * instante y el que existe tarda los 150 ms de scrypt: midiendo el
 * tiempo se puede ir armando la lista de quien tiene cuenta, que es el
 * primer paso de cualquier intento serio.
 *
 * Se calcula una vez por proceso y a pedido, para no dejar un hash
 * escrito en un repositorio publico ni pagar el costo en cada arranque.
 */
let senuelo: Promise<string> | null = null;
const hashSenuelo = () => (senuelo ??= hashearClave(randomBytes(32).toString("hex")));

export type ResultadoIngreso =
  | { ok: true; usuarioId: number; debeCambiarClave: boolean }
  | { ok: false; motivo: string; bloqueadaHasta?: Date };

/**
 * Comprueba usuario y clave.
 *
 * Acepta el usuario o el correo: el que entra una vez por mes se acuerda
 * de su correo y no de su nombre de usuario.
 *
 * El mensaje de error es el mismo para "no existe" y para "clave
 * incorrecta" a proposito. Contestar "ese usuario no existe" le dice al
 * que esta probando cuales si existen, y deja la mitad del trabajo hecho.
 */
export async function ingresar(
  identificador: string,
  clave: string
): Promise<ResultadoIngreso> {
  const generico = { ok: false as const, motivo: "Usuario o contraseña incorrectos." };

  const buscado = identificador.trim().toLowerCase();
  if (!buscado || !clave) return generico;

  const persona = await prisma.usuario.findFirst({
    where: {
      OR: [{ usuario: normalizarUsuario(buscado) }, { email: buscado }],
    },
  });

  // No existe: se gasta el mismo tiempo que si existiera, y se contesta igual.
  if (!persona) {
    await verificarClave(clave, await hashSenuelo());
    return generico;
  }

  /*
   * La cuenta dada de baja se trata como las demas: mismo mensaje y mismo
   * tiempo. Decir "esa cuenta esta inactiva" confirma que existe.
   */
  if (!persona.activo) {
    await verificarClave(clave, await hashSenuelo());
    return generico;
  }

  // Bloqueada: no se verifica la clave, asi el bloqueo tambien sirve para
  // no gastar CPU en el que esta probando.
  if (persona.bloqueadoHasta && persona.bloqueadoHasta > new Date()) {
    return {
      ok: false,
      motivo: "Demasiados intentos fallidos. Probá de nuevo más tarde.",
      bloqueadaHasta: persona.bloqueadoHasta,
    };
  }

  /*
   * La cuenta que entra con Google no tiene contraseña guardada. Se
   * contesta lo mismo que a una clave equivocada, y se gasta el mismo
   * tiempo contra un hash señuelo: si contestara distinto, probar
   * contraseñas seria la forma de averiguar quien entra con Google.
   */
  if (!persona.claveHash) {
    await verificarClave(clave, await hashSenuelo());
    return generico;
  }

  const { valida, conviene_rehashear } = await verificarClave(clave, persona.claveHash);

  if (!valida) {
    const intentos = persona.intentosFallidos + 1;
    const minutos = minutosDeBloqueo(intentos);
    await prisma.usuario.update({
      where: { id: persona.id },
      data: {
        intentosFallidos: intentos,
        bloqueadoHasta:
          minutos > 0 ? new Date(Date.now() + minutos * 60_000) : persona.bloqueadoHasta,
      },
    });
    return generico;
  }

  await prisma.usuario.update({
    where: { id: persona.id },
    data: {
      intentosFallidos: 0,
      bloqueadoHasta: null,
      ultimoIngresoAt: new Date(),
      /*
       * Si el hash quedo con parametros viejos se lo vuelve a guardar
       * ahora, que es el unico momento en que tenemos la clave en la mano.
       * Asi subir el costo de scrypt no obliga a resetearle la clave a
       * nadie: cada uno se actualiza la proxima vez que entra.
       */
      ...(conviene_rehashear ? { claveHash: await hashearClave(clave) } : {}),
    },
  });

  return { ok: true, usuarioId: persona.id, debeCambiarClave: persona.debeCambiarClave };
}

/**
 * Alguien se crea su propia cuenta desde el sitio.
 *
 * Es distinto del alta del panel y no es el mismo camino con un
 * parametro: aca la persona **elige** su contraseña (nadie se la dicta,
 * asi que no hay provisoria que cambiar), no hay nombre de usuario que
 * inventar —se entra con el correo— y no se le da ningun permiso. El
 * correo si es obligatorio: es con lo que entra, y es lo que engancha
 * esta cuenta con la de Google el dia que use ese boton.
 *
 * No declara pertenencia: eso se pregunta despues, en su cuenta. Pedir
 * club y rama antes de dejar entrar es la pantalla que se abandona.
 */
export async function registrarse(datos: {
  nombre: string;
  email: string;
  clave: string;
}): Promise<{ ok: true; usuarioId: number } | { ok: false; motivo: string }> {
  const nombre = datos.nombre.trim();
  if (nombre.length < 2) return { ok: false, motivo: "Falta tu nombre y apellido." };

  const email = normalizarEmail(datos.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, motivo: "Ese correo no tiene forma de correo." };
  }

  const debil = motivoClaveDebil(datos.clave, [nombre, email]);
  if (debil) return { ok: false, motivo: debil };

  const tomado = await prisma.usuario.findUnique({
    where: { email },
    select: { id: true },
  });
  if (tomado) {
    /*
     * Se dice que ya existe en vez de callar. Es un correo que la
     * persona acaba de escribir y que es suyo: lo util es mandarla a
     * entrar, y esconderlo no protege nada que el "olvidé mi
     * contraseña" no vaya a contar igual.
     */
    return {
      ok: false,
      motivo: "Ya hay una cuenta con ese correo. Entrá con tu contraseña o con Google.",
    };
  }

  const creada = await prisma.usuario.create({
    data: {
      nombre,
      email,
      claveHash: await hashearClave(datos.clave),
      creadoPor: "registro",
    },
    select: { id: true },
  });

  return { ok: true, usuarioId: creada.id };
}

/**
 * Da de alta una cuenta y devuelve la clave provisoria.
 *
 * La clave la genera el sistema y no la elige quien da el alta: la que
 * elige otro por vos es la que te dicta por telefono, la que queda en un
 * WhatsApp y la que nadie cambia nunca. Esta viene con
 * `debeCambiarClave`, asi que vive hasta el primer ingreso.
 */
export async function crearUsuario(datos: {
  usuario: string;
  nombre: string;
  email?: string | null;
  permisos: { permiso: Permiso; alcance: string }[];
  creadoPor: string;
}): Promise<
  { ok: true; usuarioId: number; clave: string } | { ok: false; motivo: string }
> {
  const usuario = normalizarUsuario(datos.usuario);
  const malUsuario = motivoUsuarioInvalido(usuario);
  if (malUsuario) return { ok: false, motivo: malUsuario };

  const nombre = datos.nombre.trim();
  if (nombre.length < 2) return { ok: false, motivo: "Falta el nombre de la persona." };

  const email = datos.email?.trim() ? normalizarEmail(datos.email) : null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, motivo: "Ese correo no tiene forma de correo." };
  }

  const tomado = await prisma.usuario.findFirst({
    where: { OR: [{ usuario }, ...(email ? [{ email }] : [])] },
    select: { usuario: true, email: true },
  });
  if (tomado) {
    return {
      ok: false,
      motivo:
        tomado.usuario === usuario
          ? `Ya hay una cuenta con el usuario "${usuario}".`
          : "Ya hay una cuenta con ese correo.",
    };
  }

  const clave = claveProvisoria();
  const creada = await prisma.usuario.create({
    data: {
      usuario,
      nombre,
      email,
      claveHash: await hashearClave(clave),
      debeCambiarClave: true,
      creadoPor: datos.creadoPor,
      permisos: {
        create: datos.permisos
          .filter((p) => esPermiso(p.permiso))
          .map((p) => ({
            permiso: p.permiso,
            alcance: p.alcance,
            otorgadoPor: datos.creadoPor,
          })),
      },
    },
  });

  return { ok: true, usuarioId: creada.id, clave };
}

/**
 * Cambia la clave de alguien que la sabe.
 *
 * Pide la actual aunque haya sesion abierta: una sesion olvidada en una
 * computadora ajena no tiene que poder quedarse con la cuenta.
 *
 * Se exige la actual tambien cuando `debeCambiarClave` esta prendido,
 * porque ahi la actual es la provisoria que le acaban de dar y la tiene a
 * mano.
 */
export async function cambiarClave(
  usuarioId: number,
  claveActual: string,
  claveNueva: string,
  sesionIdQueSigue?: number
): Promise<{ ok: true } | { ok: false; motivo: string }> {
  const persona = await prisma.usuario.findUnique({ where: { id: usuarioId } });
  if (!persona) return { ok: false, motivo: "No existe esa cuenta." };

  /*
   * Sin contraseña guardada, esto es "ponerle una" a la cuenta que hasta
   * hoy entraba solo con Google, y no hay actual que pedir. No se afloja
   * nada: para llegar aca ya hay que tener la sesion abierta, que es
   * justamente lo que prueba la contraseña.
   */
  if (persona.claveHash) {
    const { valida } = await verificarClave(claveActual, persona.claveHash);
    if (!valida) return { ok: false, motivo: "La contraseña actual no es correcta." };
  }

  const debil = motivoClaveDebil(
    claveNueva,
    [persona.usuario, persona.nombre].filter((x): x is string => Boolean(x))
  );
  if (debil) return { ok: false, motivo: debil };

  if (persona.claveHash) {
    const { valida: esLaMisma } = await verificarClave(claveNueva, persona.claveHash);
    if (esLaMisma) {
      return { ok: false, motivo: "La contraseña nueva es igual a la actual." };
    }
  }

  await prisma.usuario.update({
    where: { id: usuarioId },
    data: {
      claveHash: await hashearClave(claveNueva),
      debeCambiarClave: false,
      intentosFallidos: 0,
      bloqueadoHasta: null,
    },
  });

  /*
   * Cambiar la clave cierra las demas sesiones. Es la unica forma de que
   * cambiarla sirva para algo cuando el motivo del cambio es que alguien
   * mas la sabia: si las sesiones viejas siguieran abiertas, el que la
   * sabia sigue adentro. La del que la esta cambiando queda viva.
   */
  await cerrarTodasLasSesiones(usuarioId, sesionIdQueSigue);

  return { ok: true };
}

/**
 * Le da a alguien una clave provisoria nueva y la devuelve.
 *
 * Es el "olvidé mi contraseña" sin depender del correo: una persona con
 * el permiso de administrar usuarios la resetea y le pasa la provisoria.
 * Se eligio asi, y no un link por mail, porque el envio de correo del
 * sitio puede estar sin configurar y una recuperacion que depende de que
 * el mail llegue a destino es una recuperacion que a veces no existe.
 */
export async function resetearClave(
  usuarioId: number
): Promise<{ ok: true; clave: string } | { ok: false; motivo: string }> {
  const persona = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: { id: true },
  });
  if (!persona) return { ok: false, motivo: "No existe esa cuenta." };

  const clave = claveProvisoria();
  await prisma.usuario.update({
    where: { id: usuarioId },
    data: {
      claveHash: await hashearClave(clave),
      debeCambiarClave: true,
      intentosFallidos: 0,
      bloqueadoHasta: null,
    },
  });

  // Todas, sin excepcion: si se reseteo porque la cuenta quedo en manos de
  // otro, las sesiones abiertas son justo lo que hay que cortar.
  await cerrarTodasLasSesiones(usuarioId);

  return { ok: true, clave };
}

/**
 * Reemplaza la lista de permisos de alguien por la que se le pasa.
 *
 * Se reemplaza entera en vez de agregar y quitar de a uno porque el
 * formulario manda el estado completo de las casillas: comparar que
 * cambio es trabajo para mostrarselo a la persona, no para la escritura.
 * Va en una transaccion para que nadie quede con media lista si se corta.
 */
export async function reemplazarPermisos(
  usuarioId: number,
  permisos: { permiso: Permiso; alcance: string }[],
  otorgadoPor: string
) {
  const limpios = permisos.filter((p) => esPermiso(p.permiso));

  return prisma.$transaction(async (tx) => {
    await tx.usuarioPermiso.deleteMany({ where: { usuarioId } });
    if (limpios.length > 0) {
      await tx.usuarioPermiso.createMany({
        data: limpios.map((p) => ({
          usuarioId,
          permiso: p.permiso,
          alcance: p.alcance,
          otorgadoPor,
        })),
        // Dos casillas que resuelven al mismo permiso y alcance no son un
        // error que valga la pena mostrarle a nadie.
        skipDuplicates: true,
      });
    }
  });
}

/**
 * Le agrega permisos a alguien, sin tocar los que ya tenia.
 *
 * El formulario de permisos reemplaza la lista entera, que es lo que
 * corresponde cuando alguien edita casillas. Esto es para lo otro: la
 * persona que da de alta una rifa se queda con los permisos de ventas de
 * **esa** campaña en el mismo momento. Sin eso, el que organiza la rifa
 * la crea y no ve una sola compra hasta que el distrito se acuerde de
 * darle el permiso, que es exactamente el tramite que esta pantalla vino
 * a sacar del medio.
 *
 * Es aditivo y no pisa nada: `skipDuplicates` deja igual lo que ya
 * estaba, asi que llamarla dos veces no cambia nada.
 */
export async function agregarPermisos(
  usuarioId: number,
  permisos: { permiso: Permiso; alcance: string }[],
  otorgadoPor: string
) {
  const limpios = permisos.filter((p) => esPermiso(p.permiso));
  if (limpios.length === 0) return;

  await prisma.usuarioPermiso.createMany({
    data: limpios.map((p) => ({
      usuarioId,
      permiso: p.permiso,
      alcance: p.alcance,
      otorgadoPor,
    })),
    skipDuplicates: true,
  });
}

/** Da de baja una cuenta: no entra mas y se le cierran las sesiones. */
export async function desactivarUsuario(usuarioId: number) {
  await prisma.usuario.update({ where: { id: usuarioId }, data: { activo: false } });
  await cerrarTodasLasSesiones(usuarioId);
}

/**
 * Vuelve a habilitar una cuenta, con clave nueva.
 *
 * La clave vieja no se reutiliza: si la cuenta estuvo dada de baja seis
 * meses, nadie se acuerda de esa clave y lo mas probable es que este
 * anotada en algun lado.
 */
export async function reactivarUsuario(usuarioId: number) {
  const clave = claveProvisoria();
  await prisma.usuario.update({
    where: { id: usuarioId },
    data: {
      activo: true,
      claveHash: await hashearClave(clave),
      debeCambiarClave: true,
      intentosFallidos: 0,
      bloqueadoHasta: null,
    },
  });
  return clave;
}

/** Las cuentas, con sus permisos, para la pantalla de usuarios. */
export async function listarUsuarios() {
  return prisma.usuario.findMany({
    orderBy: [{ activo: "desc" }, { nombre: "asc" }],
    include: { permisos: { orderBy: [{ permiso: "asc" }, { alcance: "asc" }] } },
  });
}

export async function usuarioPorId(id: number) {
  return prisma.usuario.findUnique({ where: { id }, include: { permisos: true } });
}

/** Cuantas cuentas activas hay. Sirve para saber si todavia no se dio de alta a nadie. */
export const hayUsuariosActivos = async () =>
  (await prisma.usuario.count({ where: { activo: true } })) > 0;

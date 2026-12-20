import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { esPermiso, type Permiso } from "@/lib/permisos";

/*
 * Las sesiones del panel.
 *
 * Antes la cookie guardaba la clave en texto plano. Iba httpOnly, asi que
 * ningun script de la pagina podia leerla, pero igual tenia dos problemas
 * que no se arreglan con una opcion de cookie: si se filtraba era la
 * contraseña misma —no un pase a una sesion—, y valia hasta que alguien
 * se acordara de cambiar la variable en Vercel y redeployar.
 *
 * Ahora la cookie lleva un token al azar y en la base queda **solo su
 * huella**. De ahi salen tres cosas que antes no se podian: cerrar la
 * sesion de alguien sin tocarle la clave, ver donde quedo abierta, y que
 * un volcado de la tabla no sirva para entrar.
 */

/**
 * El nombre es distinto del `admin_session` de antes a proposito.
 *
 * La cookie vieja lleva una clave y la nueva un token: si compartieran
 * nombre, cada cookie que quedo en el navegador de alguien seria un token
 * invalido y lo sacaria del panel sin explicacion, o peor, habria que
 * adivinar cual de las dos cosas es el contenido. Con dos nombres,
 * durante la transicion las dos valen y cada una se lee como lo que es.
 */
export const COOKIE_SESION = "panel_sesion";

/**
 * Doce horas desde el ultimo uso, no desde que entro.
 *
 * Es una ventana que se corre: mientras se trabaja no se corta la sesion
 * en medio de confirmar pagos, y la que quedo abierta en la computadora
 * de un club se cierra sola esa misma noche.
 */
const HORAS_DE_VIDA = 12;

/**
 * Las opciones de la cookie de sesion, en un solo lugar.
 *
 * Estaban escritas en la ruta del login, y despues aparecio el ingreso
 * con Google: dos copias de lo mismo es una que algun dia queda sin
 * `secure` o sin `httpOnly` y nadie lo nota, porque la sesion funciona
 * igual.
 */
export const OPCIONES_COOKIE = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * HORAS_DE_VIDA,
};

/**
 * Pero nunca mas de una semana desde que se abrio, se use o no.
 *
 * Sin este techo, quien entra todos los dias tiene una sesion eterna, y
 * una sesion eterna en un telefono perdido es una cuenta perdida.
 */
const DIAS_MAXIMO = 7;

/**
 * Cada cuanto se escribe el "ultimo uso".
 *
 * Sin esto, cada pantalla del panel haria un UPDATE: con un dibujo de
 * pantalla que hace cuatro consultas, serian cuatro escrituras para no
 * enterarse de nada nuevo. Quince minutos alcanza para la ventana que se
 * corre y para mostrar "activa hace un rato".
 */
const MINUTOS_ENTRE_ESCRITURAS = 15;

const ahora = () => new Date();
const sumarHoras = (desde: Date, horas: number) =>
  new Date(desde.getTime() + horas * 3600_000);
const sumarDias = (desde: Date, dias: number) =>
  new Date(desde.getTime() + dias * 86_400_000);

/**
 * La huella del token.
 *
 * SHA-256 pelado y no scrypt, al contrario que las claves. La diferencia
 * es que el token son 32 bytes al azar: no hay diccionario que probar ni
 * nada que adivinar, asi que lo unico que hace falta es que la huella no
 * se pueda dar vuelta. Hashearlo caro solo pondria 150 ms en cada carga
 * de cada pantalla del panel.
 */
const huella = (token: string) => createHash("sha256").update(token).digest("hex");

/** Lo que se sabe de quien esta usando el panel. */
export type SesionDeUsuario = {
  sesionId: number;
  usuarioId: number;
  /** Vacio en la cuenta que entra con Google y nunca eligio uno. */
  usuario: string | null;
  nombre: string;
  debeCambiarClave: boolean;
  /** Los permisos concedidos, con su alcance. */
  permisos: { permiso: Permiso; alcance: string }[];
};

/**
 * Abre una sesion y devuelve el token que va en la cookie.
 *
 * El token se devuelve una sola vez y no se guarda en ningun lado: lo
 * que queda en la base es su huella. Si se pierde, no hay forma de
 * recuperarlo, y eso es la idea.
 */
export async function crearSesion(
  usuarioId: number,
  agente?: string | null
): Promise<string> {
  // 32 bytes son 256 bits de azar: no se adivina ni probando siempre.
  const token = randomBytes(32).toString("base64url");
  const inicio = ahora();

  await prisma.sesionUsuario.create({
    data: {
      tokenHash: huella(token),
      usuarioId,
      creadaAt: inicio,
      ultimoUsoAt: inicio,
      expiraAt: sumarHoras(inicio, HORAS_DE_VIDA),
      // Recortado: el user-agent entero son 200 caracteres de version de
      // Chrome que no le dicen nada a nadie.
      agente: agente?.slice(0, 120) ?? null,
    },
  });

  return token;
}

/**
 * Quien es el dueño de ese token, o null si no abre nada.
 *
 * Devuelve null —y no un error distinto por caso— cuando el token no
 * existe, cuando la sesion vencio, cuando se cerro a mano y cuando la
 * cuenta se dio de baja. Para el que esta afuera son todos el mismo
 * resultado, y contestar distinto segun el motivo es contarle cosas.
 */
export async function sesionDelToken(
  token: string | null | undefined
): Promise<SesionDeUsuario | null> {
  if (!token) return null;

  const guardada = await prisma.sesionUsuario.findUnique({
    where: { tokenHash: huella(token) },
    include: { usuario: { include: { permisos: true } } },
  });
  if (!guardada) return null;

  const momento = ahora();
  const vencida = guardada.expiraAt <= momento;
  const pasoElTecho = sumarDias(guardada.creadaAt, DIAS_MAXIMO) <= momento;

  if (guardada.revocadaAt || vencida || pasoElTecho || !guardada.usuario.activo) {
    /*
     * La vencida se borra en el momento en que se la encuentra. Es la
     * limpieza mas barata que hay: no hace falta una tarea que pase por
     * la tabla, porque la fila que molesta es justo la que alguien acaba
     * de pedir. Las que nadie vuelve a usar las barre limpiarVencidas().
     */
    if (vencida || pasoElTecho) {
      await prisma.sesionUsuario
        .delete({ where: { id: guardada.id } })
        .catch(() => undefined);
    }
    return null;
  }

  // La ventana que se corre, escrita solo cuando vale la pena.
  const desdeElUltimoUso = momento.getTime() - guardada.ultimoUsoAt.getTime();
  if (desdeElUltimoUso > MINUTOS_ENTRE_ESCRITURAS * 60_000) {
    const nuevoVencimiento = sumarHoras(momento, HORAS_DE_VIDA);
    const techo = sumarDias(guardada.creadaAt, DIAS_MAXIMO);
    await prisma.sesionUsuario
      .update({
        where: { id: guardada.id },
        data: {
          ultimoUsoAt: momento,
          // No se corre mas alla del techo de la semana.
          expiraAt: nuevoVencimiento < techo ? nuevoVencimiento : techo,
        },
      })
      // Que no se pueda anotar el ultimo uso no es razon para echar a
      // nadie del panel: la sesion es valida igual.
      .catch(() => undefined);
  }

  return {
    sesionId: guardada.id,
    usuarioId: guardada.usuario.id,
    usuario: guardada.usuario.usuario,
    nombre: guardada.usuario.nombre,
    debeCambiarClave: guardada.usuario.debeCambiarClave,
    // Lo que no este en el catalogo se ignora: un permiso que quedo en la
    // base despues de que el codigo dejo de chequearlo no tiene que
    // volver a la vida si mañana se usa ese mismo nombre para otra cosa.
    permisos: guardada.usuario.permisos
      .filter((p) => esPermiso(p.permiso))
      .map((p) => ({ permiso: p.permiso as Permiso, alcance: p.alcance })),
  };
}

/** Cierra esa sesion y nada mas. Es el "salir" del panel. */
export async function cerrarSesion(token: string | null | undefined) {
  if (!token) return;
  await prisma.sesionUsuario
    .deleteMany({ where: { tokenHash: huella(token) } })
    .catch(() => undefined);
}

/**
 * Cierra todas las sesiones de una persona.
 *
 * Se marcan como revocadas en vez de borrarse: si alguien pregunta por
 * que lo saco del panel, la fila lo dice. Se usa al cambiar la clave
 * —propia o reseteada— y al dar de baja una cuenta.
 *
 * `exceptoSesionId` deja viva la que esta usando quien hace el cambio:
 * cambiar tu propia clave no tiene por que echarte a vos.
 */
export async function cerrarTodasLasSesiones(
  usuarioId: number,
  exceptoSesionId?: number
) {
  return prisma.sesionUsuario.updateMany({
    where: {
      usuarioId,
      revocadaAt: null,
      ...(exceptoSesionId ? { id: { not: exceptoSesionId } } : {}),
    },
    data: { revocadaAt: ahora() },
  });
}

/** Las sesiones vivas de una persona, para mostrarlas y poder cerrarlas. */
export async function sesionesDe(usuarioId: number) {
  return prisma.sesionUsuario.findMany({
    where: { usuarioId, revocadaAt: null, expiraAt: { gt: ahora() } },
    orderBy: { ultimoUsoAt: "desc" },
    select: {
      id: true,
      creadaAt: true,
      ultimoUsoAt: true,
      expiraAt: true,
      agente: true,
    },
  });
}

/**
 * Barre las sesiones que ya no sirven.
 *
 * Las vencidas se borran solas cuando alguien las usa, pero la que se
 * abrio en un telefono que no volvio nunca no la pide nadie: esta queda
 * para esas. Se llama desde el panel de usuarios, que es la pantalla que
 * sabe de sesiones, y no desde una tarea programada, porque una tabla que
 * crece unas filas por dia no justifica una tarea.
 */
export async function limpiarVencidas() {
  const momento = ahora();
  const { count } = await prisma.sesionUsuario.deleteMany({
    where: {
      OR: [
        { expiraAt: { lte: momento } },
        { revocadaAt: { lte: sumarDias(momento, -30) } },
      ],
    },
  });
  return count;
}

/**
 * Compara dos textos sin que el tiempo cuente el parecido.
 *
 * Esta aca y no en clave.ts porque lo usa la llave de emergencia, que es
 * una comparacion de texto pelado contra una variable de entorno y no un
 * hash. Con === se puede ir sacando la clave de a un caracter midiendo
 * cuanto tarda en contestar.
 */
export function igualesEnTiempoConstante(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  /*
   * timingSafeEqual exige el mismo largo, asi que los largos distintos se
   * descartan antes y por ahi si se filtra el largo de la clave. Saber
   * que una clave tiene 24 caracteres no acerca a nadie a adivinarla; lo
   * que importa es que, con el largo correcto, el contenido no se filtre.
   */
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

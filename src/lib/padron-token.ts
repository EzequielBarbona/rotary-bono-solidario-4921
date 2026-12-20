import { createHash, randomInt } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { igualesEnTiempoConstante } from "@/lib/sesion-usuario";
import type { Actor } from "@/lib/auditoria";

/*
 * El token con el que se carga el padron de My Rotary.
 *
 * La importacion la llama una pestaña de My Rotary —otro dominio—, que no
 * puede mandar la cookie de la sesion ni un encabezado propio sin
 * disparar un preflight de CORS que el navegador corta. Eso se resolvia
 * mandando `ADMIN_SECRET` adentro del cuerpo, y era **la unica razon por
 * la que esa variable no se podia borrar**: la llave que abre todo el
 * panel viajando en un snippet que se pega en la consola de otro sitio,
 * donde queda en el historial de la consola y en la memoria de esa
 * pestaña.
 *
 * El token hace el mismo trabajo sin nada de eso: lo emite una persona
 * desde el panel, vence solo, sirve unicamente para esa ruta y queda
 * anotado a su nombre, asi que la importacion pasa a estar firmada por
 * alguien y no por una variable de entorno.
 */

const CLAVE = "padron.token";

/*
 * Seis horas: el padron se carga club por club, abriendo cada uno en My
 * Rotary, y son 119. Es una tarde de trabajo, no un minuto. Mas corto
 * obliga a emitir otro en la mitad —y el de antes deja de valer, asi que
 * hay que volver a pegar el snippet—; mas largo es una llave olvidada.
 */
const HORAS = 6;

/*
 * Sin vocales ni los caracteres que se confunden, igual que la clave
 * provisoria: esto se copia a mano de una pantalla a una consola.
 */
const ALFABETO = "BCDFGHJKMNPQRSTVWXZ23456789";
const GRUPOS = 6;

type Guardado = {
  hash: string;
  expiraAt: string;
  usuarioId: number | null;
  nombre: string;
};

/*
 * sha256 y no scrypt, que es lo que se usa para las contraseñas.
 *
 * No es una contraseña: es un valor al azar de ~140 bits, asi que no hay
 * diccionario que probar y el unico ataque posible es adivinarlo entero.
 * Y la importacion pega 119 veces, una por club: a 200 ms de scrypt cada
 * una, serian 24 segundos de CPU para no agregar nada.
 */
const hashear = (token: string) =>
  createHash("sha256").update(token.trim().toUpperCase()).digest("hex");

function nuevoToken(): string {
  const grupo = () =>
    Array.from({ length: 4 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");
  return Array.from({ length: GRUPOS }, grupo).join("-");
}

/**
 * Emite uno nuevo y devuelve el token en claro, **una sola vez**.
 *
 * Guardado queda solo el hash, asi que no hay forma de volver a mostrarlo:
 * el que lo pierde emite otro. Y hay uno solo a la vez —emitir pisa el
 * anterior— porque es lo que se quiere cuando alguien se equivoco de
 * pestaña o se lo mando a quien no era: emitir de nuevo lo apaga.
 */
export async function emitirTokenDePadron(actor: Actor): Promise<{
  token: string;
  expiraAt: Date;
}> {
  const token = nuevoToken();
  const expiraAt = new Date(Date.now() + HORAS * 60 * 60 * 1000);
  const guardado: Guardado = {
    hash: hashear(token),
    expiraAt: expiraAt.toISOString(),
    usuarioId: actor.usuarioId,
    nombre: actor.nombre,
  };
  await prisma.setting.upsert({
    where: { key: CLAVE },
    create: { key: CLAVE, value: JSON.stringify(guardado) },
    update: { value: JSON.stringify(guardado) },
  });
  return { token, expiraAt };
}

async function leer(): Promise<Guardado | null> {
  const fila = await prisma.setting.findUnique({ where: { key: CLAVE } });
  if (!fila) return null;
  try {
    const dato = JSON.parse(fila.value) as Guardado;
    if (typeof dato?.hash !== "string" || typeof dato?.expiraAt !== "string") return null;
    return dato;
  } catch {
    // Una fila rota no puede trabar la importacion con un 500: no hay
    // token y se emite otro.
    return null;
  }
}

/**
 * Quien emitio el token, si ese token sirve.
 *
 * Devuelve el actor para que la importacion quede anotada a su nombre, que
 * es la mitad del punto de todo esto. `null` si no hay token, si no es ese
 * o si ya vencio.
 */
export async function actorDelToken(token: string): Promise<Actor | null> {
  if (!token) return null;
  const guardado = await leer();
  if (!guardado) return null;
  if (new Date(guardado.expiraAt).getTime() <= Date.now()) return null;
  // De tiempo constante por costumbre: comparar hashes de un valor al azar
  // no filtra nada util, pero la funcion ya existe y asi no hay que pensar
  // de nuevo el dia que esto se copie a otra ruta.
  if (!igualesEnTiempoConstante(hashear(token), guardado.hash)) return null;
  return { usuarioId: guardado.usuarioId, nombre: guardado.nombre };
}

/**
 * Si hay uno vigente, **sin el token**: hasta cuando vale y quien lo pidio.
 *
 * Es lo que necesita la pantalla para decir "ya hay uno" en vez de dejar
 * que alguien emita otro sin querer y apague el que su compañero esta
 * usando.
 */
export async function tokenDePadronVigente(): Promise<{
  expiraAt: Date;
  nombre: string;
} | null> {
  const guardado = await leer();
  if (!guardado) return null;
  const expiraAt = new Date(guardado.expiraAt);
  if (expiraAt.getTime() <= Date.now()) return null;
  return { expiraAt, nombre: guardado.nombre };
}

import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

/*
 * `scrypt` tiene dos firmas: una de tres argumentos y otra que ademas
 * acepta los parametros de costo. `promisify` se queda con la primera, asi
 * que el tipo se escribe a mano: sin esto no hay forma de pasarle N, r y p,
 * que es justo lo que hace falta.
 */
const derivar = promisify(scrypt) as (
  clave: string,
  sal: Buffer,
  largo: number,
  opciones: { N: number; r: number; p: number; maxmem: number }
) => Promise<Buffer>;

/*
 * Guardar y verificar contraseñas.
 *
 * Se usa **scrypt, el que trae Node**, y no bcrypt ni argon2. Los dos son
 * buenos, pero los dos son modulos nativos: hay que compilarlos para la
 * arquitectura donde corren y en Vercel eso se rompe cada tanto sin
 * avisar, justo en el deploy de un sabado. scrypt viene en `node:crypto`,
 * no agrega una dependencia, y es duro de romper por la razon que
 * importa: no se puede acelerar con una placa de video, porque cada
 * intento necesita decenas de megabytes de memoria.
 *
 * Los parametros van **adentro del hash**, no en una constante. Asi, el
 * dia que se suban, las claves viejas siguen abriendo con los parametros
 * con los que se guardaron y se van actualizando a medida que cada uno
 * entra. Una constante global obligaria a resetearle la clave a todos.
 */

/*
 * 2^16 iteraciones con r=8 son 64 MB de memoria por intento. El calculo:
 * 128 * N * r bytes. Es bastante mas de lo que pide Node por defecto
 * (16 MB) y entra sin problema en una funcion de Vercel. Son unos 200 ms,
 * que para algo que pasa una vez por dia no se nota, y es exactamente lo
 * que vuelve inviable probar millones de claves.
 */
const N = 65536;
const R = 8;
const P = 1;
const LARGO_CLAVE = 64;
const LARGO_SAL = 16;

/** Node corta en seco si el calculo pide mas memoria que esto. */
const MAX_MEMORIA = 160 * 1024 * 1024;

/**
 * El hash de una clave, listo para guardar.
 *
 * Formato: `scrypt$N$r$p$largo$sal$hash`, los dos ultimos en base64. Se
 * eligio un texto con los parametros a la vista en vez de columnas
 * separadas para que mirar la tabla no diga nada util y mover el hash de
 * un lado a otro no pierda con que se calculo.
 *
 * `largo` esta ahi por una razon concreta: base64 se decodifica sin
 * quejarse aunque falte el ultimo grupo, asi que un hash recortado —una
 * columna mas corta de lo que debia, una migracion a medias— decodificaba
 * a menos bytes. Como scrypt deriva por bloques, esos bytes de menos son
 * exactamente el principio del hash completo: la clave correcta seguia
 * abriendo con un hash mutilado. Con el largo escrito aparte, el recorte
 * se nota y no abre.
 */
export async function hashearClave(clave: string): Promise<string> {
  const sal = randomBytes(LARGO_SAL);
  const derivada = await derivar(clave.normalize("NFKC"), sal, LARGO_CLAVE, {
    N,
    r: R,
    p: P,
    maxmem: MAX_MEMORIA,
  });
  return [
    "scrypt",
    N,
    R,
    P,
    LARGO_CLAVE,
    sal.toString("base64"),
    derivada.toString("base64"),
  ].join("$");
}

/**
 * Si la clave corresponde a ese hash.
 *
 * Nunca lanza: un hash mal guardado o de un formato que no conocemos
 * devuelve false, igual que una clave incorrecta. Si lanzara, el login
 * contestaria distinto segun el estado del hash y eso ya dice algo.
 *
 * Tambien avisa si el hash quedo con parametros viejos, para que el que
 * acaba de entrar bien se lo pueda volver a guardar mas fuerte sin
 * enterarse.
 */
export async function verificarClave(
  clave: string,
  hashGuardado: string
): Promise<{ valida: boolean; conviene_rehashear: boolean }> {
  const negativo = { valida: false, conviene_rehashear: false };
  const partes = hashGuardado.split("$");
  if (partes.length !== 7 || partes[0] !== "scrypt") return negativo;

  const n = Number(partes[1]);
  const r = Number(partes[2]);
  const p = Number(partes[3]);
  const largo = Number(partes[4]);
  if (![n, r, p, largo].every(Number.isInteger)) return negativo;

  /*
   * Los parametros vienen de la base, asi que se tratan como entrada: un
   * N enorme en una fila tocada a mano seria minutos de CPU por intento
   * de login, que es una forma barata de tirar el panel abajo. Las cotas
   * son holgadas —dejan subir el costo mas de lo que esta hoy— y cortan
   * lo absurdo.
   */
  if (n < 1024 || n > 1048576 || r < 1 || r > 32 || p < 1 || p > 16) return negativo;
  if (largo < 32 || largo > 128) return negativo;

  let sal: Buffer;
  let esperada: Buffer;
  try {
    sal = Buffer.from(partes[5], "base64");
    esperada = Buffer.from(partes[6], "base64");
  } catch {
    return negativo;
  }
  // El largo declarado tiene que ser el que de verdad hay: es lo que
  // delata el base64 recortado.
  if (sal.length < 8 || esperada.length !== largo) return negativo;

  let derivada: Buffer;
  try {
    derivada = await derivar(clave.normalize("NFKC"), sal, largo, {
      N: n,
      r,
      p,
      maxmem: MAX_MEMORIA,
    });
  } catch {
    // Parametros absurdos en el hash guardado: no abre, y no tira la pantalla.
    return negativo;
  }

  // Comparacion de tiempo constante: con === se podria ir descubriendo el
  // hash byte por byte midiendo cuanto tarda en contestar.
  const valida =
    derivada.length === esperada.length && timingSafeEqual(derivada, esperada);

  return {
    valida,
    conviene_rehashear: valida && (n < N || r < R || p < P || largo < LARGO_CLAVE),
  };
}

/*
 * El minimo de doce caracteres sale de lo que recomienda el NIST desde
 * 2017: el largo es lo unico que de verdad cuesta romper. Las reglas de
 * "una mayuscula, un numero y un simbolo" quedaron afuera a proposito,
 * porque lo unico que logran es que todos escriban la misma clave con un
 * 1 y un signo de admiracion al final, y que la anoten en un papel.
 */
export const LARGO_MINIMO = 12;

/** Las que se escriben solas cuando a alguien le piden una clave y no quiere pensar. */
const OBVIAS = [
  "rotary",
  "contrasena",
  "contraseña",
  "password",
  "123456",
  "qwerty",
  "admin",
  "bono",
  "polio",
  "distrito",
  "4921",
];

/**
 * Por que no sirve esa clave, o null si sirve.
 *
 * Devuelve el motivo en castellano y listo para mostrar: la pantalla no
 * tiene que traducir codigos de error, y la persona se entera de que
 * arreglar en el primer intento y no en el cuarto.
 */
export function motivoClaveDebil(
  clave: string,
  datosDeLaPersona: string[] = []
): string | null {
  const limpia = clave.normalize("NFKC");

  if (limpia.length < LARGO_MINIMO) {
    return `La contraseña tiene que tener al menos ${LARGO_MINIMO} caracteres.`;
  }
  if (limpia.length > 200) {
    return "La contraseña es demasiado larga: hasta 200 caracteres.";
  }
  if (limpia.trim().length !== limpia.length) {
    return "La contraseña no puede empezar ni terminar con un espacio.";
  }

  const comparable = limpia.toLowerCase();

  if (new Set(comparable).size < 5) {
    return "La contraseña repite muy pocos caracteres distintos. Probá con una frase.";
  }
  for (const obvia of OBVIAS) {
    if (comparable.includes(obvia)) {
      return `La contraseña no puede contener "${obvia}": es de lo primero que se prueba.`;
    }
  }
  // El nombre y el usuario, porque es la clave que se elige sin pensar y
  // la primera que probaria alguien que conoce a la persona.
  for (const dato of datosDeLaPersona) {
    const suyo = dato.trim().toLowerCase();
    if (suyo.length >= 4 && comparable.includes(suyo)) {
      return "La contraseña no puede contener tu nombre ni tu usuario.";
    }
  }
  return null;
}

/*
 * Sin vocales ni los parecidos entre si: nada de O con 0, ni l con 1 con
 * I. Esta clave se dicta por telefono o se manda por WhatsApp, y la que
 * se escribe mal dos veces termina en un llamado. Sin vocales, de paso,
 * no sale ninguna palabra incomoda por casualidad.
 */
const ALFABETO = "bcdfghjkmnpqrstvwxz23456789";

/**
 * Una clave provisoria para un alta o un reseteo.
 *
 * Cuatro grupos de cuatro, con guiones: entran los 12 caracteres del
 * minimo y se puede leer en voz alta sin perder la cuenta. Siempre viene
 * con `debeCambiarClave`, asi que vive lo que tarda la persona en entrar
 * la primera vez.
 */
export function claveProvisoria(): string {
  const grupo = () =>
    Array.from({ length: 4 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");
  return [grupo(), grupo(), grupo(), grupo()].join("-");
}

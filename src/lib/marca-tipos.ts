/*
 * La cara del sitio segun la rama, sin tocar la base.
 *
 * Hasta ahora lo unico que cambiaba entre un rotario, un rotaractiano y
 * un interactiano era la paleta (ver `globals.css` y `lib/tema.ts`).
 * Aca viven las otras tres cosas que cambian: el logo del encabezado, el
 * nombre con el que se presenta el sitio y el encabezado de la portada.
 *
 * **Son tres caras y no cuatro.** El que entra sin cuenta ve la misma
 * que un rotario: el sitio es del distrito, y la cara de Rotary es la
 * del distrito. Un cuarto juego de textos para el visitante seria uno
 * mas que mantener diciendo lo mismo.
 *
 * Sin Prisma a proposito: la pantalla del panel es un componente de
 * cliente y corre la misma funcion que la ruta para decir que falta.
 */

import type { Rama } from "@/lib/pertenencia-tipos";

/** Las tres caras. "rotary" es tambien la del que entra sin cuenta. */
export const CARAS = [
  {
    id: "rotary",
    nombre: "Rotary",
    /** Lo que lee quien la configura, para saber a quien le toca. */
    quienLaVe: "Los rotarios y cualquiera que entre sin cuenta.",
  },
  {
    id: "rotaract",
    nombre: "Rotaract",
    quienLaVe: "Los rotaractianos con la pertenencia confirmada.",
  },
  {
    id: "interact",
    nombre: "Interact",
    quienLaVe: "Los interactianos con la pertenencia confirmada.",
  },
] as const;

export type CaraId = (typeof CARAS)[number]["id"];

export const esCara = (texto: string): texto is CaraId =>
  CARAS.some((c) => c.id === texto);

export const cara = (id: CaraId) => CARAS.find((c) => c.id === id) ?? CARAS[0];

/**
 * De lo que dice la cookie a que cara se dibuja.
 *
 * La cookie `apariencia` guarda `tema`, que es la rama en minuscula o
 * "publico". Cualquier otra cosa —una cookie vieja, una editada a
 * mano— cae en la del distrito, que es la que siempre valio.
 */
export function caraDeTema(tema: string | null | undefined): CaraId {
  if (tema && esCara(tema)) return tema;
  return "rotary";
}

/** La cara que le toca a una rama, para la pantalla del panel. */
export const caraDeRama = (rama: Rama): CaraId =>
  (rama.toLowerCase() as CaraId) ?? "rotary";

export type Marca = {
  /** El logo del encabezado, subido desde el panel. */
  logo: string | null;
  logoAncho: number;
  logoAlto: number;
  /** El texto alternativo del logo, que es lo que lee un lector de pantalla. */
  logoAlt: string;
  /** La linea chica de arriba del titulo de la portada. */
  volanta: string;
  /** El titulo grande de la portada. */
  titulo: string;
  /** El parrafo de abajo del titulo. */
  bajada: string;
};

/**
 * La cara del distrito: lo que se ve hoy, escrito aca.
 *
 * Es el respaldo de las tres. **Lo que no se configura no queda vacio:
 * queda como estaba.** Es la misma regla que las secciones —lo que no
 * esta configurado esta abierto—: si Rotaract naciera con la portada en
 * blanco, el primer rotaractiano que entrara veria un sitio roto hasta
 * que alguien se acuerde de ir al panel, y nadie se acuerda.
 */
export const MARCA_DISTRITO: Marca = {
  logo: null,
  logoAncho: 640,
  logoAlto: 286,
  logoAlt: "Distrito Rotary 4921",
  /*
   * El encabezado es el del distrito y no el del comite: la portada dejo
   * de presentar al Comite de La Fundacion Rotaria —eso se mudo a
   * /rotary/comite— y paso a ser la vidriera del distrito entero.
   * Presentarse como el comite arriba de una fila de remeras y una
   * grilla de bonos es presentar otra cosa de la que se muestra.
   */
  volanta: "Rotary International · Distrito 4921",
  titulo: "Distrito Rotary 4921",
  bajada:
    "Los clubes rotarios de Neuquén, Río Negro, La Pampa y el sur de Buenos Aires. Acá están los bonos solidarios, lo que venden y subastan los clubes, los eventos del distrito y el Informativo del Comité de La Fundación Rotaria.",
};

/**
 * Lo guardado, leido con desconfianza y completado con lo del distrito.
 *
 * Campo por campo y no todo o nada: la rama que carga su logo y todavia
 * no escribio su portada tiene que quedar con su logo y los textos del
 * distrito, no con el logo puesto y el titulo en blanco.
 */
export function leerMarca(crudo: unknown): Marca {
  if (!crudo || typeof crudo !== "object" || Array.isArray(crudo)) {
    return { ...MARCA_DISTRITO };
  }
  const o = crudo as Record<string, unknown>;
  const texto = (clave: string, respaldo: string) => {
    const v = o[clave];
    return typeof v === "string" && v.trim().length > 0 ? v.trim() : respaldo;
  };
  const numero = (clave: string, respaldo: number) => {
    const v = o[clave];
    return typeof v === "number" && v > 0 ? v : respaldo;
  };

  return {
    logo: typeof o.logo === "string" && o.logo.length > 0 ? o.logo : null,
    logoAncho: numero("logoAncho", MARCA_DISTRITO.logoAncho),
    logoAlto: numero("logoAlto", MARCA_DISTRITO.logoAlto),
    logoAlt: texto("logoAlt", MARCA_DISTRITO.logoAlt),
    volanta: texto("volanta", MARCA_DISTRITO.volanta),
    titulo: texto("titulo", MARCA_DISTRITO.titulo),
    bajada: texto("bajada", MARCA_DISTRITO.bajada),
  };
}

/** Si esa cara tiene algo propio cargado, para que el panel lo diga. */
export function tieneAlgoPropio(marca: Marca): boolean {
  return (
    marca.logo !== null ||
    marca.volanta !== MARCA_DISTRITO.volanta ||
    marca.titulo !== MARCA_DISTRITO.titulo ||
    marca.bajada !== MARCA_DISTRITO.bajada
  );
}

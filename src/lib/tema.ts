import { esMiembro, rama as ramaDe, type Pertenencia } from "@/lib/pertenencia-tipos";

/*
 * El color de la pagina segun la rama, y el nombre que muestra el
 * encabezado, en una cookie que **no es secreta a proposito**.
 *
 * El problema que resuelve: leer la sesion en el layout raiz volveria
 * dinamica toda la pagina —portada, Informativo, calendario, todo lo que
 * hoy se sirve estatico y cacheado— para pintar unos colores. Un sitio
 * entero mas lento para todos, por un detalle visual.
 *
 * Por eso esto viaja en una cookie que el navegador puede leer, y un
 * script de dos lineas en el <head> le pone `data-rama` al <html> antes
 * del primer dibujado: sin parpadeo y sin volver dinamico nada.
 *
 * Que cualquiera la pueda editar no importa: lo unico que consigue es
 * ver su propia pantalla de otro color y con otro nombre escrito. **No
 * abre nada**: lo que decide que ve una persona es la sesion, que si es
 * httpOnly y vive en la base. Si algun dia esta cookie decidiera acceso,
 * esto pasaria a estar mal; de ahi el nombre, que dice lo que es.
 */

export const COOKIE_APARIENCIA = "apariencia";

export const OPCIONES_APARIENCIA = {
  // Legible por el navegador: es justamente para eso.
  httpOnly: false,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  // Un mes. Si vence antes que la sesion, lo peor que pasa es que la
  // pagina vuelve a los colores de siempre hasta el proximo ingreso.
  maxAge: 60 * 60 * 24 * 30,
};

/*
 * Lo que viaja en la cookie. Es poco a proposito: cada cosa que se
 * agrega viaja en **todos** los pedidos, incluidos los de las fotos.
 * Solo entra lo que hace falta para dibujar el boton de arriba a la
 * derecha sin ir al servidor.
 *
 * Nada de esto decide acceso. Son el color, un nombre, una foto y si
 * falta completar datos: lo peor que consigue alguien editandolo a mano
 * es verse en su propia pantalla con otro nombre.
 */
export type Apariencia = {
  tema: string;
  nombre: string;
  /** La foto de perfil, si cargo una. */
  foto?: string | null;
  /** Si le falta completar datos basicos, para marcarlo con un punto. */
  falta?: boolean;
  /** Si tiene algun permiso: decide si el menu ofrece el panel. */
  panel?: boolean;
};

/**
 * El valor de la cookie, en JSON y **sin codificar a mano**.
 *
 * Codificarlo aca lo dejaba codificado dos veces, porque la respuesta
 * ya lo codifica al escribir la cabecera. El navegador leia un valor que
 * no se podia parsear y la pagina se quedaba sin color, en silencio: el
 * script del <head> se traga sus errores a proposito.
 */
export const armarApariencia = (a: Apariencia): string => JSON.stringify(a);

/**
 * De una cuenta a lo que ve la pantalla.
 *
 * Solo la pertenencia **verificada** pinta. Si el color saliera de lo
 * declarado, cambiar de color seria elegir una opcion en un
 * desplegable, y el color dejaria de querer decir algo.
 */
export function aparienciaDe(persona: {
  nombre: string;
  pertenencia: Pertenencia;
  foto?: string | null;
  falta?: boolean;
  panel?: boolean;
}): Apariencia {
  const p = persona.pertenencia;
  return {
    tema: esMiembro(p) ? ramaDe(p.rama!).id.toLowerCase() : "publico",
    nombre: persona.nombre,
    ...(persona.foto ? { foto: persona.foto } : {}),
    ...(persona.falta ? { falta: true } : {}),
    ...(persona.panel ? { panel: true } : {}),
  };
}

/**
 * El script que corre antes del primer dibujado.
 *
 * Va escrito a mano y en una sola linea porque entra inline en el
 * <head>: cualquier cosa que haya que bajar llegaria despues de la
 * primera pintura, que es exactamente lo que se quiere evitar.
 */
export const SCRIPT_APARIENCIA = `try{var m=document.cookie.match(/(?:^|; )${COOKIE_APARIENCIA}=([^;]*)/);if(m){var a=JSON.parse(decodeURIComponent(m[1]));if(a&&a.tema)document.documentElement.dataset.rama=a.tema}}catch(e){}`;

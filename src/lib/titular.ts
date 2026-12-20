/**
 * Quien cobra y quien despacha.
 *
 * Hasta ahora el que cobraba era siempre una campaña, asi que alcanzaba
 * con el slug de la campaña. Con la tienda deja de alcanzar: un producto
 * lo vende un club o lo vende el distrito, y eso no es una campaña.
 *
 * En vez de armar un segundo sistema de cuentas para la tienda —con su
 * propia tabla, su propio OAuth y el mismo club conectandose dos veces—,
 * el titular es una cadena con tipo adelante, igual que los alcances de
 * los permisos:
 *
 *   campania:camiseta-solidaria
 *   club:Rotary Club de Neuquén
 *   distrito
 *
 * Asi una sola tabla de cuentas de Mercado Pago sirve para las rifas y
 * para la tienda, y el dia que aparezca una tercera forma de vender,
 * tambien.
 */

/**
 * El tipo esta marcado a proposito para que no se pueda pasar un slug suelto
 * donde va un titular. Costo un rato: al generalizar la tabla de cuentas,
 * `comoCobra(campania.slug)` siguio compilando y la pantalla de compra dejo
 * de ofrecer Mercado Pago sin un solo error. Son dos cadenas, y el
 * compilador no las distingue si no se le dice.
 */
export type CadenaTitular = string & { readonly __titular: unique symbol };

export const TITULAR_DISTRITO = "distrito" as CadenaTitular;

export const titularDeCampania = (slug: string) =>
  `campania:${slug}` as CadenaTitular;
export const titularDeClub = (nombre: string) => `club:${nombre}` as CadenaTitular;

/**
 * Para lo que viene de la base o de un formulario: todavia no se sabe si es
 * un titular valido. Devuelve null si no lo es.
 */
export const comoTitular = (texto: string): CadenaTitular | null =>
  leerTitular(texto) ? (texto as CadenaTitular) : null;

export type Titular =
  | { tipo: "campania"; valor: string }
  | { tipo: "club"; valor: string }
  | { tipo: "distrito"; valor: null };

export function leerTitular(titular: string): Titular | null {
  if (titular === TITULAR_DISTRITO) return { tipo: "distrito", valor: null };
  // Un nombre de club puede tener dos puntos adentro, asi que se corta en
  // el primero y el resto es el valor entero.
  const corte = titular.indexOf(":");
  if (corte < 1) return null;
  const tipo = titular.slice(0, corte);
  const valor = titular.slice(corte + 1);
  if (!valor) return null;
  if (tipo === "campania" || tipo === "club") return { tipo, valor };
  return null;
}

/** Como se lee en una pantalla. El llamador le pone el nombre lindo si lo tiene. */
export function nombreDeTitular(titular: string): string {
  const leido = leerTitular(titular);
  if (!leido) return titular;
  if (leido.tipo === "distrito") return "Distrito 4921";
  return leido.valor;
}

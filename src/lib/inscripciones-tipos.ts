/**
 * Las reglas de la inscripcion a un evento, en funciones puras y **sin
 * Prisma**.
 *
 * Viven aca por lo mismo que las de las subastas: el formulario publico
 * es un componente de cliente y no puede importar nada que toque la base
 * —el build se cae con "Can't resolve 'dns'"—, y ademas son las cuentas
 * que no pueden estar mal. La pantalla y la ruta corren **la misma**
 * `porQueNoEntra()`: la pantalla para avisar antes de mandar, la ruta
 * porque el formulario se puede saltear y porque entre que se dibujo la
 * pagina y el click el cupo se pudo llenar.
 */

export const MODOS_INSCRIPCION = [
  {
    id: "NINGUNA",
    nombre: "No hace falta anotarse",
    detalle: "Se avisa y se va. Es lo normal en una reunión abierta.",
  },
  {
    id: "EXTERNA",
    nombre: "Con un formulario de afuera",
    detalle:
      "Un formulario de Google o el sistema que ya use el organizador. El sitio muestra el botón y nada más: acá no queda ninguna lista.",
  },
  {
    id: "PROPIA",
    nombre: "Con el formulario del sitio",
    detalle:
      "Se anotan acá, con cupo si hay, y si la entrada se paga queda el comprobante y la lista para controlar en la puerta.",
  },
] as const;

export type ModoInscripcion = (typeof MODOS_INSCRIPCION)[number]["id"];

export const ESTADOS_INSCRIPCION = {
  PENDIENTE: "Falta el pago",
  CONFIRMADA: "Tiene lugar",
  CANCELADA: "Cancelada",
  EXPIRADA: "Venció sin pagar",
} as const;

export type EstadoInscripcion = keyof typeof ESTADOS_INSCRIPCION;

/** Lo que una pantalla necesita saber del evento para dejar anotarse. */
export type ReglasDeInscripcion = {
  inscripcion: ModoInscripcion;
  inscripcionDesdeAt: Date | null;
  inscripcionHastaAt: Date | null;
  cupo: number | null;
  precioArs: number;
  inicioAt: Date;
  finAt: Date | null;
  publicado: boolean;
};

/** Cuantos lugares quedan, o null si el evento no tiene cupo. */
export function lugaresLibres(
  cupo: number | null,
  tomados: number
): number | null {
  if (cupo === null) return null;
  return Math.max(0, cupo - tomados);
}

/**
 * Por que esta persona no se puede anotar, o null si se puede.
 *
 * Devuelve el texto que se le muestra, no un codigo: cada motivo se dice
 * una sola vez y en un solo lugar, asi la pantalla y la ruta no terminan
 * explicando lo mismo con dos palabras distintas.
 */
export function porQueNoEntra(
  evento: ReglasDeInscripcion,
  opciones: { cuantos: number; tomados: number; ahora?: Date }
): string | null {
  const ahora = opciones.ahora ?? new Date();
  const { cuantos, tomados } = opciones;

  if (evento.inscripcion !== "PROPIA") return "Este evento no toma inscripciones acá.";
  if (!evento.publicado) return "Este evento todavía no está publicado.";

  if (evento.inscripcionDesdeAt && ahora < evento.inscripcionDesdeAt) {
    return "La inscripción todavía no abrió.";
  }
  /*
   * Sin fecha de cierre, la inscripcion cierra cuando empieza el evento.
   * Es lo que espera el que carga: nadie pone "hasta cuando" para decir
   * "hasta que arranque", y sin este corte alguien se anota el lunes a
   * una charla del domingo pasado.
   */
  const cierra = evento.inscripcionHastaAt ?? evento.inicioAt;
  if (ahora > cierra) return "La inscripción ya cerró.";

  if (!Number.isInteger(cuantos) || cuantos < 1) return "Decí para cuántas personas.";
  if (cuantos > 10) return "Son muchos lugares de una vez: anotalos en tandas de hasta 10.";

  const libres = lugaresLibres(evento.cupo, tomados);
  if (libres !== null) {
    if (libres === 0) return "No quedan lugares.";
    if (cuantos > libres) {
      return libres === 1 ? "Queda un solo lugar." : `Quedan ${libres} lugares.`;
    }
  }

  return null;
}

/** Lo que sale anotar a `cuantos`, sin el recargo de Mercado Pago. */
export const totalDeInscripcion = (precioArs: number, cuantos: number): number =>
  Math.max(0, precioArs) * Math.max(1, cuantos);

/** Un evento gratis no cobra nada y la inscripcion queda lista en el acto. */
export const esGratis = (evento: { precioArs: number }): boolean => evento.precioArs <= 0;

/**
 * Las letras del codigo de entrada.
 *
 * Sin I, O, 1 ni 0: el codigo se lee en voz alta en la puerta y se copia
 * de la pantalla de un telefono, que es donde esos cuatro se confunden.
 */
export const LETRAS_DE_CODIGO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Como se muestra: "4921-AB7K-2M9P". */
export const conGuiones = (codigo: string): string =>
  codigo.replace(/(.{4})(?=.)/g, "$1-");

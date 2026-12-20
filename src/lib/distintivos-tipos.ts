/*
 * Las chapitas del perfil, en funciones puras y **sin Prisma**.
 *
 * El formulario del panel y la chapita que se dibuja en el perfil son
 * componentes de cliente: un archivo que importe la base se lleva
 * Prisma al navegador y el build se cae con "Can't resolve 'dns'". Es
 * la misma separacion que `lib/calendario-tipos.ts`.
 */

/**
 * Lo que hace falta para dibujar una chapita. Sale de la tabla
 * `Distintivo` y tambien lo arma el formulario del panel para la vista
 * previa, por eso no es el tipo de Prisma.
 */
export type Chapita = {
  slug: string;
  nombre: string;
  detalle: string | null;
  color: string;
  icono: string | null;
  descuentoPorciento: number;
};

/*
 * Los colores salen de una lista cerrada y no de una caja de texto, por
 * lo mismo que los de una rifa: quien carga esto no escribe CSS, y lo
 * elegido termina adentro de un `className`. Con un campo libre, una
 * chapita con una llave de mas rompe el dibujo de todas las pantallas
 * donde aparece.
 */
export const COLORES_DE_CHAPITA = [
  { id: "gold", nombre: "Dorado", clases: "bg-rotary-gold text-rotary-ink" },
  { id: "azure", nombre: "Azul Rotary", clases: "bg-rotary-azure text-white" },
  {
    id: "cranberry",
    nombre: "Cranberry (Rotaract)",
    clases: "bg-[#d41367] text-white",
  },
  { id: "sky", nombre: "Celeste (Interact)", clases: "bg-[#00a2e0] text-white" },
  { id: "violeta", nombre: "Violeta", clases: "bg-[#872175] text-white" },
  { id: "verde", nombre: "Verde", clases: "bg-[#009739] text-white" },
  { id: "gris", nombre: "Gris", clases: "bg-rotary-ink/10 text-rotary-ink" },
] as const;

export type ColorDeChapita = (typeof COLORES_DE_CHAPITA)[number]["id"];

export const COLOR_POR_OMISION: ColorDeChapita = "azure";

/** Las clases del color, o las del color por omision si no se reconoce. */
export function clasesDeColor(color: string): string {
  const c = COLORES_DE_CHAPITA.find((x) => x.id === color);
  return (c ?? COLORES_DE_CHAPITA.find((x) => x.id === COLOR_POR_OMISION)!).clases;
}

/** El slug de la chapita que otorga el alta de un socio PolioPlus. */
export const SLUG_POLIOPLUS = "socio-polioplus";

/**
 * El descuento que le corresponde a quien lleva estas chapitas.
 *
 * Es **el mayor y no la suma**: dos chapitas del 10% no son 20%. Sumar
 * porcentajes es como se llega a regalar un producto el dia que alguien
 * crea la tercera chapita sin pensar en las otras dos.
 */
export function descuentoDe(chapitas: Chapita[]): Chapita | null {
  let mejor: Chapita | null = null;
  for (const c of chapitas) {
    if (c.descuentoPorciento <= 0) continue;
    if (!mejor || c.descuentoPorciento > mejor.descuentoPorciento) mejor = c;
  }
  return mejor;
}

/**
 * Cuanto se le saca a un subtotal, en pesos y sin centavos.
 *
 * Se redondea para abajo: un peso de mas en contra del comprador es un
 * peso que no se le prometio.
 */
export function descuentoEnPesos(subtotalArs: number, porciento: number): number {
  if (porciento <= 0 || subtotalArs <= 0) return 0;
  return Math.floor((subtotalArs * Math.min(porciento, 100)) / 100);
}

/**
 * El descuento que se le saca a un pedido, o null si no hay ninguno.
 *
 * `baseArs` es la parte del subtotal de los productos que aceptan
 * descuento, no el subtotal entero: el club decide producto por producto
 * si lo permite, y el envio nunca entra (lo paga el correo, no el club).
 *
 * La usan la pantalla del carrito, la del checkout y la ruta que crea el
 * pedido. Es la misma regla que `porQueNoEntra()` en las subastas: si
 * cada una hiciera su cuenta, el comprador veria un total y pagaria otro.
 */
export function descuentoDelPedido(
  baseArs: number,
  chapita: Chapita | null
): { nombre: string; porciento: number; montoArs: number } | null {
  if (!chapita || chapita.descuentoPorciento <= 0) return null;
  const montoArs = descuentoEnPesos(baseArs, chapita.descuentoPorciento);
  if (montoArs <= 0) return null;
  return {
    nombre: chapita.nombre,
    porciento: chapita.descuentoPorciento,
    montoArs,
  };
}

/** Las iniciales de una chapita sin icono, para no dejar un hueco. */
export function inicialesDeChapita(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return "?";
  if (palabras.length === 1) return palabras[0].slice(0, 2).toUpperCase();
  return (palabras[0][0] + palabras[palabras.length - 1][0]).toUpperCase();
}

/**
 * El año rotario de una fecha, escrito "2026-2027".
 *
 * Empieza el 1 de julio, que es como Rotary cuenta todo: los 100
 * dolares del compromiso son por año rotario y no por año calendario.
 * Va aca y no en `lib/dates.ts` porque lo necesita tambien la pantalla
 * del socio, que es de cliente.
 */
export function anioRotarioDe(fecha: Date): string {
  /*
   * En horario argentino, no en UTC: una transferencia del 30 de junio a
   * las 22 cae el 1 de julio en UTC y se contaria en el año siguiente,
   * que es justo el borde donde se cierra el compromiso. Argentina no
   * tiene horario de verano, asi que el offset es fijo.
   */
  const art = new Date(fecha.getTime() - 3 * 60 * 60 * 1000);
  const anio = art.getUTCFullYear();
  // Julio es el mes 6 contando desde cero.
  const empieza = art.getUTCMonth() >= 6 ? anio : anio - 1;
  return `${empieza}-${empieza + 1}`;
}

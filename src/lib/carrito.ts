/*
 * El carrito de la tienda, en funciones puras y **sin Prisma**.
 *
 * Vive aparte por la trampa de siempre: el carrito se toca desde
 * componentes de cliente, que no pueden importar nada que llegue a la
 * base (ver CLAUDE.md).
 *
 * **Lo que se guarda es el id de la variante y cuantas, nada mas.** Ni el
 * nombre ni el precio: el precio lo pone el club y puede cambiar entre
 * que alguien agrega algo y que vuelve tres dias despues. Con el precio
 * guardado en el navegador, el carrito mostraria el viejo y el checkout
 * el nuevo, y el comprador se entera en la pantalla de pagar. Todo lo que
 * se ve sale de la base cada vez que se dibuja.
 *
 * Y vive en el navegador y no en la base porque para mirar la tienda no
 * hace falta tener cuenta: la cuenta recien se pide para terminar la
 * compra, que es cuando hay que saber a donde se despacha.
 */

/** La clave del localStorage. */
export const CLAVE_CARRITO = "tienda.carrito";

/** El evento que avisa al resto de las pantallas que el carrito cambio. */
export const EVENTO_CARRITO = "tienda:carrito";

/**
 * Cuantas unidades de una misma variante entran.
 *
 * No es una regla de negocio, es un tope contra el dedo apoyado en el
 * boton: el stock real lo chequea la ruta cuando se crea el pedido.
 */
export const MAX_POR_LINEA = 99;

/** Un renglon del carrito: que variante y cuantas. */
export type LineaGuardada = { v: number; c: number };

/**
 * Lee lo que haya en el navegador.
 *
 * Nunca tira: el contenido lo puede haber escrito otra version del sitio,
 * o la persona a mano. Un carrito ilegible es un carrito vacio, no una
 * pantalla rota.
 */
export function leerCarrito(texto: string | null | undefined): LineaGuardada[] {
  if (!texto) return [];
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return [];
  }
  if (!Array.isArray(crudo)) return [];

  const limpias: LineaGuardada[] = [];
  for (const x of crudo) {
    if (typeof x !== "object" || x === null) continue;
    const v = Number((x as { v?: unknown }).v);
    const c = Number((x as { c?: unknown }).c);
    if (!Number.isInteger(v) || v <= 0) continue;
    if (!Number.isInteger(c) || c <= 0) continue;
    // La misma variante dos veces se suma en vez de duplicar el renglon.
    const ya = limpias.find((l) => l.v === v);
    if (ya) ya.c = Math.min(MAX_POR_LINEA, ya.c + c);
    else limpias.push({ v, c: Math.min(MAX_POR_LINEA, c) });
  }
  return limpias;
}

export function escribirCarrito(lineas: LineaGuardada[]): string {
  return JSON.stringify(lineas.filter((l) => l.c > 0));
}

export function unidadesEnElCarrito(lineas: LineaGuardada[]): number {
  return lineas.reduce((suma, l) => suma + l.c, 0);
}

export function cantidadDe(lineas: LineaGuardada[], varianteId: number): number {
  return lineas.find((l) => l.v === varianteId)?.c ?? 0;
}

/** Suma unidades a una variante, o la agrega al final si no estaba. */
export function sumarAlCarrito(
  lineas: LineaGuardada[],
  varianteId: number,
  cantidad = 1
): LineaGuardada[] {
  if (cantidad <= 0) return lineas;
  const esta = lineas.some((l) => l.v === varianteId);
  if (!esta) {
    return [...lineas, { v: varianteId, c: Math.min(MAX_POR_LINEA, cantidad) }];
  }
  return lineas.map((l) =>
    l.v === varianteId ? { ...l, c: Math.min(MAX_POR_LINEA, l.c + cantidad) } : l
  );
}

/** Pone una cantidad exacta. En cero o menos, saca el renglon. */
export function ponerCantidad(
  lineas: LineaGuardada[],
  varianteId: number,
  cantidad: number
): LineaGuardada[] {
  if (cantidad <= 0) return sacarDelCarrito(lineas, varianteId);
  return lineas.map((l) =>
    l.v === varianteId ? { ...l, c: Math.min(MAX_POR_LINEA, Math.floor(cantidad)) } : l
  );
}

export function sacarDelCarrito(
  lineas: LineaGuardada[],
  varianteId: number
): LineaGuardada[] {
  return lineas.filter((l) => l.v !== varianteId);
}

/**
 * Saca del carrito las variantes que el servidor ya no reconoce.
 *
 * Pasa de verdad: el club despublica un producto o desactiva un talle
 * mientras alguien lo tenia en el carrito. Dejar el renglon fantasma hace
 * que el total no cierre con lo que se ve.
 */
export function soloLasQueExisten(
  lineas: LineaGuardada[],
  variantesVivas: number[]
): LineaGuardada[] {
  const vivas = new Set(variantesVivas);
  return lineas.filter((l) => vivas.has(l.v));
}

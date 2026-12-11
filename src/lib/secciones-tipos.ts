import { RAMAS, esSocio as esSocioDe, type Pertenencia, type Rama } from "@/lib/pertenencia-tipos";
import type { Permiso } from "@/lib/permisos";

/*
 * Que secciones del sitio ve cada uno, en funciones puras y **sin
 * Prisma**: la pantalla del panel que las configura es un componente de
 * cliente.
 *
 * Por que esto se configura y no se escribe en el codigo: cual seccion
 * es para quien cambia con lo que decide el distrito cada año, y no con
 * el codigo. Con una lista cableada, abrirle la revista a los
 * rotaractianos en marzo seria un deploy; aca es un casillero.
 */

/**
 * Las secciones publicas del sitio, con la llave del panel que siempre
 * entra.
 *
 * Ojo al grep: `lib/permisos.ts` tiene otra lista con el mismo nombre,
 * que son los grupos del editor de permisos y no estas.
 */
export const SECCIONES = [
  {
    id: "rifas",
    nombre: "Rifas y bonos",
    detalle: "Las campañas, la compra y la grilla de números.",
    /*
     * Quien tiene este permiso entra aunque la seccion este reservada.
     * Sin esto, el que escribe el Informativo y no es socio verificado
     * no podria ver su propia pantalla publicada, y el primero que se
     * queda afuera de una seccion reservada es el que la carga.
     */
    permiso: "ventas.ver",
  },
  {
    id: "subastas",
    nombre: "Subastas a beneficio",
    detalle: "Lo que los clubes ponen a subasta y el formulario de oferta.",
    permiso: "tienda.subastas",
  },
  {
    id: "tienda",
    nombre: "Tienda",
    detalle: "El catálogo de los clubes y el carrito. Todavía no está publicada.",
    permiso: "tienda.ver",
  },
  {
    id: "informativo",
    nombre: "Informativo",
    detalle:
      "La revista del comité, con los números de donaciones club por club.",
    permiso: "informativo.ver",
  },
  {
    id: "calendario",
    nombre: "Calendario del distrito",
    detalle: "Los eventos y las fechas importantes, y el archivo para suscribirse.",
    permiso: "calendario.ver",
  },
  /*
   * Las cinco de abajo todavia no tienen contenido: estan para que el
   * lugar quede designado, con su link en el menu y su pantalla
   * diciendo que viene. Aparecen igual aca porque el dia que se
   * escriban, quien las ve ya va a estar decidido y no va a haber que
   * acordarse de agregarlas.
   */
  {
    id: "rotary",
    nombre: "Rotary",
    detalle: "Que es Rotary en el distrito, los clubes y como sumarse. Todavía no tiene contenido.",
    permiso: "paginas.editar",
  },
  {
    id: "rotaract",
    nombre: "Rotaract",
    detalle: "Los clubes Rotaract del distrito y que hacen. Todavía no tiene contenido.",
    permiso: "paginas.editar",
  },
  {
    id: "interact",
    nombre: "Interact",
    detalle: "Los clubes Interact del distrito y que hacen. Todavía no tiene contenido.",
    permiso: "paginas.editar",
  },
  {
    id: "intercambios",
    nombre: "Programa de intercambios",
    detalle: "El intercambio de jóvenes: como postularse y las fechas. Todavía no tiene contenido.",
    permiso: "paginas.editar",
  },
  {
    id: "becas",
    nombre: "Becas",
    detalle: "Las becas de La Fundación Rotaria y del distrito. Todavía no tiene contenido.",
    permiso: "paginas.editar",
  },
  // El "satisfies" es lo que hace que un permiso mal escrito aca no
  // compile: sin el, la seccion quedaria con una llave que nadie tiene
  // y el que la carga no podria ver su propia pantalla.
] as const satisfies readonly { id: string; nombre: string; detalle: string; permiso: Permiso }[];

export type SeccionId = (typeof SECCIONES)[number]["id"];

export const esSeccion = (x: string): x is SeccionId =>
  SECCIONES.some((s) => s.id === x);

export const seccion = (id: SeccionId) => SECCIONES.find((s) => s.id === id)!;

/**
 * Las que no se pueden reservar, ni siquiera por error.
 *
 * Las rifas son la venta, y el que compra un bono casi nunca tiene
 * cuenta: es el vecino al que un socio le pasa el link por WhatsApp.
 * Reservarlas con un clic seria cortar la venta sin darse cuenta, asi
 * que el panel ni siquiera ofrece el casillero. Si algun dia hace falta
 * reservarlas, se saca este id de aca y la pantalla vuelve sola.
 */
const SIEMPRE_ABIERTAS = new Set<SeccionId>(["rifas"]);

export const siempreAbierta = (id: SeccionId): boolean => SIEMPRE_ABIERTAS.has(id);

/**
 * Quien puede ver una seccion.
 *
 * Tres datos y no una categoria, por lo mismo que la pertenencia: se
 * mueven por separado. "Rotary y Rotaract, solo socios" y "cualquiera
 * de la familia, aspirantes incluidos" son dos combinaciones de los
 * mismos campos, y con una lista de categorias habria que inventar una
 * por cada cruce.
 */
export type Acceso = {
  /** Lo ve cualquiera, sin cuenta. */
  publico: boolean;
  /** Que ramas entran. Vacio con publico en false: las tres. */
  ramas: Rama[];
  /** Si deja afuera a los aspirantes. */
  soloSocios: boolean;
};

/**
 * Lo que vale para una seccion de la que nadie configuro nada.
 *
 * Abierta, y es la decision importante de todo esto: si el valor por
 * omision fuera "reservada", agregar una seccion nueva la dejaria
 * invisible para todo el mundo hasta que alguien se acuerde de ir al
 * panel, y nadie se acuerda.
 */
export const ABIERTA: Acceso = { publico: true, ramas: [], soloSocios: false };

/** Lee lo que venga de la base sin confiar en que este bien escrito. */
export function comoAcceso(crudo: unknown): Acceso {
  if (!crudo || typeof crudo !== "object") return ABIERTA;
  const x = crudo as Record<string, unknown>;
  const ramas = Array.isArray(x.ramas)
    ? x.ramas.filter((r): r is Rama => RAMAS.some((d) => d.id === r))
    : [];
  return {
    publico: x.publico !== false,
    ramas,
    soloSocios: x.soloSocios === true,
  };
}

/**
 * Si esa persona ve esa seccion.
 *
 * `null` en pertenencia es el que no entro con cuenta.
 *
 * Reservada quiere decir **pertenencia confirmada**: declararse no
 * alcanza, porque declararse es elegir una opcion en un desplegable.
 */
export function puedeVerSeccion(
  acceso: Acceso,
  pertenencia: Pertenencia | null
): boolean {
  if (acceso.publico) return true;
  if (!pertenencia || pertenencia.estado !== "VERIFICADO" || !pertenencia.rama) {
    return false;
  }
  if (acceso.ramas.length > 0 && !acceso.ramas.includes(pertenencia.rama)) {
    return false;
  }
  return acceso.soloSocios ? esSocioDe(pertenencia) : true;
}

/** Como se lee en el panel, en una linea. */
export function comoSeLee(acceso: Acceso): string {
  if (acceso.publico) return "Todo el mundo";
  const quienes =
    acceso.ramas.length === 0
      ? "Rotary, Rotaract e Interact"
      : acceso.ramas
          .map((r) => RAMAS.find((d) => d.id === r)?.nombre ?? r)
          .join(" y ");
  return `${quienes}${acceso.soloSocios ? ", solo socios" : ""}`;
}

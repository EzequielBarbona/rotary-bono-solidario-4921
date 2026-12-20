/*
 * Como viaja el carrito entre el servidor y el navegador.
 *
 * Las pantallas del carrito y del checkout son componentes de cliente
 * —lo que hay adentro sale del localStorage— pero los precios, el stock
 * y los datos del vendedor tienen que salir de la base en cada dibujado.
 * La vuelta es por una ruta de la API, y este archivo es el contrato:
 * tenerlo en un solo lugar evita que la pantalla espere un campo que la
 * ruta dejo de mandar.
 *
 * Las fechas viajan como texto ISO: JSON no tiene fechas, y una `Date`
 * que cruza se convierte sola en string sin que el tipo se entere.
 */
import type { GrupoDelCarrito } from "@/lib/tienda-publica";
import type { Chapita } from "@/lib/distintivos-tipos";

export type EventoSerializado = {
  id: number;
  titulo: string;
  inicioAt: string;
  lugar: string | null;
  localidad: string | null;
};

export type GrupoSerializado = Omit<GrupoDelCarrito, "eventosEnComun"> & {
  eventosEnComun: EventoSerializado[];
};

export function serializarGrupo(g: GrupoDelCarrito): GrupoSerializado {
  return {
    ...g,
    eventosEnComun: g.eventosEnComun.map((e) => ({
      id: e.id,
      titulo: e.titulo,
      inicioAt: e.inicioAt.toISOString(),
      lugar: e.lugar,
      localidad: e.localidad,
    })),
  };
}

export type RespuestaCarrito = {
  grupos: GrupoSerializado[];
  /** Las variantes que el servidor reconoce: el resto se saca del navegador. */
  vivas: number[];
  /**
   * La chapita que le da descuento a quien esta mirando, si tiene alguna.
   * Null tambien cuando no hay sesion, que es el caso normal: la tienda
   * se mira sin cuenta.
   */
  chapita: Chapita | null;
  /**
   * El descuento que ofrece la chapita de socio PolioPlus, tenga o no la
   * persona. Es lo que dice la publicidad de arriba de la tienda, y sale
   * de la base para que el dia que el distrito lo suba al 15% no haya que
   * tocar tres pantallas.
   */
  polioPorciento: number;
};

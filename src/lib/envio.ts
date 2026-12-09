/*
 * Cuanto sale mandar un pedido.
 *
 * Todo el sitio cotiza por aca. Hoy adentro no hay mas que una tarifa
 * plana, pero el dia que el distrito tenga cuenta de Andreani lo unico
 * que cambia es el cuerpo de esta funcion: ninguna pantalla sabe como se
 * calcula, ni cuantos pedazos tiene la cuenta.
 *
 * Por eso la firma pide el destino aunque la tarifa plana no lo mire. Si
 * se agregara despues, habria que tocar el carrito, el checkout y la
 * pantalla del producto para pasarles un dato que ya tenian a mano.
 *
 * No toca la base: la tarifa base llega como argumento. Es lo que permite
 * probar la cuenta sin levantar Postgres, y lo que deja que un componente
 * de cliente importe este archivo sin arrastrar Prisma al navegador (ver
 * la trampa en CLAUDE.md).
 */

/**
 * Lo que el correo cobra por bulto cuando el volumen pesa mas que el
 * contenido. Andreani y Correo Argentino dividen por 4000 el producto de
 * las tres medidas en centimetros; el numero es de ellos, no nuestro.
 */
export const DIVISOR_VOLUMETRICO = 4000;

export type ItemParaEnviar = {
  nombre: string;
  cantidad: number;
  /** Lo que se cobra por este renglon, ya multiplicado por la cantidad. */
  subtotalArs: number;
  aceptaEnvio: boolean;
  pesoGramos: number | null;
  largoCm: number | null;
  anchoCm: number | null;
  altoCm: number | null;
  /** La tarifa propia de este producto, si el club le puso una. */
  envioFijoArs: number | null;
  envioGratisDesdeArs: number | null;
};

export type Destino = {
  provincia: string;
  codigoPostal: string;
};

export type Cotizacion =
  | {
      sePuede: true;
      costoArs: number;
      gratis: boolean;
      /** El que se le va a declarar al correo: el mayor de los dos. */
      pesoGramos: number;
      /** Una linea para la pantalla, que explique por que sale eso. */
      porque: string;
    }
  | { sePuede: false; motivo: string };

const volumetrico = (i: ItemParaEnviar) =>
  i.largoCm && i.anchoCm && i.altoCm
    ? ((i.largoCm * i.anchoCm * i.altoCm) / DIVISOR_VOLUMETRICO) * 1000 * i.cantidad
    : 0;

/**
 * El peso que se le declara al correo.
 *
 * Es el mayor entre lo que pesa y lo que ocupa, no la suma: una caja no
 * paga dos veces. Se compara sobre el total del pedido y no item por
 * item, porque lo que se despacha es un bulto.
 */
export function pesoFacturable(items: ItemParaEnviar[]): number {
  const real = items.reduce((s, i) => s + (i.pesoGramos ?? 0) * i.cantidad, 0);
  const ocupa = items.reduce((s, i) => s + volumetrico(i), 0);
  return Math.round(Math.max(real, ocupa));
}

export function calcularEnvio(
  items: ItemParaEnviar[],
  destino: Destino,
  /**
   * Lo que cobra el distrito cuando el producto no trae tarifa propia.
   * En null nadie la configuro todavia: mejor decir que no se puede
   * mandar que cotizar cero y regalar el envio sin que nadie lo decida.
   */
  tarifaBaseArs: number | null
): Cotizacion {
  if (items.length === 0) return { sePuede: false, motivo: "No hay nada que mandar." };

  const aMano = items.find((i) => !i.aceptaEnvio);
  if (aMano) {
    return {
      sePuede: false,
      motivo: `"${aMano.nombre}" no se manda por correo: hay que retirarlo.`,
    };
  }

  /*
   * Sin codigo postal no hay cotizacion posible, ni plana ni de Andreani.
   * Se corta aca y no mas adelante para que el checkout pida el dato
   * antes de mostrar un precio que despues va a cambiar.
   */
  if (!destino.codigoPostal.trim()) {
    return { sePuede: false, motivo: "Falta el código postal del destino." };
  }

  const subtotal = items.reduce((s, i) => s + i.subtotalArs, 0);

  /*
   * El umbral de envio gratis mas bajo de los que haya puesto el club.
   * Si uno de los productos viaja gratis a partir de cierto monto, el
   * pedido entero viaja gratis: va todo en la misma caja, y cobrarle el
   * envio igual porque sumo un llavero es la clase de detalle por el que
   * alguien abandona el carrito.
   */
  const umbrales = items
    .map((i) => i.envioGratisDesdeArs)
    .filter((u): u is number => typeof u === "number" && u > 0);
  const umbral = umbrales.length > 0 ? Math.min(...umbrales) : null;

  if (umbral !== null && subtotal >= umbral) {
    return {
      sePuede: true,
      costoArs: 0,
      gratis: true,
      pesoGramos: pesoFacturable(items),
      porque: "El envío va sin cargo por el monto de la compra.",
    };
  }

  /*
   * La tarifa del pedido es la mas cara de las que tengan los productos,
   * no la suma: se despacha un bulto. Sumarlas haria que un pedido de
   * tres cosas del mismo club pague tres envios.
   */
  const propias = items
    .map((i) => i.envioFijoArs)
    .filter((t): t is number => typeof t === "number" && t > 0);

  if (propias.length === 0 && tarifaBaseArs === null) {
    return {
      sePuede: false,
      motivo: "Todavía no está configurado cuánto sale el envío.",
    };
  }
  const costoArs = propias.length > 0 ? Math.max(...propias) : tarifaBaseArs!;

  const faltaParaGratis = umbral !== null ? umbral.toLocaleString("es-AR") : null;

  return {
    sePuede: true,
    costoArs,
    gratis: costoArs === 0,
    pesoGramos: pesoFacturable(items),
    porque: faltaParaGratis
      ? `Envío a domicilio. Es gratis a partir de ${faltaParaGratis} pesos.`
      : "Envío a domicilio.",
  };
}

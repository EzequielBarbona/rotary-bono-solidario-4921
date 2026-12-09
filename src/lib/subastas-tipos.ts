/*
 * Las reglas de una subasta, sin tocar la base.
 *
 * Todo lo que decide cuanto hay que ofertar, que se ve mientras esta
 * abierta y quien gano cuando cierra vive aca, en funciones puras. Dos
 * motivos: la pantalla publica es un componente de cliente y no puede
 * importar un archivo que toque Prisma (ver la trampa en CLAUDE.md), y
 * estas son las cuentas que no pueden estar mal, asi que conviene poder
 * probarlas sin levantar Postgres.
 */

export const MODALIDADES = [
  {
    id: "ABIERTA",
    // "Puja abierta" y no "Abierta": en la pantalla el estado tambien dice
    // "abierta", y dos chips pegados que dicen lo mismo sobre cosas
    // distintas se leen como un error.
    nombre: "Puja abierta",
    /** Como funciona, en una linea, para quien la carga. */
    comoFunciona:
      "Se ve cuánto va la mejor oferta y hay que superarla. Gana la más alta cuando cierra.",
    paraQue: "La de siempre, y la que más hace subir el precio. Para una sola cosa.",
  },
  {
    id: "CERRADA",
    nombre: "A sobre cerrado",
    comoFunciona:
      "Cada uno propone su monto una sola vez y nadie ve los de los demás. Al cerrar, gana la más alta.",
    paraQue: "Cuando no se quiere exponer cuánto ofreció cada uno.",
  },
  {
    id: "SEGUNDO_PRECIO",
    nombre: "A sobre cerrado, paga el segundo precio",
    comoFunciona:
      "Igual que la anterior, pero el que gana paga lo que ofreció el segundo.",
    paraQue:
      "Suena raro y tiene sentido: a quien oferta le conviene poner lo que de verdad está dispuesto a pagar en vez de tantear.",
  },
  {
    id: "HOLANDESA",
    nombre: "Precio que baja",
    comoFunciona:
      "Arranca caro y el precio baja solo cada tanto. El primero que lo toma se lo lleva y la subasta termina ahí.",
    paraQue: "Para algo que hay que vender rápido. No hay puja ni espera hasta el final.",
  },
  {
    id: "MULTIPLE",
    nombre: "Varias unidades",
    comoFunciona:
      "Hay varias unidades iguales y ganan las mejores ofertas, una cada uno. Cada ganador paga lo que ofreció.",
    paraQue: "Diez lugares en una cena, cinco camisetas iguales. No para un cuadro.",
  },
] as const;

export type Modalidad = (typeof MODALIDADES)[number]["id"];

/**
 * Un monto como "$ 51.000".
 *
 * A mano y no con `toLocaleString`: el texto lo arma el servidor y lo
 * vuelve a dibujar el navegador, y si cada uno elige su separador React
 * se queja de que el HTML no coincide. Es la misma razon por la que los
 * dias de la semana estan escritos en `lib/dates.ts`.
 */
export function pesos(montoArs: number): string {
  const entero = String(Math.round(montoArs));
  const grupos: string[] = [];
  for (let fin = entero.length; fin > 0; fin -= 3) {
    grupos.unshift(entero.slice(Math.max(0, fin - 3), fin));
  }
  return `$ ${grupos.join(".")}`;
}

export const esModalidad = (texto: string): texto is Modalidad =>
  MODALIDADES.some((m) => m.id === texto);

export const modalidad = (id: Modalidad) =>
  MODALIDADES.find((m) => m.id === id) ?? MODALIDADES[0];

export const ESTADOS = [
  "BORRADOR",
  "PUBLICADA",
  "CERRADA",
  "ADJUDICADA",
  "CANCELADA",
] as const;
export type EstadoSubasta = (typeof ESTADOS)[number];

/** Lo que estas cuentas necesitan saber de una subasta. */
export type ReglasDeSubasta = {
  modalidad: Modalidad;
  baseArs: number;
  reservaArs: number | null;
  compraYaArs: number | null;
  incrementoArs: number;
  pisoArs: number | null;
  bajaCadaMin: number | null;
  bajaArs: number | null;
  unidades: number;
  abreAt: Date;
  cierraAt: Date;
};

export type OfertaParaCalculo = {
  id: number;
  montoArs: number;
  creadaAt: Date;
  anulada: boolean;
};

/**
 * El precio de una holandesa en este momento.
 *
 * Es una cuenta y no una tarea programada que vaya bajando una columna:
 * el sitio corre en Vercel sin cron, y un precio que depende de que un
 * proceso se haya despertado es un precio que alguna vez va a estar mal.
 * Asi, el precio de las 14:03 es el mismo lo mire quien lo mire.
 */
export function precioHolandes(s: ReglasDeSubasta, ahora = new Date()): number {
  if (s.modalidad !== "HOLANDESA") return s.baseArs;
  const cada = s.bajaCadaMin ?? 0;
  const baja = s.bajaArs ?? 0;
  if (cada <= 0 || baja <= 0) return s.baseArs;

  const minutos = Math.floor((ahora.getTime() - s.abreAt.getTime()) / 60000);
  if (minutos <= 0) return s.baseArs;

  const bajado = s.baseArs - Math.floor(minutos / cada) * baja;
  return Math.max(s.pisoArs ?? 0, bajado);
}

/** Si la pantalla publica muestra las ofertas mientras esta abierta. */
export const seVenLasOfertas = (m: Modalidad) => m === "ABIERTA" || m === "MULTIPLE";

/**
 * Cuanto hay que poner, como minimo, para que la oferta valga.
 *
 * `ofertas` son las que ya estan, sin las anuladas. En la holandesa el
 * minimo es tambien el maximo: no se puja, se toma el precio que hay.
 */
export function montoMinimo(
  s: ReglasDeSubasta,
  ofertas: OfertaParaCalculo[],
  ahora = new Date()
): number {
  const validas = ofertas.filter((o) => !o.anulada);

  if (s.modalidad === "HOLANDESA") return precioHolandes(s, ahora);

  /*
   * En las de sobre cerrado el minimo es siempre la base: decirle a
   * alguien "tenes que superar los $50.000" seria contarle justo lo que
   * la modalidad esconde.
   */
  if (s.modalidad === "CERRADA" || s.modalidad === "SEGUNDO_PRECIO") return s.baseArs;

  if (s.modalidad === "MULTIPLE") {
    // Mientras sobren unidades alcanza con la base; cuando no, hay que
    // sacarle el lugar a la mas baja de las que van ganando.
    if (validas.length < s.unidades) return s.baseArs;
    const ganando = ordenadas(validas).slice(0, s.unidades);
    const ultima = ganando[ganando.length - 1];
    return ultima.montoArs + Math.max(1, s.incrementoArs);
  }

  const mejor = validas.reduce((max, o) => Math.max(max, o.montoArs), 0);
  return mejor > 0 ? mejor + Math.max(1, s.incrementoArs) : s.baseArs;
}

/**
 * De mayor a menor, y a igual monto gana la que llego primero.
 *
 * El desempate importa de verdad en las de sobre cerrado, donde dos
 * personas pueden poner el mismo numero redondo sin saberlo. Premiar a
 * la que llego antes es la unica regla que se puede explicar sin que
 * parezca un sorteo.
 */
export function ordenadas(ofertas: OfertaParaCalculo[]): OfertaParaCalculo[] {
  return [...ofertas].sort(
    (a, b) => b.montoArs - a.montoArs || a.creadaAt.getTime() - b.creadaAt.getTime()
  );
}

export type Adjudicacion = {
  /** Quien gano y cuanto le toca pagar. Vacio: quedo desierta. */
  ganadoras: { id: number; aPagarArs: number }[];
  /** Por que quedo desierta, cuando quedo desierta. */
  desiertaPorque: string | null;
};

/**
 * Quien gano y cuanto paga.
 *
 * Es la unica funcion que decide esto. El panel la usa para mostrar el
 * resultado antes de adjudicar y la ruta la vuelve a correr al adjudicar:
 * si la pantalla calculara una cosa y el guardado otra, el club le
 * avisaria a la persona equivocada.
 */
export function adjudicar(
  s: ReglasDeSubasta,
  ofertas: OfertaParaCalculo[]
): Adjudicacion {
  const validas = ordenadas(ofertas.filter((o) => !o.anulada));
  if (validas.length === 0) {
    return { ganadoras: [], desiertaPorque: "No hubo ninguna oferta." };
  }

  /*
   * El precio de reserva se chequea contra la mejor oferta y no contra
   * cada una: si la mejor no llego, no se adjudica nada. Va oculto, asi
   * que quien ofertó no tiene como saber que quedo corto hasta que se lo
   * digan; por eso el panel lo muestra bien claro.
   */
  const mejor = validas[0];
  if (s.reservaArs !== null && mejor.montoArs < s.reservaArs) {
    return {
      ganadoras: [],
      desiertaPorque: `La mejor oferta no llegó al precio de reserva.`,
    };
  }

  if (s.modalidad === "SEGUNDO_PRECIO") {
    // Lo que ofrecio el segundo, y si no hubo segundo, la base: el
    // ganador nunca paga menos de lo que se pedia para entrar.
    const segundo = validas[1]?.montoArs ?? s.baseArs;
    return {
      ganadoras: [{ id: mejor.id, aPagarArs: Math.max(segundo, s.baseArs) }],
      desiertaPorque: null,
    };
  }

  if (s.modalidad === "MULTIPLE") {
    const cuantas = Math.max(1, s.unidades);
    return {
      ganadoras: validas
        .slice(0, cuantas)
        .map((o) => ({ id: o.id, aPagarArs: o.montoArs })),
      desiertaPorque: null,
    };
  }

  return {
    ganadoras: [{ id: mejor.id, aPagarArs: mejor.montoArs }],
    desiertaPorque: null,
  };
}

/** Si una subasta esta recibiendo ofertas en este momento. */
export function estaAbierta(
  s: ReglasDeSubasta & { estado: EstadoSubasta },
  ahora = new Date()
): boolean {
  return s.estado === "PUBLICADA" && s.abreAt <= ahora && s.cierraAt > ahora;
}

/**
 * Por que una oferta no entra, o null si entra.
 *
 * La misma funcion la corren el formulario y la ruta. En el formulario
 * para avisar antes de que la persona mande; en la ruta porque el
 * formulario se puede saltear, y porque entre que se dibujo la pantalla
 * y el envio alguien pudo ofertar mas.
 */
export function porQueNoEntra(
  s: ReglasDeSubasta & { estado: EstadoSubasta },
  ofertas: OfertaParaCalculo[],
  montoArs: number,
  ahora = new Date()
): string | null {
  if (!estaAbierta(s, ahora)) {
    return s.estado === "PUBLICADA" && s.abreAt > ahora
      ? "Todavía no se puede ofertar."
      : "Esta subasta ya está cerrada.";
  }
  if (!Number.isInteger(montoArs) || montoArs <= 0) return "El monto no se entiende.";

  const minimo = montoMinimo(s, ofertas, ahora);

  if (s.modalidad === "HOLANDESA") {
    // Se toma el precio que hay. Mas no tiene sentido y menos es otra cosa.
    return montoArs === minimo
      ? null
      : `En esta subasta se toma el precio que hay: ${pesos(minimo)}.`;
  }

  if (montoArs < minimo) return `La oferta tiene que ser de ${pesos(minimo)} o más.`;
  return null;
}

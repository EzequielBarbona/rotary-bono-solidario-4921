/*
 * Que paginas lleva una edicion del Informativo, y en que orden.
 *
 * La revista de referencia no es una pantalla larga: es una secuencia de
 * paginas, y cada mes lleva las que hacen falta. Una edicion puede no
 * tener proyecto para contar, o llevar tres; puede querer la pagina del
 * equipo o no repetirla todos los meses. Eso lo decide quien arma la
 * revista desde el panel, no el codigo.
 *
 * **Sin Prisma a proposito**: el panel es un componente de cliente y
 * dibuja la vista previa con esto mismo. Es la trampa de siempre (ver
 * "Trampas que ya costaron caro" en CLAUDE.md).
 *
 * Lo que se guarda es un renglon por seccion: el id si va, y el id con un
 * guion adelante si se saco. Lo que no esta nombrado queda como viene por
 * omision, que es la misma regla de las secciones del sitio: **lo que no
 * esta configurado esta abierto**. Asi, una seccion que se agregue al
 * codigo manana aparece sola en las ediciones viejas, en vez de quedar
 * invisible hasta que alguien se acuerde de ir al panel.
 */

/** Una pagina de la revista. El orden de esta lista es el de la revista. */
export const SECCIONES_REVISTA = [
  {
    id: "tapa",
    nombre: "Tapa",
    que: "La foto grande, el número de edición y el recuadro «En esta edición».",
    /** La tapa no se saca ni se mueve: una revista sin tapa no es una revista. */
    fija: true,
  },
  {
    id: "carta",
    nombre: "Las notas firmadas",
    que: "La carta del comité y cualquier otra nota con firma.",
    fija: false,
  },
  {
    id: "equipo",
    nombre: "El equipo del comité",
    que: "Las fotos y los cargos de quienes integran el comité este año rotario.",
    // Va en todas las ediciones y siempre en el mismo lugar: es la pagina
    // por la que el lector sabe a quien escribirle, y el comite se carga
    // una vez por anio, no una vez por mes.
    fija: true,
  },
  {
    id: "fondos",
    nombre: "El período en números",
    que: "El total del distrito y lo que lleva cada uno de los cuatro fondos.",
    fija: false,
  },
  {
    id: "podio",
    nombre: "Mayores donantes",
    que: "Los tres primeros por monto, por acumulado y por socio.",
    fija: false,
  },
  {
    id: "tabla",
    nombre: "Club por club",
    que: "La tabla completa con lo que aportó cada club del distrito.",
    fija: false,
  },
  {
    id: "cero",
    nombre: "Todavía en cero",
    que: "Los clubes que este año rotario no registran ningún aporte.",
    fija: false,
  },
  {
    id: "proyectos",
    nombre: "Proyectos en detalle",
    que: "Una ficha por proyecto, con sus fotos, el monto y a quién preguntarle.",
    fija: false,
  },
  {
    id: "subvenciones",
    nombre: "Subvenciones aprobadas",
    que: "La lista corta de las que Rotary aprobó en el período.",
    fija: false,
  },
  {
    id: "placas",
    nombre: "Placas de campaña",
    que: "El arte que llega hecho y se publica tal cual, a página completa.",
    fija: false,
  },
  {
    id: "anteriores",
    nombre: "Otras ediciones",
    que: "Los links a las ediciones anteriores, al final de todo.",
    fija: false,
  },
] as const;

export type SeccionRevista = (typeof SECCIONES_REVISTA)[number];
export type SeccionId = SeccionRevista["id"];

/** El orden en que van si nadie las toca. */
export const ORDEN_POR_OMISION: SeccionId[] = SECCIONES_REVISTA.map((s) => s.id);

export function esSeccionRevista(x: unknown): x is SeccionId {
  return SECCIONES_REVISTA.some((s) => s.id === x);
}

export function seccionRevista(id: SeccionId): SeccionRevista {
  return SECCIONES_REVISTA.find((s) => s.id === id)!;
}

/**
 * Lo elegido en el panel.
 *
 * `orden` nombra las secciones en el orden en que van, **estén puestas o
 * sacadas**; `fuera` dice cuáles están sacadas. Van juntas y no en una
 * sola lista porque una sección sacada tiene que seguir teniendo lugar:
 * si se perdiera, al volver a ponerla caería en cualquier parte, y en el
 * panel la fila desaparecería y no habría dónde volver a tildarla.
 */
export type Eleccion = { orden: SeccionId[]; fuera: SeccionId[] };

/**
 * Lee lo guardado. Un renglon por seccion; con guion adelante, sacada.
 *
 * Lo que no nombra queda como viene por omision, asi que un texto vacio
 * —o uno escrito a mano con basura— devuelve la revista entera.
 */
export function leerEleccion(texto: string | null | undefined): Eleccion {
  const orden: SeccionId[] = [];
  const fuera: SeccionId[] = [];
  for (const crudo of (texto ?? "").split("\n")) {
    const linea = crudo.trim();
    if (!linea) continue;
    const sacada = linea.startsWith("-");
    const id = (sacada ? linea.slice(1) : linea).trim();
    if (!esSeccionRevista(id)) continue;
    if (orden.includes(id)) continue;
    orden.push(id);
    if (sacada) fuera.push(id);
  }
  return { orden, fuera };
}

/** Lo guarda de vuelta, un renglon por seccion y con guion la sacada. */
export function escribirEleccion(e: Eleccion): string {
  return e.orden.map((id) => (e.fuera.includes(id) ? `-${id}` : id)).join("\n");
}

/**
 * Todas las secciones en orden, puestas y sacadas. Es lo que lista el
 * panel: para volver a poner una hay que poder verla.
 *
 * Una seccion que nadie nombro entra donde iria por omision, es decir
 * detras de la ultima que ya este puesta y que venga antes que ella en
 * `ORDEN_POR_OMISION`. Sin eso, agregar una pagina al codigo la mandaria
 * siempre al final, debajo de "Otras ediciones", en todas las ediciones
 * que ya estaban guardadas. Es la misma regla que el resto del sitio:
 * **lo que no esta configurado esta abierto**.
 */
export function ordenCompleto(e: Eleccion): SeccionId[] {
  const lista = [...e.orden];

  for (const id of ORDEN_POR_OMISION) {
    if (lista.includes(id)) continue;
    const antes = ORDEN_POR_OMISION.slice(0, ORDEN_POR_OMISION.indexOf(id));
    let donde = 0;
    for (let i = 0; i < lista.length; i++) {
      if (antes.includes(lista[i])) donde = i + 1;
    }
    lista.splice(donde, 0, id);
  }

  // La tapa siempre primero, se haya guardado como se haya guardado.
  return ["tapa", ...lista.filter((id) => id !== "tapa")];
}

/** Las que van a la revista: el orden completo menos las sacadas. */
export function ordenDeLaRevista(e: Eleccion): SeccionId[] {
  return ordenCompleto(e).filter((id) => !e.fuera.includes(id));
}

/**
 * Las que de verdad se dibujan: las elegidas que ademas tienen contenido.
 *
 * Una seccion elegida pero vacia no se dibuja. Es lo mismo que hace el
 * resto del sitio con un evento sin publicar: un titulo con nada abajo se
 * lee como que algo se rompio.
 */
export function paginasDeLaRevista(
  e: Eleccion,
  hayContenido: (id: SeccionId) => boolean
): SeccionId[] {
  return ordenDeLaRevista(e).filter((id) => hayContenido(id));
}

/** Mueve una seccion de lugar. La tapa no se mueve. */
export function moverSeccion(e: Eleccion, id: SeccionId, hacia: -1 | 1): Eleccion {
  if (seccionRevista(id).fija) return e;
  const orden = ordenCompleto(e);
  const desde = orden.indexOf(id);
  const destino = desde + hacia;
  // El 0 es la tapa: nada puede pasarle por encima. Y tampoco se corre
  // una fija empujandola con la de al lado, que es lo que pasaba cuando
  // esto solo miraba la seccion que se movia.
  if (desde < 1 || destino < 1 || destino >= orden.length) return e;
  if (seccionRevista(orden[destino]).fija) return e;
  [orden[desde], orden[destino]] = [orden[destino], orden[desde]];
  return { orden, fuera: e.fuera };
}

/** Saca o vuelve a poner una seccion. La tapa no se puede sacar. */
export function alternarSeccion(e: Eleccion, id: SeccionId): Eleccion {
  if (seccionRevista(id).fija) return e;
  const estaba = e.fuera.includes(id);
  return {
    orden: ordenCompleto(e),
    fuera: estaba ? e.fuera.filter((x) => x !== id) : [...e.fuera, id],
  };
}

/*
 * La Loteria de la Ciudad, sin tocar la base ni la red.
 *
 * Aca viven las listas (que sorteos hay, a que hora sale cada uno) y las
 * dos cuentas que importan: leer lo que contesta la Loteria y sacar las
 * ultimas cifras. Separado por lo de siempre —el formulario del panel es
 * un componente de cliente y no puede importar un archivo que toque
 * Prisma— y porque es la cuenta que decide quien gano una rifa: tiene que
 * poder probarse sin levantar Postgres ni salir a internet.
 */

/** Las cinco quinielas del dia, en el orden en que salen. */
export const MODALIDADES_QUINIELA = [
  // `nombre` es como se elige en el panel y `corta` como se lee adentro de
  // una frase: "de la Nocturna" y no "de La Nocturna".
  { id: "PREVIA", nombre: "La Previa", corta: "Previa", hora: "10:15" },
  { id: "PRIMERA", nombre: "La Primera", corta: "Primera", hora: "12:00" },
  { id: "MATUTINA", nombre: "La Matutina", corta: "Matutina", hora: "15:00" },
  { id: "VESPERTINA", nombre: "La Vespertina", corta: "Vespertina", hora: "18:00" },
  { id: "NOCTURNA", nombre: "La Nocturna", corta: "Nocturna", hora: "21:00" },
] as const;

export type ModalidadQuiniela = (typeof MODALIDADES_QUINIELA)[number]["id"];

export const MODALIDADES_IDS = MODALIDADES_QUINIELA.map((m) => m.id);

export function esModalidadQuiniela(texto: string): texto is ModalidadQuiniela {
  return (MODALIDADES_IDS as readonly string[]).includes(texto);
}

export function modalidadQuiniela(id: string) {
  return MODALIDADES_QUINIELA.find((m) => m.id === id) ?? null;
}

/**
 * Cuantas cifras se pueden sortear.
 *
 * La cabeza de la quiniela son cuatro numeros, asi que una rifa de mas de
 * cuatro cifras no se puede sortear con un solo extracto. Nadie hizo una
 * rifa de diez mil numeros todavia, pero la pantalla tiene que decirlo
 * antes y no despues del sorteo.
 */
export const CIFRAS_QUINIELA = [1, 2, 3, 4] as const;

/**
 * El numero que gano, a partir de la cabeza del extracto.
 *
 * La cabeza viene siempre de cuatro cifras, con los ceros adelante
 * ("0347"). Una rifa de tres cifras se sortea por las tres ultimas, y el
 * resultado se devuelve con los ceros que le corresponden a la rifa:
 * "047" y no "47", porque el bono dice 047.
 */
export function ultimasCifras(cabeza: string, cifras: number): string | null {
  const limpio = cabeza.replace(/\D/g, "");
  if (!limpio || cifras < 1) return null;
  if (limpio.length < cifras) return null;
  return limpio.slice(-cifras);
}

/** La modalidad tal cual la abrevia la Loteria en su JSON ("NOCT"). */
export function mismaModalidad(
  abreviada: string,
  modalidad: ModalidadQuiniela
): boolean {
  const a = abreviada.trim().toUpperCase();
  if (!a) return false;
  // La Loteria abrevia cortando: NOCTURNA -> NOCT, VESPERTINA -> VESP.
  // Comparar por prefijo evita tener que mantener a mano una tabla de
  // abreviaturas que ellos pueden alargar cuando quieran.
  return modalidad.startsWith(a) || a.startsWith(modalidad);
}

export type SorteoDeLaLista = {
  numero: number;
  /** Tal cual lo escribe la Loteria: "11/12/2026". */
  fecha: string;
  modalidad: ModalidadQuiniela;
};

/**
 * Los ultimos sorteos, leidos de la pagina de la quiniela.
 *
 * El desplegable de la pagina trae los ultimos 125 sorteos en lineas como
 * `data-value='53281'>11/12/2026 - 21:00 - Sorteo Nº 53281 - NOCTURNA`.
 * No hay un indice en JSON: hay que leerlo de ahi. Por eso esto es
 * tolerante a propia culpa —se queda con las lineas que entiende y
 * descarta el resto— en vez de tirar: que la Loteria agregue una columna
 * no puede dejar al panel sin poder proponer un ganador.
 */
export function leerListaDeSorteos(html: string): SorteoDeLaLista[] {
  const encontrados: SorteoDeLaLista[] = [];
  const renglon =
    /data-value=['"](\d+)['"]\s*>\s*(\d{2}\/\d{2}\/\d{4})[^<]*?-\s*([A-ZÁÉÍÓÚ]+)\s*</g;

  for (const parte of html.matchAll(renglon)) {
    const numero = Number(parte[1]);
    const fecha = parte[2];
    const modalidad = parte[3].toUpperCase();
    if (!Number.isFinite(numero) || !esModalidadQuiniela(modalidad)) continue;
    encontrados.push({ numero, fecha, modalidad });
  }

  return encontrados;
}

/** Que sorteo es el de esa fecha y esa quiniela, si ya esta en la lista. */
export function buscarSorteo(
  lista: SorteoDeLaLista[],
  fecha: string,
  modalidad: ModalidadQuiniela
): number | null {
  const hallado = lista.find(
    (s) => s.fecha === fecha && s.modalidad === modalidad
  );
  return hallado ? hallado.numero : null;
}

export type ExtractoQuiniela = {
  numero: number;
  fecha: string;
  /** Abreviada como la escribe la Loteria: "NOCT". */
  modalidad: string;
  /** Las 20 posiciones de la Ciudad de Buenos Aires, de la 1 a la 20. */
  numeros: string[];
};

/** La jurisdiccion de la Ciudad en el JSON de la Loteria. */
const CIUDAD = "51";

/**
 * El extracto, leido de lo que contesta `includes/resultados-data.php`.
 *
 * Lo que vuelve no es JSON pelado: es `window.RESULTADOS_DATA = [ ... ];`,
 * un archivo pensado para cargarse con un `<script>`. Hay que recortar la
 * asignacion antes de parsear.
 */
export function leerExtracto(cuerpo: string): ExtractoQuiniela | null {
  const abre = cuerpo.indexOf("[");
  const cierra = cuerpo.lastIndexOf("]");
  if (abre < 0 || cierra <= abre) return null;

  let crudo: unknown;
  try {
    crudo = JSON.parse(cuerpo.slice(abre, cierra + 1));
  } catch {
    return null;
  }
  if (!Array.isArray(crudo) || crudo.length === 0) return null;

  const fila = crudo[0] as Record<string, unknown>;
  const numero = Number(fila.sorteo);
  const fecha = typeof fila.fecha === "string" ? fila.fecha : "";
  const modalidad = typeof fila.modalidad === "string" ? fila.modalidad : "";
  if (!Number.isFinite(numero) || !fecha || !modalidad) return null;

  const jurisdicciones = fila.jurisdicciones as
    | Record<string, { numeros?: unknown }>
    | undefined;
  const ciudad = jurisdicciones?.[CIUDAD];
  if (!ciudad || !Array.isArray(ciudad.numeros)) return null;

  const numeros: string[] = [];
  for (const celda of ciudad.numeros as { pos?: unknown; val?: unknown }[]) {
    const pos = Number(celda?.pos);
    const val = typeof celda?.val === "string" ? celda.val.trim() : "";
    if (!Number.isFinite(pos) || pos < 1 || pos > 20) continue;
    if (!/^\d{1,4}$/.test(val)) continue;
    numeros[pos - 1] = val.padStart(4, "0");
  }

  // Sin la cabeza no hay sorteo que proponer: el resto de las posiciones
  // no se usan para nada y un extracto a medias no sirve.
  if (!numeros[0]) return null;

  return { numero, fecha, modalidad, numeros };
}

/** La cabeza del extracto: la posicion 1, que es por la que se sortea. */
export function cabezaDe(extracto: ExtractoQuiniela): string {
  return extracto.numeros[0];
}

/**
 * Como se escribe una fecha para la Loteria.
 *
 * Toma el "2026-12-19" del formulario y devuelve el "19/12/2026" con el
 * que la Loteria etiqueta sus sorteos. No pasa por `Date` a proposito:
 * convertir ida y vuelta es justo donde se pierde un dia por el huso.
 */
export function fechaDeLoteria(iso: string): string | null {
  const parte = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!parte) return null;
  return `${parte[3]}/${parte[2]}/${parte[1]}`;
}

/*
 * Leer la planilla mensual de contribuciones de La Fundacion Rotaria.
 *
 * Este archivo es el contrato con un archivo que todavia no vimos. El
 * distrito recibe el informe todos los meses, pero no sabemos de
 * antemano en que idioma viene, con que encabezados ni con que formato
 * de numero. Asi que en vez de adivinar posiciones de columna —que es lo
 * que rompe el mes que Rotary agrega una columna al medio— el lector
 * trabaja por nombre:
 *
 *   1. busca la fila de encabezados, que es la primera que reconoce dos
 *      columnas o mas;
 *   2. mapea cada encabezado contra una tabla de sinonimos en castellano,
 *      ingles y portugues;
 *   3. lo que no reconoce no lo tira: lo devuelve en `sinMapear` para
 *      que el panel lo pregunte una vez y se guarde la decision.
 *
 * Nada de esto falla en silencio. `leerPlanilla` siempre devuelve los
 * avisos de lo que no pudo resolver —un club que no esta en el padron,
 * un numero ilegible, una columna desconocida— y la pantalla de carga
 * los muestra antes de publicar nada. Es un informe sobre plata de otros:
 * es preferible frenar y preguntar que publicar un numero inventado.
 */

import { DISTRICT_CLUBS } from "@/lib/clubs";
import type { Fondo } from "@/lib/informativo";

/** Las columnas que el Informativo necesita de la planilla. */
export type ColumnaConocida = "club" | "numeroRotary" | "socios" | Fondo | "total";

/**
 * Como puede venir llamada cada columna. Se compara normalizado: sin
 * acentos, sin puntuacion y en minusculas, asi que "Fondo Anual",
 * "FONDO ANUAL" y "fundo anual" caen en la misma entrada.
 *
 * El orden importa: se prueba de la mas especifica a la mas general,
 * porque "total" aparece dentro de "contribucion total al fondo anual".
 */
const SINONIMOS: [ColumnaConocida, string[]][] = [
  ["numeroRotary", ["club id", "id del club", "numero de club", "club number", "id do clube"]],
  ["socios", ["socios", "members", "associados", "cantidad de socios", "membresia", "membership"]],
  ["anual", ["fondo anual", "annual fund", "fundo anual", "anual share", "annual", "anual"]],
  [
    "polioPlus",
    ["polioplus", "polio plus", "fondo polioplus", "polio fund", "fundo polio", "polio"],
  ],
  [
    "dotacion",
    ["fondo de dotacion", "endowment fund", "fundo de dotacao", "dotacion", "endowment", "dotacao"],
  ],
  ["otros", ["otros fondos", "other funds", "outros fundos", "otros", "other", "outros"]],
  ["total", ["total general", "contribucion total", "total contributions", "total geral", "total"]],
  ["club", ["club", "nombre del club", "club name", "clube", "nome do clube", "organizacion"]],
];

export const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** A que columna conocida corresponde un encabezado, si a alguna. */
export function reconocerColumna(encabezado: string): ColumnaConocida | null {
  const n = normalizar(encabezado);
  if (!n) return null;
  for (const [columna, nombres] of SINONIMOS) {
    if (nombres.some((x) => n === x)) return columna;
  }
  for (const [columna, nombres] of SINONIMOS) {
    if (nombres.some((x) => n.includes(x))) return columna;
  }
  return null;
}

/**
 * Un numero de la planilla, en el formato que venga.
 *
 * Rotary manda el mismo informe con separadores distintos segun la
 * region: "1,234.56" en ingles y "1.234,56" en castellano y portugues.
 * Confundirlos no da un error, da un numero mil veces mas chico, que es
 * mucho peor. La regla: manda el ultimo separador que aparece, que es
 * siempre el decimal.
 */
export function leerNumero(valor: unknown): number | null {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  const t = String(valor ?? "").trim();
  if (!t) return 0;
  const limpio = t.replace(/[^\d,.-]/g, "");
  if (!limpio || !/\d/.test(limpio)) return null;
  const ultimaComa = limpio.lastIndexOf(",");
  const ultimoPunto = limpio.lastIndexOf(".");
  let normal = limpio;
  if (ultimaComa >= 0 && ultimoPunto >= 0) {
    // El que va ultimo es el decimal; el otro es separador de miles.
    normal =
      ultimaComa > ultimoPunto
        ? limpio.replace(/\./g, "").replace(",", ".")
        : limpio.replace(/,/g, "");
  } else if (ultimaComa >= 0) {
    // Una coma sola: decimal si deja dos cifras ("1.234,56"), miles si
    // deja tres ("1,234").
    normal =
      limpio.length - ultimaComa - 1 === 3
        ? limpio.replace(/,/g, "")
        : limpio.replace(",", ".");
  }
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

/**
 * El nombre del club del informe, llevado al nombre del padron.
 *
 * Rotary escribe "Rotary Club of Allen" o "Rotary Club de Allen"; el
 * padron dice "Allen". Se compara normalizado y sin el prefijo. Lo que
 * no coincide **no se inventa**: vuelve como aviso para que alguien lo
 * mire, porque un club mal mapeado le roba el aporte a otro.
 */
const PREFIJO = /^(rotary club (of|de|do|da)?|rotary|club)\s+/;

const PADRON = new Map(
  DISTRICT_CLUBS.map((c) => [normalizar(c).replace(PREFIJO, ""), c])
);

export function reconocerClub(nombre: string): string | null {
  const n = normalizar(nombre).replace(PREFIJO, "");
  return PADRON.get(n) ?? null;
}

// ---------------------------------------------------------------- lectura

export type AvisoImportacion = {
  tipo: "columna-desconocida" | "club-desconocido" | "numero-ilegible" | "sin-columna";
  detalle: string;
  fila?: number;
};

export type Lectura = {
  /** Una fila por club reconocido, lista para armar un `Informe`. */
  filas: {
    club: string;
    numeroRotary?: string;
    socios?: number;
    anual: number;
    polioPlus: number;
    dotacion: number;
    otros: number;
  }[];
  /** Encabezados que no supimos interpretar, para preguntarlos una vez. */
  sinMapear: string[];
  avisos: AvisoImportacion[];
  /** En que fila de la planilla estaban los encabezados. */
  filaEncabezados: number;
};

const FONDOS_REQUERIDOS: Fondo[] = ["anual", "polioPlus", "dotacion", "otros"];

/**
 * Lee la planilla ya convertida a matriz de celdas (lo que devuelve
 * cualquier lector de xlsx o de csv). Mantener la conversion afuera deja
 * este modulo sin dependencias y, sobre todo, testeable a mano.
 *
 * `mapeoManual` son las decisiones que alguien ya tomo en el panel para
 * encabezados que no reconocemos: con eso, el segundo mes no pregunta
 * nada.
 */
export function leerPlanilla(
  celdas: unknown[][],
  mapeoManual: Record<string, ColumnaConocida> = {}
): Lectura {
  const avisos: AvisoImportacion[] = [];
  const sinMapear: string[] = [];

  // La fila de encabezados es la primera que reconoce dos columnas: los
  // informes de Rotary traen arriba un titulo y a veces la fecha de
  // corte, y esas filas no reconocen nada.
  let filaEncabezados = -1;
  let columnas: (ColumnaConocida | null)[] = [];
  for (let i = 0; i < Math.min(celdas.length, 25); i++) {
    const posibles = (celdas[i] ?? []).map((c) => {
      const texto = String(c ?? "").trim();
      return mapeoManual[texto] ?? reconocerColumna(texto);
    });
    if (posibles.filter(Boolean).length >= 2) {
      filaEncabezados = i;
      columnas = posibles;
      break;
    }
  }
  if (filaEncabezados < 0) {
    return {
      filas: [],
      sinMapear: [],
      avisos: [
        {
          tipo: "sin-columna",
          detalle:
            "No se reconoció ninguna fila de encabezados en las primeras 25 filas del archivo.",
        },
      ],
      filaEncabezados: -1,
    };
  }

  for (const [i, c] of (celdas[filaEncabezados] ?? []).entries()) {
    const texto = String(c ?? "").trim();
    if (texto && !columnas[i]) sinMapear.push(texto);
  }

  const indice = (k: ColumnaConocida) => columnas.indexOf(k);
  const iClub = indice("club");
  if (iClub < 0) {
    avisos.push({
      tipo: "sin-columna",
      detalle: "No se encontró la columna con el nombre del club.",
    });
  }
  for (const f of FONDOS_REQUERIDOS) {
    if (indice(f) < 0) {
      avisos.push({
        tipo: "sin-columna",
        detalle: `No se encontró la columna del fondo «${f}»: se va a tomar como cero.`,
      });
    }
  }

  const filas: Lectura["filas"] = [];
  for (let i = filaEncabezados + 1; i < celdas.length; i++) {
    const fila = celdas[i] ?? [];
    const crudo = iClub >= 0 ? String(fila[iClub] ?? "").trim() : "";
    if (!crudo) continue;
    // Las filas de totales del pie no son clubes.
    if (/^(total|totales|contribuicao|contribucion|grand total)/i.test(normalizar(crudo))) continue;

    const club = reconocerClub(crudo);
    if (!club) {
      avisos.push({
        tipo: "club-desconocido",
        detalle: `«${crudo}» no figura entre los ${DISTRICT_CLUBS.length} clubes del padrón del distrito.`,
        fila: i + 1,
      });
      continue;
    }

    const montos = {} as Record<Fondo, number>;
    let ilegible = false;
    for (const f of FONDOS_REQUERIDOS) {
      const j = indice(f);
      if (j < 0) {
        montos[f] = 0;
        continue;
      }
      const n = leerNumero(fila[j]);
      if (n === null) {
        avisos.push({
          tipo: "numero-ilegible",
          detalle: `No se pudo leer el monto de «${f}» de ${club}: «${String(fila[j])}».`,
          fila: i + 1,
        });
        ilegible = true;
        break;
      }
      montos[f] = n;
    }
    if (ilegible) continue;

    const iSocios = indice("socios");
    const socios = iSocios >= 0 ? leerNumero(fila[iSocios]) : null;
    const iNum = indice("numeroRotary");
    const numeroRotary = iNum >= 0 ? String(fila[iNum] ?? "").trim() || undefined : undefined;

    filas.push({
      club,
      numeroRotary,
      socios: socios ?? undefined,
      ...montos,
    });
  }

  for (const e of sinMapear) {
    avisos.push({
      tipo: "columna-desconocida",
      detalle: `La columna «${e}» no se reconoció. Si hace falta, se mapea una vez y queda guardada.`,
    });
  }

  return { filas, sinMapear, avisos, filaEncabezados };
}

/**
 * Lo que el panel muestra antes de publicar: que entendio del archivo.
 * Comparar contra el informe anterior es la mejor defensa que tenemos
 * contra una planilla mal leida — si de un mes al otro el total del
 * distrito cae, algo se leyo mal.
 */
export function resumenDeLectura(l: Lectura, totalAnterior?: number) {
  const total = l.filas.reduce(
    (a, f) => a + f.anual + f.polioPlus + f.dotacion + f.otros,
    0
  );
  return {
    clubes: l.filas.length,
    conAporte: l.filas.filter((f) => f.anual + f.polioPlus + f.dotacion + f.otros > 0).length,
    total,
    diferencia: totalAnterior === undefined ? null : total - totalAnterior,
    /** El acumulado del año nunca baja: si bajó, la planilla se leyó mal. */
    sospechoso: totalAnterior !== undefined && total < totalAnterior,
    avisos: l.avisos,
  };
}

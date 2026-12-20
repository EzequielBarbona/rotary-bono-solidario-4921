/*
 * Una edicion de muestra, para poder mirar la revista antes de que
 * llegue el primer archivo de La Fundacion Rotaria.
 *
 * Los montos **son inventados**. Estan hechos con un generador
 * deterministico —mismo resultado en cada build, para que la pagina no
 * cambie sola entre recargas— a partir de la lista real de clubes del
 * distrito. Sirven para dos cosas: ver como queda la revista llena, y
 * descubrir los casos raros (el club en cero, el que aporta todo a un
 * solo fondo, el club chico que gana el per capita) antes de tener los
 * datos de verdad.
 *
 * Cada pagina que los muestra tiene que avisarlo: `esMuestra: true`.
 * Cuando llegue el archivo, este modulo se borra y `EDICIONES` pasa a
 * leer de la base. Nada mas que eso.
 */

import { DISTRICT_CLUBS, esDelInforme } from "@/lib/clubs";
import type { Edicion, FilaClub, Informe } from "@/lib/informativo";

/** Los clubes que el informe nombra: sin Rotaract y sin satelites. */
const CLUBES = DISTRICT_CLUBS.filter(esDelInforme);

/**
 * Generador deterministico. No hace falta que sea bueno: hace falta que
 * de siempre lo mismo y que no agrupe los montos grandes al principio
 * del alfabeto.
 */
function semilla(texto: string) {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
    return ((h >>> 0) % 100000) / 100000;
  };
}

/**
 * Arma el acumulado de un club a una altura del año.
 *
 * `avance` es que fraccion del año paso: el informe de septiembre tiene
 * los mismos clubes que el de octubre, con menos plata. Asi los dos
 * cortes son coherentes entre si y las variaciones del mes dan numeros
 * razonables en vez de ruido.
 */
function filaDe(club: string, avance: number): FilaClub {
  const r = semilla(club);
  const socios = 5 + Math.floor(r() * 42);
  // Un tercio largo de los clubes todavia no aporto nada: es lo que pasa
  // de verdad a esta altura del año, y es la lista que la revista quiere
  // mostrar.
  const aporta = r() > 0.36;
  if (!aporta) return { club, socios, anual: 0, polioPlus: 0, dotacion: 0, otros: 0 };

  // Un club chico puede aportar muchisimo por socio; uno de cincuenta
  // casi nunca. Sin este techo, el club grande gana los dos podios y la
  // muestra no deja ver para que sirve el de per capita.
  const bruto = r() < 0.12 ? 9 : r() < 0.4 ? 3 : 1;
  const escala = socios > 30 ? Math.min(bruto, 2) : bruto;
  const red = (n: number) => Math.round(n / 5) * 5;
  const anual = red(socios * (18 + r() * 55) * escala * avance);
  const polioPlus = r() > 0.45 ? red(socios * (4 + r() * 26) * avance) : 0;
  const dotacion = r() > 0.88 ? red(250 + r() * 1200) : 0;
  const otros = r() > 0.82 ? red(socios * (5 + r() * 40) * avance) : 0;
  return { club, socios, anual, polioPlus, dotacion, otros };
}

const informeDe = (corte: string, avance: number): Informe => ({
  anioRotario: 2027,
  corte,
  archivo: `muestra-${corte}.xlsx`,
  filas: CLUBES.map((c) => filaDe(c, avance)),
});

/*
 * Dos cortes, que son dos ediciones distintas a proposito.
 *
 * La numero 1 cubre de julio a diciembre: sale con el corte de
 * diciembre y no compara contra nada, porque el informe de La Fundacion
 * Rotaria viene acumulado desde julio y el semestre *es* el acumulado.
 * De enero en adelante son mensuales, y ahi si cada una compara contra
 * el corte anterior.
 */
const DICIEMBRE = informeDe("2026-12-31", 0.62);
const ENERO = informeDe("2027-01-31", 1);

const CARTA = {
  slug: "carta-del-comite",
  titulo: "Lo que hacemos con lo que damos",
  firmas: [
    {
      nombre: "Nombre del presidente",
      cargo: "Presidente del Comité de La Fundación Rotaria · Distrito 4921",
    },
  ],
  cuerpo: [
    "Este es el texto de muestra de la carta. Cuando el Informativo esté en marcha, acá va el único texto largo que el comité escribe cada edición: media carilla, firmada, sobre lo que el distrito está haciendo con su Fundación.",
    "Todo lo demás de esta edición —las tablas, los podios, los clubes que todavía no aportaron, las comparaciones contra el corte anterior— se arma solo con el informe que La Fundación Rotaria le manda al distrito. Nadie lo escribe ni lo copia a mano.",
    "La idea es que publicar una edición cueste lo que cuesta subir un archivo y escribir estos dos párrafos.",
  ],
};

const PROYECTO = {
  slug: "proyecto-destacado",
  titulo: "El proyecto destacado",
  bajada: "Acá va el proyecto o la subvención que el comité quiera mostrar.",
  subvencion: "GG0000000",
  montoUsd: 42000,
  club: "Club patrocinador",
  localidad: "Localidad, provincia",
  tipo: "Subvención Global",
  socios: ["Club socio internacional", "Distrito socio"],
  comision: ["Nombre y apellido", "Nombre y apellido", "Nombre y apellido"],
  // Sin fotos: la muestra se dibuja sola y no hay nada que subir todavia.
  fotos: [],
  cuerpo: [
    "Texto de muestra. En esta sección va una subvención global o distrital del 4921: qué se compró o qué se hizo, a cuánta gente alcanza, qué clubes la acompañaron y a quién preguntarle para sumarse.",
    "Es la segunda y última cosa que se escribe a mano en cada edición.",
  ],
  contacto: "Nombre y teléfono de quien puede contar más",
};

export const EDICIONES_DE_MUESTRA: Edicion[] = [
  {
    slug: "2026-12",
    numero: 1,
    periodo: "Julio a diciembre de 2026",
    lapso: "semestre",
    titulo: "El primer semestre del año rotario",
    bajada:
      "Cómo viene el distrito con sus aportes a La Fundación Rotaria en lo que va del año rotario 2026-27, club por club.",
    estado: "publicada",
    publicadaAt: "2027-01-10",
    esMuestra: true,
    informe: DICIEMBRE,
    enEstaEdicion: ["Cómo viene la recaudación", "El proyecto del mes"],
    notas: [{ ...CARTA, bajada: "La primera edición del Informativo: de dónde partimos." }],
    proyectos: [PROYECTO],
    subvenciones: [],
    placas: [],
  },
  {
    slug: "2027-01",
    numero: 2,
    periodo: "Enero de 2027",
    lapso: "mes",
    titulo: "Enero: lo que se movió en el primer mes del año",
    bajada:
      "Qué aportó cada club en enero y cómo quedó el acumulado del año rotario al cierre del mes.",
    estado: "publicada",
    publicadaAt: "2027-02-10",
    esMuestra: true,
    informe: ENERO,
    anterior: DICIEMBRE,
    enEstaEdicion: ["Cómo viene la recaudación", "El proyecto del mes"],
    notas: [{ ...CARTA, bajada: "La segunda edición, ya mensual." }],
    proyectos: [PROYECTO],
    subvenciones: [],
    placas: [],
  },
];

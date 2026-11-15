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

const OCTUBRE = informeDe("2026-10-31", 1);
const SEPTIEMBRE = informeDe("2026-09-30", 0.62);

export const EDICIONES_DE_MUESTRA: Edicion[] = [
  {
    slug: "2026-11",
    numero: 1,
    mes: "Noviembre de 2026",
    titulo: "Noviembre, el mes de La Fundación Rotaria",
    bajada:
      "Cómo viene el distrito con sus aportes al cierre de octubre, club por club, y qué pasó con lo que ya donamos.",
    estado: "publicada",
    publicadaAt: "2026-11-15",
    esMuestra: true,
    informe: OCTUBRE,
    anterior: SEPTIEMBRE,
    carta: {
      slug: "carta-del-mes",
      titulo: "Lo que hacemos con lo que damos",
      bajada:
        "Noviembre es el mes de La Fundación Rotaria. Una buena ocasión para mirar de cerca a dónde fue la plata del año pasado.",
      firma: "Nombre del presidente",
      cargo: "Presidente del Comité de La Fundación Rotaria · Distrito 4921",
      cuerpo: [
        "Este es el texto de muestra de la carta del mes. Cuando el Informativo esté en marcha, acá va el único texto largo que el comité escribe cada edición: media carilla, firmada, sobre lo que el distrito está haciendo con su Fundación.",
        "Todo lo demás de esta edición —las tablas, el podio, los clubes que todavía no aportaron, las comparaciones contra el mes pasado— se arma solo con el informe que La Fundación Rotaria le manda al distrito. Nadie lo escribe ni lo copia a mano.",
        "La idea es que publicar una edición cueste lo que cuesta subir un archivo y escribir estos dos párrafos.",
      ],
    },
    proyecto: {
      slug: "proyecto-del-mes",
      titulo: "El proyecto del mes",
      bajada: "Acá va el proyecto o la subvención que el comité quiera destacar.",
      subvencion: "GG0000000",
      montoUsd: 42000,
      club: "Club patrocinador",
      localidad: "Localidad, provincia",
      socios: ["Club socio internacional", "Distrito socio"],
      cuerpo: [
        "Texto de muestra. En esta sección va una subvención global o distrital del 4921: qué se compró o qué se hizo, a cuánta gente alcanza, qué clubes la acompañaron y a quién preguntarle para sumarse.",
        "Es la segunda y última cosa que se escribe a mano cada mes.",
      ],
      contacto: "Nombre y teléfono de quien puede contar más",
    },
  },
];

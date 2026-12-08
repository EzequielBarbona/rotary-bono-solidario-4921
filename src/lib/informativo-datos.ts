/*
 * Las ediciones del Informativo, leidas de la base.
 *
 * Hasta ahora `EDICIONES` era un arreglo en el codigo con numeros
 * inventados, porque no habia con que llenarlo. Ahora lo carga quien
 * escribe la revista desde /admin/informativo y esto lo lee.
 *
 * **Si la base no tiene ninguna edicion publicada, se devuelven las de
 * muestra.** No es un adorno: sin eso, la portada y el indice quedan en
 * blanco hasta que alguien termine de cargar la primera, y una seccion
 * vacia parece una seccion rota. Las de muestra avisan que son inventadas
 * con `esMuestra`, y cada pantalla que las dibuja pone el cartel.
 */

import { prisma } from "@/lib/prisma";
import { conLimite } from "@/lib/con-limite";
import { conMemoriaCorta } from "@/lib/memoria-corta";
import { EDICIONES_DE_MUESTRA } from "@/lib/informativo-muestra";
import type { Edicion, FilaClub, Informe, Nota, Proyecto } from "@/lib/informativo";

/**
 * Lo que se pide de una edicion para poder armarla entera.
 *
 * Esta escrito una sola vez porque las tres consultas de abajo tienen que
 * traer exactamente lo mismo: si una se olvida de los proyectos, la
 * vista previa muestra una revista distinta de la que se va a publicar.
 */
const COMPLETA = {
  filas: { orderBy: { club: "asc" } },
  notas: { orderBy: { orden: "asc" } },
  proyectos: { orderBy: { orden: "asc" } },
} as const;

type EdicionDeLaBase = NonNullable<
  Awaited<ReturnType<typeof prisma.informativoEdicion.findFirst<{ include: typeof COMPLETA }>>>
>;

/**
 * Parte el texto de un cuadro de texto en parrafos.
 *
 * Un renglon en blanco separa parrafos, que es lo que la persona hace sin
 * que nadie se lo explique. Se guarda tal como lo escribio para que lo
 * que ve mientras escribe sea lo que sale publicado.
 */
const parrafos = (texto: string): string[] =>
  texto
    .split(/\n\s*\n/)
    .map((p) => p.trim().replace(/\s*\n\s*/g, " "))
    .filter(Boolean);

/** Clubes y distritos que acompaniaron, uno por renglon. */
const renglones = (texto: string | null): string[] | undefined => {
  const lista = (texto ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  return lista.length > 0 ? lista : undefined;
};

/**
 * Decimal a number, una sola vez y en un solo lugar.
 *
 * En la base los montos son DECIMAL porque es plata de otros y tiene que
 * volver a salir igual que en la planilla. Del tipo `Edicion` para abajo
 * son `number`, porque todas las cuentas y los formatos del sitio son en
 * numeros de JavaScript. La conversion vive aca y en ningun otro lado.
 */
const aNumero = (d: { toNumber(): number } | null | undefined): number =>
  d ? d.toNumber() : 0;

function informeDe(e: EdicionDeLaBase): Informe {
  const filas: FilaClub[] = e.filas.map((f) => ({
    club: f.club,
    numeroRotary: f.numeroRotary ?? undefined,
    socios: f.socios ?? undefined,
    anual: aNumero(f.anual),
    polioPlus: aNumero(f.polioPlus),
    dotacion: aNumero(f.dotacion),
    otros: aNumero(f.otros),
  }));

  return {
    anioRotario: e.anioRotario,
    corte: e.corte.toISOString().slice(0, 10),
    archivo: e.archivo ?? undefined,
    filas,
  };
}

function notaDe(n: EdicionDeLaBase["notas"][number]): Nota {
  return {
    slug: n.slug,
    titulo: n.titulo,
    bajada: n.bajada ?? undefined,
    firma: n.firma ?? undefined,
    cargo: n.cargo ?? undefined,
    cuerpo: parrafos(n.cuerpo),
  };
}

function proyectoDe(p: EdicionDeLaBase["proyectos"][number]): Proyecto {
  return {
    slug: p.slug,
    titulo: p.titulo,
    bajada: p.bajada ?? undefined,
    subvencion: p.subvencion ?? undefined,
    montoUsd: p.montoUsd ? aNumero(p.montoUsd) : undefined,
    club: p.club,
    localidad: p.localidad ?? undefined,
    socios: renglones(p.socios),
    cuerpo: parrafos(p.cuerpo),
    foto: p.foto ?? undefined,
    fotoPie: p.fotoPie ?? undefined,
    contacto: p.contacto ?? undefined,
  };
}

/**
 * Arma el tipo que miran las pantallas.
 *
 * `anterior` no se guarda: es el informe de la edicion de antes, y
 * tenerlo dos veces en la base es tenerlo mal una de las dos. La primera
 * edicion de un anio rotario no tiene con que comparar y no le hace
 * falta: el informe es acumulado desde julio.
 */
function armar(e: EdicionDeLaBase, anterior?: EdicionDeLaBase): Edicion {
  return {
    slug: e.slug,
    numero: e.numero,
    periodo: e.periodo,
    lapso: e.lapso,
    titulo: e.titulo,
    bajada: e.bajada,
    estado: e.estado === "publicada" ? "publicada" : "borrador",
    publicadaAt: e.publicadaAt?.toISOString().slice(0, 10),
    informe: informeDe(e),
    anterior: anterior ? informeDe(anterior) : undefined,
    notas: e.notas.map(notaDe),
    proyectos: e.proyectos.map(proyectoDe),
  };
}

/**
 * Cuantos socios tiene cada club, para el per capita.
 *
 * Sale del padron de My Rotary que ya esta en la base, no de la planilla:
 * la de La Fundacion a veces no trae la columna de socios, y el padron se
 * actualiza solo con cada importacion. La fila de la planilla igual gana
 * si la trae, porque es la que declara el mismo informe que se publica.
 */
async function padronDeClubes(): Promise<Record<string, number>> {
  const porClub = await prisma.clubSocio.groupBy({
    by: ["club"],
    _count: { _all: true },
    where: { vistoAt: { not: null } },
  });
  return Object.fromEntries(porClub.map((c) => [c.club, c._count._all]));
}

/**
 * Las ediciones, de la mas nueva a la mas vieja.
 *
 * `conBorradores` solo lo pide el panel. La pagina publica nunca lo pasa:
 * un borrador a medio cargar no tiene que poder encontrarse por la URL.
 */
async function leer(conBorradores: boolean): Promise<Edicion[]> {
  const filas = await prisma.informativoEdicion.findMany({
    where: conBorradores ? {} : { estado: "publicada" },
    include: COMPLETA,
    orderBy: { slug: "desc" },
  });
  if (filas.length === 0) return [];

  const padron = await padronDeClubes();

  // Cada una se compara con la de antes, que al venir ordenado de nuevo a
  // viejo es la siguiente del arreglo.
  return filas.map((e, i) => ({ ...armar(e, filas[i + 1]), padron }));
}

/** Las publicadas, con las de muestra como respaldo si no hay ninguna. */
export async function edicionesPublicadas(): Promise<Edicion[]> {
  const deLaBase = await conLimite(
    conMemoriaCorta("informativo:publicadas", () => leer(false), 120),
    [] as Edicion[]
  );
  return deLaBase.length > 0 ? deLaBase : EDICIONES_DE_MUESTRA;
}

/** Una edicion por su slug. Con `conBorradores`, tambien los borradores. */
export async function edicionPorSlug(
  slug: string,
  opciones: { conBorradores?: boolean } = {}
): Promise<Edicion | null> {
  if (opciones.conBorradores) {
    const todas = await leer(true);
    return todas.find((e) => e.slug === slug) ?? null;
  }
  const publicadas = await edicionesPublicadas();
  return publicadas.find((e) => e.slug === slug) ?? null;
}

/** La ultima publicada: es la que abre el indice y la que linkea la portada. */
export async function ultimaEdicion(): Promise<Edicion | null> {
  const todas = await edicionesPublicadas();
  return todas[0] ?? null;
}

/**
 * Los borradores, para la lista del panel.
 *
 * No pasa por `conLimite` ni por la memoria corta a proposito: el panel lo
 * mira quien esta cargando la revista y necesita ver lo que acaba de
 * guardar, no lo que habia hace dos minutos.
 */
export async function edicionesParaElPanel(): Promise<Edicion[]> {
  return leer(true);
}

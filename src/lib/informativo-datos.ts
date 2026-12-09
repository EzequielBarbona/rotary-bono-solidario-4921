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
import type {
  Edicion,
  FilaClub,
  Informe,
  Integrante,
  Nota,
  Placa,
  Proyecto,
  Subvencion,
} from "@/lib/informativo";

/**
 * Lo que se pide de una edicion para poder armarla entera.
 *
 * Esta escrito una sola vez porque las tres consultas de abajo tienen que
 * traer exactamente lo mismo: si una se olvida de los proyectos, la
 * vista previa muestra una revista distinta de la que se va a publicar.
 */
const COMPLETA = {
  filas: { orderBy: { club: "asc" } },
  notas: { orderBy: { orden: "asc" }, include: { firmas: { orderBy: { orden: "asc" } } } },
  proyectos: { orderBy: { orden: "asc" }, include: { fotos: { orderBy: { orden: "asc" } } } },
  subvenciones: { orderBy: { orden: "asc" } },
  placas: { orderBy: { orden: "asc" } },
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
    firmas: n.firmas.map((f) => ({ nombre: f.nombre, cargo: f.cargo ?? undefined })),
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
    tipo: p.tipo ?? undefined,
    club: p.club,
    localidad: p.localidad ?? undefined,
    socios: renglones(p.socios),
    donante: p.donante ?? undefined,
    comision: renglones(p.comision),
    cuerpo: parrafos(p.cuerpo),
    fotos: p.fotos.map((f) => ({ url: f.url, pie: f.pie ?? undefined })),
    contacto: p.contacto ?? undefined,
  };
}

function subvencionDe(s: EdicionDeLaBase["subvenciones"][number]): Subvencion {
  return {
    numero: s.numero,
    club: s.club,
    montoUsd: s.montoUsd ? aNumero(s.montoUsd) : undefined,
  };
}

function placaDe(p: EdicionDeLaBase["placas"][number]): Placa {
  return { imagen: p.imagen, texto: p.texto, enlace: p.enlace ?? undefined };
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
    fotoTapa: e.fotoTapa ?? undefined,
    fotoTapaPie: e.fotoTapaPie ?? undefined,
    enEstaEdicion: renglones(e.enEstaEdicion),
    estado: e.estado === "publicada" ? "publicada" : "borrador",
    publicadaAt: e.publicadaAt?.toISOString().slice(0, 10),
    informe: informeDe(e),
    anterior: anterior ? informeDe(anterior) : undefined,
    notas: e.notas.map(notaDe),
    proyectos: e.proyectos.map(proyectoDe),
    subvenciones: e.subvenciones.map(subvencionDe),
    placas: e.placas.map(placaDe),
  };
}

/**
 * Quienes integran el comite este anio rotario.
 *
 * No cuelga de una edicion: cambia una vez por anio y aparece en todas.
 * Atarlo a la edicion obligaria a cargar las mismas ocho personas todos
 * los meses.
 */
export async function integrantesDelComite(anioRotario: number): Promise<Integrante[]> {
  const filas = await conLimite(
    conMemoriaCorta(`comite:${anioRotario}`, () =>
      prisma.comiteIntegrante.findMany({
        where: { anioRotario },
        orderBy: { orden: "asc" },
      }), 300),
    [] as Awaited<ReturnType<typeof prisma.comiteIntegrante.findMany>>
  );
  return filas.map((i) => ({
    nombre: i.nombre,
    cargo: i.cargo,
    club: i.club ?? undefined,
    foto: i.foto ?? undefined,
    detalle: i.detalle ?? undefined,
  }));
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

/**
 * Las publicadas, con las de muestra como respaldo si no hay ninguna.
 *
 * No pasa por la memoria corta y no es un olvido. Las dos paginas que la
 * usan son ISR (`revalidate = 600`), asi que la base se consulta una vez
 * cada diez minutos y no una vez por visita: el cache de Next ya hace el
 * trabajo. Agregarle memoria del proceso encima solo rompia la
 * publicacion, porque `revalidatePath` rearma la pagina pero no puede
 * vaciar un Map que vive en otra instancia, y la edicion recien publicada
 * seguia dando 404 un rato largo. Si una pantalla nueva necesita esto sin
 * cache de Next, que se cuide ella, como hace `ultimaEdicion`.
 */
export async function edicionesPublicadas(): Promise<Edicion[]> {
  const deLaBase = await conLimite(leer(false), [] as Edicion[]);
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

/**
 * La ultima publicada: es la que abre el indice y la que linkea la portada.
 *
 * Esta si lleva memoria corta, porque la portada es dinamica y la consulta
 * en cada visita. Lo unico que cuesta es que el link de la portada tarde
 * hasta un minuto en apuntar a la edicion nueva; las paginas del
 * Informativo la muestran al instante.
 */
export async function ultimaEdicion(): Promise<Edicion | null> {
  const todas = await conMemoriaCorta("informativo:ultima", edicionesPublicadas, 60);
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

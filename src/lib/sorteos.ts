import { prisma } from "@/lib/prisma";
import { conMemoriaCorta } from "@/lib/memoria-corta";
import { ACCION, registrar, type Actor } from "@/lib/auditoria";
import { avisarPorCampania } from "@/lib/push";
import { extractoDelDia } from "@/lib/quiniela";
import {
  cabezaDe,
  fechaDeLoteria,
  ultimasCifras,
  type ModalidadQuiniela,
} from "@/lib/quiniela-tipos";
import {
  comoSeNombra,
  comoSeSorteo,
  conCeros,
  loteriaDe,
  type ConfigDeSorteo,
} from "@/lib/sorteos-tipos";

/*
 * El sorteo de una campaña: preguntarle a la loteria y publicar el
 * ganador.
 *
 * **Lo propone el sitio y lo confirma una persona.** El sitio va a buscar
 * el extracto, saca las ultimas cifras y deja la propuesta en el panel
 * ("salio el 347, el bono es de Fulano"); publicar es un boton que aprieta
 * alguien. Es la misma regla que las subastas: se cierran solas, no se
 * adjudican solas. Un sorteo que publica solo le pone el nombre de un
 * vecino en la home del distrito sin que nadie haya mirado si el extracto
 * que contesto la loteria es el que corresponde.
 *
 * **La propuesta se puede corregir antes de publicar.** Si el numero que
 * salio no se vendio, cada rifa tiene su regla —el inmediato superior, el
 * siguiente vendido, volver a sortear— y eso no lo decide el codigo. El
 * panel muestra lo que dijo la loteria y deja escribir otro numero; en la
 * auditoria queda que lo cambio una persona.
 *
 * **La consulta se cuelga de que alguien abra una pantalla.** No hay cron
 * en Vercel (ver CLAUDE.md). Por eso `proponerGanador()` se llama al
 * dibujar el panel y al leer la pagina publica de la campaña, con un
 * techo: no se vuelve a preguntar antes de los diez minutos, y nunca
 * antes del dia del sorteo.
 */

/** Cada cuanto, como maximo, se le pregunta a la loteria. */
const ESPERA_MS = 10 * 60 * 1000;

export type FilaSorteo = {
  id: number;
  campania: string;
  loteria: string;
  modalidad: string;
  fecha: string;
  cifras: number;
  buscadoAt: Date | null;
  sorteoNumero: number | null;
  cabeza: string | null;
  numero: string | null;
  ganadorMostrado: string | null;
  ordenId: number | null;
  publicadoAt: Date | null;
  publicadoPor: string | null;
};

const CAMPOS = {
  id: true,
  campania: true,
  loteria: true,
  modalidad: true,
  fecha: true,
  cifras: true,
  buscadoAt: true,
  sorteoNumero: true,
  cabeza: true,
  numero: true,
  ganadorMostrado: true,
  ordenId: true,
  publicadoAt: true,
  publicadoPor: true,
} as const;

/** La configuracion del sorteo de una campaña, si tiene. */
export async function sorteoDe(slug: string): Promise<FilaSorteo | null> {
  return prisma.sorteoCampania.findUnique({
    where: { campania: slug },
    select: CAMPOS,
  });
}

/** Las configuraciones de varias campañas, en una sola consulta. */
export async function sorteosDe(slugs: string[]): Promise<Map<string, FilaSorteo>> {
  if (slugs.length === 0) return new Map();
  const filas = await prisma.sorteoCampania.findMany({
    where: { campania: { in: slugs } },
    select: CAMPOS,
  });
  return new Map(filas.map((f) => [f.campania, f]));
}

/** Guarda por donde se sortea. Crea la fila la primera vez. */
export async function guardarSorteo(
  slug: string,
  config: ConfigDeSorteo,
  actor: Actor,
  ip?: string | null
): Promise<FilaSorteo> {
  const fila = await prisma.sorteoCampania.upsert({
    where: { campania: slug },
    create: {
      campania: slug,
      ...config,
      creadoPor: actor.nombre,
    },
    update: {
      ...config,
      // Cambiar la fecha o la quiniela invalida lo que se habia traido:
      // lo que quedo guardado es el extracto de otro sorteo, y mostrarlo
      // al lado de la configuracion nueva es la forma de publicar el
      // numero equivocado.
      buscadoAt: null,
      sorteoNumero: null,
      cabeza: null,
      editadoPor: actor.nombre,
      editadoAt: new Date(),
    },
    select: CAMPOS,
  });

  await registrar({
    actor,
    accion: ACCION.sorteoConfigurado,
    objeto: "campania",
    objetoId: slug,
    detalle: config,
    ip,
  });

  return fila;
}

/**
 * Le pregunta a la loteria y guarda lo que trajo.
 *
 * Devuelve la fila como quedo. No tira nunca: si la loteria no contesta,
 * la fila vuelve igual y la pantalla dice que todavia no esta.
 *
 * `forzar` saltea la espera de diez minutos, y es lo que hace el boton
 * "volver a mirar" del panel: el dia del sorteo, el que esta esperando
 * aprieta y quiere ver el numero, no esperar un rato mas.
 */
export async function proponerGanador(
  fila: FilaSorteo,
  forzar = false
): Promise<FilaSorteo> {
  // Ya publicado no se vuelve a buscar: lo que se publico es lo que vale.
  if (fila.publicadoAt) return fila;
  if (!loteriaDe(fila.loteria)) return fila;

  const fecha = fechaDeLoteria(fila.fecha);
  if (!fecha) return fila;

  // Antes del dia del sorteo no hay nada que buscar, y preguntar igual
  // seria pegarle a la loteria todos los dias desde que se carga la rifa.
  const hoy = fechaDeLoteria(new Date().toISOString().slice(0, 10));
  if (hoy && aNumero(fecha) > aNumero(hoy)) return fila;

  if (
    !forzar &&
    fila.buscadoAt &&
    Date.now() - fila.buscadoAt.getTime() < ESPERA_MS
  ) {
    return fila;
  }

  const extracto = await extractoDelDia(fecha, fila.modalidad as ModalidadQuiniela);

  const guardada = await prisma.sorteoCampania.update({
    where: { id: fila.id },
    data: {
      buscadoAt: new Date(),
      sorteoNumero: extracto ? extracto.numero : null,
      cabeza: extracto ? cabezaDe(extracto) : null,
    },
    select: CAMPOS,
  });

  // El aviso al celular sale una sola vez: cuando antes no habia cabeza y
  // ahora si. Sin eso, cada pantalla que se abre el dia del sorteo manda
  // el mismo aviso otra vez.
  if (guardada.cabeza && !fila.cabeza) {
    const numero = ultimasCifras(guardada.cabeza, guardada.cifras);
    await avisarPorCampania("sorteo.publicar", fila.campania, {
      titulo: "Salió el sorteo",
      cuerpo: numero
        ? `La lotería dio el ${numero}. Hay que revisarlo y publicarlo.`
        : "Ya está el extracto. Hay que revisarlo y publicarlo.",
      url: "/admin/sorteos",
      etiqueta: `sorteo-${fila.campania}`,
    });
  }

  return guardada;
}

/** "19/12/2026" -> 20261219, para poder comparar dos fechas sin parsear. */
function aNumero(fecha: string): number {
  const [d, m, a] = fecha.split("/");
  return Number(`${a}${m}${d}`);
}

/** El numero que propone la loteria, si ya hay extracto. */
export function numeroPropuesto(fila: FilaSorteo): string | null {
  if (!fila.cabeza) return null;
  return ultimasCifras(fila.cabeza, fila.cifras);
}

export type DuenioDelNumero = {
  ordenId: number;
  nombre: string;
  telefono: string;
  club: string | null;
  mostrado: string;
};

/**
 * De quien es ese numero, si lo compro alguien.
 *
 * Solo una orden pagada cuenta: un numero reservado y sin confirmar no es
 * de nadie todavia. Devuelve null cuando no se vendio, que es lo normal
 * en una rifa que no vendio todo.
 */
export async function duenioDelNumero(
  slug: string,
  numero: string
): Promise<DuenioDelNumero | null> {
  const n = Number(numero.replace(/\D/g, ""));
  if (!Number.isFinite(n)) return null;

  const ticket = await prisma.ticket.findFirst({
    where: { campania: slug, number: n, status: "VENDIDO" },
    select: {
      order: {
        select: {
          id: true,
          buyerName: true,
          buyerPhone: true,
          buyerClub: true,
          status: true,
        },
      },
    },
  });

  const orden = ticket?.order;
  if (!orden || orden.status !== "PAGADO") return null;

  return {
    ordenId: orden.id,
    nombre: orden.buyerName,
    telefono: orden.buyerPhone,
    club: orden.buyerClub,
    mostrado: comoSeNombra(orden.buyerName),
  };
}

/**
 * Publica el ganador.
 *
 * El numero llega del panel y no se recalcula: es el que la persona dio
 * por bueno. El nombre se arma aca y se guarda armado, para que la pagina
 * siga diciendo lo mismo que se publico aunque despues se corrija la
 * orden.
 */
export async function publicarGanador(
  slug: string,
  numero: string,
  digitos: number,
  actor: Actor,
  ip?: string | null
): Promise<{ numero: string; ganador: string | null }> {
  const n = Number(numero.replace(/\D/g, ""));
  const limpio = conCeros(n, digitos);
  const duenio = await duenioDelNumero(slug, limpio);

  await prisma.sorteoCampania.update({
    where: { campania: slug },
    data: {
      numero: limpio,
      ganadorMostrado: duenio ? duenio.mostrado : null,
      ordenId: duenio ? duenio.ordenId : null,
      publicadoAt: new Date(),
      publicadoPor: actor.nombre,
    },
  });

  await registrar({
    actor,
    accion: ACCION.sorteoPublicado,
    objeto: "campania",
    objetoId: slug,
    // El numero y la orden si; el nombre del ganador no, que es un dato
    // de un tercero y el registro lo lee cualquiera que administre.
    detalle: { numero: limpio, ordenId: duenio?.ordenId ?? null },
    ip,
  });

  return { numero: limpio, ganador: duenio ? duenio.mostrado : null };
}

/** Lo saca de la pagina publica. Para el que publico un numero mal. */
export async function despublicarGanador(
  slug: string,
  actor: Actor,
  ip?: string | null
): Promise<void> {
  await prisma.sorteoCampania.update({
    where: { campania: slug },
    data: {
      numero: null,
      ganadorMostrado: null,
      ordenId: null,
      publicadoAt: null,
      publicadoPor: null,
    },
  });

  await registrar({
    actor,
    accion: ACCION.sorteoDespublicado,
    objeto: "campania",
    objetoId: slug,
    ip,
  });
}

export type GanadorPublicado = {
  numero: string;
  ganador: string | null;
  /** El dia del sorteo, no el dia en que alguien apreto publicar. */
  fecha: string;
  /** Por donde se sorteo, en una linea. */
  comoSeSorteo: string;
};

async function frescoElGanador(slug: string): Promise<GanadorPublicado | null> {
  const fila = await prisma.sorteoCampania.findFirst({
    where: { campania: slug, publicadoAt: { not: null }, numero: { not: null } },
    select: {
      numero: true,
      ganadorMostrado: true,
      loteria: true,
      modalidad: true,
      cifras: true,
      fecha: true,
    },
  });
  if (!fila || !fila.numero) return null;
  return {
    numero: fila.numero,
    ganador: fila.ganadorMostrado,
    fecha: fechaDeLoteria(fila.fecha) ?? fila.fecha,
    comoSeSorteo: comoSeSorteo(fila.loteria, fila.modalidad, fila.cifras),
  };
}

/**
 * El ganador, para la pagina publica de la campaña.
 *
 * Con memoria corta porque las tres paginas de campaña son
 * `force-dynamic` y esto es una consulta mas por visita. Treinta segundos
 * es el techo de lo que tarda en aparecer el ganador despues de
 * publicarlo, y se lo avisa al que publica. Vaciarla al guardar no sirve:
 * la ruta que publica y la pantalla que dibuja no comparten el `Map` (es
 * la trampa de `revalidatePath` de siempre).
 */
export async function ganadorPublicado(
  slug: string
): Promise<GanadorPublicado | null> {
  return conMemoriaCorta(`sorteo-${slug}`, () => frescoElGanador(slug), 30);
}

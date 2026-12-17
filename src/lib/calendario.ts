/*
 * El calendario del distrito: los eventos y las fechas importantes.
 *
 * Los carga quien lleva el calendario desde /admin/calendario y los lee
 * la pantalla publica /calendario. La tienda los usa de rebote: un evento
 * con `habilitaRetiro` es un lugar donde el comprador puede retirar lo
 * que compro, asi que lo que se elige al cargar un producto es una fila
 * de esta tabla.
 *
 * **Un evento no publicado no existe para nadie de afuera.** Es la misma
 * regla que el Informativo: se carga de a poco, se revisa, y recien
 * entonces se publica. La diferencia es que aca no hay ediciones de
 * muestra: un calendario sin eventos se dibuja vacio con su cartel, y un
 * evento inventado en el calendario del distrito seria peor que nada.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { conLimite } from "@/lib/con-limite";

// Las listas y los tipos se re-exportan para que el codigo de servidor
// siga pidiendo todo a este archivo y no tenga que saber de la division.
export * from "@/lib/calendario-tipos";
import type { Modalidad, Rama, TipoEvento } from "@/lib/calendario-tipos";
import type { ModoInscripcion } from "@/lib/inscripciones-tipos";

export type RenglonDeCronograma = {
  id: number;
  desdeAt: Date;
  hastaAt: Date | null;
  titulo: string;
  detalle: string | null;
  orden: number;
};

export type Evento = {
  id: number;
  slug: string;
  titulo: string;
  descripcion: string | null;
  inicioAt: Date;
  finAt: Date | null;
  todoElDia: boolean;
  lugar: string | null;
  direccion: string | null;
  localidad: string | null;
  provincia: string | null;
  habilitaRetiro: boolean;
  retiroHastaAt: Date | null;
  inscripcion: ModoInscripcion;
  inscripcionUrl: string | null;
  inscripcionDesdeAt: Date | null;
  inscripcionHastaAt: Date | null;
  cupo: number | null;
  precioArs: number;
  titularCobro: string | null;
  preguntaExtra: string | null;
  publicado: boolean;
  ramas: Rama[];
  tipo: TipoEvento;
  modalidad: Modalidad;
  enlace: string | null;
  cronograma: RenglonDeCronograma[];
};

const CAMPOS = {
  id: true,
  slug: true,
  titulo: true,
  descripcion: true,
  inicioAt: true,
  finAt: true,
  todoElDia: true,
  lugar: true,
  direccion: true,
  localidad: true,
  provincia: true,
  habilitaRetiro: true,
  retiroHastaAt: true,
  inscripcion: true,
  inscripcionUrl: true,
  inscripcionDesdeAt: true,
  inscripcionHastaAt: true,
  cupo: true,
  precioArs: true,
  titularCobro: true,
  preguntaExtra: true,
  publicado: true,
  ramas: true,
  tipo: true,
  modalidad: true,
  enlace: true,
  cronograma: {
    orderBy: [{ desdeAt: "asc" }, { orden: "asc" }],
    select: {
      id: true,
      desdeAt: true,
      hastaAt: true,
      titulo: true,
      detalle: true,
      orden: true,
    },
  },
} satisfies Prisma.EventoDistritoSelect;

/**
 * Cuando un evento deja de estar "por venir".
 *
 * Es el final si lo tiene, y si no el dia entero del inicio: un evento de
 * las 10 de la mañana tiene que seguir apareciendo como proximo a las 11,
 * porque la gente lo busca justamente ese dia.
 */
const terminaEn = (e: { inicioAt: Date; finAt: Date | null }): Date =>
  e.finAt ?? new Date(e.inicioAt.getTime() + 24 * 60 * 60 * 1000);

/** Un cierre o una apertura es una fecha, no algo que dure. */
export const esFecha = (e: { tipo: TipoEvento }) => e.tipo !== "EVENTO";

export const yaPaso = (e: { inicioAt: Date; finAt: Date | null }, ahora = new Date()): boolean =>
  terminaEn(e) < ahora;

/** Los eventos publicados, del mas proximo al mas lejano. */
export async function eventosPublicados(): Promise<Evento[]> {
  return conLimite(
    prisma.eventoDistrito.findMany({
      where: { publicado: true },
      orderBy: { inicioAt: "asc" },
      select: CAMPOS,
    }),
    [] as Evento[]
  );
}

/** Todos, publicados o no. Solo para el panel. */
export async function eventosDelPanel(): Promise<Evento[]> {
  return prisma.eventoDistrito.findMany({
    orderBy: { inicioAt: "desc" },
    select: CAMPOS,
  });
}

export async function eventoDeSlug(slug: string): Promise<Evento | null> {
  return prisma.eventoDistrito.findUnique({ where: { slug }, select: CAMPOS });
}

/**
 * Los eventos donde todavia se puede elegir retirar algo.
 *
 * Son los que habilitan retiro, estan publicados, no pasaron, y cuya
 * fecha de corte —si tienen— no vencio. El corte existe para que el club
 * llegue a preparar los pedidos: sin eso, alguien compra la noche
 * anterior y nadie le lleva la caja.
 */
export async function eventosConRetiro(ahora = new Date()): Promise<Evento[]> {
  const candidatos = await conLimite(
    prisma.eventoDistrito.findMany({
      where: {
        publicado: true,
        habilitaRetiro: true,
        OR: [{ retiroHastaAt: null }, { retiroHastaAt: { gt: ahora } }],
      },
      orderBy: { inicioAt: "asc" },
      select: CAMPOS,
    }),
    [] as Evento[]
  );
  // El "no paso todavia" no se puede pedir en SQL sin repetir la regla de
  // terminaEn en dos lenguajes, y son pocas filas.
  return candidatos.filter((e) => !yaPaso(e, ahora));
}

/**
 * El slug a partir del titulo.
 *
 * Se arma solo porque nadie que carga un evento tiene por que saber que es
 * un slug, y se le pega el año: "asamblea-distrital" se repite todos los
 * años y la columna es unica.
 */
export function slugDeEvento(titulo: string, inicioAt: Date): string {
  const base = titulo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const anio = new Date(inicioAt.getTime() - 3 * 60 * 60 * 1000).getUTCFullYear();
  return `${base || "evento"}-${anio}`;
}

/** Un slug libre, agregando -2, -3... si el armado ya esta tomado. */
export async function slugLibre(base: string, exceptoId?: number): Promise<string> {
  for (let intento = 1; intento < 50; intento++) {
    const candidato = intento === 1 ? base : `${base}-${intento}`;
    const tomado = await prisma.eventoDistrito.findUnique({
      where: { slug: candidato },
      select: { id: true },
    });
    if (!tomado || tomado.id === exceptoId) return candidato;
  }
  // Con 50 eventos del mismo nombre en el mismo año, algo esta mal cargado.
  return `${base}-${Date.now()}`;
}

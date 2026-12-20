import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { avisarPorTitular } from "@/lib/push";
import type { OfertaParaCalculo, ReglasDeSubasta } from "@/lib/subastas-tipos";

export * from "@/lib/subastas-tipos";

/*
 * Las subastas, del lado del servidor.
 *
 * Las reglas —cuanto hay que ofertar, quien gana, cuanto paga— no estan
 * aca sino en `lib/subastas-tipos.ts`, que no toca la base. Este archivo
 * es el que habla con Postgres y nada mas.
 */

export const CAMPOS = {
  id: true,
  slug: true,
  titular: true,
  titulo: true,
  descripcion: true,
  destino: true,
  modalidad: true,
  estado: true,
  baseArs: true,
  reservaArs: true,
  compraYaArs: true,
  incrementoArs: true,
  pisoArs: true,
  bajaCadaMin: true,
  bajaArs: true,
  unidades: true,
  abreAt: true,
  cierraAt: true,
  comoSeEntrega: true,
  creadoPor: true,
  creadoAt: true,
  editadoPor: true,
  editadoAt: true,
  cerradaAt: true,
  adjudicadaPor: true,
  fotos: {
    select: { id: true, url: true, alt: true, orden: true },
    orderBy: { orden: "asc" },
  },
} satisfies Prisma.SubastaSelect;

export type Subasta = Prisma.SubastaGetPayload<{ select: typeof CAMPOS }>;

/** Lo que las reglas necesitan, sacado de la fila. */
export const reglasDe = (s: Subasta): ReglasDeSubasta & { estado: Subasta["estado"] } => ({
  modalidad: s.modalidad,
  estado: s.estado,
  baseArs: s.baseArs,
  reservaArs: s.reservaArs,
  compraYaArs: s.compraYaArs,
  incrementoArs: s.incrementoArs,
  pisoArs: s.pisoArs,
  bajaCadaMin: s.bajaCadaMin,
  bajaArs: s.bajaArs,
  unidades: s.unidades,
  abreAt: s.abreAt,
  cierraAt: s.cierraAt,
});

/**
 * Las ofertas de una subasta **sin los datos de quien oferto**.
 *
 * Es lo unico que puede salir a la pantalla publica: el monto, cuando
 * entro y si esta anulada. El nombre, el telefono, el correo y el DNI
 * los ve el club en el panel y nadie mas. Que la funcion que usa la
 * pagina publica no sepa leerlos es lo que evita que un dia se filtren
 * por un `select` de mas.
 */
export async function ofertasSinDatos(subastaId: number): Promise<OfertaParaCalculo[]> {
  return prisma.ofertaSubasta.findMany({
    where: { subastaId },
    select: { id: true, montoArs: true, creadaAt: true, anulada: true },
    orderBy: { creadaAt: "asc" },
  });
}

export const CAMPOS_OFERTA = {
  id: true,
  montoArs: true,
  nombre: true,
  email: true,
  telefono: true,
  documento: true,
  mensaje: true,
  anulada: true,
  anuladaPor: true,
  motivoAnulada: true,
  ganadora: true,
  aPagarArs: true,
  creadaAt: true,
} satisfies Prisma.OfertaSubastaSelect;

export type Oferta = Prisma.OfertaSubastaGetPayload<{ select: typeof CAMPOS_OFERTA }>;

/** Con los datos de quien oferto. Solo para el panel. */
export async function ofertasDelPanel(subastaId: number): Promise<Oferta[]> {
  return prisma.ofertaSubasta.findMany({
    where: { subastaId },
    select: CAMPOS_OFERTA,
    orderBy: [{ montoArs: "desc" }, { creadaAt: "asc" }],
  });
}

/**
 * Pasa a cerradas las que les llego la hora.
 *
 * Lo hace al leer, igual que `liberarVencidasDeMercadoPago()` con las
 * reservas de la rifa, y por el mismo motivo: no hay tareas programadas
 * —el sitio corre en Vercel sin cron— y meter una para esto seria una
 * pieza mas que puede fallar en silencio. Cerrar al leer significa que
 * la primera persona que entra despues de la hora ve la subasta cerrada,
 * que es exactamente cuando importa.
 *
 * No adjudica: decidir quien gano lo hace una persona desde el panel.
 * Una subasta que se adjudica sola le manda un aviso a alguien antes de
 * que el club haya podido mirar si hubo una oferta en broma.
 */
export async function cerrarVencidas(ahora = new Date()): Promise<number> {
  const vencidas = await prisma.subasta.findMany({
    where: { estado: "PUBLICADA", cierraAt: { lte: ahora } },
    select: { id: true, slug: true, titulo: true, titular: true },
  });
  if (vencidas.length === 0) return 0;

  let cerradas = 0;
  for (const s of vencidas) {
    /*
     * El `where` vuelve a pedir el estado a proposito. Esta funcion la
     * dispara cualquiera que abra la pantalla, asi que dos visitas en el
     * mismo segundo entran aca con la misma subasta: la condicion hace
     * que una sola la cierre, y por lo tanto que el aviso de "hay que
     * adjudicar" salga una vez y no una por visitante.
     */
    const { count } = await prisma.subasta.updateMany({
      where: { id: s.id, estado: "PUBLICADA" },
      data: { estado: "CERRADA", cerradaAt: ahora },
    });
    if (count !== 1) continue;
    cerradas++;

    const cuantas = await prisma.ofertaSubasta.count({
      where: { subastaId: s.id, anulada: false },
    });
    await avisarPorTitular("tienda.subastas", s.titular, {
      titulo: "Cerró una subasta",
      cuerpo:
        cuantas === 0
          ? `“${s.titulo}” cerró sin ofertas.`
          : `“${s.titulo}” cerró con ${cuantas} ${
              cuantas === 1 ? "oferta" : "ofertas"
            }. Hay que adjudicar.`,
      url: "/admin/tienda/subastas",
      etiqueta: `subasta-${s.id}`,
    });
  }
  return cerradas;
}

/** Las que se ven en /subastas: abiertas primero, despues las cerradas. */
export async function subastasPublicas(): Promise<Subasta[]> {
  await cerrarVencidas();
  return prisma.subasta.findMany({
    where: { estado: { in: ["PUBLICADA", "CERRADA", "ADJUDICADA"] } },
    select: CAMPOS,
    orderBy: [{ estado: "asc" }, { cierraAt: "asc" }],
  });
}

/**
 * Una subasta por su slug, para la pantalla publica.
 *
 * Una en borrador o cancelada devuelve null, y la pagina contesta 404:
 * es la misma regla que el Informativo y el calendario. Una pagina vacia
 * que dice "esta subasta no esta disponible" le confirma a cualquiera
 * que la URL existe.
 */
export async function subastaDeSlug(slug: string): Promise<Subasta | null> {
  await cerrarVencidas();
  const s = await prisma.subasta.findUnique({ where: { slug }, select: CAMPOS });
  if (!s) return null;
  return s.estado === "BORRADOR" || s.estado === "CANCELADA" ? null : s;
}

export async function subastasDelPanel(titulares: string[] | null): Promise<Subasta[]> {
  await cerrarVencidas();
  return prisma.subasta.findMany({
    where: titulares ? { titular: { in: titulares } } : undefined,
    select: CAMPOS,
    orderBy: [{ estado: "asc" }, { cierraAt: "desc" }],
  });
}

export function slugDeSubasta(titulo: string): string {
  const base = titulo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "subasta";
}

/** Como el del evento y el del producto: no se recalcula al editar. */
export async function slugLibreDeSubasta(base: string, exceptoId?: number): Promise<string> {
  for (let intento = 1; intento < 50; intento++) {
    const candidato = intento === 1 ? base : `${base}-${intento}`;
    const tomado = await prisma.subasta.findUnique({
      where: { slug: candidato },
      select: { id: true },
    });
    if (!tomado || tomado.id === exceptoId) return candidato;
  }
  return `${base}-${Date.now()}`;
}

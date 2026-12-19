import { prisma } from "@/lib/prisma";
import { campanias } from "@/lib/campanias-base";
import { formatNumero } from "@/lib/campanias";
import type { Modalidad } from "@/lib/subastas-tipos";

/*
 * Lo que una persona compro, pidio, oferto y a que se anoto.
 *
 * Todo se busca **por correo y no por `usuarioId`**, que es como estan
 * guardadas las cuatro cosas: lo vendido tiene que seguir diciendo a
 * nombre de quien se emitio aunque la cuenta se borre, y es el mismo
 * correo con el que `/orden/<id>`, `/pedido/<id>` y `/inscripcion/<id>`
 * abren cada comprobante. Se compara sin distinguir mayusculas porque el
 * que escribio su correo en el checkout no lo escribio igual que Google.
 */

/**
 * Cuantos se muestran de cada cosa.
 *
 * El que compra bonos tiene dos o tres ordenes, pero el que vende en su
 * club puede tener treinta: una pantalla que las trae todas crece sin
 * techo. Se piden `A_LA_VISTA + 1` para saber si falta alguna sin hacer
 * una consulta de mas, como el buscador del padron.
 */
const A_LA_VISTA = 10;

/** Un grupo de cosas y cuantas quedaron afuera. */
export type Tanda<T> = { items: T[]; deMas: number };

export type BonoMio = {
  id: number;
  /** El nombre corto de la campaña, o el slug si ya no existe. */
  campania: string;
  /** A donde lleva la campaña, si todavia esta. */
  ruta: string | null;
  /** Los numeros tal cual se escriben: "0999". Vacio si se liberaron. */
  numeros: string[];
  cantidad: number;
  totalArs: number;
  estado: "PENDIENTE" | "PAGADO" | "EXPIRADO" | "CANCELADO";
  /** Si ya subio la captura de la transferencia. */
  conComprobante: boolean;
  creadoAt: Date;
};

export type PedidoMio = {
  id: number;
  /** Lo que lleva, para reconocerlo sin abrirlo. */
  articulos: string[];
  totalArs: number;
  estado:
    | "PENDIENTE"
    | "PAGADO"
    | "EN_PREPARACION"
    | "ENVIADO"
    | "ENTREGADO"
    | "CANCELADO"
    | "EXPIRADO"
    | "DEVUELTO";
  conComprobante: boolean;
  creadoAt: Date;
};

export type EntradaMia = {
  id: number;
  codigo: string;
  evento: { slug: string; titulo: string; inicioAt: Date };
  cantidad: number;
  totalArs: number;
  estado: "PENDIENTE" | "CONFIRMADA" | "CANCELADA" | "EXPIRADA";
  conComprobante: boolean;
  llego: boolean;
};

export type OfertaMia = {
  subasta: {
    slug: string;
    titulo: string;
    estado: "BORRADOR" | "PUBLICADA" | "CERRADA" | "ADJUDICADA" | "CANCELADA";
    cierraAt: Date;
    modalidad: Modalidad;
  };
  /** La mejor que sigue en pie. Null si se las anularon todas. */
  montoArs: number | null;
  /** Cuantas veces oferto en esa subasta, anuladas incluidas. */
  veces: number;
  anuladas: number;
  gano: boolean;
  /** Lo que le toca pagar, cuando el club ya adjudico. */
  aPagarArs: number | null;
  /**
   * Si va ganando. Null donde no se puede decir: a sobre cerrado seria
   * contar lo que la modalidad esconde, y en la de varias unidades
   * "primero" no quiere decir nada, porque ganan los primeros N.
   */
  vaGanando: boolean | null;
  ultimaAt: Date;
};

export type LoTuyo = {
  bonos: Tanda<BonoMio>;
  pedidos: Tanda<PedidoMio>;
  entradas: Tanda<EntradaMia>;
  ofertas: Tanda<OfertaMia>;
};

/** Parte la lista pedida de mas en lo que se muestra y lo que falta. */
function enTanda<T>(filas: T[]): Tanda<T> {
  return {
    items: filas.slice(0, A_LA_VISTA),
    deMas: Math.max(0, filas.length - A_LA_VISTA),
  };
}

export async function loTuyoDe(email: string): Promise<LoTuyo> {
  const correo = email.trim();
  const suyo = { equals: correo, mode: "insensitive" as const };

  const [ordenes, pedidos, inscripciones, ofertas, lasCampanias] =
    await Promise.all([
      prisma.order.findMany({
        where: { buyerEmail: suyo },
        orderBy: { createdAt: "desc" },
        take: A_LA_VISTA + 1,
        select: {
          id: true,
          campania: true,
          ticketCount: true,
          totalAmount: true,
          status: true,
          receiptMimeType: true,
          createdAt: true,
          tickets: { select: { number: true }, orderBy: { number: "asc" } },
        },
      }),
      prisma.pedidoTienda.findMany({
        where: { compradorEmail: suyo },
        orderBy: { creadoAt: "desc" },
        take: A_LA_VISTA + 1,
        select: {
          id: true,
          totalArs: true,
          estado: true,
          receiptMimeType: true,
          creadoAt: true,
          items: { select: { nombreProducto: true, cantidad: true } },
        },
      }),
      prisma.inscripcionEvento.findMany({
        where: { email: suyo },
        orderBy: { creadoAt: "desc" },
        take: A_LA_VISTA + 1,
        select: {
          id: true,
          codigo: true,
          cantidad: true,
          totalArs: true,
          estado: true,
          receiptMimeType: true,
          acreditadaAt: true,
          evento: { select: { slug: true, titulo: true, inicioAt: true } },
        },
      }),
      // Una puja abierta son varias ofertas de la misma persona a la misma
      // subasta: se agrupan abajo, asi que se trae un techo mas alto que
      // la cantidad de subastas que se van a mostrar.
      prisma.ofertaSubasta.findMany({
        where: { email: suyo },
        orderBy: { creadaAt: "desc" },
        take: (A_LA_VISTA + 1) * 10,
        select: {
          montoArs: true,
          anulada: true,
          ganadora: true,
          aPagarArs: true,
          creadaAt: true,
          subasta: {
            select: {
              id: true,
              slug: true,
              titulo: true,
              estado: true,
              cierraAt: true,
              modalidad: true,
            },
          },
        },
      }),
      campanias(),
    ]);

  const porSlug = new Map(lasCampanias.map((c) => [c.slug, c]));

  const bonos: BonoMio[] = ordenes.map((o) => {
    const campania = porSlug.get(o.campania);
    return {
      id: o.id,
      campania: campania?.nombreCorto ?? o.campania,
      ruta: campania?.ruta ?? null,
      numeros: campania
        ? o.tickets.map((t) => formatNumero(campania, t.number))
        : o.tickets.map((t) => String(t.number)),
      cantidad: o.ticketCount,
      totalArs: o.totalAmount,
      estado: o.status,
      conComprobante: o.receiptMimeType !== null,
      creadoAt: o.createdAt,
    };
  });

  return {
    bonos: enTanda(bonos),
    pedidos: enTanda(
      pedidos.map((p) => ({
        id: p.id,
        articulos: p.items.map((i) =>
          i.cantidad > 1 ? `${i.cantidad} × ${i.nombreProducto}` : i.nombreProducto
        ),
        totalArs: p.totalArs,
        estado: p.estado,
        conComprobante: p.receiptMimeType !== null,
        creadoAt: p.creadoAt,
      }))
    ),
    entradas: enTanda(
      inscripciones.map((i) => ({
        id: i.id,
        codigo: i.codigo,
        evento: i.evento,
        cantidad: i.cantidad,
        totalArs: i.totalArs,
        estado: i.estado,
        conComprobante: i.receiptMimeType !== null,
        llego: i.acreditadaAt !== null,
      }))
    ),
    ofertas: enTanda(await agruparOfertas(ofertas)),
  };
}

type OfertaLeida = {
  montoArs: number;
  anulada: boolean;
  ganadora: boolean;
  aPagarArs: number | null;
  creadaAt: Date;
  subasta: {
    id: number;
    slug: string;
    titulo: string;
    estado: "BORRADOR" | "PUBLICADA" | "CERRADA" | "ADJUDICADA" | "CANCELADA";
    cierraAt: Date;
    modalidad: Modalidad;
  };
};

/**
 * De varias ofertas a la misma subasta queda una fila.
 *
 * En una puja abierta la persona oferta cinco veces y las cinco son la
 * misma historia: lo que quiere saber es cuanto lleva ofertado y si
 * todavia va ganando. Lo otro que hace esta funcion es decidir si eso
 * ultimo se puede contar: en las modalidades a sobre cerrado, no.
 */
async function agruparOfertas(ofertas: OfertaLeida[]): Promise<OfertaMia[]> {
  const porSubasta = new Map<number, OfertaLeida[]>();
  for (const o of ofertas) {
    const suyas = porSubasta.get(o.subasta.id);
    if (suyas) suyas.push(o);
    else porSubasta.set(o.subasta.id, [o]);
  }

  // El maximo de cada subasta se pide junto y no de a una: son hasta
  // once consultas que la pantalla no tiene por que esperar en fila.
  const abiertas = [...porSubasta.values()]
    .map((suyas) => suyas[0].subasta)
    .filter((s) => s.modalidad === "ABIERTA");
  const mejores = new Map<number, number>();
  if (abiertas.length > 0) {
    const topes = await prisma.ofertaSubasta.groupBy({
      by: ["subastaId"],
      where: { subastaId: { in: abiertas.map((s) => s.id) }, anulada: false },
      _max: { montoArs: true },
    });
    for (const t of topes) {
      if (t._max.montoArs !== null) mejores.set(t.subastaId, t._max.montoArs);
    }
  }

  const filas: OfertaMia[] = [];
  for (const suyas of porSubasta.values()) {
    const subasta = suyas[0].subasta;
    const enPie = suyas.filter((o) => !o.anulada);
    const mia = enPie.length
      ? Math.max(...enPie.map((o) => o.montoArs))
      : null;
    const ganadora = suyas.find((o) => o.ganadora && !o.anulada) ?? null;
    const tope = mejores.get(subasta.id);

    filas.push({
      subasta: {
        slug: subasta.slug,
        titulo: subasta.titulo,
        estado: subasta.estado,
        cierraAt: subasta.cierraAt,
        modalidad: subasta.modalidad,
      },
      montoArs: mia,
      veces: suyas.length,
      anuladas: suyas.filter((o) => o.anulada).length,
      gano: ganadora !== null,
      aPagarArs: ganadora?.aPagarArs ?? null,
      vaGanando:
        mia === null || tope === undefined ? null : mia >= tope,
      ultimaAt: suyas.reduce(
        (ultima, o) => (o.creadaAt > ultima ? o.creadaAt : ultima),
        suyas[0].creadaAt
      ),
    });
  }

  return filas.sort((a, b) => b.ultimaAt.getTime() - a.ultimaAt.getTime());
}

/** Si no hay nada que mostrar, la seccion entera no se dibuja. */
export const hayAlgo = (lo: LoTuyo) =>
  lo.bonos.items.length > 0 ||
  lo.pedidos.items.length > 0 ||
  lo.entradas.items.length > 0 ||
  lo.ofertas.items.length > 0;

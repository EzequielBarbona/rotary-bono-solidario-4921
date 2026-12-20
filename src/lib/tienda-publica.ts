/*
 * Lo que la tienda publica necesita leer de la base.
 *
 * Esta separado de `lib/tienda.ts`, que es lo del panel, por lo que trae
 * cada uno: el panel lee todos los productos de un club con sus
 * borradores y sus reservas, y la pantalla publica lee solo lo publicado
 * de los clubes que pueden vender. Mezclarlos era la forma de terminar
 * mostrando un borrador en el catalogo.
 */
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { conLimite } from "@/lib/con-limite";
import { disponible, puedeVender, tarifaBaseDeEnvio } from "@/lib/tienda";
import type { LineaGuardada } from "@/lib/carrito";
import { calcularEnvio, type Cotizacion, type Destino, type ItemParaEnviar } from "@/lib/envio";

/**
 * Lo que se muestra de un producto en la tienda.
 *
 * El vendedor viene adentro y no al lado porque la ley obliga a mostrar a
 * quien se le compra **en la misma pantalla** donde se decide comprar: si
 * fuera otra consulta, tarde o temprano una pantalla se olvidaria de
 * hacerla.
 */
export const CAMPOS_PUBLICOS = {
  id: true,
  slug: true,
  titular: true,
  nombre: true,
  descripcion: true,
  precioArs: true,
  aceptaDescuentos: true,
  esFisico: true,
  pesoGramos: true,
  largoCm: true,
  anchoCm: true,
  altoCm: true,
  aceptaEnvio: true,
  aceptaRetiroEnEventos: true,
  aceptaRetiroAcordado: true,
  detalleRetiro: true,
  envioFijoArs: true,
  envioGratisDesdeArs: true,
  fotos: {
    select: { id: true, url: true, alt: true },
    orderBy: { orden: "asc" },
  },
  // Solo las activas: una variante desactivada es un talle que ya no se
  // vende, y en el catalogo no tiene por que aparecer agotado.
  variantes: {
    where: { activa: true },
    select: { id: true, nombre: true, stock: true, reservado: true, precioArs: true, pesoGramos: true },
    orderBy: { orden: "asc" },
  },
  eventos: {
    select: {
      evento: {
        select: {
          id: true,
          slug: true,
          titulo: true,
          inicioAt: true,
          lugar: true,
          localidad: true,
          habilitaRetiro: true,
          retiroHastaAt: true,
          publicado: true,
        },
      },
    },
  },
  vendedor: {
    select: {
      titular: true,
      nombre: true,
      razonSocial: true,
      cuit: true,
      domicilio: true,
      localidad: true,
      provincia: true,
      codigoPostal: true,
      contactoEmail: true,
      contactoTelefono: true,
      politicaCambios: true,
      activo: true,
    },
  },
} satisfies Prisma.ProductoSelect;

export type ProductoPublico = Prisma.ProductoGetPayload<{ select: typeof CAMPOS_PUBLICOS }>;
export type VariantePublica = ProductoPublico["variantes"][number];
export type VendedorPublico = ProductoPublico["vendedor"];

/** Lo que de verdad se puede llevar hoy de esta variante. */
export const quedan = (v: VariantePublica) => disponible(v);

export const hayStock = (p: ProductoPublico) => p.variantes.some((v) => quedan(v) > 0);

export const precioDe = (p: ProductoPublico, v: VariantePublica) => v.precioArs ?? p.precioArs;

/** El precio mas barato que se puede pagar por este producto. */
export const desdeArs = (p: ProductoPublico) =>
  Math.min(...p.variantes.map((v) => precioDe(p, v)), p.precioArs);

/** Si el producto tiene mas de una cosa para elegir. */
export const tieneQueElegir = (p: ProductoPublico) => p.variantes.length > 1;

/**
 * Los eventos donde este producto se puede retirar **hoy**.
 *
 * Un evento sirve si esta publicado, habilita retiro y todavia no paso su
 * fecha de corte. Se filtra aca y no en la pantalla porque el mismo
 * filtro lo necesita la ruta que crea el pedido: si la pantalla ofreciera
 * uno vencido, la ruta tendria que rechazarlo y nadie entenderia por que.
 */
export function eventosParaRetirar(p: ProductoPublico, ahora = new Date()) {
  if (!p.aceptaRetiroEnEventos) return [];
  return p.eventos
    .map((e) => e.evento)
    .filter(
      (e) =>
        e.publicado &&
        e.habilitaRetiro &&
        (e.retiroHastaAt ? e.retiroHastaAt > ahora : e.inicioAt > ahora)
    )
    .sort((a, b) => a.inicioAt.getTime() - b.inicioAt.getTime());
}

/**
 * Suelta el stock de los pedidos de Mercado Pago que nadie pago.
 *
 * Igual que con las reservas de la rifa: corre al leer la tienda y antes
 * de reservar, **no en una tarea programada**, porque no hay ninguna (el
 * sitio corre en Vercel sin cron) y meter una seria una pieza mas que
 * puede fallar en silencio.
 *
 * Los de transferencia no vencen, por lo mismo de siempre: el comprador
 * ya puso la plata y todavia no miramos el comprobante.
 */
export async function liberarPedidosVencidos(): Promise<number> {
  const vencidos = await prisma.pedidoTienda.findMany({
    where: {
      estado: "PENDIENTE",
      medioPago: "MERCADO_PAGO",
      expiresAt: { lt: new Date() },
    },
    select: { id: true, items: { select: { varianteId: true, cantidad: true } } },
  });
  if (vencidos.length === 0) return 0;

  let sueltos = 0;
  for (const pedido of vencidos) {
    /*
     * Se vuelve a pedir PENDIENTE adentro del update: dos pantallas
     * abiertas disparan esto a la vez, y sin eso el stock se devolveria
     * dos veces por el mismo pedido.
     */
    const cerrado = await prisma.$transaction(async (tx) => {
      const { count } = await tx.pedidoTienda.updateMany({
        where: { id: pedido.id, estado: "PENDIENTE" },
        data: { estado: "EXPIRADO" },
      });
      if (count === 0) return false;
      for (const i of pedido.items) {
        await tx.productoVariante.update({
          where: { id: i.varianteId },
          data: { reservado: { decrement: i.cantidad } },
        });
      }
      return true;
    });
    if (cerrado) sueltos++;
  }
  return sueltos;
}

/** Todo lo que esta a la venta, de los clubes que pueden vender. */
export async function productosPublicados(): Promise<ProductoPublico[]> {
  const filas = await conLimite(
    prisma.producto.findMany({
      where: { estado: "PUBLICADO", vendedor: { activo: true } },
      select: CAMPOS_PUBLICOS,
      orderBy: [{ creadoAt: "desc" }],
    }),
    [] as ProductoPublico[]
  );
  // `puedeVender` mira lo que la ley obliga a tener cargado. Un club al
  // que le falta el CUIT no deberia tener productos publicados, pero el
  // dato se puede borrar despues de publicar.
  return filas.filter((p) => puedeVender(p.vendedor));
}

/**
 * El producto tal como lo ve quien no tiene sesion: solo si esta
 * publicado y el club puede vender. Un borrador da 404, no una pagina que
 * dice "proximamente": es la regla del Informativo y del calendario.
 */
export async function productoALaVenta(slug: string): Promise<ProductoPublico | null> {
  const p = await prisma.producto.findFirst({
    where: { slug, estado: "PUBLICADO", vendedor: { activo: true } },
    select: CAMPOS_PUBLICOS,
  });
  if (!p) return null;
  return puedeVender(p.vendedor) ? p : null;
}

// --------------------------------------------------------- el carrito

export type ItemResuelto = {
  productoId: number;
  varianteId: number;
  slug: string;
  nombreProducto: string;
  nombreVariante: string;
  /** Vacio cuando el producto no tiene nada que elegir. */
  mostrarVariante: boolean;
  foto: string | null;
  precioUnitarioArs: number;
  cantidad: number;
  /** Lo que se puede llevar hoy. Menos que `cantidad` es que no alcanza. */
  quedan: number;
  subtotalArs: number;
  /** Si este renglon entra en el descuento de las chapitas. */
  aceptaDescuentos: boolean;
  esFisico: boolean;
  aceptaEnvio: boolean;
  pesoGramos: number | null;
  largoCm: number | null;
  anchoCm: number | null;
  altoCm: number | null;
  envioFijoArs: number | null;
  envioGratisDesdeArs: number | null;
};

export type EventoDeRetiro = {
  id: number;
  titulo: string;
  inicioAt: Date;
  lugar: string | null;
  localidad: string | null;
};

/**
 * Lo que el comprador le va a comprar a **un** club.
 *
 * Un grupo es un pedido: Mercado Pago cobra un pago en una cuenta, asi
 * que un carrito con cosas de dos clubes son dos pedidos que se pagan por
 * separado. La tienda no lo prohibe, lo parte sola.
 */
export type GrupoDelCarrito = {
  titular: string;
  vendedor: VendedorPublico;
  items: ItemResuelto[];
  subtotalArs: number;
  /**
   * La parte del subtotal sobre la que se calcula el descuento de las
   * chapitas. Se manda aparte y no se recalcula en la pantalla porque la
   * pantalla del carrito es de cliente: la cuenta que se muestra y la que
   * se cobra tienen que salir del mismo numero.
   */
  baseDescontableArs: number;
  unidades: number;
  /** Lo que le falta stock a alguno de los renglones. */
  problemas: string[];
  // Que modos de entrega acepta el pedido entero, no cada producto: lo
  // que se despacha es un bulto solo.
  aceptaEnvio: boolean;
  aceptaRetiroAcordado: boolean;
  detalleRetiro: string | null;
  /** Los eventos que sirven para **todos** los productos del grupo. */
  eventosEnComun: EventoDeRetiro[];
  /** Ningun producto del grupo es algo que haya que mover. */
  nadaQueEnviar: boolean;
};

/**
 * Convierte lo guardado en el navegador en algo que se pueda mostrar y
 * cobrar, **con los precios de ahora**.
 *
 * Las variantes que ya no existen o cuyo producto se despublico no entran
 * en el resultado: la pantalla las saca del navegador al dibujarse.
 */
export async function resolverCarrito(
  lineas: LineaGuardada[],
  ahora = new Date()
): Promise<GrupoDelCarrito[]> {
  if (lineas.length === 0) return [];

  const variantes = await prisma.productoVariante.findMany({
    where: {
      id: { in: lineas.map((l) => l.v) },
      activa: true,
      producto: { estado: "PUBLICADO", vendedor: { activo: true } },
    },
    select: {
      id: true,
      nombre: true,
      stock: true,
      reservado: true,
      precioArs: true,
      pesoGramos: true,
      producto: { select: CAMPOS_PUBLICOS },
    },
  });

  const porTitular = new Map<string, GrupoDelCarrito>();
  // Los productos fisicos de cada grupo, para resolver la entrega
  // despues: hacerlo renglon por renglon obliga a saber cual fue el
  // primero, y el primero del carrito puede no ser fisico.
  const fisicosPorTitular = new Map<string, ProductoPublico[]>();

  for (const linea of lineas) {
    const v = variantes.find((x) => x.id === linea.v);
    if (!v) continue;
    const p = v.producto;
    if (!puedeVender(p.vendedor)) continue;

    const precio = v.precioArs ?? p.precioArs;
    const libres = Math.max(0, v.stock - v.reservado);
    const mostrarVariante = p.variantes.length > 1;
    const comoSeLlama = `${p.nombre}${mostrarVariante ? ` · ${v.nombre}` : ""}`;

    const item: ItemResuelto = {
      productoId: p.id,
      varianteId: v.id,
      slug: p.slug,
      nombreProducto: p.nombre,
      nombreVariante: v.nombre,
      mostrarVariante,
      foto: p.fotos[0]?.url ?? null,
      precioUnitarioArs: precio,
      cantidad: linea.c,
      quedan: libres,
      subtotalArs: precio * linea.c,
      aceptaDescuentos: p.aceptaDescuentos,
      esFisico: p.esFisico,
      aceptaEnvio: p.aceptaEnvio,
      pesoGramos: v.pesoGramos ?? p.pesoGramos,
      largoCm: p.largoCm,
      anchoCm: p.anchoCm,
      altoCm: p.altoCm,
      envioFijoArs: p.envioFijoArs,
      envioGratisDesdeArs: p.envioGratisDesdeArs,
    };

    const grupo = porTitular.get(p.titular) ?? {
      titular: p.titular,
      vendedor: p.vendedor,
      items: [],
      subtotalArs: 0,
      baseDescontableArs: 0,
      unidades: 0,
      problemas: [],
      aceptaEnvio: false,
      aceptaRetiroAcordado: false,
      detalleRetiro: null,
      eventosEnComun: [],
      nadaQueEnviar: true,
    };

    grupo.items.push(item);
    grupo.subtotalArs += item.subtotalArs;
    if (item.aceptaDescuentos) grupo.baseDescontableArs += item.subtotalArs;
    grupo.unidades += item.cantidad;
    if (libres < linea.c) {
      grupo.problemas.push(
        libres === 0
          ? `"${comoSeLlama}" se agotó.`
          : `De "${comoSeLlama}" queda${libres === 1 ? "" : "n"} ${libres}.`
      );
    }

    porTitular.set(p.titular, grupo);
    if (p.esFisico) {
      const ya = fisicosPorTitular.get(p.titular) ?? [];
      // Dos variantes del mismo producto no cuentan dos veces.
      if (!ya.some((x) => x.id === p.id)) ya.push(p);
      fisicosPorTitular.set(p.titular, ya);
    }
  }

  /*
   * Los modos de entrega del pedido son la **interseccion** de los de sus
   * productos, no la union: si una de las dos cosas no se manda por
   * correo, el pedido no se manda por correo. Lo que se despacha es un
   * bulto solo.
   */
  for (const [titular, grupo] of porTitular) {
    const fisicos = fisicosPorTitular.get(titular) ?? [];
    grupo.nadaQueEnviar = fisicos.length === 0;

    if (grupo.nadaQueEnviar) {
      // Una inscripcion o una donacion con contraprestacion no se manda
      // ni se retira, pero el pedido necesita un modo igual.
      grupo.aceptaEnvio = false;
      grupo.aceptaRetiroAcordado = true;
      grupo.eventosEnComun = [];
      continue;
    }

    grupo.aceptaEnvio = fisicos.every((p) => p.aceptaEnvio);
    grupo.aceptaRetiroAcordado = fisicos.every((p) => p.aceptaRetiroAcordado);
    grupo.detalleRetiro = fisicos.find((p) => p.detalleRetiro)?.detalleRetiro ?? null;

    const listas = fisicos.map((p) => eventosParaRetirar(p, ahora));
    const comunes = listas[0].filter((e) => listas.every((l) => l.some((x) => x.id === e.id)));
    grupo.eventosEnComun = comunes.map((e) => ({
      id: e.id,
      titulo: e.titulo,
      inicioAt: e.inicioAt,
      lugar: e.lugar,
      localidad: e.localidad,
    }));
  }

  return [...porTitular.values()];
}

/** Las variantes que el servidor reconoce, para limpiar el navegador. */
export async function variantesVivas(ids: number[]): Promise<number[]> {
  if (ids.length === 0) return [];
  const filas = await prisma.productoVariante.findMany({
    where: {
      id: { in: ids },
      activa: true,
      producto: { estado: "PUBLICADO", vendedor: { activo: true } },
    },
    select: { id: true },
  });
  return filas.map((f) => f.id);
}

/** Lo que `calcularEnvio` necesita de un grupo del carrito. */
export const paraEnviar = (g: GrupoDelCarrito): ItemParaEnviar[] =>
  g.items
    .filter((i) => i.esFisico)
    .map((i) => ({
      nombre: i.nombreProducto,
      cantidad: i.cantidad,
      subtotalArs: i.subtotalArs,
      aceptaEnvio: i.aceptaEnvio,
      pesoGramos: i.pesoGramos,
      largoCm: i.largoCm,
      anchoCm: i.anchoCm,
      altoCm: i.altoCm,
      envioFijoArs: i.envioFijoArs,
      envioGratisDesdeArs: i.envioGratisDesdeArs,
    }));

/**
 * Cuanto sale mandar este grupo a este destino.
 *
 * Es el unico lugar donde la tienda cotiza: la pantalla y la ruta que
 * crea el pedido llaman a esta misma funcion, por lo mismo que las
 * subastas corren `porQueNoEntra()` en los dos lados. Si cada una hiciera
 * su cuenta, el comprador pagaria uno y el club cobraria otro.
 */
export async function cotizarGrupo(
  g: GrupoDelCarrito,
  destino: Destino
): Promise<Cotizacion> {
  return calcularEnvio(paraEnviar(g), destino, await tarifaBaseDeEnvio());
}

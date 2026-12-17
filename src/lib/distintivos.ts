import { prisma } from "@/lib/prisma";
import { conMemoriaCorta } from "@/lib/memoria-corta";
import {
  type Chapita,
  descuentoDe,
  SLUG_POLIOPLUS,
} from "@/lib/distintivos-tipos";

export type { Chapita };
export {
  COLORES_DE_CHAPITA,
  clasesDeColor,
  descuentoDe,
  descuentoEnPesos,
  inicialesDeChapita,
  anioRotarioDe,
  SLUG_POLIOPLUS,
} from "@/lib/distintivos-tipos";

/*
 * Los distintivos contra la base. Las reglas puras estan en
 * `lib/distintivos-tipos.ts`, que es lo que importan las pantallas de
 * cliente.
 */

const CAMPOS = {
  slug: true,
  nombre: true,
  detalle: true,
  color: true,
  icono: true,
  descuentoPorciento: true,
} as const;

/**
 * El catalogo entero, para el panel. Incluye los desactivados: una
 * chapita que se saca de la lista no se puede volver a prender.
 */
export async function distintivosDelPanel() {
  return prisma.distintivo.findMany({
    orderBy: [{ orden: "asc" }, { id: "asc" }],
    include: { _count: { select: { otorgados: true } } },
  });
}

/**
 * Las chapitas que lleva puestas una cuenta, hoy.
 *
 * Deja afuera las vencidas y las de un distintivo desactivado: el que
 * dejo de aportar no sigue cobrando el descuento. Lo que no hace es
 * borrarlas, porque fue socio ese año y eso no deja de ser cierto.
 */
export async function chapitasDe(usuarioId: number): Promise<Chapita[]> {
  const ahora = new Date();
  const filas = await prisma.distintivoUsuario.findMany({
    where: {
      usuarioId,
      distintivo: { activo: true },
      OR: [{ hastaAt: null }, { hastaAt: { gt: ahora } }],
    },
    select: { distintivo: { select: CAMPOS } },
    orderBy: { distintivo: { orden: "asc" } },
  });
  return filas.map((f) => f.distintivo);
}

/**
 * El descuento que le toca a quien esta mirando la tienda, con la
 * chapita que lo justifica. Null cuando no tiene ninguna que descuente.
 *
 * Con memoria corta de 20 segundos, como las secciones: lo pregunta
 * cada pantalla de la tienda y el carrito, y la chapita de alguien no
 * cambia dos veces por minuto.
 */
export async function descuentoDeUsuario(
  usuarioId: number
): Promise<Chapita | null> {
  return conMemoriaCorta(
    `distintivo-descuento:${usuarioId}`,
    async () => descuentoDe(await chapitasDe(usuarioId)),
    20
  );
}

/**
 * Pone una chapita, o la renueva si ya estaba.
 *
 * Es un upsert y no un create porque el que se dio de baja y vuelve ya
 * tiene su fila: con un create, volver a ser socio seria un error de
 * clave repetida en la cara de quien aprueba.
 */
export async function otorgarDistintivo(
  slug: string,
  usuarioId: number,
  puestoPor: string,
  nota?: string
): Promise<boolean> {
  const chapita = await prisma.distintivo.findUnique({
    where: { slug },
    select: { id: true, activo: true },
  });
  if (!chapita || !chapita.activo) return false;

  await prisma.distintivoUsuario.upsert({
    where: {
      distintivoId_usuarioId: { distintivoId: chapita.id, usuarioId },
    },
    create: { distintivoId: chapita.id, usuarioId, puestoPor, nota },
    // Vuelve a abrirla: desdeAt queda en la primera vez, que es el dato
    // que le importa al socio ("desde 2024").
    update: { hastaAt: null, nota },
  });
  return true;
}

/**
 * Le pone fecha de fin a una chapita. No la borra, por lo de siempre:
 * la persona la tuvo y el registro tiene que poder decirlo.
 */
export async function vencerDistintivo(
  slug: string,
  usuarioId: number
): Promise<boolean> {
  const chapita = await prisma.distintivo.findUnique({
    where: { slug },
    select: { id: true },
  });
  if (!chapita) return false;

  const tocadas = await prisma.distintivoUsuario.updateMany({
    where: { distintivoId: chapita.id, usuarioId, hastaAt: null },
    data: { hastaAt: new Date() },
  });
  return tocadas.count > 0;
}

/** La chapita de los socios PolioPlus, si el distrito no la borro. */
export async function chapitaPolioPlus() {
  return prisma.distintivo.findUnique({
    where: { slug: SLUG_POLIOPLUS },
    select: { ...CAMPOS, activo: true },
  });
}

/**
 * Cuanto descuenta hoy la chapita de socio PolioPlus. Cero si el
 * distrito la desactivo o le puso el descuento en cero.
 *
 * Lo pregunta la publicidad de arriba de la tienda y el checkout, que lo
 * muestran tenga o no la persona la chapita: el numero esta en un solo
 * lugar, asi subirlo al 15% es editar la chapita y no tres pantallas.
 */
export async function descuentoPolioPlus(): Promise<number> {
  return conMemoriaCorta(
    "distintivo-polioplus-porciento",
    async () => {
      const chapita = await chapitaPolioPlus();
      return chapita?.activo ? chapita.descuentoPorciento : 0;
    },
    60
  );
}

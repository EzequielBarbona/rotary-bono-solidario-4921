import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { conMemoriaCorta } from "@/lib/memoria-corta";
import {
  aLiviana,
  CAMPANIAS,
  esTipoDocumento,
  type Campania,
  type CampaniaLiviana,
  type Contacto,
  type Foto,
  type Institucion,
} from "@/lib/campanias";
import { ACCION, registrar, type Actor } from "@/lib/auditoria";
import { leerTitular } from "@/lib/titular";

/*
 * Las campañas que se dan de alta desde el panel.
 *
 * Las dos primeras —el PolioPlus y la camiseta— estan escritas en
 * `lib/campanias.ts`, con una pagina a mano cada una, y de ahi no se
 * mueven: una esta vendiendo hoy y sus paginas dicen cosas que ningun
 * formulario va a preguntar. Lo que se carga en el panel sale de la tabla
 * `CampaniaBono` y se dibuja con la pagina de molde de `/bono/<slug>`.
 *
 * **Las dos fuentes devuelven el mismo tipo.** `filaACampania()` convierte
 * la fila en un `Campania` igual al del archivo, asi que la compra, la
 * grilla de numeros, el panel de ventas, los avisos al celular y la
 * tarjeta de WhatsApp no distinguen una de otra ni preguntan de donde
 * vino. El precio de eso es que la funcion que busca una campaña por slug
 * pasa a ser asincronica: es la unica diferencia que se nota desde afuera.
 */

/** La ruta publica de una campaña cargada desde el panel. */
export const rutaDeBono = (slug: string) => `/bono/${slug}`;

const MEMORIA = "campanias-base";

/*
 * Los logos del distrito, que es lo que encabeza una campaña cuando el
 * club no carga ninguno. Repetido aca y no importado de `campanias.ts`
 * porque alla es privado: es el default de las dos del codigo, no una
 * constante que se comparta.
 */
const LOGO_DISTRITO: Institucion = {
  nombre: "Distrito Rotary 4921",
  logo: "/brand/rotary-endpolio-lockup-color.png",
  ancho: 640,
  alto: 286,
};

type FilaCampania = Prisma.CampaniaBonoGetPayload<object>;

/**
 * Las listas que se guardan como JSON, leidas con desconfianza.
 *
 * Postgres devuelve lo que se guardo, y lo que se guardo lo valido la
 * ruta de la API el dia que se cargo. Pero una fila puede venir de una
 * version anterior del formulario, o escrita a mano: una foto sin `src`
 * rompe la pantalla publica de la campaña, que es la que ve el que
 * compra. Asi que cada elemento se revisa antes de dejarlo pasar, y lo
 * que no cierra se descarta en silencio.
 */
function leerFotos(crudo: Prisma.JsonValue): Foto[] {
  if (!Array.isArray(crudo)) return [];
  const salida: Foto[] = [];
  for (const item of crudo) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const o = item as Record<string, unknown>;
    if (typeof o.src !== "string" || o.src.length === 0) continue;
    salida.push({
      src: o.src,
      alt: typeof o.alt === "string" ? o.alt : "",
      ancho: typeof o.ancho === "number" && o.ancho > 0 ? o.ancho : 1200,
      alto: typeof o.alto === "number" && o.alto > 0 ? o.alto : 1200,
    });
  }
  return salida;
}

function leerSoporte(crudo: Prisma.JsonValue): Contacto[] {
  if (!Array.isArray(crudo)) return [];
  const salida: Contacto[] = [];
  for (const item of crudo) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const o = item as Record<string, unknown>;
    if (typeof o.wa !== "string" || o.wa.length === 0) continue;
    salida.push({
      quien: typeof o.quien === "string" ? o.quien : "",
      wa: o.wa,
      texto: typeof o.texto === "string" ? o.texto : o.wa,
    });
  }
  return salida;
}

function leerLogos(crudo: Prisma.JsonValue): Institucion[] {
  if (!Array.isArray(crudo)) return [LOGO_DISTRITO];
  const salida: Institucion[] = [];
  for (const item of crudo) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const o = item as Record<string, unknown>;
    if (typeof o.logo !== "string" || o.logo.length === 0) continue;
    salida.push({
      nombre: typeof o.nombre === "string" ? o.nombre : "",
      logo: o.logo,
      ancho: typeof o.ancho === "number" && o.ancho > 0 ? o.ancho : 640,
      alto: typeof o.alto === "number" && o.alto > 0 ? o.alto : 256,
      ...(typeof o.escala === "number" ? { escala: o.escala } : {}),
    });
  }
  // Una campaña sin ningun logo deja el encabezado vacio, que se lee como
  // que la pagina se rompio. El del distrito siempre corresponde.
  return salida.length > 0 ? salida : [LOGO_DISTRITO];
}

/** La fila de la base con la forma exacta de las campañas del codigo. */
export function filaACampania(fila: FilaCampania): Campania {
  return {
    slug: fila.slug,
    ruta: rutaDeBono(fila.slug),
    titulo: fila.titulo,
    nombreCorto: fila.nombreCorto,
    bajada: fila.bajada,
    instituciones: leerLogos(fila.logos),
    premio: fila.premio,
    ...(fila.premioDetalle ? { premioDetalle: fila.premioDetalle } : {}),
    precioArs: fila.precioArs,
    documento: esTipoDocumento(fila.documento) ? fila.documento : "dni",
    pideClub: fila.pideClub,
    totalNumeros: fila.totalNumeros,
    primerNumero: fila.primerNumero,
    digitos: fila.digitos,
    // El resto del sitio espera la fecha en ISO con huso, igual que la
    // escribe a mano el archivo de las dos campañas viejas.
    cierreAt: fila.cierreAt ? fila.cierreAt.toISOString() : null,
    sorteo: fila.sorteo,
    // Siempre null: el ganador de una rifa cargada desde el panel sale de
    // SorteoCampania, que es donde queda quien lo publico y cuando. El
    // campo `ganador` existe para las dos campañas del codigo, que se
    // sortearon antes de que /admin/sorteos estuviera en la web.
    ganador: null,
    soporte: leerSoporte(fila.soporte),
    fotos: leerFotos(fila.fotos),
    cuenta: {
      titular: fila.cuentaTitular,
      cbu: fila.cuentaCbu,
      alias: fila.cuentaAlias,
      ...(fila.cuentaCuit ? { cuit: fila.cuentaCuit } : {}),
      ...(fila.cuentaNumero ? { numero: fila.cuentaNumero } : {}),
    },
    publicada: fila.publicada,
    paleta: {
      fondo: fila.paletaFondo,
      texto: fila.paletaTexto,
      acento: fila.paletaAcento,
      acentoTexto: fila.paletaAcentoTexto,
    },
  };
}

const frescasDeLaBase = async (): Promise<Campania[]> => {
  const filas = await prisma.campaniaBono.findMany({ orderBy: { id: "asc" } });
  return filas.map(filaACampania);
};

/**
 * Las de la base, con memoria corta.
 *
 * Las campañas cambian una vez por campaña y se leen en cada visita de la
 * portada, del menu y de los tres pasos de la compra. Los 20 segundos son
 * los mismos que usan las secciones, y por lo mismo: alcanzan para que
 * una instancia caliente no consulte cien veces por minuto, y son poco
 * tiempo para el que acaba de guardar en el panel.
 */
const deLaBase = () => conMemoriaCorta(MEMORIA, frescasDeLaBase, 20);

/**
 * Todas las campañas del sitio: las dos del codigo y las de la base.
 *
 * Primero las del codigo, que es el orden del registro de siempre, y
 * despues las cargadas por fecha de alta. Las pantallas que muestran
 * varias igual las reordenan por estado.
 */
export async function campanias(): Promise<Campania[]> {
  return [...CAMPANIAS, ...(await deLaBase())];
}

/**
 * Una campaña por su slug, de donde sea que este.
 *
 * Primero las del codigo, y no por orden de importancia: si algun dia
 * alguien carga en el panel una campaña con el slug de una de las dos
 * viejas, gana la vieja. Al reves, una fila escrita a mano en la base le
 * cambiaria el precio y la cuenta bancaria a una campaña que esta
 * vendiendo.
 */
export async function campaniaDe(slug: string): Promise<Campania | null> {
  const propia = CAMPANIAS.find((c) => c.slug === slug);
  if (propia) return propia;
  return (await deLaBase()).find((c) => c.slug === slug) ?? null;
}

/** Lo que el encabezado y el pie necesitan de las campañas de la base. */
export async function livianasDeLaBase(): Promise<CampaniaLiviana[]> {
  return (await deLaBase()).map(aLiviana);
}

// ------------------------------------------------------------ el panel

/**
 * Las campañas de la base que puede tocar esta persona.
 *
 * Sin acotar ve todas; acotada a un club, las de ese club. Las dos del
 * codigo no se listan: no se editan desde el panel, se editan en el
 * repositorio.
 */
export async function campaniasDelPanel(alcance: {
  todo: boolean;
  clubes: string[];
}): Promise<FilaCampania[]> {
  if (alcance.todo) {
    return prisma.campaniaBono.findMany({ orderBy: { creadoAt: "desc" } });
  }
  if (alcance.clubes.length === 0) return [];
  return prisma.campaniaBono.findMany({
    where: { titular: { in: alcance.clubes.map((c) => `club:${c}`) } },
    orderBy: { creadoAt: "desc" },
  });
}

export const campaniaDelPanelPorSlug = (slug: string) =>
  prisma.campaniaBono.findUnique({ where: { slug } });

export const campaniaDelPanelPorId = (id: number) =>
  prisma.campaniaBono.findUnique({ where: { id } });

/** Si el slug ya esta tomado, mirando las dos fuentes. */
export async function slugTomado(slug: string, exceptoId?: number): Promise<boolean> {
  if (CAMPANIAS.some((c) => c.slug === slug)) return true;
  const fila = await prisma.campaniaBono.findUnique({
    where: { slug },
    select: { id: true },
  });
  return fila !== null && fila.id !== exceptoId;
}

/**
 * El slug de una campaña nueva, armado del nombre corto.
 *
 * Sin año pegado atras, al contrario de los eventos: una campaña se
 * anuncia por su nombre ("la rifa de la camiseta") y el link se reparte
 * por WhatsApp. "rifa-camiseta-2027" se lee peor y no agrega nada, porque
 * la misma rifa no se repite dos años seguidos con el mismo nombre. Si
 * pasa, `slugLibreDeCampania()` le pone un -2.
 */
export function slugDeCampania(nombre: string): string {
  const base = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return base || "bono";
}

/** Un slug libre, agregando -2, -3... si el armado ya esta tomado. */
export async function slugLibreDeCampania(base: string): Promise<string> {
  for (let intento = 1; intento < 50; intento++) {
    const candidato = intento === 1 ? base : `${base}-${intento}`;
    if (!(await slugTomado(candidato))) return candidato;
  }
  return `${base}-${Date.now()}`;
}

/**
 * Que le falta a una campaña para poder ponerse a la venta.
 *
 * Igual que `faltaParaVender()` en la tienda, y por lo mismo: el alta se
 * puede guardar incompleta —casi nunca se tiene todo a mano el primer
 * dia— y el control esta donde empieza a entrar plata, no donde se carga
 * el dato. Devuelve la lista para mostrarsela, no un booleano: "falta
 * algo" no le dice a nadie que ir a buscar.
 */
export function faltaParaPublicar(fila: {
  cierreAt: Date | null;
  sorteo: string | null;
  precioArs: number;
  cuentaCbu: string;
  cuentaAlias: string;
  cuentaTitular: string;
  premio: string;
  soporte: Prisma.JsonValue;
}): string[] {
  const falta: string[] = [];
  if (!fila.premio.trim()) falta.push("qué se sortea");
  if (fila.precioArs <= 0) falta.push("el precio del número");
  if (!fila.cierreAt) falta.push("cuándo cierra la venta");
  if (!fila.sorteo?.trim()) falta.push("cómo se sortea");
  // Las tres juntas y no una por una: sin cuenta completa, el que quiere
  // comprar no puede transferir, que es el unico medio que no depende de
  // configurar Mercado Pago.
  if (!fila.cuentaTitular.trim() || !fila.cuentaCbu.trim() || !fila.cuentaAlias.trim()) {
    falta.push("la cuenta donde se transfiere (titular, CBU y alias)");
  }
  if (leerSoporte(fila.soporte).length === 0) {
    falta.push("un WhatsApp al que escribirle si algo falla");
  }
  return falta;
}

/** Lo que el formulario del panel guarda de una campaña. */
export type DatosCampania = {
  titulo: string;
  nombreCorto: string;
  bajada: string;
  premio: string;
  premioDetalle: string | null;
  precioArs: number;
  documento: string;
  pideClub: boolean;
  totalNumeros: number;
  primerNumero: number;
  digitos: number;
  cierreAt: Date | null;
  sorteo: string | null;
  cuentaTitular: string;
  cuentaCbu: string;
  cuentaAlias: string;
  cuentaCuit: string | null;
  cuentaNumero: string | null;
  soporte: Contacto[];
  fotos: Foto[];
  logos: Institucion[];
  paletaFondo: string;
  paletaTexto: string;
  paletaAcento: string;
  paletaAcentoTexto: string;
};

/**
 * Da de alta la campaña **y siembra sus numeros**, en una transaccion.
 *
 * Los numeros de una campaña son filas de `Ticket`: la grilla sale de ahi
 * y reservar es un UPDATE sobre esas filas. Una campaña sin sembrar
 * muestra la grilla vacia y no vende nada, y el que la dio de alta no
 * tiene como enterarse hasta que alguien entra a comprar. Por eso van
 * juntos: o queda la campaña con sus mil numeros, o no queda nada.
 *
 * Es el unico lugar del sitio que crea numeros desde una pantalla. El
 * script `sembrar-numeros.mjs` sigue existiendo para las dos campañas del
 * codigo, que no tienen alta.
 */
export async function crearCampania(
  slug: string,
  titular: string,
  datos: DatosCampania,
  actor: Actor,
  ip?: string | null
): Promise<{ id: number; numeros: number }> {
  const resultado = await prisma.$transaction(async (tx) => {
    const fila = await tx.campaniaBono.create({
      data: {
        slug,
        titular,
        ...datos,
        soporte: datos.soporte as unknown as Prisma.InputJsonValue,
        fotos: datos.fotos as unknown as Prisma.InputJsonValue,
        logos: datos.logos as unknown as Prisma.InputJsonValue,
        // Nace sin publicar siempre, sin importar lo que mande el
        // formulario: publicar es el momento en que empieza a entrar
        // plata, y es un boton aparte con su propio permiso.
        publicada: false,
        creadoPor: actor.nombre,
      },
      select: { id: true },
    });

    const numeros = Array.from({ length: datos.totalNumeros }, (_, i) => ({
      campania: slug,
      number: datos.primerNumero + i,
    }));
    const { count } = await tx.ticket.createMany({
      data: numeros,
      // Un slug nuevo no puede tener numeros, pero si alguien reusa el de
      // una campaña borrada a mano, mejor dejar los que estan que
      // caerse: lo que no se puede es duplicar un numero vendido.
      skipDuplicates: true,
    });
    return { id: fila.id, numeros: count };
  });

  await registrar({
    actor,
    accion: ACCION.campaniaCreada,
    objeto: "campania",
    objetoId: slug,
    detalle: {
      titular,
      premio: datos.premio,
      precioArs: datos.precioArs,
      numeros: resultado.numeros,
    },
    ip,
  });
  return resultado;
}

/**
 * Guarda los cambios de una campaña ya dada de alta.
 *
 * La numeracion no se toca: `totalNumeros`, `primerNumero` y `digitos`
 * quedan como se dieron de alta, porque las filas de `Ticket` ya estan
 * creadas y alguna puede estar vendida. Agrandar la tirada a mitad de
 * venta es sembrar mas numeros, no editar un campo, y achicarla es borrar
 * numeros que alguien compro.
 */
export async function guardarCampania(
  id: number,
  datos: Omit<DatosCampania, "totalNumeros" | "primerNumero" | "digitos">,
  actor: Actor,
  ip?: string | null
): Promise<void> {
  const fila = await prisma.campaniaBono.update({
    where: { id },
    data: {
      ...datos,
      soporte: datos.soporte as unknown as Prisma.InputJsonValue,
      fotos: datos.fotos as unknown as Prisma.InputJsonValue,
      logos: datos.logos as unknown as Prisma.InputJsonValue,
      editadoPor: actor.nombre,
      editadoAt: new Date(),
    },
    select: { slug: true },
  });

  await registrar({
    actor,
    accion: ACCION.campaniaEditada,
    objeto: "campania",
    objetoId: fila.slug,
    ip,
  });
}

/**
 * Pone la campaña a la venta, o la saca.
 *
 * Despublicar no cancela nada: los numeros vendidos siguen vendidos y la
 * orden de cada uno sigue en pie. Lo que hace es cerrar la venta, que es
 * lo que hace falta cuando se cargo algo mal y ya esta a la vista.
 */
export async function publicarCampania(
  id: number,
  publicada: boolean,
  actor: Actor,
  ip?: string | null
): Promise<void> {
  const fila = await prisma.campaniaBono.update({
    where: { id },
    data: { publicada, editadoPor: actor.nombre, editadoAt: new Date() },
    select: { slug: true },
  });

  await registrar({
    actor,
    accion: publicada ? ACCION.campaniaPublicada : ACCION.campaniaDespublicada,
    objeto: "campania",
    objetoId: fila.slug,
    ip,
  });
}

/**
 * Cuantos numeros tiene cada campaña de la base, y cuantos vendidos.
 *
 * En una sola consulta para todas: el panel abre con la lista entera y
 * una consulta por fila son veinte consultas para una pantalla que se
 * mira de refilon.
 */
export async function numerosPorCampania(
  slugs: string[]
): Promise<Map<string, { total: number; vendidos: number }>> {
  const salida = new Map<string, { total: number; vendidos: number }>();
  if (slugs.length === 0) return salida;

  const filas = await prisma.ticket.groupBy({
    by: ["campania", "status"],
    where: { campania: { in: slugs } },
    _count: { _all: true },
  });

  for (const fila of filas) {
    const actual = salida.get(fila.campania) ?? { total: 0, vendidos: 0 };
    actual.total += fila._count._all;
    if (fila.status === "VENDIDO") actual.vendidos += fila._count._all;
    salida.set(fila.campania, actual);
  }
  return salida;
}

/**
 * Que club organiza esta campaña, en castellano.
 *
 * Para la pantalla del panel y para el pie de la pagina publica: el que
 * compra tiene derecho a saber a quien le compra, y "club:Rotary Club de
 * Neuquen" no es una forma de decirselo.
 */
export function organizaDe(titular: string): string {
  const leido = leerTitular(titular);
  if (!leido) return "el Distrito 4921";
  return leido.tipo === "club" ? leido.valor : "el Distrito 4921";
}

/*
 * La memoria corta **no se vacia al guardar**, y es a proposito.
 *
 * La ruta que guarda y la pantalla que dibuja casi nunca son la misma
 * instancia en Vercel, asi que vaciar el `Map` no sirve: es la misma
 * trampa que `revalidatePath` (ver CLAUDE.md). Es la decision que ya se
 * tomo en `lib/secciones.ts`: el panel no usa la memoria —lee la tabla
 * directo— y la pantalla publica se actualiza en los 20 segundos
 * siguientes. Al que carga una campaña eso no lo molesta: antes de
 * publicarla no la ve nadie.
 */

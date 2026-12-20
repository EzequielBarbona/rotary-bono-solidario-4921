import { prisma } from "@/lib/prisma";
import { ACCION, registrar, type Actor } from "@/lib/auditoria";
import { armarApariencia, aparienciaDe } from "@/lib/tema";
import {
  esMiembro,
  mismoClub,
  type Pertenencia,
  type Rama,
  type Vinculo,
} from "@/lib/pertenencia-tipos";

export * from "@/lib/pertenencia-tipos";

/*
 * Quien pertenece a la institucion, del lado de la base.
 *
 * El camino es siempre el mismo: la persona **declara** (rama, socio o
 * aspirante, club) y despues alguien confirma. Confirmar lo hace el
 * cruce con el padron de My Rotary cuando el correo coincide, y una
 * persona del club o del distrito cuando no.
 *
 * Por que no alcanza con lo declarado: lo reservado a socios —la revista
 * con los numeros de donaciones, el padron del club— se abre con esto.
 * Si bastara con elegir "Rotary" en un desplegable, no habria nada
 * reservado. Declararse igual sirve para algo: la cuenta funciona, la
 * persona compra y oferta, y queda en la cola.
 *
 * El padron solo tiene Rotary. Rotaract e Interact no estan ahi y no van
 * a estar, asi que esos los confirma siempre una persona. No es una
 * limitacion a arreglar: es como es el padron.
 */

/** Lo que hace falta saber de alguien para decidir que ve. */
export const pertenenciaDe = (u: {
  rama: Rama | null;
  vinculo: Vinculo | null;
  club: string | null;
  vinculoEstado: string;
}): Pertenencia => ({
  rama: u.rama,
  vinculo: u.vinculo,
  club: u.club,
  estado: u.vinculoEstado as Pertenencia["estado"],
});

/**
 * La persona declara a que club pertenece.
 *
 * Si el correo de la cuenta esta en el padron de ese club, queda
 * confirmada en el acto: es el mismo dato que miraria a mano el que
 * aprueba, y hacerlo esperar para que alguien confirme lo que la base ya
 * sabe es la forma mas segura de que la cola no se mire nunca.
 */
export async function declarar(
  usuarioId: number,
  datos: { rama: Rama | null; vinculo: Vinculo | null; club: string | null },
  actor: Actor
): Promise<Pertenencia> {
  const persona = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: { id: true, email: true, rotaryId: true, vinculoEstado: true },
  });
  if (!persona) throw new Error("No existe esa cuenta.");

  // Sin rama no hay nada que confirmar: es el que compra una rifa y no es
  // de la casa, y tambien el que se declaro por error y se vuelve atras.
  if (!datos.rama) {
    const limpio = await prisma.usuario.update({
      where: { id: usuarioId },
      data: {
        rama: null,
        vinculo: null,
        club: null,
        vinculoEstado: "SIN_DECLARAR",
        socioId: null,
        verificadoAt: null,
        verificadoPor: null,
      },
    });
    return pertenenciaDe(limpio);
  }

  /*
   * El cruce automatico solo para Rotary. El padron de My Rotary tiene
   * los clubes Rotaract listados, pero no a sus socios, e Interact ni
   * siquiera aparece: ahi confirma siempre una persona, y decir otra
   * cosa seria prometer algo que la base no tiene.
   */
  const delPadron =
    datos.rama === "ROTARY" && datos.club
      ? await socioDelPadron(datos.club, persona)
      : null;

  const guardado = await prisma.usuario.update({
    where: { id: usuarioId },
    data: {
      rama: datos.rama,
      vinculo: datos.vinculo,
      club: datos.club,
      vinculoEstado: delPadron ? "VERIFICADO" : "DECLARADO",
      socioId: delPadron?.id ?? null,
      verificadoAt: delPadron ? new Date() : null,
      // "padron" y no un nombre de persona: no aprobo nadie, coincidio el
      // correo. Si despues hay que revisarlo, importa saber cual fue.
      verificadoPor: delPadron ? "padron" : null,
    },
  });

  await registrar({
    actor,
    accion: delPadron ? ACCION.pertenenciaVerificada : ACCION.pertenenciaDeclarada,
    objeto: "usuario",
    objetoId: usuarioId,
    detalle: {
      rama: datos.rama,
      vinculo: datos.vinculo,
      club: datos.club,
      ...(delPadron ? { via: "padron", socioId: delPadron.id } : {}),
    },
  });

  return pertenenciaDe(guardado);
}

/**
 * La fila del padron que es esa persona **y es del club que declaro**.
 *
 * Dos llaves, y el orden importa:
 *
 * 1. **El id de My Rotary**, si la persona lo cargo en su perfil. Es el
 *    unico identificador que no cambia ni se comparte: un correo pasa de
 *    mano cuando alguien deja el club, y el de un dominio propio se
 *    reasigna.
 * 2. **El correo**, que es lo que tiene el que todavia no cargo el id.
 *    Mira los dos que trae el padron, el de contacto y el de My Rotary,
 *    que en la mitad de las fichas es el unico cargado.
 *
 * Se busca en todo el padron y recien despues se compara el club, en vez
 * de filtrar por club en la consulta: los dos lados escriben el nombre
 * distinto ("Neuquén" en el padron de My Rotary, "Rotary Club de
 * Neuquen" en la tabla de contactos), asi que un `where club` no
 * encontraria nunca nada. Ver mismoClub().
 *
 * Que el club tenga que coincidir no es un detalle, ni siquiera con el
 * id: sin eso, un socio de un club podria declararse de otro y quedar
 * confirmado solo.
 */
async function socioDelPadron(
  club: string,
  quien: { email: string | null; rotaryId: string | null }
) {
  const id = quien.rotaryId?.trim() ?? "";
  const correo = quien.email?.trim().toLowerCase() ?? "";
  if (!id && !correo) return null;

  const filas = await prisma.clubSocio.findMany({
    where: {
      OR: [
        ...(id ? [{ rotaryId: { equals: id, mode: "insensitive" as const } }] : []),
        ...(correo
          ? [
              { email: { equals: correo, mode: "insensitive" as const } },
              { onlineId: { equals: correo, mode: "insensitive" as const } },
            ]
          : []),
      ],
    },
    select: { id: true, nombre: true, club: true, rotaryId: true },
  });

  const delClub = filas.filter((f) => mismoClub(f.club, club));
  // El que coincide por id gana: si el padron tiene dos fichas del mismo
  // club con ese correo —pasa, porque un matrimonio comparte el correo—,
  // el id dice cual de las dos es.
  return delClub.find((f) => id && f.rotaryId?.trim().toLowerCase() === id.toLowerCase())
    ?? delClub[0]
    ?? null;
}

/**
 * Vuelve a probar el cruce con el padron, para el que ya se declaro.
 *
 * Existe porque el id de My Rotary se carga en el perfil, que es una
 * pantalla distinta de la que pregunta el club, y casi siempre despues:
 * sin esto, el que se declara el lunes y carga su id el martes se queda
 * en la cola aunque la base ya lo pueda reconocer, y nadie entiende por
 * que. Devuelve true si esta llamada fue la que lo confirmo.
 */
export async function reintentarPadron(usuarioId: number, actor: Actor): Promise<boolean> {
  const persona = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: {
      email: true,
      rotaryId: true,
      rama: true,
      club: true,
      vinculoEstado: true,
    },
  });
  // Solo al que espera. El RECHAZADO no se reabre solo: alguien ya lo
  // miro y dijo que no, y que se de vuelta cargando un id es
  // exactamente lo que no tiene que poder hacerse sin que nadie lo vea.
  if (!persona || persona.vinculoEstado !== "DECLARADO") return false;
  if (persona.rama !== "ROTARY" || !persona.club) return false;

  const delPadron = await socioDelPadron(persona.club, persona);
  if (!delPadron) return false;

  const tomada = await prisma.usuario.updateMany({
    where: { id: usuarioId, vinculoEstado: "DECLARADO" },
    data: {
      vinculoEstado: "VERIFICADO",
      socioId: delPadron.id,
      verificadoAt: new Date(),
      verificadoPor: "padron",
    },
  });
  if (tomada.count !== 1) return false;

  await registrar({
    actor,
    accion: ACCION.pertenenciaVerificada,
    objeto: "usuario",
    objetoId: usuarioId,
    detalle: { via: "padron", socioId: delPadron.id, club: persona.club },
  });
  return true;
}

/** Lo que el panel muestra de cada persona en la cola. */
const EN_LA_COLA = {
  id: true,
  nombre: true,
  email: true,
  rama: true,
  vinculo: true,
  club: true,
  creadoAt: true,
  vinculoEstado: true,
  verificadoAt: true,
  verificadoPor: true,
} as const;

/**
 * Si uno de los clubes que le toca a esa persona es ese club.
 *
 * `null` quiere decir todos los clubes: es el permiso sin acotar.
 *
 * Se compara con mismoClub() y no con un `===` por lo de siempre —las
 * dos listas escriben el mismo club distinto— y eso tiene un efecto
 * buscado: el club Rotary y su Rotaract apadrinado cuentan como el
 * mismo. Es quien tiene que confirmar a un rotaractiano, porque Rotaract
 * no esta en el padron y nadie mas lo conoce de cerca.
 */
export const alcanzaElClub = (clubes: string[] | null, club: string | null) =>
  clubes === null || clubes.some((c) => mismoClub(c, club));

/**
 * Las que esperan que alguien las mire, de los clubes que le tocan.
 *
 * El club no se filtra en la consulta sino aca: los nombres de los dos
 * lados no coinciden letra por letra (ver socioDelPadron) y un
 * `where club in [...]` dejaria la cola vacia sin decir por que. Son
 * unas pocas filas en estado DECLARADO, no vale una consulta mas fina.
 */
export async function pendientes(clubes: string[] | null) {
  const filas = await prisma.usuario.findMany({
    where: { vinculoEstado: "DECLARADO", activo: true },
    select: EN_LA_COLA,
    orderBy: { creadoAt: "asc" },
  });
  return filas.filter((f) => alcanzaElClub(clubes, f.club));
}

/**
 * Las ultimas que alguien ya decidio.
 *
 * Van abajo de la cola porque es lo que deja ver que la decision se
 * guardo, y porque el error que se comete al aprobar en serie —apretar
 * el boton de la fila de al lado— solo se nota mirando lo que quedo
 * hecho. Las que confirmo el padron no entran: no las decidio nadie, y
 * son muchas mas.
 */
export async function ultimasDecididas(clubes: string[] | null, cuantas = 10) {
  const filas = await prisma.usuario.findMany({
    where: {
      vinculoEstado: { in: ["VERIFICADO", "RECHAZADO"] },
      verificadoPor: { not: "padron" },
      verificadoAt: { not: null },
      activo: true,
    },
    select: EN_LA_COLA,
    orderBy: { verificadoAt: "desc" },
    take: cuantas * 4,
  });
  return filas.filter((f) => alcanzaElClub(clubes, f.club)).slice(0, cuantas);
}

/**
 * Alguien del club o del distrito dice que si.
 *
 * El `where` vuelve a pedir DECLARADO: la cola se abre en dos pestañas
 * y en dos telefonos, y sin eso el segundo clic vuelve a anotar en la
 * auditoria una decision que ya habia tomado otro, con su nombre encima
 * del anterior. Devuelve false cuando no fue esta llamada la que
 * decidio, que es lo que la pantalla necesita para decir "ya lo miro
 * alguien" en vez de un error.
 */
export async function verificar(
  usuarioId: number,
  actor: Actor,
  ip?: string | null
): Promise<boolean> {
  const tomada = await prisma.usuario.updateMany({
    where: { id: usuarioId, vinculoEstado: "DECLARADO", activo: true },
    data: { vinculoEstado: "VERIFICADO" },
  });
  if (tomada.count !== 1) return false;

  const guardado = await prisma.usuario.update({
    where: { id: usuarioId },
    data: { verificadoAt: new Date(), verificadoPor: actor.nombre },
    select: { rama: true, vinculo: true, club: true },
  });
  await registrar({
    actor,
    accion: ACCION.pertenenciaVerificada,
    objeto: "usuario",
    objetoId: usuarioId,
    detalle: { ...guardado, via: "persona" },
    ip,
  });
  return true;
}

/**
 * Alguien dice que no.
 *
 * Queda RECHAZADO y no vuelve a SIN_DECLARAR para no revisar dos veces
 * el mismo caso, y porque la persona tiene que poder ver que lo miraron.
 */
export async function rechazar(
  usuarioId: number,
  motivo: string,
  actor: Actor,
  ip?: string | null
): Promise<boolean> {
  const tomada = await prisma.usuario.updateMany({
    where: { id: usuarioId, vinculoEstado: "DECLARADO", activo: true },
    data: { vinculoEstado: "RECHAZADO" },
  });
  if (tomada.count !== 1) return false;

  const guardado = await prisma.usuario.update({
    where: { id: usuarioId },
    data: {
      socioId: null,
      verificadoAt: new Date(),
      verificadoPor: actor.nombre,
    },
    select: { rama: true, vinculo: true, club: true },
  });
  await registrar({
    actor,
    accion: ACCION.pertenenciaRechazada,
    objeto: "usuario",
    objetoId: usuarioId,
    detalle: { ...guardado, motivo },
    ip,
  });
  return true;
}

/** Atajo para las pantallas: si esta cuenta abre lo reservado a socios. */
export const cuentaEsMiembro = (u: Parameters<typeof pertenenciaDe>[0]): boolean =>
  esMiembro(pertenenciaDe(u));

/**
 * El valor de la cookie de apariencia para esa cuenta.
 *
 * Vive aca y no en lib/tema.ts para que ese archivo no arrastre Prisma:
 * lo importa el layout raiz, que es de lo primero que se dibuja.
 */
export async function aparienciaDeCuenta(usuarioId: number): Promise<string | null> {
  const persona = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: {
      nombre: true,
      foto: true,
      telefono: true,
      documento: true,
      nacimientoAt: true,
      rama: true,
      vinculo: true,
      club: true,
      vinculoEstado: true,
      // Solo si tiene alguno, no cuales: el menu ofrece el panel o no, y
      // que puede hacer adentro lo decide el panel con la sesion.
      _count: { select: { permisos: true } },
    },
  });
  if (!persona) return null;
  return armarApariencia(
    aparienciaDe({
      nombre: persona.nombre,
      panel: persona._count.permisos > 0,
      foto: persona.foto,
      // El punto del boton de arriba. Lo decide el servidor y no el
      // navegador porque la cookie no lleva los datos en si: lleva si
      // faltan, que es lo unico que hay que dibujar.
      falta: !persona.telefono || !persona.documento || !persona.nacimientoAt,
      pertenencia: pertenenciaDe(persona),
    })
  );
}

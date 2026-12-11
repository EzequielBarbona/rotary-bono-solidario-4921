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
    select: { id: true, email: true, vinculoEstado: true },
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
    datos.rama === "ROTARY" && datos.club && persona.email
      ? await socioDelPadron(datos.club, persona.email)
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
 * La fila del padron que tiene ese correo **y es del club que declaro**.
 *
 * Se busca por correo en todo el padron y recien despues se compara el
 * club, en vez de filtrar por club en la consulta: los dos lados
 * escriben el nombre distinto ("Neuquén" en el padron de My Rotary,
 * "Rotary Club de Neuquen" en la tabla de contactos), asi que un
 * `where club` no encontraria nunca nada. Ver mismoClub().
 *
 * Que el club tenga que coincidir no es un detalle: sin eso, un socio
 * de un club podria declararse de otro y quedar confirmado solo.
 *
 * Mira los dos correos que trae el padron, el de contacto y el de My
 * Rotary, que en la mitad de las fichas es el unico cargado.
 */
async function socioDelPadron(club: string, email: string) {
  const buscado = email.trim().toLowerCase();
  if (!buscado) return null;
  const filas = await prisma.clubSocio.findMany({
    where: {
      OR: [
        { email: { equals: buscado, mode: "insensitive" } },
        { onlineId: { equals: buscado, mode: "insensitive" } },
      ],
    },
    select: { id: true, nombre: true, club: true },
  });
  return filas.find((f) => mismoClub(f.club, club)) ?? null;
}

/** Las que esperan que alguien las mire, de los clubes que le tocan. */
export async function pendientes(clubes: string[] | null) {
  return prisma.usuario.findMany({
    where: {
      vinculoEstado: "DECLARADO",
      activo: true,
      ...(clubes ? { club: { in: clubes } } : {}),
    },
    select: {
      id: true,
      nombre: true,
      email: true,
      rama: true,
      vinculo: true,
      club: true,
      creadoAt: true,
    },
    orderBy: { creadoAt: "asc" },
  });
}

/** Alguien del club o del distrito dice que si. */
export async function verificar(usuarioId: number, actor: Actor): Promise<void> {
  const guardado = await prisma.usuario.update({
    where: { id: usuarioId },
    data: {
      vinculoEstado: "VERIFICADO",
      verificadoAt: new Date(),
      verificadoPor: actor.nombre,
    },
    select: { rama: true, vinculo: true, club: true },
  });
  await registrar({
    actor,
    accion: ACCION.pertenenciaVerificada,
    objeto: "usuario",
    objetoId: usuarioId,
    detalle: { ...guardado, via: "persona" },
  });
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
  actor: Actor
): Promise<void> {
  const guardado = await prisma.usuario.update({
    where: { id: usuarioId },
    data: {
      vinculoEstado: "RECHAZADO",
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
  });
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
    select: { nombre: true, rama: true, vinculo: true, club: true, vinculoEstado: true },
  });
  if (!persona) return null;
  return armarApariencia(
    aparienciaDe({ nombre: persona.nombre, pertenencia: pertenenciaDe(persona) })
  );
}

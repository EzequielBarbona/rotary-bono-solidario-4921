import { prisma } from "@/lib/prisma";
import { conMemoriaCorta } from "@/lib/memoria-corta";
import { ACCION, registrar, type Actor } from "@/lib/auditoria";
import { puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { pertenenciaDe } from "@/lib/pertenencia";
import {
  ABIERTA,
  SECCIONES,
  comoAcceso,
  porQueNoVeo,
  seccion,
  siempreAbierta,
  type Acceso,
  type MotivoCerrada,
  type SeccionId,
} from "@/lib/secciones-tipos";

export * from "@/lib/secciones-tipos";

/*
 * Que secciones ve cada uno, del lado de la base.
 *
 * Se guarda en "Setting", una fila por seccion, y no en una tabla
 * propia: son cinco filas de configuracion del sitio, que es
 * exactamente para lo que existe Setting. Una tabla nueva seria una
 * migracion mas sobre una base con una venta en curso, a cambio de
 * nada.
 *
 * **Reservar una seccion la saca del cache.** Una pantalla que muestra
 * distinto segun quien mira no se puede servir desde un cache
 * compartido: por eso las pantallas que pasan por este porton son
 * dinamicas. El costo es una consulta mas por visita, y la amortigua la
 * memoria corta de aca abajo. Es inevitable, no un descuido: la
 * alternativa es servirle a un visitante la pagina que armo la sesion
 * de otro.
 */

const clave = (id: SeccionId) => `seccion.${id}`;
const MEMORIA = "secciones";

/**
 * Lo configurado para cada seccion, **sin memoria corta**: es lo que
 * dibuja el panel.
 *
 * El que acaba de reservar una seccion recarga la pantalla para ver que
 * quedo, y mostrarle lo de hace veinte segundos se lee como que no se
 * guardo. Vaciar la memoria al guardar no sirve: la ruta que guarda y
 * la pantalla que dibuja no comparten el Map —es la trampa de
 * `revalidatePath`, que ya costo caro una vez—, asi que la pantalla de
 * configuracion simplemente no la usa. Se abre dos veces por año: una
 * consulta.
 */
export async function accesosFrescos(): Promise<Record<SeccionId, Acceso>> {
  const filas = await prisma.setting.findMany({
    where: { key: { in: SECCIONES.map((s) => clave(s.id)) } },
  });
  const porClave = new Map(filas.map((f) => [f.key, f.value]));
  const salida = {} as Record<SeccionId, Acceso>;
  for (const s of SECCIONES) {
    const crudo = porClave.get(clave(s.id));
    let leido: unknown = null;
    try {
      leido = crudo ? JSON.parse(crudo) : null;
    } catch {
      // Una fila escrita a mano y mal no puede dejar el sitio vacio:
      // vale lo abierto, que es lo que valia antes de que alguien la
      // escribiera.
      leido = null;
    }
    // El candado se aplica al leer y no solo al guardar: una fila
    // escrita a mano en la base tampoco puede cerrar la venta.
    salida[s.id] =
      siempreAbierta(s.id) || !leido ? ABIERTA : comoAcceso(leido);
  }
  return salida;
}

/** Lo configurado para cada seccion. Lo que no esta, abierto. */
export async function accesos(): Promise<Record<SeccionId, Acceso>> {
  return conMemoriaCorta(
    MEMORIA,
    accesosFrescos,
    // Corto, y es el techo de lo que tarda en hacerse efectivo lo que
    // se cambia en el panel: cada pantalla reservada pasa por aca en
    // cada visita, asi que sin memoria serian cientos de consultas por
    // minuto pidiendo cinco filas que no cambian.
    20
  );
}

export async function accesoDe(id: SeccionId): Promise<Acceso> {
  return (await accesos())[id];
}

export async function guardarAcceso(
  id: SeccionId,
  acceso: Acceso,
  actor: Actor,
  ip?: string | null
): Promise<void> {
  const valor = JSON.stringify(acceso);
  await prisma.setting.upsert({
    where: { key: clave(id) },
    create: { key: clave(id), value: valor },
    update: { value: valor },
  });
  await registrar({
    actor,
    accion: ACCION.seccionConfigurada,
    objeto: "seccion",
    objetoId: id,
    detalle: { ...acceso },
    ip,
  });
}

/**
 * Que ve esta persona de esa seccion, y si no la ve, por que.
 *
 * El porton necesita el motivo y no un si/no: el cartel dice para quien
 * es la seccion y que le falta a quien esta mirando, y eso se sabe aca,
 * que es el unico lugar donde estan juntos lo configurado y la
 * pertenencia leida de la base.
 *
 * El que tiene el permiso de panel de esa seccion entra siempre, sea o
 * no socio: el primero que se queda afuera de una seccion reservada es
 * justamente el que la carga, y no poder ver lo que uno acaba de
 * publicar es la clase de cosa que hace pensar que se rompio algo.
 */
export async function estadoDeSeccion(id: SeccionId): Promise<EstadoDeSeccion> {
  const acceso = await accesoDe(id);
  if (acceso.publico) return { entra: true };

  const sesion = await sesionActiva();
  if (sesion && puedeSinAcotar(sesion, seccion(id).permiso)) return { entra: true };

  const persona =
    sesion?.usuarioId != null
      ? await prisma.usuario.findUnique({
          where: { id: sesion.usuarioId },
          select: { rama: true, vinculo: true, club: true, vinculoEstado: true },
        })
      : null;
  const pertenencia = persona ? pertenenciaDe(persona) : null;

  const motivo = porQueNoVeo(acceso, pertenencia, sesion !== null);
  return motivo === null ? { entra: true } : { entra: false, acceso, motivo };
}

export type EstadoDeSeccion =
  | { entra: true }
  | { entra: false; acceso: Acceso; motivo: MotivoCerrada };

/** Si quien esta mirando ahora ve esa seccion. */
export async function veoLaSeccion(id: SeccionId): Promise<boolean> {
  return (await estadoDeSeccion(id)).entra;
}

/**
 * El porton de un archivo que se baja: el PDF de la revista y los .ics.
 *
 * Manda al cartel de la seccion en vez de contestar 404. Un archivo no
 * puede explicar nada —lo abre un visor, o el calendario del
 * telefono—, asi que la unica forma de que el que apreto "bajar la
 * revista" se entere de por que no la tiene es dejarlo en la pantalla
 * que lo explica.
 */
export async function desvioDeSeccion(
  id: SeccionId,
  destino: string,
  pedido: Request
): Promise<Response | null> {
  if (await veoLaSeccion(id)) return null;
  return Response.redirect(new URL(destino, pedido.url), 303);
}

/** Las secciones que ve quien esta mirando. Para esconder los links. */
export async function seccionesQueVeo(): Promise<Set<SeccionId>> {
  const vistas = await Promise.all(
    SECCIONES.map(async (s) => [s.id, await veoLaSeccion(s.id)] as const)
  );
  return new Set(vistas.filter(([, si]) => si).map(([id]) => id));
}

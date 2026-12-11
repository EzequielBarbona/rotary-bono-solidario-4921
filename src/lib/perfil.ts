import { prisma } from "@/lib/prisma";
import { ACCION, registrar, type Actor } from "@/lib/auditoria";
import { reintentarPadron } from "@/lib/pertenencia";
import { PERFIL_VACIO, type Perfil } from "@/lib/perfil-tipos";

export * from "@/lib/perfil-tipos";

/*
 * Los datos de la persona, del lado de la base.
 *
 * Se guardan en "Usuario" y no en una tabla aparte porque son uno a uno
 * con la cuenta y se leen siempre juntos: una tabla "PerfilUsuario"
 * seria un JOIN en cada pantalla a cambio de nada.
 *
 * **Nada de esto es obligatorio.** Obligar a completar el perfil antes
 * de dejar usar el sitio es la pantalla que se abandona: la persona
 * entro a comprar una rifa, no a llenar una ficha. Lo que si se hace es
 * decirle que le falta, y completarle con eso los formularios de compra
 * y de oferta, que es la mitad de la gracia de tener cuenta en un
 * celular.
 */

/** Lo que el formulario necesita saber de una cuenta. */
export async function perfilDe(usuarioId: number): Promise<Perfil | null> {
  const p = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: {
      nombre: true,
      telefono: true,
      documento: true,
      domicilio: true,
      localidad: true,
      provincia: true,
      nacimientoAt: true,
      cargo: true,
      rotaryId: true,
    },
  });
  if (!p) return null;
  return {
    ...PERFIL_VACIO,
    nombre: p.nombre,
    telefono: p.telefono ?? "",
    documento: p.documento ?? "",
    domicilio: p.domicilio ?? "",
    localidad: p.localidad ?? "",
    provincia: p.provincia ?? "",
    // Se parte en el servidor y en UTC, igual que las del calendario: el
    // navegador de alguien en otro huso restaria un dia y el cumpleaños
    // quedaria el 22 en vez del 23.
    nacimiento: p.nacimientoAt ? p.nacimientoAt.toISOString().slice(0, 10) : "",
    cargo: p.cargo ?? "",
    rotaryId: p.rotaryId ?? "",
  };
}

/** Vacio es vacio y no una cadena de espacios, que despues se ve en pantalla. */
const oNada = (texto: string): string | null => {
  const limpio = texto.trim();
  return limpio.length > 0 ? limpio : null;
};

/**
 * La fecha de nacimiento, a mediodia UTC.
 *
 * A mediodia y no a medianoche porque guardada como 00:00 UTC, en el
 * huso argentino (-3) cae a las 21 del dia anterior, y el cumpleaños se
 * muestra corrido un dia. Es el mismo error de siempre con las fechas y
 * se nota recien cuando alguien reclama que lo saludaron el 22.
 */
function comoFecha(texto: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto.trim());
  if (!m) return null;
  const fecha = new Date(`${texto.trim()}T12:00:00.000Z`);
  if (Number.isNaN(fecha.getTime())) return null;
  // Una fecha futura es un dedo que erro el año. Tampoco se aceptan
  // nacidos antes de 1900: es un error de tipeo, no una persona.
  const anio = Number(m[1]);
  if (fecha > new Date() || anio < 1900) return null;
  return fecha;
}

/**
 * Guarda lo que la persona cargo de si misma.
 *
 * Devuelve si el cruce con el padron la confirmo en esta pasada: cargar
 * el id de My Rotary es lo que puede sacarla de la cola, y la pantalla
 * tiene que poder decirselo en el momento.
 */
export async function guardarPerfil(
  usuarioId: number,
  datos: Perfil,
  actor: Actor
): Promise<{ confirmado: boolean }> {
  const nombre = datos.nombre.trim();
  if (nombre.length < 2) throw new Error("Falta el nombre.");

  await prisma.usuario.update({
    where: { id: usuarioId },
    data: {
      nombre,
      telefono: oNada(datos.telefono),
      documento: oNada(datos.documento),
      domicilio: oNada(datos.domicilio),
      localidad: oNada(datos.localidad),
      provincia: oNada(datos.provincia),
      nacimientoAt: comoFecha(datos.nacimiento),
      cargo: oNada(datos.cargo),
      rotaryId: oNada(datos.rotaryId),
    },
  });

  /*
   * En la auditoria van los nombres de los campos que quedaron
   * cargados, no sus valores: es la ficha personal de alguien y el
   * registro lo lee cualquiera que administre el panel. Para saber que
   * dice un dato esta la pantalla, con sesion.
   */
  await registrar({
    actor,
    accion: ACCION.perfilGuardado,
    objeto: "usuario",
    objetoId: usuarioId,
    detalle: {
      cargados: Object.entries(datos)
        .filter(([, v]) => typeof v === "string" && v.trim().length > 0)
        .map(([k]) => k),
    },
  });

  return { confirmado: await reintentarPadron(usuarioId, actor) };
}

/** Guarda (o saca) la foto de perfil. Aparte porque sube sola, sin el formulario. */
export async function guardarFoto(
  usuarioId: number,
  url: string | null,
  actor: Actor
): Promise<void> {
  await prisma.usuario.update({ where: { id: usuarioId }, data: { foto: url } });
  await registrar({
    actor,
    accion: ACCION.perfilGuardado,
    objeto: "usuario",
    objetoId: usuarioId,
    detalle: { foto: url !== null },
  });
}

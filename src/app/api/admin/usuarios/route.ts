import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sesionConPermiso, TODO } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { esPermiso, type Permiso } from "@/lib/permisos";
import { cerrarTodasLasSesiones, limpiarVencidas } from "@/lib/sesion-usuario";
import {
  crearUsuario,
  desactivarUsuario,
  normalizarEmail,
  reactivarUsuario,
  reemplazarPermisos,
  resetearClave,
} from "@/lib/usuarios";

/*
 * Alta, permisos y bajas de las cuentas del panel.
 *
 * Todo pasa por `op` en el cuerpo, como la ruta de contactos: son siete
 * operaciones sobre la misma cosa y siete rutas serian siete archivos con
 * el mismo chequeo copiado arriba.
 *
 * El freno que importa esta en `nadieSeDejaAfuera`. Sin eso, la persona
 * que administra los usuarios puede quitarse su propio permiso o darse de
 * baja, y entonces la unica forma de volver a entrar es la llave de
 * emergencia, que es justo lo que queremos poder borrar algun dia.
 */

const negado = () => NextResponse.json({ error: "No autorizado." }, { status: 401 });
const malo = (motivo: string) => NextResponse.json({ error: motivo }, { status: 400 });

/** Las concesiones que vienen del formulario, filtradas contra el catalogo. */
function leerPermisos(crudos: unknown): { permiso: Permiso; alcance: string }[] {
  if (!Array.isArray(crudos)) return [];
  const limpias: { permiso: Permiso; alcance: string }[] = [];

  for (const item of crudos) {
    const permiso = typeof item?.permiso === "string" ? item.permiso : "";
    if (!esPermiso(permiso)) continue;

    const alcance = typeof item?.alcance === "string" ? item.alcance.trim() : TODO;
    // Un alcance vacio es "todo": el formulario manda "" cuando la casilla
    // de acotar esta sin tildar.
    limpias.push({ permiso, alcance: alcance === "" ? TODO : alcance });
  }
  return limpias;
}

/**
 * Si despues del cambio sigue habiendo alguien que pueda administrar
 * usuarios.
 *
 * Se cuenta sobre las cuentas activas y sin contar a la que se esta
 * tocando, y despues se le suma lo que quedaria. La llave de emergencia
 * no cuenta: existe para los accidentes, no para ser el unico camino.
 */
async function nadieSeDejaAfuera(
  usuarioIdQueCambia: number,
  seguiraAdministrando: boolean
): Promise<boolean> {
  if (seguiraAdministrando) return true;

  const otros = await prisma.usuario.count({
    where: {
      activo: true,
      id: { not: usuarioIdQueCambia },
      permisos: { some: { permiso: "usuarios.administrar", alcance: TODO } },
    },
  });
  return otros > 0;
}

export async function POST(request: Request) {
  const sesion = await sesionConPermiso(request, "usuarios.administrar");
  if (!sesion) return negado();

  const cuerpo = await request.json().catch(() => null);
  const op = cuerpo?.op;
  const ip = ipDePedido(request);

  // ------------------------------------------------------------ crear
  if (op === "crear") {
    const permisos = leerPermisos(cuerpo?.permisos);
    const resultado = await crearUsuario({
      usuario: String(cuerpo?.usuario ?? ""),
      nombre: String(cuerpo?.nombre ?? ""),
      email: cuerpo?.email ? String(cuerpo.email) : null,
      permisos,
      creadoPor: sesion.actor.nombre,
    });
    if (!resultado.ok) return malo(resultado.motivo);

    await registrar({
      actor: sesion.actor,
      accion: ACCION.usuarioCreado,
      objeto: "usuario",
      objetoId: resultado.usuarioId,
      detalle: {
        usuario: String(cuerpo?.usuario ?? ""),
        nombre: String(cuerpo?.nombre ?? ""),
        permisos: permisos.map((p) => `${p.permiso}@${p.alcance}`),
      },
      ip,
    });

    /*
     * La clave provisoria se devuelve una sola vez, aca. No se guarda en
     * ningun lado y no se puede volver a ver: si se pierde, se resetea.
     * Es lo mismo que hace el panel con cualquier clave, y es la razon de
     * que la pantalla la muestre grande y con un boton de copiar.
     */
    return NextResponse.json({ ok: true, clave: resultado.clave });
  }

  const id = Number(cuerpo?.id);
  if (!Number.isInteger(id)) return malo("Usuario inválido.");

  const persona = await prisma.usuario.findUnique({
    where: { id },
    select: { id: true, usuario: true, nombre: true, activo: true },
  });
  if (!persona) return malo("No existe esa cuenta.");

  const esElMismo = sesion.usuarioId === id;

  // ------------------------------------------------------------ permisos
  if (op === "permisos") {
    const permisos = leerPermisos(cuerpo?.permisos);
    const seguiraAdministrando = permisos.some(
      (p) => p.permiso === "usuarios.administrar" && p.alcance === TODO
    );

    /*
     * Quitarse el propio permiso de administrar deja el panel sin nadie
     * que pueda dar de alta. Se permite si queda otra persona activa que
     * pueda: eso es traspasar la posta, no cerrarse la puerta.
     */
    if (esElMismo && !(await nadieSeDejaAfuera(id, seguiraAdministrando))) {
      return malo(
        "No podés quitarte el permiso de administrar usuarios: sos la única cuenta activa que lo tiene. Dáselo primero a otra persona."
      );
    }

    await reemplazarPermisos(id, permisos, sesion.actor.nombre);
    await registrar({
      actor: sesion.actor,
      accion: ACCION.permisosCambiados,
      objeto: "usuario",
      objetoId: id,
      detalle: {
        usuario: persona.usuario,
        permisos: permisos.map((p) => `${p.permiso}@${p.alcance}`),
      },
      ip,
    });
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------------ datos
  if (op === "datos") {
    const nombre = String(cuerpo?.nombre ?? "").trim();
    if (nombre.length < 2) return malo("Falta el nombre de la persona.");

    const email = cuerpo?.email ? normalizarEmail(String(cuerpo.email)) : null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return malo("Ese correo no tiene forma de correo.");
    }
    if (email) {
      const tomado = await prisma.usuario.findFirst({
        where: { email, id: { not: id } },
        select: { id: true },
      });
      if (tomado) return malo("Ya hay otra cuenta con ese correo.");
    }

    await prisma.usuario.update({ where: { id }, data: { nombre, email } });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.usuarioEditado,
      objeto: "usuario",
      objetoId: id,
      detalle: { nombre, email },
      ip,
    });
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------------ resetear
  if (op === "resetear") {
    const resultado = await resetearClave(id);
    if (!resultado.ok) return malo(resultado.motivo);

    await registrar({
      actor: sesion.actor,
      accion: ACCION.claveReseteada,
      objeto: "usuario",
      objetoId: id,
      detalle: { usuario: persona.usuario },
      ip,
    });
    return NextResponse.json({ ok: true, clave: resultado.clave });
  }

  // ------------------------------------------------------------ desactivar
  if (op === "desactivar") {
    if (esElMismo) {
      return malo("No podés darte de baja a vos mismo: pedíselo a otra persona.");
    }
    if (!(await nadieSeDejaAfuera(id, false))) {
      return malo(
        "No se puede dar de baja a la única cuenta activa que puede administrar usuarios."
      );
    }

    await desactivarUsuario(id);
    await registrar({
      actor: sesion.actor,
      accion: ACCION.usuarioDesactivado,
      objeto: "usuario",
      objetoId: id,
      detalle: { usuario: persona.usuario, nombre: persona.nombre },
      ip,
    });
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------------ reactivar
  if (op === "reactivar") {
    const clave = await reactivarUsuario(id);
    await registrar({
      actor: sesion.actor,
      accion: ACCION.usuarioReactivado,
      objeto: "usuario",
      objetoId: id,
      detalle: { usuario: persona.usuario },
      ip,
    });
    return NextResponse.json({ ok: true, clave });
  }

  // ------------------------------------------------------ cerrar sesiones
  if (op === "cerrar-sesiones") {
    const { count } = await cerrarTodasLasSesiones(id);
    // De paso se barre lo vencido: es la unica pantalla que sabe de
    // sesiones, asi que es donde la limpieza no necesita una tarea aparte.
    await limpiarVencidas();

    await registrar({
      actor: sesion.actor,
      accion: ACCION.sesionesCerradas,
      objeto: "usuario",
      objetoId: id,
      detalle: { usuario: persona.usuario, cerradas: count },
      ip,
    });
    return NextResponse.json({ ok: true, cerradas: count });
  }

  return malo("Operación desconocida.");
}

import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sesionConPermisoSinAcotar } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { cancelarInscripcion, confirmarInscripcion } from "@/lib/inscripciones";

/*
 * Lo que el panel hace con los anotados a un evento.
 *
 * El permiso va **sin acotar** (`calendario.inscripciones`) por lo mismo
 * que los otros tres del calendario: el calendario es del distrito
 * entero, no hay uno por club. El dia que cada club cargue sus propias
 * reuniones, eso es otro permiso y otra pantalla, no un alcance de este.
 */

const malo = (error: string, estado = 400) => NextResponse.json({ error }, { status: estado });

const Id = z.number().int().positive();

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);

  const sesion = await sesionConPermisoSinAcotar(request, "calendario.inscripciones");
  if (!sesion) return malo("No autorizado.", 401);

  const id = Id.safeParse(cuerpo?.id);
  if (!id.success) return malo("Falta la inscripción.");

  const inscripcion = await prisma.inscripcionEvento.findUnique({
    where: { id: id.data },
    select: {
      id: true,
      estado: true,
      evento: { select: { slug: true } },
    },
  });
  if (!inscripcion) return malo("Esa inscripción ya no está.", 404);

  const refrescar = () => {
    revalidatePath(`/admin/calendario/${inscripcion.evento.slug}/inscripciones`);
    revalidatePath(`/calendario/${inscripcion.evento.slug}`);
  };

  const op = cuerpo?.op;

  // --------------------------------------------------------- confirmar
  if (op === "confirmar") {
    const resultado = await confirmarInscripcion({
      inscripcionId: inscripcion.id,
      actor: sesion.actor,
      detalle: { via: "panel" },
      ip: ipDePedido(request),
    });
    if (!resultado.ok) {
      // La lista se abre en dos pestañas: el segundo clic no es un error
      // del que lo apreto.
      return malo(
        resultado.motivo === "no-existe"
          ? "Esa inscripción ya no está."
          : "Ya la miró alguien: no está esperando el pago.",
        409
      );
    }
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ---------------------------------------------------------- cancelar
  if (op === "cancelar") {
    const motivo = z.string().trim().max(500).optional().safeParse(cuerpo?.motivo);
    const resultado = await cancelarInscripcion({
      inscripcionId: inscripcion.id,
      actor: sesion.actor,
      motivo: motivo.success ? motivo.data : null,
      ip: ipDePedido(request),
    });
    if (!resultado.ok) return malo("Esa inscripción ya estaba cancelada.", 409);
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // --------------------------------------------------------- acreditar
  /*
   * Marcar que la persona llego. Es un interruptor y no un boton de una
   * sola via: en la puerta se toca el renglon equivocado todo el tiempo,
   * y sin poder destildarlo alguien figura adentro para siempre.
   */
  if (op === "acreditar") {
    if (inscripcion.estado !== "CONFIRMADA") {
      return malo("Todavía no tiene el lugar confirmado.", 409);
    }
    const llego = cuerpo?.llego !== false;
    await prisma.inscripcionEvento.update({
      where: { id: inscripcion.id },
      data: {
        acreditadaAt: llego ? new Date() : null,
        acreditadaPor: llego ? sesion.actor.nombre : null,
      },
    });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.inscripcionAcreditada,
      objeto: "inscripcion",
      objetoId: inscripcion.id,
      detalle: { llego },
      ip: ipDePedido(request),
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------------- notas
  if (op === "notas") {
    const notas = z.string().trim().max(2000).safeParse(cuerpo?.notas ?? "");
    if (!notas.success) return malo("La nota es muy larga.");
    await prisma.inscripcionEvento.update({
      where: { id: inscripcion.id },
      data: { notasInternas: notas.data || null },
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  return malo("Operación desconocida.");
}

import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { avisarPorTitular } from "@/lib/push";
import {
  fechaDeAporte,
  guardarAporte,
  porQueNoSirveLaImagen,
} from "@/lib/polioplus-aportes";

const malo = (error: string, estado = 400) =>
  NextResponse.json({ error }, { status: estado });

/*
 * El socio sube su propia captura.
 *
 * No pregunta a cuantos dolares equivale: el dolar que vale es el que
 * le reconoce Rotary ese mes, y eso lo sabe quien gestiona. El aporte
 * entra sin aceptar y no suma hasta que alguien lo mire; la pantalla lo
 * dice, asi nadie cree que ya llego a los 100.
 */
export async function POST(request: Request) {
  const sesion = await sesionActiva();
  if (!sesion?.usuarioId) {
    return malo("Entrá con tu cuenta para subir el comprobante.", 401);
  }

  const socio = await prisma.socioPolioPlus.findFirst({
    where: { usuarioId: sesion.usuarioId, estado: "ACTIVO" },
    select: { id: true, titular: true, nombre: true },
  });
  if (!socio) return malo("Todavía no sos socio PolioPlus.", 404);

  const form = await request.formData().catch(() => null);
  if (!form) return malo("No llegó el formulario.");

  const fecha = fechaDeAporte(form.get("fecha"));
  if (!fecha) return malo("Poné la fecha de la transferencia.");

  const montoArs = Number(form.get("montoArs"));
  if (!Number.isInteger(montoArs) || montoArs <= 0) {
    return malo("Poné cuánto transferiste, en pesos y sin centavos.");
  }

  const imagen = form.get("comprobante");
  const problema = porQueNoSirveLaImagen(imagen);
  if (problema) return malo(problema);
  const archivo = imagen as File;

  await guardarAporte({
    socioId: socio.id,
    fecha,
    montoArs,
    montoUsd: null,
    aceptado: false,
    cargadoPor: "el socio",
    nota: null,
    imagen: {
      bytes: new Uint8Array(await archivo.arrayBuffer()),
      mime: archivo.type,
    },
  });

  await registrar({
    actor: { usuarioId: sesion.usuarioId, nombre: sesion.actor.nombre },
    accion: ACCION.polioAporteCargado,
    objeto: "polioplus",
    objetoId: socio.id,
    detalle: "lo subió el socio",
    ip: ipDePedido(request),
  });

  if (socio.titular) {
    await avisarPorTitular("polioplus.socios", socio.titular, {
      titulo: "Hay un aporte PolioPlus para revisar",
      cuerpo: "Un socio subió el comprobante de su transferencia.",
      url: "/admin/polioplus",
      etiqueta: `polioplus-${socio.id}`,
    });
  }

  revalidatePath("/socio-polioplus");
  revalidatePath("/admin/polioplus");
  return NextResponse.json({ ok: true });
}

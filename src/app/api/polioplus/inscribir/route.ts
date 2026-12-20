import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { avisarPorTitular } from "@/lib/push";
import { CARTA_COMPROMISO } from "@/lib/polioplus-socios";
import { comoTitular, titularDeClub, TITULAR_DISTRITO } from "@/lib/titular";

const malo = (error: string, estado = 400) =>
  NextResponse.json({ error }, { status: estado });

const Formulario = z.object({
  nombre: z.string().trim().min(3, "Falta tu nombre y apellido.").max(160),
  telefono: z.string().trim().min(6, "Falta tu teléfono.").max(40),
  documento: z.string().trim().max(30).optional(),
  club: z.string().trim().max(160).optional(),
  compromisoUsd: z.number().int().min(100).max(100000),
  acepta: z.literal(true, { message: "Hay que aceptar la carta compromiso." }),
});

/*
 * La inscripcion a socio PolioPlus.
 *
 * Pide cuenta, como el checkout de la tienda y por el mismo motivo: no
 * es por registrar gente, es que despues hay que poder decirle a esta
 * persona cuanto lleva aportado y ponerle la chapita en su perfil. Un
 * compromiso de 100 dolares por año sin una cuenta donde verlo es un
 * papel que se pierde.
 */
export async function POST(request: Request) {
  const sesion = await sesionActiva();
  if (!sesion?.usuarioId) {
    return malo("Entrá con tu cuenta para inscribirte.", 401);
  }

  const cuerpo = await request.json().catch(() => null);
  const leido = Formulario.safeParse(cuerpo);
  if (!leido.success) {
    return malo(leido.error.issues[0]?.message ?? "Faltan datos.");
  }
  const d = leido.data;

  const persona = await prisma.usuario.findUnique({
    where: { id: sesion.usuarioId },
    select: { email: true, club: true, vinculoEstado: true },
  });
  if (!persona) return malo("No encontramos tu cuenta.", 401);

  // Una sola suscripcion viva por cuenta: dos filas PENDIENTE de la
  // misma persona es la cola duplicada que despues nadie sabe cual mirar.
  const yaEsta = await prisma.socioPolioPlus.findFirst({
    where: { usuarioId: sesion.usuarioId, estado: { in: ["PENDIENTE", "ACTIVO"] } },
    select: { id: true, estado: true },
  });
  if (yaEsta) {
    return malo(
      yaEsta.estado === "ACTIVO"
        ? "Ya sos socio PolioPlus."
        : "Tu inscripción ya está cargada y la están mirando.",
      409
    );
  }

  /*
   * Quien la gestiona es el club que la persona declaro, leido de la
   * base y no del formulario: si viniera de afuera, cualquiera podria
   * mandar su inscripcion al club que quisiera y verla gestionada por
   * gente que no lo conoce. Sin club declarado la toma el distrito.
   */
  const titular =
    (persona.club ? comoTitular(titularDeClub(persona.club)) : null) ??
    TITULAR_DISTRITO;

  const socio = await prisma.socioPolioPlus.create({
    data: {
      usuarioId: sesion.usuarioId,
      nombre: d.nombre,
      email: persona.email,
      telefono: d.telefono,
      documento: d.documento && d.documento.length > 0 ? d.documento : null,
      club: persona.club ?? (d.club && d.club.length > 0 ? d.club : null),
      // Copia del texto del momento: corregirle una coma mañana no puede
      // cambiar a que se comprometio quien firmo hoy.
      cartaTexto: CARTA_COMPROMISO,
      cartaAceptadaAt: new Date(),
      compromisoUsd: d.compromisoUsd,
      titular,
    },
    select: { id: true },
  });

  await registrar({
    actor: { usuarioId: sesion.usuarioId, nombre: sesion.actor.nombre },
    accion: ACCION.polioInscripcion,
    objeto: "polioplus",
    objetoId: socio.id,
    // Ni el telefono ni el documento: el registro lo lee cualquiera que
    // administre el panel.
    detalle: `${d.compromisoUsd} USD por año`,
    ip: ipDePedido(request),
  });

  await avisarPorTitular("polioplus.socios", titular, {
    titulo: "Hay una inscripción a PolioPlus",
    cuerpo: "Alguien firmó la carta compromiso y espera que la aprueben.",
    url: "/admin/polioplus",
    etiqueta: `polioplus-${socio.id}`,
  });

  revalidatePath("/socio-polioplus");
  revalidatePath("/admin/polioplus");
  return NextResponse.json({ ok: true, id: socio.id });
}

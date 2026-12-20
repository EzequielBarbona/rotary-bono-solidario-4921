import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sesionUsableDePedido } from "@/lib/admin-auth";
import { avisarA, clavePublica, hayPush } from "@/lib/push";

/*
 * Prender y apagar los avisos en un telefono.
 *
 * Es por cuenta y por telefono: lo que se guarda es la direccion que da
 * el navegador. Pide sesion, y **con una cuenta de verdad**: con la
 * llave de emergencia no hay a quien colgarle la suscripcion, porque esa
 * llave no es una persona.
 */

const malo = (error: string, estado = 400) =>
  NextResponse.json({ error }, { status: estado });

const Suscripcion = z.object({
  endpoint: z.string().trim().url().max(1000),
  keys: z.object({
    p256dh: z.string().trim().min(1).max(200),
    auth: z.string().trim().min(1).max(200),
  }),
});

/** Lo que el panel necesita para dibujar el boton. */
export async function GET(request: Request) {
  const sesion = await sesionUsableDePedido(request);
  if (!sesion) return malo("No autorizado.", 401);

  const suscripciones = sesion.usuarioId
    ? await prisma.suscripcionPush.findMany({
        where: { usuarioId: sesion.usuarioId },
        select: { endpoint: true, aparato: true, creadaAt: true },
        orderBy: { creadaAt: "asc" },
      })
    : [];

  return NextResponse.json({
    hay: hayPush(),
    clave: clavePublica(),
    conCuenta: Boolean(sesion.usuarioId),
    telefonos: suscripciones.length,
    // Solo los ultimos caracteres: alcanza para que el navegador
    // reconozca el suyo y no hace falta mandar la direccion entera.
    mios: suscripciones.map((s) => ({ fin: s.endpoint.slice(-24), aparato: s.aparato })),
  });
}

export async function POST(request: Request) {
  const sesion = await sesionUsableDePedido(request);
  if (!sesion) return malo("No autorizado.", 401);
  if (!sesion.usuarioId) {
    return malo("Los avisos van a una cuenta: entrá con la tuya, no con la clave suelta.", 400);
  }
  if (!hayPush()) {
    return malo("Falta configurar los avisos (PUSH_VAPID_PUBLICA y PUSH_VAPID_PRIVADA).", 503);
  }

  const cuerpo = await request.json().catch(() => null);

  if (cuerpo?.op === "borrar") {
    const endpoint = z.string().trim().url().max(1000).safeParse(cuerpo?.endpoint);
    if (!endpoint.success) return malo("Falta cuál teléfono.");
    // Acotado a la cuenta: nadie apaga los avisos de otro mandando su
    // direccion.
    await prisma.suscripcionPush.deleteMany({
      where: { endpoint: endpoint.data, usuarioId: sesion.usuarioId },
    });
    return NextResponse.json({ ok: true, avisos: false });
  }

  /*
   * El aviso de prueba existe porque es la unica forma de saber que la
   * cadena entera funciona —permiso del telefono, claves, servicio de
   * push— sin esperar a que entre una venta de verdad un domingo.
   */
  if (cuerpo?.op === "probar") {
    const mandados = await avisarA([sesion.usuarioId], {
      titulo: "Probando los avisos",
      cuerpo: `Si ves esto, ${sesion.actor.nombre}, los avisos del panel funcionan en este teléfono.`,
      url: "/admin/avisos",
      etiqueta: "prueba",
    });
    return NextResponse.json({ ok: true, mandados });
  }

  const leido = Suscripcion.safeParse(cuerpo?.suscripcion);
  if (!leido.success) return malo("Esa suscripción no se entiende.");
  const aparato = z.string().trim().max(120).optional().safeParse(cuerpo?.aparato);

  /*
   * Por endpoint y no por cuenta: el mismo telefono puede volver a
   * suscribirse (pasa cuando el navegador renueva la suscripcion sola) y
   * dos filas con la misma direccion serian el mismo aviso dos veces.
   * Y si el telefono era de otra cuenta —la sede donde entran dos
   * personas desde la misma maquina—, pasa a la que acaba de prenderlo.
   */
  await prisma.suscripcionPush.upsert({
    where: { endpoint: leido.data.endpoint },
    create: {
      usuarioId: sesion.usuarioId,
      endpoint: leido.data.endpoint,
      p256dh: leido.data.keys.p256dh,
      auth: leido.data.keys.auth,
      aparato: aparato.success ? (aparato.data ?? null) : null,
    },
    update: {
      usuarioId: sesion.usuarioId,
      p256dh: leido.data.keys.p256dh,
      auth: leido.data.keys.auth,
      aparato: aparato.success ? (aparato.data ?? null) : null,
      fallos: 0,
    },
  });

  return NextResponse.json({ ok: true, avisos: true });
}

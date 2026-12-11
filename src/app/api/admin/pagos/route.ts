import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sesionConPermiso } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { campaniaDe } from "@/lib/campanias-base";
import { titularDeCampania } from "@/lib/titular";
import { hayClaveDePagos } from "@/lib/secreto";
import { armarEstado, hayAplicacion, urlDeAutorizacion } from "@/lib/mercadopago";

const malo = (error: string, estado = 400) => NextResponse.json({ error }, { status: estado });

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const op = cuerpo?.op;
  const slug = String(cuerpo?.campania ?? "");

  const campania = await campaniaDe(slug);
  if (!campania) return malo("Esa rifa no existe.");

  const sesion = await sesionConPermiso(request, "pagos.conectar", campania.slug);
  if (!sesion) return malo("No autorizado.", 401);

  // La cuenta se guarda por titular, no por campaña: la misma tabla
  // sirve despues para lo que venda un club en la tienda.
  const titular = titularDeCampania(campania.slug);

  // ------------------------------------------------------------ empezar
  if (op === "empezar") {
    /*
     * Las dos cosas que tienen que estar antes de mandar a nadie a MP. Se
     * chequean aca y no en la pantalla para que el mensaje sea el de
     * verdad: si falta la clave, el token volveria de MP y no habria
     * donde guardarlo.
     */
    if (!hayAplicacion()) {
      return malo(
        "Todavía no están configuradas MP_CLIENT_ID y MP_CLIENT_SECRET en Vercel. Hay que crear la aplicación en el panel de desarrolladores de Mercado Pago.",
        503
      );
    }
    if (!hayClaveDePagos()) {
      return malo(
        "Falta PAGOS_CLAVE en Vercel, que es con lo que se cifran los tokens. Sin eso no se puede guardar una cuenta.",
        503
      );
    }
    return NextResponse.json({
      irA: urlDeAutorizacion(armarEstado(titular, sesion.usuarioId ?? null)),
    });
  }

  // -------------------------------------------------------- desconectar
  if (op === "desconectar") {
    const borradas = await prisma.cuentaMercadoPago.deleteMany({
      where: { titular },
    });
    if (borradas.count === 0) return malo("Esa rifa no tenía cuenta conectada.", 404);

    await registrar({
      actor: sesion.actor,
      accion: ACCION.cuentaMpDesconectada,
      objeto: "campania",
      objetoId: campania.slug,
      ip: ipDePedido(request),
    });
    /*
     * Desconectar no cancela nada de lo que ya se pago: solo deja de
     * ofrecer Mercado Pago de ahi en adelante. Una orden que quedo a
     * medio pagar se sigue pudiendo confirmar a mano desde el panel.
     */
    return NextResponse.json({
      ok: true,
      aviso:
        "Desde ahora esta rifa cobra solo por transferencia. Las compras que ya estaban en curso no se tocaron.",
    });
  }

  // ------------------------------------------------------------ recargo
  if (op === "recargo") {
    const leido = z
      .number()
      .min(0, "El recargo no puede ser negativo.")
      // Mas de 15% no es un recargo: es un error de tipeo. MP no cobra
      // tanto ni con la peor combinacion de tarjeta y cuotas.
      .max(15, "Más de 15% seguro es un error. Si de verdad hace falta, hay que revisarlo a mano.")
      .safeParse(cuerpo?.porciento);
    if (!leido.success) return malo(leido.error.issues[0]?.message ?? "Recargo inválido.");

    const cuenta = await prisma.cuentaMercadoPago.findUnique({
      where: { titular },
      select: { recargoPorciento: true },
    });
    if (!cuenta) return malo("Esa rifa no tiene cuenta conectada.", 404);

    await prisma.cuentaMercadoPago.update({
      where: { titular },
      data: {
        recargoPorciento: leido.data,
        editadaPor: sesion.actor.nombre,
        editadaAt: new Date(),
      },
    });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.recargoEditado,
      objeto: "campania",
      objetoId: campania.slug,
      detalle: { antes: Number(cuenta.recargoPorciento), ahora: leido.data },
      ip: ipDePedido(request),
    });
    return NextResponse.json({ ok: true });
  }

  return malo("Operación desconocida.");
}

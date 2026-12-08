import { NextResponse } from "next/server";
import { sesionConPermiso } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { cruzarSociosConOrdenes } from "@/lib/cruce-socios";

/**
 * Completa teléfono y correo de los socios con los datos de las órdenes.
 *
 * Se puede correr todas las veces que haga falta: solo llena casilleros
 * vacíos. Conviene volver a correrlo después de cargar padrones nuevos o
 * cuando entran compras.
 */

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const sesion = await sesionConPermiso(request, "socios.importar");
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const resultado = await cruzarSociosConOrdenes();
  await registrar({
    actor: sesion.actor,
    accion: ACCION.padronCruzado,
    objeto: "padron",
    detalle: resultado as never,
    ip: ipDePedido(request),
  });
  return NextResponse.json(resultado);
}

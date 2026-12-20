import { NextResponse } from "next/server";
import { sesionConPermisoSinAcotar } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { emitirTokenDePadron } from "@/lib/padron-token";

/**
 * Emite el token con el que se carga el padrón desde My Rotary.
 *
 * Sin acotar, igual que el resto de la importación: el que la corre carga
 * los 119 clubes, y `socios.importar` no admite alcance.
 */

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const sesion = await sesionConPermisoSinAcotar(request, "socios.importar");
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const { token, expiraAt } = await emitirTokenDePadron(sesion.actor);

  /*
   * El token no va a la auditoria, ni cortado: queda que se emitio y
   * hasta cuando vale, que es lo que despues permite atar una importacion
   * a quien la habilito.
   */
  await registrar({
    actor: sesion.actor,
    accion: ACCION.padronTokenEmitido,
    objeto: "padron",
    detalle: { expiraAt: expiraAt.toISOString() },
    ip: ipDePedido(request),
  });

  return NextResponse.json({ token, expiraAt: expiraAt.toISOString() });
}

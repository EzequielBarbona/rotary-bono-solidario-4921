import { NextResponse } from "next/server";
import { sesionDePedido } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { cambiarClave } from "@/lib/usuarios";

/*
 * Cambiar la propia contraseña.
 *
 * No usa `sesionConPermiso`, que niega todo mientras haya una clave
 * provisoria sin cambiar: esta es justamente la unica cosa que si se
 * puede hacer con una provisoria. Si pasara por ahi, el cambio
 * obligatorio seria imposible de cumplir.
 *
 * Pide la clave actual aunque la sesion este abierta. Parece de mas, pero
 * es lo que evita que una sesion olvidada en una computadora ajena se
 * quede con la cuenta: con el navegador abierto y sin la clave, no se
 * puede cambiar.
 */
export async function POST(request: Request) {
  const sesion = await sesionDePedido(request);
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  // Las claves viejas no son una cuenta: no hay nada que cambiar aca. Se
  // cambian en Vercel y se redeploya.
  if (sesion.origen !== "cuenta" || !sesion.usuarioId) {
    return NextResponse.json(
      {
        error:
          "Entraste con una clave del panel y no con una cuenta: esa clave se cambia en la configuración del sitio.",
      },
      { status: 400 }
    );
  }

  const cuerpo = await request.json().catch(() => null);
  const actual = typeof cuerpo?.claveActual === "string" ? cuerpo.claveActual : "";
  const nueva = typeof cuerpo?.claveNueva === "string" ? cuerpo.claveNueva : "";

  const resultado = await cambiarClave(sesion.usuarioId, actual, nueva, sesion.sesionId);
  if (!resultado.ok) {
    return NextResponse.json({ error: resultado.motivo }, { status: 400 });
  }

  await registrar({
    actor: sesion.actor,
    accion: ACCION.claveCambiada,
    objeto: "usuario",
    objetoId: sesion.usuarioId,
    ip: ipDePedido(request),
  });

  return NextResponse.json({ ok: true });
}

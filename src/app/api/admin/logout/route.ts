import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE_NAME, sesionActiva } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { cerrarSesion, COOKIE_SESION } from "@/lib/sesion-usuario";
import { COOKIE_APARIENCIA } from "@/lib/tema";

/*
 * Salir.
 *
 * Borra las dos cookies —la de la cuenta y la de las claves viejas— y,
 * cuando hay sesion de cuenta, la borra tambien de la base. Si solo se
 * borrara la cookie, el token seguiria siendo valido: alcanzaria con
 * tenerlo anotado para volver a entrar, y el boton "Salir" no habria
 * hecho nada de lo que promete.
 */
export async function POST(request: Request) {
  const sesion = await sesionActiva();
  const galletas = await cookies();
  const token = galletas.get(COOKIE_SESION)?.value;

  if (sesion) {
    await registrar({
      actor: sesion.actor,
      accion: ACCION.sesionCerrada,
      objeto: "sesion",
      ip: ipDePedido(request),
    });
  }

  await cerrarSesion(token);

  const respuesta = NextResponse.json({ ok: true });
  respuesta.cookies.set(COOKIE_SESION, "", { path: "/", maxAge: 0 });
  respuesta.cookies.set(ADMIN_COOKIE_NAME, "", { path: "/", maxAge: 0 });
  // Tambien el nombre y el color: dejarlos seria mostrar el nombre de
  // quien ya se fue en la computadora compartida de la sede.
  respuesta.cookies.set(COOKIE_APARIENCIA, "", { path: "/", maxAge: 0 });
  return respuesta;
}

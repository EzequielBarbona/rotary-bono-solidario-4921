import { NextResponse } from "next/server";
import { sesionConPermiso } from "@/lib/admin-auth";
import { ipDePedido } from "@/lib/auditoria";
import { comoAcceso, esSeccion, guardarAcceso, siempreAbierta } from "@/lib/secciones";

/**
 * Guarda para quien es una seccion del sitio.
 *
 * El permiso va sin acotar: esto decide que ve todo el distrito, no un
 * club. Y es delicado de verdad —una sola marca puede esconderle la
 * revista a los 119 clubes— asi que queda anotado quien lo cambio.
 */
export async function POST(request: Request) {
  const sesion = await sesionConPermiso(request, "secciones.configurar");
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const cuerpo = await request.json().catch(() => null);
  const id = typeof cuerpo?.id === "string" ? cuerpo.id : "";
  if (!esSeccion(id)) {
    return NextResponse.json({ error: "Esa sección no existe." }, { status: 400 });
  }
  if (siempreAbierta(id)) {
    return NextResponse.json(
      { error: "Esa sección es para todo el mundo y no se reserva." },
      { status: 400 }
    );
  }

  // comoAcceso() limpia lo que llega: una rama inventada o un campo de
  // mas no entra a la base, y lo que no se entiende queda abierto, que
  // es como estaba.
  await guardarAcceso(id, comoAcceso(cuerpo), { ...sesion.actor }, ipDePedido(request));

  return NextResponse.json({ ok: true });
}

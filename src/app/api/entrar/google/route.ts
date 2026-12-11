import { NextResponse } from "next/server";
import {
  COOKIE_ESTADO,
  OPCIONES_ESTADO,
  armarEstado,
  destinoSeguro,
  hayGoogle,
  urlDeAutorizacion,
} from "@/lib/google";

/*
 * El arranque del ingreso con Google.
 *
 * Es un GET y no un POST porque lo unico que hace es mandar a la persona
 * a la pantalla de Google: es un link, no un formulario. Lo que lo
 * protege no es el metodo sino el `state`, que vuelve a compararse con
 * la cookie.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const volverA = destinoSeguro(url.searchParams.get("volverA"));

  if (!hayGoogle()) {
    const error = new URL("/entrar", url.origin);
    error.searchParams.set("error", "Todavía no está configurado el ingreso con Google.");
    return NextResponse.redirect(error);
  }

  const { state, azar } = armarEstado(volverA);
  const respuesta = NextResponse.redirect(urlDeAutorizacion(state));
  respuesta.cookies.set(COOKIE_ESTADO, azar, OPCIONES_ESTADO);
  return respuesta;
}

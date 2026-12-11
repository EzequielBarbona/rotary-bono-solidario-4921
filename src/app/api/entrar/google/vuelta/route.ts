import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME } from "@/lib/admin-auth";
import { ACCION, agenteDePedido, ipDePedido, registrar } from "@/lib/auditoria";
import {
  COOKIE_ESTADO,
  entrarConGoogle,
  identidadDelCodigo,
  leerEstado,
} from "@/lib/google";
import { COOKIE_SESION, OPCIONES_COOKIE, crearSesion } from "@/lib/sesion-usuario";
import { aparienciaDeCuenta } from "@/lib/pertenencia";
import { COOKIE_APARIENCIA, OPCIONES_APARIENCIA } from "@/lib/tema";

/*
 * La vuelta de Google.
 *
 * Termina siempre en una pantalla con un mensaje y nunca en un JSON: del
 * otro lado hay una persona que venia entrando, no un programa.
 */
function aPantalla(origen: string, destino: string, error?: string) {
  const url = new URL(error ? "/entrar" : destino, origen);
  if (error) url.searchParams.set("error", error);
  const respuesta = NextResponse.redirect(url);
  // La cookie del estado ya cumplio: vale para un solo viaje.
  respuesta.cookies.set(COOKIE_ESTADO, "", { path: "/", maxAge: 0 });
  return respuesta;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origen = url.origin;
  const parametros = url.searchParams;

  // Asi avisa Google cuando la persona aprieta "cancelar".
  if (parametros.get("error")) {
    return aPantalla(origen, "/entrar", "No se completó el ingreso con Google.");
  }

  const code = parametros.get("code");
  const estado = leerEstado(
    parametros.get("state"),
    (await cookies()).get(COOKIE_ESTADO)?.value
  );

  if (!code || !estado) {
    /*
     * Pasa de verdad y casi nunca es un ataque: el link quedo abierto
     * media hora, o se volvio con el boton de atras. El mensaje tiene
     * que decir que hacer, no que fallo.
     */
    return aPantalla(origen, "/entrar", "Se venció el pedido. Probá de nuevo.");
  }

  try {
    const identidad = await identidadDelCodigo(code);
    const entrada = await entrarConGoogle(identidad);

    const token = await crearSesion(entrada.usuarioId, agenteDePedido(request));
    await registrar({
      actor: { usuarioId: entrada.usuarioId, nombre: entrada.nombre },
      accion: entrada.reciencreada ? ACCION.cuentaCreada : ACCION.sesionIniciada,
      objeto: "sesion",
      detalle: {
        con: "google",
        ...(entrada.enganchada ? { enganchada: "por correo" } : {}),
      },
      ip: ipDePedido(request),
    });
    if (entrada.enganchada) {
      await registrar({
        actor: { usuarioId: entrada.usuarioId, nombre: entrada.nombre },
        accion: ACCION.cuentaVinculada,
        objeto: "usuario",
        objetoId: entrada.usuarioId,
        detalle: { proveedor: "google" },
      });
    }

    /*
     * Al que recien se crea la cuenta se lo manda a decir quien es. No
     * es obligatorio —puede cerrar la pantalla y comprar igual—, pero si
     * no se le pregunta ahi no se le pregunta nunca.
     */
    const destino = entrada.reciencreada ? "/mi-cuenta?bienvenida=1" : estado.volverA;
    const respuesta = aPantalla(origen, destino);
    respuesta.cookies.set(COOKIE_SESION, token, OPCIONES_COOKIE);
    const apariencia = await aparienciaDeCuenta(entrada.usuarioId);
    if (apariencia) respuesta.cookies.set(COOKIE_APARIENCIA, apariencia, OPCIONES_APARIENCIA);
    // Por si quedo la cookie del sistema viejo: una sola sesion a la vez.
    respuesta.cookies.set(ADMIN_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    return respuesta;
  } catch (err) {
    console.error("[google] no se pudo entrar", err);
    const motivo = err instanceof Error ? err.message : "No se pudo entrar con Google.";
    return aPantalla(origen, "/entrar", motivo);
  }
}

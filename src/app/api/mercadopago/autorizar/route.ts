import { NextResponse } from "next/server";
import { sesionUsableDePedido, puede } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { campaniaDe } from "@/lib/campanias-base";
import { raffleConfig } from "@/lib/config";
import { leerTitular } from "@/lib/titular";
import {
  apodoDeCuenta,
  canjearCodigo,
  guardarCuenta,
  leerEstado,
} from "@/lib/mercadopago";

/*
 * La vuelta de Mercado Pago despues de que el club autoriza.
 *
 * Es un GET porque lo abre el navegador del club siguiendo el redirect de
 * MP, asi que no hay cuerpo ni cabecera que mandar: lo unico que llega es
 * el `code` y el `state`. De ahi que el `state` tenga que valer por si
 * solo (ver armarEstado).
 *
 * Termina siempre con un redirect a /admin/pagos y un mensaje, porque lo
 * que hay del otro lado es una persona mirando una pantalla, no un
 * programa leyendo un JSON.
 */
function volver(mensaje: string, bien: boolean) {
  // El origen sale de raffleConfig y no de NEXT_PUBLIC_SITE_URL a secas,
  // que es como estaba: sin esa variable cargada, esto devolvia al club a
  // http://localhost:3000/admin/pagos, o sea a una pantalla muerta en su
  // propia maquina, con la cuenta ya guardada y sin que se entendiera que
  // habia funcionado. raffleConfig.siteUrl lee la misma variable pero cae
  // en el dominio del sitio, que es lo que hace el resto del codigo.
  const url = new URL("/admin/pagos", raffleConfig.siteUrl);
  url.searchParams.set(bien ? "listo" : "error", mensaje);
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const parametros = new URL(request.url).searchParams;

  // MP avisa asi cuando el club aprieta "cancelar" en su pantalla.
  if (parametros.get("error")) {
    return volver("No se autorizó la cuenta.", false);
  }

  const code = parametros.get("code");
  const state = parametros.get("state");
  if (!code || !state) {
    return volver("La vuelta de Mercado Pago llegó incompleta.", false);
  }

  const estado = leerEstado(state);
  if (!estado) {
    return volver(
      "El pedido venció o no es válido. Volvé a empezar desde el botón.",
      false
    );
  }

  /*
   * Por ahora el unico titular que se conecta desde aca es una campaña.
   * Cuando la tienda cobre, este bloque va a resolver tambien
   * "club:<nombre>" y "distrito".
   */
  const leido = leerTitular(estado.titular);
  if (leido?.tipo !== "campania") {
    return volver("Ese pedido no corresponde a una rifa.", false);
  }
  const campania = await campaniaDe(leido.valor);
  if (!campania) return volver("Esa rifa no existe.", false);

  const sesion = await sesionUsableDePedido(request);
  if (!sesion || !puede(sesion, "pagos.conectar", campania.slug)) {
    return volver("No tenés permiso para conectar la cuenta de esta rifa.", false);
  }

  /*
   * Que el que vuelve sea el mismo que empezo. Si no, el `code` que llega
   * puede ser de otra persona y la cuenta que quedaria conectada no es la
   * que el admin cree que esta conectando.
   */
  if (estado.usuarioId !== (sesion.usuarioId ?? null)) {
    return volver("Ese pedido lo empezó otra persona. Volvé a empezar.", false);
  }

  try {
    const token = await canjearCodigo(code);
    const apodo = await apodoDeCuenta(token.accessToken);
    await guardarCuenta({
      titular: estado.titular,
      token,
      apodo,
      quien: sesion.actor.nombre,
    });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.cuentaMpConectada,
      objeto: "campania",
      objetoId: campania.slug,
      // El token no se anota, obviamente. El apodo si: es lo que permite
      // ver despues que se conecto la cuenta que se queria.
      detalle: { mpUserId: token.mpUserId, apodo },
      ip: ipDePedido(request),
    });
    return volver(
      `Quedó conectada la cuenta ${apodo ?? token.mpUserId} para ${campania.nombreCorto}.`,
      true
    );
  } catch (err) {
    console.error("[mercadopago] no se pudo canjear el codigo", err);
    return volver(
      err instanceof Error ? err.message : "No se pudo conectar la cuenta.",
      false
    );
  }
}

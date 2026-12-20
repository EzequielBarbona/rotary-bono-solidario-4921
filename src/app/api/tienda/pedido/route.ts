import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { leerCarrito } from "@/lib/carrito";
import { veoLaSeccion } from "@/lib/secciones";
import { ACCION, registrarEn } from "@/lib/auditoria";
import { comoTitular } from "@/lib/titular";
import { conRecargo } from "@/lib/recargo";
import { descuentoDeUsuario } from "@/lib/distintivos";
import { descuentoDelPedido } from "@/lib/distintivos-tipos";
import { comoCobra, crearPreferencia, cuentaDeCobro } from "@/lib/mercadopago";
import {
  cotizarGrupo,
  liberarPedidosVencidos,
  resolverCarrito,
  type GrupoDelCarrito,
} from "@/lib/tienda-publica";

/*
 * Crear un pedido de la tienda y, si paga con Mercado Pago, mandar al
 * comprador a pagarlo.
 *
 * **Pide cuenta.** No por capricho: un pedido hay que despacharlo, y para
 * eso hace falta saber a nombre de quien, a donde y a que telefono
 * llamar cuando el correo no encuentra la direccion. Con la cuenta eso
 * ya esta cargado en el perfil y no hay que volver a pedirlo en cada
 * compra. No hace falta ser de la familia rotaria: alcanza con tener
 * cuenta.
 *
 * **Nada de lo que decide el precio viene del navegador.** Los precios,
 * el stock, el envio y el recargo se vuelven a leer y a calcular aca. Lo
 * unico que manda la pantalla es que variantes, cuantas, como lo quiere
 * recibir y a donde.
 */

/** Media hora, igual que la reserva de numeros de la rifa. */
const MINUTOS_PARA_PAGAR = 30;

const malo = (mensaje: string, estado = 400) =>
  NextResponse.json({ error: mensaje }, { status: estado });

type ModoEntrega = "ENVIO_DOMICILIO" | "RETIRO_EVENTO" | "RETIRO_ACORDADO";

export async function POST(request: Request) {
  if (!(await veoLaSeccion("tienda"))) return malo("No disponible.", 404);

  const sesion = await sesionActiva();
  // La llave de emergencia no es una persona: no tiene a donde recibir
  // nada. Compra el que tiene cuenta.
  if (!sesion?.usuarioId) return malo("Para terminar la compra hay que entrar con tu cuenta.", 401);
  // En una constante: adentro del callback de la transaccion TypeScript
  // ya no se acuerda del chequeo de arriba.
  const usuarioId = sesion.usuarioId;

  const cuerpo = await request.json().catch(() => null);
  const titular = comoTitular(String(cuerpo?.titular ?? ""));
  if (!titular) return malo("No sabemos a qué club es este pedido.");

  if (cuerpo?.aceptoTerminos !== true) {
    return malo("Hay que aceptar las condiciones de compra para seguir.");
  }

  const modoEntrega = String(cuerpo?.modoEntrega ?? "") as ModoEntrega;
  if (!["ENVIO_DOMICILIO", "RETIRO_EVENTO", "RETIRO_ACORDADO"].includes(modoEntrega)) {
    return malo("Falta decir cómo lo querés recibir.");
  }

  const medioPago = cuerpo?.medioPago === "MERCADO_PAGO" ? "MERCADO_PAGO" : "TRANSFERENCIA";

  // ------------------------------------------- quien compra
  const persona = await prisma.usuario.findUnique({
    where: { id: sesion.usuarioId },
    select: { nombre: true, email: true, telefono: true, documento: true },
  });
  if (!persona) return malo("No encontramos tu cuenta.", 401);
  if (!persona.email) return malo("Tu cuenta no tiene correo: cargalo en Mi cuenta.");
  if (!persona.telefono?.trim() || !persona.documento?.trim()) {
    return malo("Cargá tu teléfono y tu DNI en Mi cuenta antes de comprar.");
  }

  // ------------------------------------------- que compra
  await liberarPedidosVencidos();
  const lineas = leerCarrito(JSON.stringify(cuerpo?.lineas ?? []));
  const grupo = (await resolverCarrito(lineas)).find((g) => g.titular === titular);
  if (!grupo || grupo.items.length === 0) return malo("Ese pedido ya no está en tu carrito.");
  if (grupo.problemas.length > 0) return malo(grupo.problemas[0]);

  // ------------------------------------------- como lo recibe
  const entrega = await resolverEntrega(grupo, modoEntrega, cuerpo);
  if ("error" in entrega) return malo(entrega.error);

  // ------------------------------------------- cuanto sale
  const subtotalArs = grupo.subtotalArs;
  const envioArs = entrega.envioArs;

  /*
   * El descuento se vuelve a calcular aca con la chapita leida de la
   * base, igual que el envio y el recargo: lo que manda la pantalla es
   * que se compra, nunca cuanto se paga. Y se saca antes del envio y del
   * recargo, porque el envio lo cobra el correo y el recargo es sobre lo
   * que de verdad se le pasa a la tarjeta.
   */
  const chapita = await descuentoDeUsuario(usuarioId);
  const descuento = descuentoDelPedido(grupo.baseDescontableArs, chapita);
  const descuentoArs = descuento?.montoArs ?? 0;
  const descuentoMotivo = descuento
    ? `${descuento.nombre} (${descuento.porciento}%)`
    : null;
  const conDescuento = subtotalArs - descuentoArs;

  let recargoArs = 0;
  if (medioPago === "MERCADO_PAGO") {
    const { aceptaMercadoPago, recargoPorciento } = await comoCobra(titular);
    if (!aceptaMercadoPago) return malo("Este club todavía no cobra con Mercado Pago.");
    recargoArs = conRecargo(conDescuento + envioArs, recargoPorciento) - (conDescuento + envioArs);
  } else {
    /*
     * Transferencia sin cuenta cargada es un pedido que el comprador no
     * puede pagar y que el club no va a poder cobrar. La pantalla ya no
     * ofrece el medio, pero el formulario se puede saltear.
     */
    const cobro = await prisma.tiendaVendedor.findUnique({
      where: { titular },
      select: { cbu: true, alias: true },
    });
    if (!cobro?.cbu?.trim() && !cobro?.alias?.trim()) {
      return malo("Este club todavía no tiene cargada una cuenta para transferirle.");
    }
  }
  const totalArs = conDescuento + envioArs + recargoArs;

  const ahora = new Date();
  const vence =
    medioPago === "MERCADO_PAGO"
      ? new Date(ahora.getTime() + MINUTOS_PARA_PAGAR * 60_000)
      : null;

  /*
   * El pedido y la reserva del stock, en una sola transaccion.
   *
   * El stock se reserva, no se descuenta: `reservado` sube y lo
   * disponible pasa a ser `stock - reservado`. Asi una reserva que vence
   * no tiene que devolver nada, solo bajar ese numero.
   */
  let pedidoId: number;
  try {
    pedidoId = await prisma.$transaction(async (tx) => {
      const pedido = await tx.pedidoTienda.create({
        data: {
          titular,
          compradorNombre: persona.nombre,
          compradorEmail: persona.email!,
          compradorTelefono: persona.telefono!,
          compradorDocumento: persona.documento!,
          modoEntrega,
          eventoId: entrega.eventoId,
          ...entrega.domicilio,
          envioMetodo: entrega.envioMetodo,
          subtotalArs,
          descuentoArs,
          descuentoMotivo,
          envioArs,
          recargoArs,
          totalArs,
          medioPago,
          expiresAt: vence,
          aceptoTerminosAt: ahora,
          items: {
            create: grupo.items.map((i) => ({
              productoId: i.productoId,
              varianteId: i.varianteId,
              nombreProducto: i.nombreProducto,
              nombreVariante: i.nombreVariante,
              precioUnitarioArs: i.precioUnitarioArs,
              cantidad: i.cantidad,
              pesoGramos: i.pesoGramos,
            })),
          },
        },
        select: { id: true },
      });

      /*
       * La reserva va con SQL a mano porque Prisma no sabe comparar dos
       * columnas en un `where`: lo que hace falta es
       * "subi `reservado` solo si todavia alcanza", en una sola
       * sentencia. Hacerlo leyendo y despues escribiendo deja la ventana
       * por la que dos compradores se llevan la misma ultima remera.
       */
      for (const i of grupo.items) {
        const tocadas = await tx.$executeRaw`
          UPDATE "ProductoVariante"
             SET "reservado" = "reservado" + ${i.cantidad}
           WHERE "id" = ${i.varianteId}
             AND "activa" = true
             AND "stock" - "reservado" >= ${i.cantidad}
        `;
        if (tocadas !== 1) {
          throw new SinStock(
            `Se quedaron sin "${i.nombreProducto}${
              i.mostrarVariante ? ` · ${i.nombreVariante}` : ""
            }" mientras terminabas la compra.`
          );
        }
      }

      await registrarEn(tx, {
        actor: { usuarioId, nombre: persona.nombre },
        accion: ACCION.pedidoCreado,
        objeto: "pedido",
        objetoId: pedido.id,
        // Lo que se compro y cuanto, nunca el domicilio: el registro lo
        // lee cualquiera que administre el panel.
        detalle: {
          titular,
          unidades: grupo.unidades,
          totalArs,
          medioPago,
          modoEntrega,
        },
      });

      return pedido.id;
    });
  } catch (err) {
    if (err instanceof SinStock) return malo(err.message, 409);
    throw err;
  }

  // ------------------------------------------- a pagar
  let irA: string | null = null;
  if (medioPago === "MERCADO_PAGO" && vence) {
    try {
      const cuenta = await cuentaDeCobro(titular);
      if (!cuenta) throw new Error("el club no tiene cuenta conectada");
      const preferencia = await crearPreferencia({
        cuenta,
        ordenId: pedidoId,
        tipo: "pedido",
        volverA: `/pedido/${pedidoId}`,
        titulo: `Compra en ${grupo.vendedor.nombre}`,
        monto: totalArs,
        nombre: persona.nombre,
        email: persona.email,
        vence,
      });
      await prisma.pedidoTienda.update({
        where: { id: pedidoId },
        data: { mpPreferenciaId: preferencia.id },
      });
      irA = preferencia.irA;
    } catch (err) {
      /*
       * Si MP no contesta, el pedido queda creado y se puede pagar por
       * transferencia desde el comprobante. Perder la compra entera
       * porque el checkout de MP esta caido es peor que ofrecer el otro
       * medio.
       */
      console.error("[tienda] no se pudo crear el cobro de MP", err);
      await prisma.pedidoTienda.update({
        where: { id: pedidoId },
        data: { medioPago: "TRANSFERENCIA", expiresAt: null },
      });
    }
  }

  /*
   * Aca no sale ningun aviso al celular, a proposito. Un pedido recien
   * creado no le pide nada a nadie del club: todavia no se pago. El aviso
   * sale cuando hay algo que hacer —la captura de la transferencia
   * subida, o el pago de Mercado Pago acreditado por el webhook—, que es
   * la regla de lib/push.ts.
   */

  return NextResponse.json({ pedidoId, irA });
}

/** Para distinguir "no alcanzo el stock" de un error de verdad. */
class SinStock extends Error {}

/** El domicilio congelado del pedido: si el comprador se muda, el pedido
 *  sigue diciendo a donde se mando. */
type Domicilio = {
  envioCalle: string | null;
  envioNumero: string | null;
  envioPisoDepto: string | null;
  envioLocalidad: string | null;
  envioProvincia: string | null;
  envioCodigoPostal: string | null;
  envioNotas: string | null;
};

type Entrega = {
  eventoId: number | null;
  envioArs: number;
  envioMetodo: string | null;
  domicilio: Domicilio;
};

/**
 * Valida el modo de entrega y, si es envio, lo cotiza.
 *
 * Cotiza **aca y no en la pantalla**: la pantalla ya lo mostro, pero
 * entre que lo mostro y el click el club pudo cambiar la tarifa. Es la
 * misma regla que `porQueNoEntra()` en las subastas.
 */
async function resolverEntrega(
  grupo: GrupoDelCarrito,
  modo: ModoEntrega,
  cuerpo: Record<string, unknown> | null
): Promise<Entrega | { error: string }> {
  const vacio = {
    envioCalle: null,
    envioNumero: null,
    envioPisoDepto: null,
    envioLocalidad: null,
    envioProvincia: null,
    envioCodigoPostal: null,
    envioNotas: null,
  };

  if (modo === "RETIRO_ACORDADO") {
    if (!grupo.aceptaRetiroAcordado) return { error: "Este pedido no se puede retirar así." };
    return { eventoId: null, envioArs: 0, envioMetodo: null, domicilio: vacio };
  }

  if (modo === "RETIRO_EVENTO") {
    const eventoId = Number(cuerpo?.eventoId);
    const sirve = grupo.eventosEnComun.some((e) => e.id === eventoId);
    if (!sirve) return { error: "Ese evento ya no sirve para retirar este pedido." };
    return { eventoId, envioArs: 0, envioMetodo: null, domicilio: vacio };
  }

  if (!grupo.aceptaEnvio) return { error: "Este pedido no se manda por correo." };

  const calle = String(cuerpo?.envioCalle ?? "").trim();
  const numero = String(cuerpo?.envioNumero ?? "").trim();
  const localidad = String(cuerpo?.envioLocalidad ?? "").trim();
  const provincia = String(cuerpo?.envioProvincia ?? "").trim();
  const codigoPostal = String(cuerpo?.envioCodigoPostal ?? "").trim();
  if (!calle || !numero || !localidad || !provincia || !codigoPostal) {
    return { error: "Falta la dirección a donde mandarlo." };
  }

  const cotizacion = await cotizarGrupo(grupo, { provincia, codigoPostal });
  if (!cotizacion.sePuede) return { error: cotizacion.motivo };

  return {
    eventoId: null,
    envioArs: cotizacion.costoArs,
    // Como se cotizo, para poder entender un costo viejo cuando la
    // tarifa ya cambio.
    envioMetodo: "fijo",
    domicilio: {
      envioCalle: calle,
      envioNumero: numero,
      envioPisoDepto: String(cuerpo?.envioPisoDepto ?? "").trim() || null,
      envioLocalidad: localidad,
      envioProvincia: provincia,
      envioCodigoPostal: codigoPostal,
      envioNotas: String(cuerpo?.envioNotas ?? "").trim() || null,
    },
  };
}

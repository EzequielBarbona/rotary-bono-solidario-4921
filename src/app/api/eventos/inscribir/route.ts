import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { veoLaSeccion } from "@/lib/secciones";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { comoTitular } from "@/lib/titular";
import { conRecargo } from "@/lib/recargo";
import { comoCobra, crearPreferencia, cuentaDeCobro } from "@/lib/mercadopago";
import {
  MINUTOS_DE_RESERVA,
  codigoLibre,
  entradasTomadas,
  liberarInscripcionesVencidas,
} from "@/lib/inscripciones";
import { esGratis, porQueNoEntra, totalDeInscripcion } from "@/lib/inscripciones-tipos";

/*
 * Anotarse a un evento del distrito.
 *
 * **Pide cuenta**, por lo mismo que la tienda: la entrada se emite a
 * nombre de alguien y el comprobante se abre comparando el correo de la
 * sesion con el de la inscripcion. Con la cuenta, el nombre, el telefono
 * y el documento ya estan cargados en el perfil y no se vuelven a pedir.
 * No hace falta ser de la familia rotaria.
 *
 * **Nada de lo que decide el precio viene del navegador.** El precio, el
 * cupo y el recargo se vuelven a leer y a calcular aca: lo unico que
 * manda la pantalla es para cuantos, como paga y que contesto a la
 * pregunta del evento.
 */

const malo = (mensaje: string, estado = 400) =>
  NextResponse.json({ error: mensaje }, { status: estado });

const recortar = (valor: unknown, largo: number) =>
  typeof valor === "string" ? valor.trim().slice(0, largo) : "";

export async function POST(request: Request) {
  if (!(await veoLaSeccion("calendario"))) return malo("No disponible.", 404);

  const sesion = await sesionActiva();
  if (!sesion?.usuarioId) {
    return malo("Para anotarte hay que entrar con tu cuenta.", 401);
  }

  const cuerpo = await request.json().catch(() => null);
  const slug = recortar(cuerpo?.slug, 80);
  if (!slug) return malo("Falta el evento.");

  // Antes de contar el cupo, soltar los lugares de los checkouts
  // abandonados. No hay cron en Vercel: la limpieza se cuelga de que
  // alguien pase por aca.
  await liberarInscripcionesVencidas();

  const evento = await prisma.eventoDistrito.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      titulo: true,
      inicioAt: true,
      finAt: true,
      publicado: true,
      inscripcion: true,
      inscripcionDesdeAt: true,
      inscripcionHastaAt: true,
      cupo: true,
      precioArs: true,
      titularCobro: true,
      preguntaExtra: true,
    },
  });
  // Un evento sin publicar no existe para nadie de afuera, tampoco acá.
  if (!evento || !evento.publicado) return malo("No encontramos ese evento.", 404);

  const cuantos = Number(cuerpo?.cantidad ?? 1);

  /*
   * La misma funcion que corrio la pantalla antes de mostrar el boton.
   * Se vuelve a correr porque el formulario se puede saltear y porque
   * entre que se dibujo la pagina y el click el cupo se pudo llenar.
   */
  const tomados = await entradasTomadas(evento.id);
  const no = porQueNoEntra(evento, { cuantos, tomados });
  if (no) return malo(no, 409);

  // ------------------------------------------- quien se anota
  const persona = await prisma.usuario.findUnique({
    where: { id: sesion.usuarioId },
    select: { nombre: true, email: true, telefono: true, documento: true, club: true },
  });
  if (!persona) return malo("No encontramos tu cuenta.", 401);
  if (!persona.email) return malo("Tu cuenta no tiene correo: cargalo en Mi cuenta.");
  if (!persona.telefono?.trim() || !persona.documento?.trim()) {
    return malo("Cargá tu teléfono y tu DNI en Mi cuenta antes de anotarte.");
  }

  const respuesta = evento.preguntaExtra ? recortar(cuerpo?.respuesta, 500) : "";

  // ------------------------------------------- cuanto sale
  const gratis = esGratis(evento);
  const subtotal = totalDeInscripcion(evento.precioArs, cuantos);
  const medioPago =
    !gratis && cuerpo?.medioPago === "MERCADO_PAGO" ? "MERCADO_PAGO" : "TRANSFERENCIA";

  let recargoArs = 0;
  let titular = null;
  if (!gratis) {
    titular = evento.titularCobro ? comoTitular(evento.titularCobro) : null;
    if (!titular) return malo("Este evento cobra entrada y todavía no dice quién cobra.", 409);

    if (medioPago === "MERCADO_PAGO") {
      const { aceptaMercadoPago, recargoPorciento } = await comoCobra(titular);
      if (!aceptaMercadoPago) return malo("Acá todavía no se cobra con Mercado Pago.");
      recargoArs = conRecargo(subtotal, recargoPorciento) - subtotal;
    } else {
      /*
       * Transferencia sin cuenta cargada es una entrada que nadie puede
       * pagar. La pantalla ya no ofrece el medio, pero el formulario se
       * puede saltear.
       */
      const cobro = await prisma.tiendaVendedor.findUnique({
        where: { titular },
        select: { cbu: true, alias: true },
      });
      if (!cobro?.cbu?.trim() && !cobro?.alias?.trim()) {
        return malo("Todavía no hay una cuenta cargada para transferirle.");
      }
    }
  }
  const totalArs = subtotal + recargoArs;

  const ahora = new Date();
  const vence =
    medioPago === "MERCADO_PAGO" && !gratis
      ? new Date(ahora.getTime() + MINUTOS_DE_RESERVA * 60_000)
      : null;

  /*
   * Un evento gratis queda confirmado en el acto: no hay nada que mirar
   * ni que acreditar, y dejarlo "pendiente" haria que el anotado viera
   * "falta el pago" de algo que no se paga.
   */
  const inscripcion = await prisma.inscripcionEvento.create({
    data: {
      eventoId: evento.id,
      nombre: persona.nombre,
      email: persona.email,
      telefono: persona.telefono.trim(),
      documento: persona.documento.trim(),
      club: persona.club?.trim() || null,
      respuesta: respuesta || null,
      cantidad: cuantos,
      precioUnitarioArs: gratis ? 0 : evento.precioArs,
      recargoArs,
      totalArs,
      estado: gratis ? "CONFIRMADA" : "PENDIENTE",
      confirmadaAt: gratis ? ahora : null,
      medioPago,
      codigo: await codigoLibre(),
      expiresAt: vence,
    },
    select: { id: true, codigo: true },
  });

  await registrar({
    actor: { usuarioId: sesion.usuarioId, nombre: persona.nombre },
    accion: ACCION.inscripcionCreada,
    objeto: "inscripcion",
    objetoId: inscripcion.id,
    detalle: { evento: evento.slug, lugares: cuantos, totalArs, medioPago },
    ip: ipDePedido(request),
  });

  // ------------------------------------------- a pagar
  let irA: string | null = null;
  if (medioPago === "MERCADO_PAGO" && vence && titular) {
    try {
      const cuenta = await cuentaDeCobro(titular);
      if (!cuenta) throw new Error("el titular no tiene cuenta conectada");
      const preferencia = await crearPreferencia({
        cuenta,
        ordenId: inscripcion.id,
        tipo: "inscripcion",
        volverA: `/inscripcion/${inscripcion.id}`,
        titulo:
          cuantos === 1 ? evento.titulo : `${evento.titulo} (${cuantos} lugares)`,
        monto: totalArs,
        nombre: persona.nombre,
        email: persona.email,
        vence,
      });
      await prisma.inscripcionEvento.update({
        where: { id: inscripcion.id },
        data: { mpPreferenciaId: preferencia.id },
      });
      irA = preferencia.irA;
    } catch (err) {
      /*
       * Si MP no contesta, la inscripcion queda hecha y se puede pagar
       * por transferencia desde el comprobante. Perder el lugar porque
       * el checkout de MP esta caido es peor que ofrecer el otro medio.
       */
      console.error("[eventos] no se pudo crear el cobro de MP", err);
      await prisma.inscripcionEvento.update({
        where: { id: inscripcion.id },
        data: { medioPago: "TRANSFERENCIA", expiresAt: null },
      });
    }
  }

  /*
   * No sale ningun aviso al celular todavia, a proposito: una
   * inscripcion recien hecha no le pide nada a nadie del distrito. El
   * aviso sale cuando hay algo que mirar —la captura subida, o el pago
   * acreditado por el webhook—, que es la regla de lib/push.ts.
   */
  return NextResponse.json({ inscripcionId: inscripcion.id, irA });
}

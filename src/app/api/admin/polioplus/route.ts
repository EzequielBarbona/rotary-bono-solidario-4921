import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { puedeSobreTitular, sesionUsableDePedido } from "@/lib/admin-auth";
import { ACCION, registrar } from "@/lib/auditoria";
import { otorgarDistintivo, vencerDistintivo } from "@/lib/distintivos";
import { SLUG_POLIOPLUS } from "@/lib/distintivos-tipos";
import { TITULAR_DISTRITO } from "@/lib/titular";
import {
  porAnioRotario,
  queEsperaElSocio,
  socioPorId,
} from "@/lib/polioplus-socios";
import {
  fechaDeAporte,
  guardarAporte,
  porQueNoSirveLaImagen,
} from "@/lib/polioplus-aportes";

/*
 * Lo que hace quien junta los comprobantes: aprobar una inscripcion,
 * aceptar o rechazar cada captura poniendole los dolares, cargar un
 * aporte por alguien que se la mando por WhatsApp, marcar la tanda
 * enviada al coordinador de zona y seguir el pin.
 *
 * El permiso se chequea **sobre el titular del socio leido de la base**,
 * igual que en los pedidos: los ids son correlativos, asi que un titular
 * que llegara en el cuerpo convertiria el permiso sobre un club en el
 * permiso sobre todos. Un socio sin titular lo gestiona el distrito.
 */

const malo = (mensaje: string, estado = 400) =>
  NextResponse.json({ error: mensaje }, { status: estado });

export async function POST(request: Request) {
  const sesion = await sesionUsableDePedido(request);
  if (!sesion) return malo("No autorizado.", 401);

  /*
   * Dos formas de cuerpo: el panel manda JSON para todo, menos para
   * cargar un aporte por el socio, que lleva la captura y va como
   * formulario. Se leen en el mismo lugar para que el chequeo del
   * permiso sea uno solo.
   */
  const esFormulario = (request.headers.get("content-type") ?? "").includes(
    "multipart/form-data"
  );
  const formulario = esFormulario ? await request.formData() : null;
  const cuerpo = esFormulario
    ? null
    : ((await request.json().catch(() => null)) as Record<
        string,
        unknown
      > | null);

  const leer = (campo: string): unknown =>
    formulario ? formulario.get(campo) : cuerpo?.[campo];

  const op = String(leer("op") ?? "");
  const id = Number(leer("id"));
  if (!Number.isInteger(id) || id <= 0) return malo("Socio inválido.");

  const socio = await socioPorId(id);
  if (!socio) return malo("Ese socio no existe.", 404);
  if (
    !puedeSobreTitular(
      sesion,
      "polioplus.socios",
      socio.titular ?? TITULAR_DISTRITO
    )
  ) {
    return malo("No autorizado.", 401);
  }

  const refrescar = () => {
    revalidatePath("/admin/polioplus");
    revalidatePath("/socio-polioplus");
  };

  const texto = (campo: string, largo: number) =>
    String(leer(campo) ?? "")
      .trim()
      .slice(0, largo);

  // ------------------------------------------------- aprobar la inscripcion
  if (op === "aprobar") {
    if (socio.estado !== "PENDIENTE") return malo("Esa inscripción ya se decidió.");

    // Vuelve a pedir PENDIENTE: la cola se abre en dos pestañas y sin esto
    // el segundo clic pisa en la auditoria el nombre del que decidio.
    const tocadas = await prisma.socioPolioPlus.updateMany({
      where: { id: socio.id, estado: "PENDIENTE" },
      data: {
        estado: "ACTIVO",
        decididoPor: sesion.actor.nombre,
        decididoAt: new Date(),
      },
    });
    if (tocadas.count === 0) return malo("Ya lo miró alguien.", 409);

    // La chapita solo se le puede poner al que tiene cuenta. El que no la
    // tiene es socio igual: lo que no va a ver es el descuento, porque el
    // descuento se aplica a una sesion.
    if (socio.usuarioId !== null) {
      await otorgarDistintivo(
        SLUG_POLIOPLUS,
        socio.usuarioId,
        sesion.actor.nombre,
        "Socio PolioPlus aprobado"
      );
    }
    await registrar({
      actor: sesion.actor,
      accion: ACCION.polioDecidida,
      objeto: "polioplus",
      objetoId: socio.id,
      detalle: { estado: "ACTIVO", titular: socio.titular },
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ----------------------------------------------- no aprobarla, o dar de baja
  if (op === "rechazar" || op === "baja") {
    const esperado = op === "rechazar" ? "PENDIENTE" : "ACTIVO";
    if (socio.estado !== esperado) {
      return malo(
        op === "rechazar"
          ? "Esa inscripción ya se decidió."
          : "Ese socio no está activo."
      );
    }
    const motivo = texto("motivo", 300);
    const tocadas = await prisma.socioPolioPlus.updateMany({
      where: { id: socio.id, estado: esperado },
      data: {
        estado: op === "rechazar" ? "RECHAZADO" : "BAJA",
        decididoPor: sesion.actor.nombre,
        decididoAt: new Date(),
        notas: motivo
          ? `${socio.notas ? `${socio.notas}\n` : ""}${motivo}`
          : socio.notas,
      },
    });
    if (tocadas.count === 0) return malo("Ya lo miró alguien.", 409);

    if (socio.usuarioId !== null) {
      await vencerDistintivo(SLUG_POLIOPLUS, socio.usuarioId);
    }
    await registrar({
      actor: sesion.actor,
      accion: ACCION.polioDecidida,
      objeto: "polioplus",
      objetoId: socio.id,
      detalle: {
        estado: op === "rechazar" ? "RECHAZADO" : "BAJA",
        titular: socio.titular,
      },
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------- aceptar o rechazar un aporte
  if (op === "aceptar-aporte" || op === "rechazar-aporte") {
    const aporteId = Number(leer("aporteId"));
    const aporte = socio.aportes.find((a) => a.id === aporteId);
    if (!aporte) return malo("Ese aporte no es de este socio.", 404);
    if (aporte.aceptado) return malo("Ese aporte ya estaba aceptado.");

    if (op === "aceptar-aporte") {
      const montoUsd = Math.round(Number(leer("montoUsd")));
      // Sin dolares, el aporte aceptado sumaria cero y la barra del socio
      // no se moveria: se lee como que el boton no hizo nada.
      if (!Number.isInteger(montoUsd) || montoUsd <= 0 || montoUsd > 100000) {
        return malo("Escribí a cuántos dólares equivale.");
      }
      await prisma.aportePolioPlus.update({
        where: { id: aporte.id },
        data: { aceptado: true, aceptadoAt: new Date(), montoUsd },
      });
      await registrar({
        actor: sesion.actor,
        accion: ACCION.polioAporteDecidido,
        objeto: "polioplus-aporte",
        objetoId: aporte.id,
        detalle: { socioId: socio.id, montoUsd, aceptado: true },
      });
    } else {
      const motivo = texto("motivo", 300) || "No sirve el comprobante.";
      /*
       * Un comprobante que no sirve no se borra: queda con la nota de por
       * que. El socio lo ve en su pantalla y es la unica forma de que
       * entienda que tiene que volver a subirlo; borrado, cree que se
       * perdio solo.
       */
      await prisma.aportePolioPlus.update({
        where: { id: aporte.id },
        data: { nota: motivo, montoUsd: 0 },
      });
      await registrar({
        actor: sesion.actor,
        accion: ACCION.polioAporteDecidido,
        objeto: "polioplus-aporte",
        objetoId: aporte.id,
        detalle: { socioId: socio.id, aceptado: false },
      });
    }
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ------------------------------- cargar un aporte por alguien, con captura
  if (op === "cargar-aporte") {
    if (socio.estado !== "ACTIVO") return malo("Ese socio no está activo.");

    const fecha = fechaDeAporte(leer("fecha"));
    if (!fecha) return malo("Revisá la fecha de la transferencia.");

    const montoArs = Math.round(Number(leer("montoArs")));
    if (!Number.isInteger(montoArs) || montoArs <= 0) {
      return malo("Escribí cuántos pesos se transfirieron.");
    }
    const montoUsd = Math.round(Number(leer("montoUsd")));
    if (!Number.isInteger(montoUsd) || montoUsd <= 0 || montoUsd > 100000) {
      return malo("Escribí a cuántos dólares equivale.");
    }

    /*
     * La captura es opcional en esta puerta y obligatoria en la del
     * socio: el gestor a veces la tiene en WhatsApp y a veces solo tiene
     * el extracto del banco a la vista. Obligarlo a adjuntar algo
     * termina con una foto de la pantalla para poder guardar.
     */
    const archivo = formulario?.get("comprobante");
    let imagen: { bytes: Uint8Array<ArrayBuffer>; mime: string } | null = null;
    if (archivo instanceof File && archivo.size > 0) {
      const porQueNo = porQueNoSirveLaImagen(archivo);
      if (porQueNo) return malo(porQueNo);
      imagen = {
        bytes: new Uint8Array(await archivo.arrayBuffer()),
        mime: archivo.type,
      };
    }

    const aporte = await guardarAporte({
      socioId: socio.id,
      fecha,
      montoArs,
      montoUsd,
      // Lo carga quien gestiona: ya lo esta mirando, no hay nada que revisar.
      aceptado: true,
      cargadoPor: sesion.actor.nombre,
      nota: texto("nota", 300) || null,
      imagen,
    });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.polioAporteCargado,
      objeto: "polioplus-aporte",
      objetoId: aporte.id,
      detalle: { socioId: socio.id, montoUsd, porElSocio: false },
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ------------------------------ mandarle la tanda al coordinador de zona
  if (op === "enviar") {
    const anioRotario = texto("anioRotario", 20);
    /*
     * El año completo se vuelve a contar aca y no se cree el que mando el
     * navegador: entre que se dibujo la ficha y el click, otra persona
     * pudo rechazar el comprobante que completaba los cien.
     */
    const fila = porAnioRotario(socio).find(
      (a) => a.anioRotario === anioRotario
    );
    if (!fila) return malo("Ese año rotario no tiene aportes.");
    if (fila.faltaUsd > 0) {
      return malo(`Todavía faltan US$ ${fila.faltaUsd} de ese año.`);
    }
    if (fila.enviado) return malo("Ese año ya se había mandado.");

    await prisma.envioPolioPlus.create({
      data: {
        socioId: socio.id,
        anioRotario,
        montoUsd: fila.aceptadoUsd,
        enviadoPor: sesion.actor.nombre,
      },
    });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.polioEnviado,
      objeto: "polioplus",
      objetoId: socio.id,
      detalle: { anioRotario, montoUsd: fila.aceptadoUsd },
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------- el pin volvio, y se entrego
  if (op === "pin-recibido" || op === "pin-entregado") {
    const envioId = Number(leer("envioId"));
    const envio = socio.envios.find((e) => e.id === envioId);
    if (!envio) return malo("Ese envío no es de este socio.", 404);

    if (op === "pin-recibido" && envio.recibidoAt) {
      return malo("Ese pin ya figuraba recibido.");
    }
    if (op === "pin-entregado" && !envio.recibidoAt) {
      return malo("Ese pin todavía no llegó.");
    }

    await prisma.envioPolioPlus.update({
      where: { id: envio.id },
      data:
        op === "pin-recibido"
          ? { recibidoAt: new Date() }
          : { entregadoAt: new Date() },
    });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.polioPinRecibido,
      objeto: "polioplus",
      objetoId: socio.id,
      detalle: { anioRotario: envio.anioRotario, paso: op },
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------- notas internas
  if (op === "notas") {
    await prisma.socioPolioPlus.update({
      where: { id: socio.id },
      data: { notas: texto("notas", 2000) || null },
    });
    refrescar();
    return NextResponse.json({ ok: true, espera: queEsperaElSocio(socio) });
  }

  return malo("No sé qué hacer con eso.");
}

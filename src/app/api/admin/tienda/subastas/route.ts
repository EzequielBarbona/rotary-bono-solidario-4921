import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { puedeSobreTitular, sesionUsableDePedido } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { desdeArt } from "@/lib/dates";
import { titularDeTienda } from "@/lib/tienda";
import {
  MODALIDADES,
  adjudicar,
  ofertasSinDatos,
  slugDeSubasta,
  slugLibreDeSubasta,
} from "@/lib/subastas";

const malo = (error: string, estado = 400) =>
  NextResponse.json({ error }, { status: estado });

const entero = (max: number) => z.number().int().min(0).max(max);
const PESOS = 1_000_000_000;

const Foto = z.object({
  url: z.string().trim().url().max(500),
  alt: z.string().trim().max(200).optional(),
});

const Formulario = z.object({
  id: z.number().int().positive().optional(),
  titular: z.string().trim().min(1).max(200),
  titulo: z.string().trim().min(3, "El título es muy corto.").max(160),
  descripcion: z.string().trim().max(6000).optional(),
  destino: z.string().trim().max(300).optional(),
  modalidad: z.enum(MODALIDADES.map((m) => m.id)),
  baseArs: entero(PESOS),
  reservaArs: entero(PESOS).optional(),
  compraYaArs: entero(PESOS).optional(),
  incrementoArs: entero(PESOS).optional(),
  pisoArs: entero(PESOS).optional(),
  bajaCadaMin: entero(10_000).optional(),
  bajaArs: entero(PESOS).optional(),
  unidades: z.number().int().min(1).max(1000).optional(),
  fechaAbre: z.string(),
  horaAbre: z.string().optional(),
  fechaCierra: z.string(),
  horaCierra: z.string().optional(),
  comoSeEntrega: z.string().trim().max(2000).optional(),
  fotos: z.array(Foto).max(12).optional(),
});

const vacioEsNulo = (texto?: string) => (texto && texto.length > 0 ? texto : null);
const ceroEsNulo = (n?: number) => (n === undefined || n === 0 ? null : n);

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const op = cuerpo?.op;

  const sesion = await sesionUsableDePedido(request);
  if (!sesion) return malo("No autorizado.", 401);

  const refrescar = (slug?: string) => {
    revalidatePath("/subastas");
    if (slug) revalidatePath(`/subastas/${slug}`);
  };

  /** La subasta y el permiso sobre su club, que es lo que se pide en todas las ops. */
  async function mia(id: unknown) {
    const leido = z.number().int().positive().safeParse(id);
    if (!leido.success) return { error: malo("Falta la subasta.") };
    const subasta = await prisma.subasta.findUnique({
      where: { id: leido.data },
      select: { id: true, slug: true, titular: true, estado: true, titulo: true },
    });
    if (!subasta) return { error: malo("Esa subasta ya no está.", 404) };
    if (!puedeSobreTitular(sesion!, "tienda.subastas", subasta.titular)) {
      return { error: malo("No autorizado.", 401) };
    }
    return { subasta };
  }

  // ------------------------------------------------------------ guardar
  if (op === "guardar") {
    const leido = Formulario.safeParse(cuerpo?.subasta);
    if (!leido.success) return malo(leido.error.issues[0]?.message ?? "Datos inválidos.");
    const d = leido.data;

    if (!titularDeTienda(d.titular)) return malo("Eso no es un club ni el distrito.");
    if (!puedeSobreTitular(sesion, "tienda.subastas", d.titular)) {
      return malo("No autorizado.", 401);
    }

    const vendedor = await prisma.tiendaVendedor.findUnique({
      where: { titular: d.titular },
      select: { activo: true },
    });
    if (!vendedor) return malo("Ese club todavía no está cargado como vendedor.");

    const abreAt = desdeArt(d.fechaAbre, d.horaAbre);
    /*
     * Sin hora de cierre, cierra a las 23:59 de ese dia y no a las 00:00.
     * Si no, "cierra el 16" cerraria cuando termina el 15: el club pone
     * la fecha del dia hasta el que quiere recibir ofertas, no el
     * instante en que empieza.
     */
    const cierraAt = desdeArt(d.fechaCierra, d.horaCierra || "23:59");
    if (!abreAt) return malo("Falta cuándo abre.");
    if (!cierraAt) return malo("Falta cuándo cierra.");
    if (cierraAt <= abreAt) return malo("La subasta cierra antes de abrir.");

    if (d.baseArs <= 0) return malo("Falta el monto desde el que se puede ofertar.");

    const reservaArs = ceroEsNulo(d.reservaArs);
    if (reservaArs !== null && reservaArs < d.baseArs) {
      // Una reserva por debajo de la base no cambia nada y hace creer que
      // protege algo: lo que protege ya lo protege la base.
      return malo("El precio de reserva tiene que ser mayor que el monto de arranque.");
    }

    const compraYaArs = ceroEsNulo(d.compraYaArs);
    if (compraYaArs !== null && compraYaArs <= d.baseArs) {
      return malo("El “lo compro ya” tiene que ser mayor que el monto de arranque.");
    }

    /*
     * La holandesa sin cada cuanto baja y cuanto es un precio fijo con
     * otro nombre: se pide completo en vez de dejarla publicada
     * prometiendo una baja que no va a pasar nunca.
     */
    if (d.modalidad === "HOLANDESA") {
      if (!d.bajaCadaMin || !d.bajaArs) {
        return malo("En la de precio que baja hay que decir cada cuánto baja y cuánto.");
      }
      if ((d.pisoArs ?? 0) >= d.baseArs) {
        return malo("El precio mínimo tiene que ser menor que el de arranque.");
      }
    }
    if (d.modalidad === "MULTIPLE" && (d.unidades ?? 1) < 2) {
      return malo("Para una sola unidad conviene otra modalidad.");
    }

    const datos = {
      titulo: d.titulo,
      descripcion: vacioEsNulo(d.descripcion),
      destino: vacioEsNulo(d.destino),
      modalidad: d.modalidad,
      baseArs: d.baseArs,
      reservaArs,
      compraYaArs,
      incrementoArs: d.incrementoArs ?? 0,
      // Lo de la holandesa solo se guarda si es holandesa: si no, queda un
      // dato suelto que el dia que alguien cambie la modalidad hace bajar
      // un precio que nadie esperaba.
      pisoArs: d.modalidad === "HOLANDESA" ? ceroEsNulo(d.pisoArs) : null,
      bajaCadaMin: d.modalidad === "HOLANDESA" ? ceroEsNulo(d.bajaCadaMin) : null,
      bajaArs: d.modalidad === "HOLANDESA" ? ceroEsNulo(d.bajaArs) : null,
      unidades: d.modalidad === "MULTIPLE" ? (d.unidades ?? 1) : 1,
      abreAt,
      cierraAt,
      comoSeEntrega: vacioEsNulo(d.comoSeEntrega),
    };

    const fotos = (d.fotos ?? []).map((f, i) => ({
      url: f.url,
      alt: vacioEsNulo(f.alt),
      orden: i,
    }));

    if (d.id) {
      const previa = await mia(d.id);
      if (previa.error) return previa.error;

      /*
       * Con una oferta encima no se cambian las reglas. Subirle la base a
       * una subasta donde ya hay gente ofertando, o cambiarle la
       * modalidad, es cambiar el trato despues de que alguien aposto.
       */
      const ofertas = await prisma.ofertaSubasta.count({ where: { subastaId: d.id } });
      const cambiaLasReglas =
        previa.subasta!.estado !== "BORRADOR" &&
        ofertas > 0 &&
        (await reglasCambiadas(d.id, datos));
      if (cambiaLasReglas) {
        return malo(
          "Ya hay ofertas: se puede corregir el texto y las fotos, pero no la modalidad, los montos ni las fechas.",
          409
        );
      }

      await prisma.$transaction([
        prisma.subasta.update({
          where: { id: d.id },
          data: { ...datos, editadoPor: sesion.actor.nombre, editadoAt: new Date() },
        }),
        prisma.subastaFoto.deleteMany({ where: { subastaId: d.id } }),
        ...fotos.map((f) =>
          prisma.subastaFoto.create({
            data: { ...f, subastaId: d.id!, subidaPor: sesion.actor.nombre },
          })
        ),
      ]);

      await registrar({
        actor: sesion.actor,
        accion: ACCION.subastaEditada,
        objeto: "subasta",
        objetoId: previa.subasta!.slug,
        ip: ipDePedido(request),
      });
      refrescar(previa.subasta!.slug);
      return NextResponse.json({ ok: true, slug: previa.subasta!.slug });
    }

    const slug = await slugLibreDeSubasta(slugDeSubasta(d.titulo));
    const subasta = await prisma.subasta.create({
      data: {
        ...datos,
        slug,
        titular: d.titular,
        creadoPor: sesion.actor.nombre,
        fotos: { create: fotos.map((f) => ({ ...f, subidaPor: sesion.actor.nombre })) },
      },
      select: { id: true, slug: true },
    });

    await registrar({
      actor: sesion.actor,
      accion: ACCION.subastaCreada,
      objeto: "subasta",
      objetoId: subasta.slug,
      ip: ipDePedido(request),
    });
    refrescar(subasta.slug);
    return NextResponse.json({ ok: true, ...subasta });
  }

  // ------------------------------------------------ publicar / cancelar
  if (op === "publicar" || op === "cancelar") {
    const { subasta, error } = await mia(cuerpo?.id);
    if (error) return error;

    const publicar = op === "publicar";
    if (publicar && subasta!.estado !== "BORRADOR") {
      return malo("Esta subasta ya se publicó.");
    }

    const vendedor = await prisma.tiendaVendedor.findUnique({
      where: { titular: subasta!.titular },
      select: { activo: true, razonSocial: true, cuit: true, domicilio: true },
    });
    if (publicar && (!vendedor || !vendedor.activo)) {
      return malo("El club no está vendiendo: no se puede publicar.");
    }

    await prisma.subasta.update({
      where: { id: subasta!.id },
      data: {
        estado: publicar ? "PUBLICADA" : "CANCELADA",
        editadoPor: sesion.actor.nombre,
        editadoAt: new Date(),
      },
    });

    await registrar({
      actor: sesion.actor,
      accion: publicar ? ACCION.subastaPublicada : ACCION.subastaCancelada,
      objeto: "subasta",
      objetoId: subasta!.slug,
      ip: ipDePedido(request),
    });
    refrescar(subasta!.slug);
    return NextResponse.json({ ok: true });
  }

  // --------------------------------------------------- cerrar a mano
  if (op === "cerrar") {
    const { subasta, error } = await mia(cuerpo?.id);
    if (error) return error;
    if (subasta!.estado !== "PUBLICADA") return malo("Esta subasta no está abierta.");

    await prisma.subasta.update({
      where: { id: subasta!.id },
      data: { estado: "CERRADA", cerradaAt: new Date() },
    });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.subastaCerrada,
      objeto: "subasta",
      objetoId: subasta!.slug,
      ip: ipDePedido(request),
    });
    refrescar(subasta!.slug);
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------- adjudicar
  if (op === "adjudicar") {
    const { subasta, error } = await mia(cuerpo?.id);
    if (error) return error;
    if (subasta!.estado !== "CERRADA") {
      return malo("Primero hay que cerrar la subasta.");
    }

    const fila = await prisma.subasta.findUnique({
      where: { id: subasta!.id },
      select: {
        modalidad: true,
        estado: true,
        baseArs: true,
        reservaArs: true,
        compraYaArs: true,
        incrementoArs: true,
        pisoArs: true,
        bajaCadaMin: true,
        bajaArs: true,
        unidades: true,
        abreAt: true,
        cierraAt: true,
      },
    });
    if (!fila) return malo("Esa subasta ya no está.", 404);

    /*
     * Se vuelve a calcular con la misma funcion que uso la pantalla. No
     * se confia en lo que manda el navegador: el que adjudica eligio
     * "adjudicar", no a quien.
     */
    const ofertas = await ofertasSinDatos(subasta!.id);
    const resultado = adjudicar(fila, ofertas);

    await prisma.$transaction([
      prisma.ofertaSubasta.updateMany({
        where: { subastaId: subasta!.id },
        data: { ganadora: false, aPagarArs: null },
      }),
      ...resultado.ganadoras.map((g) =>
        prisma.ofertaSubasta.update({
          where: { id: g.id },
          data: { ganadora: true, aPagarArs: g.aPagarArs },
        })
      ),
      prisma.subasta.update({
        where: { id: subasta!.id },
        data: { estado: "ADJUDICADA", adjudicadaPor: sesion.actor.nombre },
      }),
    ]);

    await registrar({
      actor: sesion.actor,
      accion: ACCION.subastaAdjudicada,
      objeto: "subasta",
      objetoId: subasta!.slug,
      detalle: { ganadoras: resultado.ganadoras.length },
      ip: ipDePedido(request),
    });
    refrescar(subasta!.slug);
    return NextResponse.json({ ok: true, ...resultado });
  }

  // ---------------------------------------------------- anular oferta
  if (op === "anular") {
    const leido = z
      .object({
        ofertaId: z.number().int().positive(),
        motivo: z.string().trim().min(3, "Poné por qué se anula.").max(300),
      })
      .safeParse(cuerpo);
    if (!leido.success) return malo(leido.error.issues[0]?.message ?? "Datos inválidos.");

    const oferta = await prisma.ofertaSubasta.findUnique({
      where: { id: leido.data.ofertaId },
      select: { id: true, subasta: { select: { id: true, slug: true, titular: true } } },
    });
    if (!oferta) return malo("Esa oferta ya no está.", 404);
    if (!puedeSobreTitular(sesion, "tienda.subastas", oferta.subasta.titular)) {
      return malo("No autorizado.", 401);
    }

    /*
     * Anular y no borrar. Una oferta de cien millones en broma deja de
     * contar, pero la fila queda con el motivo y con quien la anulo: sin
     * eso, la subasta cuenta una historia que no paso y nadie puede
     * revisar despues si la decision fue razonable.
     */
    await prisma.ofertaSubasta.update({
      where: { id: oferta.id },
      data: {
        anulada: true,
        anuladaPor: sesion.actor.nombre,
        motivoAnulada: leido.data.motivo,
        ganadora: false,
        aPagarArs: null,
      },
    });

    await registrar({
      actor: sesion.actor,
      accion: ACCION.ofertaAnulada,
      objeto: "oferta",
      objetoId: oferta.id,
      detalle: { motivo: leido.data.motivo },
      ip: ipDePedido(request),
    });
    refrescar(oferta.subasta.slug);
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------------- borrar
  if (op === "borrar") {
    const { subasta, error } = await mia(cuerpo?.id);
    if (error) return error;

    const ofertas = await prisma.ofertaSubasta.count({ where: { subastaId: subasta!.id } });
    if (ofertas > 0) {
      return malo(
        `No se puede borrar: ya hay ${ofertas} ${ofertas === 1 ? "oferta" : "ofertas"}. Se puede cancelar, que la saca de la pantalla.`,
        409
      );
    }

    await prisma.subasta.delete({ where: { id: subasta!.id } });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.subastaBorrada,
      objeto: "subasta",
      objetoId: subasta!.slug,
      ip: ipDePedido(request),
    });
    refrescar(subasta!.slug);
    return NextResponse.json({ ok: true });
  }

  return malo("Operación desconocida.");
}

/** Si el guardado cambia algo de lo que define el trato. */
async function reglasCambiadas(
  id: number,
  datos: {
    modalidad: string;
    baseArs: number;
    reservaArs: number | null;
    compraYaArs: number | null;
    incrementoArs: number;
    unidades: number;
    abreAt: Date;
    cierraAt: Date;
  }
): Promise<boolean> {
  const antes = await prisma.subasta.findUnique({
    where: { id },
    select: {
      modalidad: true,
      baseArs: true,
      reservaArs: true,
      compraYaArs: true,
      incrementoArs: true,
      unidades: true,
      abreAt: true,
      cierraAt: true,
    },
  });
  if (!antes) return false;
  return (
    antes.modalidad !== datos.modalidad ||
    antes.baseArs !== datos.baseArs ||
    antes.reservaArs !== datos.reservaArs ||
    antes.compraYaArs !== datos.compraYaArs ||
    antes.incrementoArs !== datos.incrementoArs ||
    antes.unidades !== datos.unidades ||
    antes.abreAt.getTime() !== datos.abreAt.getTime() ||
    antes.cierraAt.getTime() !== datos.cierraAt.getTime()
  );
}

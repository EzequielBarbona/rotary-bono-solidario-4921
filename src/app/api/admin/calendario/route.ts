import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sesionConPermisoSinAcotar } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { desdeArt } from "@/lib/dates";
import { MODALIDADES, RAMAS, TIPOS, slugDeEvento, slugLibre } from "@/lib/calendario";
import { MODOS_INSCRIPCION } from "@/lib/inscripciones-tipos";
import { comoTitular } from "@/lib/titular";

const malo = (error: string, estado = 400) => NextResponse.json({ error }, { status: estado });

/*
 * Lo que manda el formulario. Las fechas vienen separadas en dia y hora
 * porque eso es lo que dan los `<input type="date">` y `type="time">` del
 * navegador, y se juntan aca con el huso argentino pegado: ver desdeArt.
 */
const Renglon = z.object({
  fecha: z.string(),
  hora: z.string().optional(),
  horaFin: z.string().optional(),
  titulo: z.string().trim().min(1, "Un renglón del cronograma necesita decir qué pasa.").max(200),
  detalle: z.string().trim().max(1000).optional(),
});

const Formulario = z.object({
  id: z.number().int().positive().optional(),
  titulo: z.string().trim().min(3, "El título es muy corto.").max(160),
  descripcion: z.string().trim().max(4000).optional(),
  fechaInicio: z.string(),
  horaInicio: z.string().optional(),
  fechaFin: z.string().optional(),
  horaFin: z.string().optional(),
  todoElDia: z.boolean().optional(),
  lugar: z.string().trim().max(160).optional(),
  direccion: z.string().trim().max(200).optional(),
  localidad: z.string().trim().max(120).optional(),
  provincia: z.string().trim().max(120).optional(),
  habilitaRetiro: z.boolean().optional(),
  fechaRetiroHasta: z.string().optional(),
  inscripcion: z.enum(MODOS_INSCRIPCION.map((m) => m.id)).optional(),
  inscripcionUrl: z.string().trim().max(500).optional(),
  fechaInscripcionDesde: z.string().optional(),
  fechaInscripcionHasta: z.string().optional(),
  // Llegan como texto porque el `<input type="number">` vacio manda "".
  cupo: z.string().trim().max(6).optional(),
  precioArs: z.string().trim().max(9).optional(),
  titularCobro: z.string().trim().max(120).optional(),
  preguntaExtra: z.string().trim().max(200).optional(),
  ramas: z.array(z.enum(RAMAS.map((r) => r.id))).optional(),
  tipo: z.enum(TIPOS.map((t) => t.id)).optional(),
  modalidad: z.enum(MODALIDADES.map((m) => m.id)).optional(),
  enlace: z.string().trim().max(500).optional(),
  cronograma: z.array(Renglon).max(80).optional(),
});

const vacioEsNulo = (texto?: string) => (texto && texto.length > 0 ? texto : null);

/** Vacio es "no hay", no cero: el cupo sin poner no es un cupo de cero. */
const numeroOpcional = (texto?: string): number | null | "mal" => {
  if (!texto || texto.length === 0) return null;
  const n = Number(texto);
  if (!Number.isInteger(n) || n < 0) return "mal";
  return n;
};

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const op = cuerpo?.op;

  /*
   * El calendario es del distrito entero: no hay un calendario por club
   * ni por campaña, asi que el permiso se pide sin acotar. Si algun dia
   * cada club carga sus propias reuniones, eso es otro permiso y otra
   * pantalla, no un alcance de este.
   */
  const permiso =
    op === "publicar" || op === "despublicar" ? "calendario.publicar" : "calendario.editar";
  const sesion = await sesionConPermisoSinAcotar(request, permiso);
  if (!sesion) return malo("No autorizado.", 401);

  const refrescar = (slug?: string) => {
    revalidatePath("/calendario");
    if (slug) revalidatePath(`/calendario/${slug}`);
  };

  // ------------------------------------------------------------ guardar
  if (op === "guardar") {
    const leido = Formulario.safeParse(cuerpo?.evento);
    if (!leido.success) return malo(leido.error.issues[0]?.message ?? "Datos inválidos.");
    const d = leido.data;

    const inicioAt = desdeArt(d.fechaInicio, d.todoElDia ? null : d.horaInicio);
    if (!inicioAt) return malo("Falta la fecha de inicio.");

    const finAt = d.fechaFin
      ? desdeArt(d.fechaFin, d.todoElDia ? null : d.horaFin)
      : null;
    if (d.fechaFin && !finAt) return malo("La fecha de fin no se entiende.");
    if (finAt && finAt < inicioAt) return malo("El evento termina antes de empezar.");

    const retiroHastaAt = d.fechaRetiroHasta ? desdeArt(d.fechaRetiroHasta) : null;
    if (d.fechaRetiroHasta && !retiroHastaAt) {
      return malo("La fecha hasta cuándo se puede elegir el retiro no se entiende.");
    }
    /*
     * El corte del retiro **antes** del evento, no despues: existe para
     * que el club llegue a preparar los pedidos. Dejarlo mas tarde que el
     * evento no es un error de nadie, pero no quiere decir nada.
     */
    if (retiroHastaAt && retiroHastaAt > inicioAt) {
      return malo("El retiro se corta antes del evento, no después.");
    }

    const inscripcion = d.inscripcion ?? "NINGUNA";

    const inscripcionUrl = vacioEsNulo(d.inscripcionUrl);
    if (inscripcion === "EXTERNA" && !inscripcionUrl) {
      return malo("Falta el link del formulario.");
    }
    if (inscripcionUrl && !/^https:\/\//.test(inscripcionUrl)) {
      return malo("El link del formulario tiene que empezar con https://");
    }

    const cupo = numeroOpcional(d.cupo);
    if (cupo === "mal") return malo("El cupo no se entiende.");
    if (cupo === 0) return malo("Un cupo de cero no deja anotarse a nadie: dejalo vacío.");

    const precio = numeroOpcional(d.precioArs);
    if (precio === "mal") return malo("El precio de la entrada no se entiende.");
    const precioArs = precio ?? 0;

    /*
     * Quien cobra se valida contra la base y no contra lo que manda el
     * formulario: es la misma regla que el titular de un pedido. Sin
     * ficha activa no hay CBU ni cuenta de Mercado Pago, asi que la
     * entrada se cobraria y nadie sabria a donde fue la plata.
     */
    let titularCobro: string | null = null;
    if (inscripcion === "PROPIA" && precioArs > 0) {
      const cadena = comoTitular(d.titularCobro ?? "");
      if (!cadena) return malo("Falta decir quién cobra la entrada.");
      const vendedor = await prisma.tiendaVendedor.findUnique({
        where: { titular: cadena },
        select: { activo: true },
      });
      if (!vendedor?.activo) {
        return malo("Quien cobra tiene que tener ficha activa: se carga en Vendedores.");
      }
      titularCobro = cadena;
    }

    const inscripcionDesdeAt = d.fechaInscripcionDesde
      ? desdeArt(d.fechaInscripcionDesde)
      : null;
    if (d.fechaInscripcionDesde && !inscripcionDesdeAt) {
      return malo("La fecha desde cuándo se puede anotar no se entiende.");
    }
    // El cierre va al final del dia: "cierra el 14" incluye el 14 entero.
    const inscripcionHastaAt = d.fechaInscripcionHasta
      ? desdeArt(d.fechaInscripcionHasta, "23:59")
      : null;
    if (d.fechaInscripcionHasta && !inscripcionHastaAt) {
      return malo("La fecha hasta cuándo se puede anotar no se entiende.");
    }
    if (inscripcionDesdeAt && inscripcionHastaAt && inscripcionHastaAt < inscripcionDesdeAt) {
      return malo("La inscripción cerraría antes de abrirse.");
    }
    /*
     * El cierre no puede quedar despues del evento: anotarse para algo
     * que ya empezo no es un caso de uso, es un dato mal cargado que
     * recien se nota cuando alguien aparece en la puerta.
     */
    if (inscripcionHastaAt && inscripcionHastaAt > inicioAt) {
      return malo("La inscripción cierra antes del evento, no después.");
    }

    const propia = inscripcion === "PROPIA";
    const datos = {
      titulo: d.titulo,
      descripcion: vacioEsNulo(d.descripcion),
      inicioAt,
      finAt,
      todoElDia: Boolean(d.todoElDia),
      lugar: vacioEsNulo(d.lugar),
      direccion: vacioEsNulo(d.direccion),
      localidad: vacioEsNulo(d.localidad),
      provincia: vacioEsNulo(d.provincia),
      ramas: d.ramas ?? [],
      tipo: d.tipo ?? "EVENTO",
      modalidad: d.modalidad ?? "PRESENCIAL",
      enlace: vacioEsNulo(d.enlace),
      habilitaRetiro: Boolean(d.habilitaRetiro),
      // Si no habilita retiro, la fecha de corte no significa nada: se
      // limpia para que no quede un dato suelto que confunda despues.
      retiroHastaAt: d.habilitaRetiro ? retiroHastaAt : null,
      /*
       * Lo que el modo elegido no usa se limpia, igual que la fecha de
       * corte del retiro: un precio que quedo de cuando la inscripcion
       * era propia es lo que despues cobra una entrada en un evento que
       * manda a un formulario de Google.
       */
      inscripcion,
      inscripcionUrl: inscripcion === "EXTERNA" ? inscripcionUrl : null,
      inscripcionDesdeAt: propia ? inscripcionDesdeAt : null,
      inscripcionHastaAt: propia ? inscripcionHastaAt : null,
      cupo: propia ? cupo : null,
      precioArs: propia ? precioArs : 0,
      titularCobro,
      preguntaExtra: propia ? vacioEsNulo(d.preguntaExtra) : null,
    };

    /*
     * Los renglones del cronograma se vuelven a escribir enteros en cada
     * guardado, no se van parchando uno por uno. Son pocos y se editan
     * todos juntos en la misma pantalla: llevar la cuenta de cual cambio
     * seria mas codigo para el mismo resultado.
     */
    const cronograma = [];
    for (const [i, r] of (d.cronograma ?? []).entries()) {
      const desdeAt = desdeArt(r.fecha, r.hora);
      if (!desdeAt) return malo(`Falta la fecha del renglón "${r.titulo}".`);
      const hastaAt = r.horaFin ? desdeArt(r.fecha, r.horaFin) : null;
      if (hastaAt && hastaAt < desdeAt) {
        return malo(`"${r.titulo}" termina antes de empezar.`);
      }
      cronograma.push({
        desdeAt,
        hastaAt,
        titulo: r.titulo,
        detalle: vacioEsNulo(r.detalle),
        orden: i,
      });
    }

    if (d.id) {
      const antes = await prisma.eventoDistrito.findUnique({
        where: { id: d.id },
        select: {
          slug: true,
          titulo: true,
          inscripcion: true,
          precioArs: true,
          titularCobro: true,
        },
      });
      if (!antes) return malo("Ese evento ya no está.", 404);

      /*
       * Con gente anotada no se cambian las reglas, igual que una subasta
       * con ofertas: se anotaron sabiendo otro precio, y mover quien
       * cobra le pasaria al segundo club la plata que entro en la cuenta
       * del primero. El texto, las fechas y el cupo si se corrigen.
       */
      const anotados = await prisma.inscripcionEvento.count({
        where: { eventoId: d.id, estado: { in: ["PENDIENTE", "CONFIRMADA"] } },
      });
      if (anotados > 0) {
        if (inscripcion !== antes.inscripcion) {
          return malo("Ya hay gente anotada: no se puede cambiar cómo se anotan.", 409);
        }
        if (propia && precioArs !== antes.precioArs) {
          return malo("Ya hay gente anotada: no se puede cambiar el precio de la entrada.", 409);
        }
        if (propia && titularCobro !== antes.titularCobro) {
          return malo("Ya hay gente anotada: no se puede cambiar quién cobra.", 409);
        }
        if (propia && cupo !== null && cupo < anotados) {
          return malo(
            `Ya hay ${anotados} ${anotados === 1 ? "lugar tomado" : "lugares tomados"}: el cupo no puede quedar más abajo.`,
            409
          );
        }
      }

      const evento = await prisma.eventoDistrito.update({
        where: { id: d.id },
        data: {
          ...datos,
          editadoPor: sesion.actor.nombre,
          editadoAt: new Date(),
          cronograma: { deleteMany: {}, create: cronograma },
        },
        select: { id: true, slug: true },
      });
      await registrar({
        actor: sesion.actor,
        accion: ACCION.eventoEditado,
        objeto: "evento",
        objetoId: evento.slug,
        ip: ipDePedido(request),
      });
      refrescar(evento.slug);
      // El slug no se recalcula al editar: si alguien ya repartio el link
      // del evento, cambiarlo por una correccion de titulo lo rompe.
      return NextResponse.json({ ok: true, id: evento.id, slug: evento.slug });
    }

    const slug = await slugLibre(slugDeEvento(d.titulo, inicioAt));
    const evento = await prisma.eventoDistrito.create({
      data: {
        ...datos,
        slug,
        creadoPor: sesion.actor.nombre,
        cronograma: { create: cronograma },
      },
      select: { id: true, slug: true },
    });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.eventoCreado,
      objeto: "evento",
      objetoId: evento.slug,
      ip: ipDePedido(request),
    });
    refrescar(evento.slug);
    return NextResponse.json({ ok: true, id: evento.id, slug: evento.slug });
  }

  // ------------------------------------------------- publicar / sacar
  if (op === "publicar" || op === "despublicar") {
    const id = z.number().int().positive().safeParse(cuerpo?.id);
    if (!id.success) return malo("Falta el evento.");

    const publicado = op === "publicar";
    const evento = await prisma.eventoDistrito
      .update({
        where: { id: id.data },
        data: { publicado, editadoPor: sesion.actor.nombre, editadoAt: new Date() },
        select: { slug: true, titulo: true },
      })
      .catch(() => null);
    if (!evento) return malo("Ese evento ya no está.", 404);

    await registrar({
      actor: sesion.actor,
      accion: publicado ? ACCION.eventoPublicado : ACCION.eventoDespublicado,
      objeto: "evento",
      objetoId: evento.slug,
      ip: ipDePedido(request),
    });
    refrescar(evento.slug);
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------------- borrar
  if (op === "borrar") {
    const id = z.number().int().positive().safeParse(cuerpo?.id);
    if (!id.success) return malo("Falta el evento.");

    /*
     * Un evento donde alguien ya eligio retirar su pedido no se borra: el
     * pedido quedaria apuntando a una fecha que no existe y el comprador
     * no tendria donde ir. Se despublica, que lo saca del calendario y
     * deja el pedido en pie.
     */
    const inscriptos = await prisma.inscripcionEvento.count({ where: { eventoId: id.data } });
    if (inscriptos > 0) {
      return malo(
        `No se puede borrar: hay ${inscriptos} ${inscriptos === 1 ? "persona anotada" : "personas anotadas"}. Se puede sacar del calendario sin borrarlo.`,
        409
      );
    }

    const pedidos = await prisma.pedidoTienda.count({ where: { eventoId: id.data } });
    if (pedidos > 0) {
      return malo(
        `No se puede borrar: hay ${pedidos} ${pedidos === 1 ? "pedido" : "pedidos"} para retirar en este evento. Se puede sacar del calendario sin borrarlo.`,
        409
      );
    }

    const evento = await prisma.eventoDistrito
      .delete({ where: { id: id.data }, select: { slug: true } })
      .catch(() => null);
    if (!evento) return malo("Ese evento ya no está.", 404);

    await registrar({
      actor: sesion.actor,
      accion: ACCION.eventoBorrado,
      objeto: "evento",
      objetoId: evento.slug,
      ip: ipDePedido(request),
    });
    refrescar(evento.slug);
    return NextResponse.json({ ok: true });
  }

  return malo("Operación desconocida.");
}

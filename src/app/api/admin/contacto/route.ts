import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { puede, sesionUsableDePedido } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { DISTRICT_CLUBS } from "@/lib/clubs";

/**
 * Alta, edicion y baja de autoridades de club, a mano.
 *
 * El padron que paso el distrito cubre 99 clubes y deja 12 contactos sin
 * telefono; ademas cambian las autoridades y aparecen cargos que el PDF
 * no traia. Sin esta pantalla, cada correccion dependia de que alguien
 * corriera un script.
 *
 * El telefono se guarda tal cual se escribe, sin validar: los del padron
 * vienen en media docena de formatos distintos y rechazar uno raro es
 * peor que aceptarlo. Si no se puede armar un link de WhatsApp, la
 * tarjeta muestra el boton apagado y se ve solo.
 */
function limpiar(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const t = valor.trim();
  return t ? t : null;
}

/*
 * El permiso se chequea **por club**, y por eso hace falta saber de que
 * club es la operacion antes de contestar. Para editar y borrar, el club
 * sale del contacto que ya existe; para crear, del cuerpo del pedido. Es
 * mas vueltas que pedir una sola clave, y es lo que va a permitir que un
 * dia un presidente corrija los datos de su club sin tocar los demas.
 */
const negado = () =>
  NextResponse.json({ error: "No autorizado." }, { status: 401 });

export async function POST(request: Request) {
  const sesion = await sesionUsableDePedido(request);
  if (!sesion || sesion.debeCambiarClave) return negado();

  const body = await request.json().catch(() => null);
  const op = body?.op;

  if (op === "borrar") {
    const id = Number(body?.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Contacto inválido." }, { status: 400 });
    }
    const contacto = await prisma.clubContacto.findUnique({
      where: { id },
      select: { club: true },
    });
    // Un contacto que no existe se contesta igual que uno ajeno: si no,
    // probando ids se puede ir sabiendo cuales existen.
    if (!contacto || !puede(sesion, "socios.editar", contacto.club)) return negado();

    await prisma.clubContacto.deleteMany({ where: { id } });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.contactoEditado,
      objeto: "contacto",
      objetoId: id,
      detalle: { op: "borrar", club: contacto.club },
      ip: ipDePedido(request),
    });
    return NextResponse.json({ ok: true });
  }

  const nombre = limpiar(body?.nombre);
  const cargo = limpiar(body?.cargo);
  if (!nombre) {
    return NextResponse.json({ error: "Falta el nombre." }, { status: 400 });
  }
  if (!cargo) {
    return NextResponse.json({ error: "Falta el cargo." }, { status: 400 });
  }

  const datos = {
    nombre,
    cargo,
    periodo: limpiar(body?.periodo),
    telefono: limpiar(body?.telefono),
    email: limpiar(body?.email),
  };

  if (op === "editar") {
    const id = Number(body?.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Contacto inválido." }, { status: 400 });
    }
    const existe = await prisma.clubContacto.findUnique({
      where: { id },
      select: { id: true, club: true },
    });
    if (!existe || !puede(sesion, "socios.editar", existe.club)) return negado();

    await prisma.clubContacto.update({ where: { id }, data: datos });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.contactoEditado,
      objeto: "contacto",
      objetoId: id,
      detalle: { op: "editar", club: existe.club, ...datos },
      ip: ipDePedido(request),
    });
    return NextResponse.json({ ok: true });
  }

  if (op === "crear") {
    const club = limpiar(body?.club);
    if (!club || !DISTRICT_CLUBS.includes(club)) {
      return NextResponse.json({ error: "Club desconocido." }, { status: 400 });
    }
    if (!puede(sesion, "socios.editar", club)) return negado();

    // Los Rotaract y los satelites no vienen en el padron, asi que no
    // tienen fila en ClubDatos y la clave foranea rechazaria el contacto.
    await prisma.clubDatos.upsert({
      where: { club },
      update: {},
      create: { club },
    });
    const creado = await prisma.clubContacto.create({ data: { club, ...datos } });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.contactoEditado,
      objeto: "contacto",
      objetoId: creado.id,
      detalle: { op: "crear", club, ...datos },
      ip: ipDePedido(request),
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Operación desconocida." }, { status: 400 });
}

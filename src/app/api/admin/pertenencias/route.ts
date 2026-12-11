import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { alcancesDe, sesionConPermiso } from "@/lib/admin-auth";
import { ipDePedido } from "@/lib/auditoria";
import { alcanzaElClub, rechazar, verificar } from "@/lib/pertenencia";

/**
 * Confirmar o rechazar la pertenencia que alguien declaro.
 *
 * El permiso esta acotado a clubes, y el club que importa es el que
 * declaro la persona, no uno que venga en el pedido: si llegara de
 * afuera, cualquiera con permiso sobre un club podria confirmar al que
 * dijo ser de otro. Por eso se lee de la base y recien ahi se compara.
 */
export async function POST(request: Request) {
  // Sin `sobre`: alcanza tener el permiso en algun club para que la ruta
  // conteste. Cual es el club se chequea abajo, cuando se sabe.
  const sesion = await sesionConPermiso(request, "socios.verificar");
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  const op = body?.op;
  if (!Number.isInteger(id) || (op !== "verificar" && op !== "rechazar")) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }

  const persona = await prisma.usuario.findUnique({
    where: { id },
    select: { id: true, nombre: true, club: true, vinculoEstado: true },
  });
  if (!persona) {
    return NextResponse.json({ error: "No existe esa cuenta." }, { status: 404 });
  }

  const { todo, valores } = alcancesDe(sesion, "socios.verificar");
  if (!alcanzaElClub(todo ? null : valores, persona.club)) {
    return NextResponse.json(
      { error: "Esa persona no declaró un club tuyo." },
      { status: 403 }
    );
  }

  const motivo = typeof body?.motivo === "string" ? body.motivo.trim().slice(0, 300) : "";

  const ip = ipDePedido(request);
  const hecho =
    op === "verificar"
      ? await verificar(persona.id, sesion.actor, ip)
      : await rechazar(persona.id, motivo, sesion.actor, ip);

  if (!hecho) {
    return NextResponse.json(
      { error: "Ya lo miró alguien. Actualizá la pantalla." },
      { status: 409 }
    );
  }

  return NextResponse.json({ ok: true });
}

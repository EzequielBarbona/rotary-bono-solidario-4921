import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sesionConPermisoSinAcotar } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { otorgarDistintivo, vencerDistintivo } from "@/lib/distintivos";
import { COLORES_DE_CHAPITA } from "@/lib/distintivos-tipos";

const malo = (error: string, estado = 400) =>
  NextResponse.json({ error }, { status: estado });

const COLORES = COLORES_DE_CHAPITA.map((c) => c.id) as [string, ...string[]];

/*
 * El slug no se edita, por lo mismo que el titular de un vendedor: el
 * codigo busca "socio-polioplus" por slug, y renombrarlo dejaria el alta
 * de un socio otorgando una chapita que no existe, sin un solo error.
 */
const Formulario = z.object({
  slug: z
    .string()
    .trim()
    .min(3, "El slug es muy corto.")
    .max(60)
    .regex(/^[a-z0-9-]+$/, "El slug va en minúscula, sin espacios ni acentos."),
  nombre: z.string().trim().min(2, "Falta el nombre.").max(60),
  detalle: z.string().trim().max(300).optional(),
  color: z.enum(COLORES),
  descuentoPorciento: z.number().int().min(0).max(100),
  activo: z.boolean(),
  orden: z.number().int().min(-100).max(100),
});

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const op = cuerpo?.op;

  const sesion = await sesionConPermisoSinAcotar(request, "distintivos.editar");
  if (!sesion) return malo("No autorizado.", 401);

  const ip = ipDePedido(request);
  const refrescar = () => {
    revalidatePath("/admin/distintivos");
    revalidatePath("/mi-cuenta");
    revalidatePath("/rotashop");
  };

  // --------------------------------------------------- crear / editar
  if (op === "crear" || op === "editar") {
    const leido = Formulario.safeParse(cuerpo?.distintivo);
    if (!leido.success) {
      return malo(leido.error.issues[0]?.message ?? "Datos inválidos.");
    }
    const d = leido.data;
    const datos = {
      nombre: d.nombre,
      detalle: d.detalle && d.detalle.length > 0 ? d.detalle : null,
      color: d.color,
      descuentoPorciento: d.descuentoPorciento,
      activo: d.activo,
      orden: d.orden,
    };

    if (op === "crear") {
      const yaEsta = await prisma.distintivo.findUnique({
        where: { slug: d.slug },
        select: { id: true },
      });
      if (yaEsta) return malo("Ya hay una chapita con ese slug.");
      const creada = await prisma.distintivo.create({
        data: { slug: d.slug, ...datos },
        select: { id: true },
      });
      await registrar({
        actor: sesion.actor,
        accion: ACCION.distintivoCreado,
        objeto: "distintivo",
        objetoId: creada.id,
        detalle: `${d.nombre} (${d.slug}), ${d.descuentoPorciento}%`,
        ip,
      });
    } else {
      const tocadas = await prisma.distintivo.updateMany({
        where: { slug: d.slug },
        data: datos,
      });
      if (tocadas.count === 0) return malo("Esa chapita ya no está.", 404);
      await registrar({
        actor: sesion.actor,
        accion: ACCION.distintivoEditado,
        objeto: "distintivo",
        objetoId: d.slug,
        detalle: `${d.nombre}, ${d.descuentoPorciento}%${d.activo ? "" : ", desactivada"}`,
        ip,
      });
    }
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------- otorgar
  if (op === "otorgar") {
    const slug = String(cuerpo?.slug ?? "").trim();
    const aQuien = String(cuerpo?.aQuien ?? "").trim().toLowerCase();
    if (!slug || aQuien.length < 3) return malo("Falta a quién.");

    /*
     * Se busca por correo o por nombre de usuario y no por nombre y
     * apellido: en 119 clubes hay dos Juan Perez, y ponerle una chapita
     * con descuento a la persona equivocada no se nota hasta que compra.
     */
    const persona = await prisma.usuario.findFirst({
      where: { OR: [{ email: aQuien }, { usuario: aQuien }] },
      select: { id: true, nombre: true, activo: true },
    });
    if (!persona) return malo("No hay ninguna cuenta con ese correo o usuario.", 404);
    if (!persona.activo) return malo("Esa cuenta está dada de baja.");

    const puesta = await otorgarDistintivo(slug, persona.id, sesion.actor.nombre);
    if (!puesta) return malo("Esa chapita no existe o está desactivada.", 404);

    await registrar({
      actor: sesion.actor,
      accion: ACCION.distintivoOtorgado,
      objeto: "distintivo",
      objetoId: slug,
      // El nombre y no el correo: el registro lo lee cualquiera que
      // administre el panel.
      detalle: `a ${persona.nombre}`,
      ip,
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // --------------------------------------------------------- sacar
  if (op === "sacar") {
    const slug = String(cuerpo?.slug ?? "").trim();
    const usuarioId = Number(cuerpo?.usuarioId);
    if (!slug || !Number.isInteger(usuarioId)) return malo("Falta a quién.");

    const sacada = await vencerDistintivo(slug, usuarioId);
    if (!sacada) return malo("Esa persona ya no la tenía.", 404);

    await registrar({
      actor: sesion.actor,
      accion: ACCION.distintivoSacado,
      objeto: "distintivo",
      objetoId: slug,
      detalle: `cuenta ${usuarioId}`,
      ip,
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  return malo("No sé qué hacer con eso.");
}

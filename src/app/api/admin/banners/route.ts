import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sesionConPermisoSinAcotar } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { destinoValido, faltaParaPublicar } from "@/lib/banners-tipos";

/*
 * Las publicidades de la portada: crear, corregir, publicar y borrar.
 *
 * Borrar existe acá y no en la tienda ni en los bonos por una razon
 * concreta: de una publicidad no cuelga nada. Nadie le compro nada, no
 * tiene pedidos ni numeros vendidos, y la que se cargo por error no
 * tiene por que quedar ocupando la lista para siempre.
 */

const malo = (error: string, estado = 400) =>
  NextResponse.json({ error }, { status: estado });

const Formulario = z.object({
  titulo: z.string().trim().min(2, "Falta el título.").max(90),
  bajada: z.string().trim().max(200).optional(),
  imagen: z.string().trim().url("La imagen no quedó subida.").nullable(),
  imagenAlt: z.string().trim().max(120).optional(),
  destino: z.string().trim().max(300).optional(),
  boton: z.string().trim().max(30).optional(),
  orden: z.number().int().min(-100).max(100),
});

const vacioANull = (texto: string | undefined) =>
  texto && texto.length > 0 ? texto : null;

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const op = cuerpo?.op;

  /*
   * Sin acotar: la portada es una sola. Un club con el permiso sobre lo
   * suyo estaria publicando su aviso en la pagina del distrito.
   */
  const sesion = await sesionConPermisoSinAcotar(request, "banners.editar");
  if (!sesion) return malo("No autorizado.", 401);

  const ip = ipDePedido(request);
  const refrescar = () => {
    revalidatePath("/admin/banners");
    revalidatePath("/");
  };

  // --------------------------------------------------- crear / editar
  if (op === "crear" || op === "editar") {
    const leido = Formulario.safeParse(cuerpo?.banner);
    if (!leido.success) {
      return malo(leido.error.issues[0]?.message ?? "Datos inválidos.");
    }
    const b = leido.data;

    // El destino se chequea acá y no con un `.url()` de zod: una ruta
    // del sitio ("/rotashop") es un destino valido y no es una URL.
    if (b.destino && b.destino.length > 0 && !destinoValido(b.destino)) {
      return malo(
        "A dónde lleva tiene que ser una ruta del sitio (empieza con /) o una dirección https."
      );
    }

    const datos = {
      titulo: b.titulo,
      bajada: vacioANull(b.bajada),
      imagen: b.imagen,
      imagenAlt: vacioANull(b.imagenAlt),
      destino: vacioANull(b.destino),
      boton: vacioANull(b.boton),
    };

    if (op === "crear") {
      const creada = await prisma.banner.create({
        // Nace sin publicar, como una edicion, un evento o un bono: se
        // carga a medias sin que aparezca en la portada mientras tanto.
        data: { ...datos, orden: b.orden, publicado: false, creadoPor: sesion.actor.nombre },
        select: { id: true },
      });
      await registrar({
        actor: sesion.actor,
        accion: ACCION.bannerCreado,
        objeto: "banner",
        objetoId: creada.id,
        detalle: b.titulo,
        ip,
      });
      refrescar();
      return NextResponse.json({ ok: true, id: creada.id });
    }

    const id = Number(cuerpo?.id);
    if (!Number.isInteger(id)) return malo("Falta cuál.");

    const esta = await prisma.banner.findUnique({
      where: { id },
      select: { publicado: true },
    });
    if (!esta) return malo("Esa publicidad ya no está.", 404);

    /*
     * Una publicada que se edita hasta dejarla incompleta se
     * despublica en el mismo guardado. Pasa de verdad: se saca la
     * imagen para cambiarla y se guarda antes de subir la nueva.
     * Dejarla publicada es un recuadro vacio arriba de todo en la
     * portada, y el que lo nota es el que entra.
     */
    const incompleta =
      faltaParaPublicar({ titulo: b.titulo, imagen: b.imagen, destino: b.destino ?? "" })
        .length > 0;

    await prisma.banner.update({
      where: { id },
      data: {
        ...datos,
        orden: b.orden,
        ...(esta.publicado && incompleta ? { publicado: false } : {}),
      },
    });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.bannerEditado,
      objeto: "banner",
      objetoId: id,
      detalle:
        esta.publicado && incompleta
          ? `${b.titulo} (quedó incompleta: se despublicó)`
          : b.titulo,
      ip,
    });
    refrescar();
    return NextResponse.json({
      ok: true,
      despublicada: esta.publicado && incompleta,
    });
  }

  // ------------------------------------------------ publicar / sacar
  if (op === "publicar" || op === "despublicar") {
    const id = Number(cuerpo?.id);
    if (!Number.isInteger(id)) return malo("Falta cuál.");

    const banner = await prisma.banner.findUnique({
      where: { id },
      select: { titulo: true, imagen: true, destino: true },
    });
    if (!banner) return malo("Esa publicidad ya no está.", 404);

    if (op === "publicar") {
      /*
       * Se vuelve a chequear acá y no alcanza con que el boton estuviera
       * apagado: entre que se dibujo la lista y el click alguien pudo
       * sacarle la imagen desde otra pestaña.
       */
      const falta = faltaParaPublicar({
        titulo: banner.titulo,
        imagen: banner.imagen,
        destino: banner.destino ?? "",
      });
      if (falta.length > 0) {
        return malo(`Para publicarla falta ${falta.join(", ")}.`);
      }
    }

    await prisma.banner.update({
      where: { id },
      data: { publicado: op === "publicar" },
    });
    await registrar({
      actor: sesion.actor,
      accion: op === "publicar" ? ACCION.bannerPublicado : ACCION.bannerDespublicado,
      objeto: "banner",
      objetoId: id,
      detalle: banner.titulo,
      ip,
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // --------------------------------------------------------- borrar
  if (op === "borrar") {
    const id = Number(cuerpo?.id);
    if (!Number.isInteger(id)) return malo("Falta cuál.");

    const banner = await prisma.banner.findUnique({
      where: { id },
      select: { titulo: true },
    });
    if (!banner) return malo("Esa publicidad ya no está.", 404);

    await prisma.banner.delete({ where: { id } });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.bannerBorrado,
      objeto: "banner",
      objetoId: id,
      detalle: banner.titulo,
      ip,
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  return malo("No sé qué hacer con eso.");
}

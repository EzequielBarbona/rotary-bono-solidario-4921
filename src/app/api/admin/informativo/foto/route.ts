import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { sesionConPermiso } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";

/**
 * Recibe una foto del formulario del Informativo y la deja en Vercel Blob.
 *
 * Las fotos no pueden ir a `public/`: el repositorio es publico y Vercel
 * sirve el disco en solo lectura, asi que un archivo que sube una persona
 * no tiene donde caer. Blob devuelve una URL y lo que se guarda en la base
 * es esa URL.
 *
 * La ruta no borra nada. Una foto que se saca de un proyecto queda en
 * Blob, huerfana: borrarla en el momento significa que deshacer un cambio
 * deja la edicion apuntando a una URL muerta. Ocupan centavos y es
 * preferible juntar basura a perder la foto de alguien.
 */

/** Lo que el navegador de un celular saca o elige. Nada de SVG: puede traer script. */
const TIPOS = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

/*
 * 12 MB. Una foto de celular ronda los 3-5 MB; el techo deja pasar la del
 * telefono bueno y frena el PDF o el video que alguien manda por error.
 */
const MAXIMO = 12 * 1024 * 1024;

export async function POST(request: Request) {
  const sesion = await sesionConPermiso(request, "informativo.editar");
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    // Sin el token no hay donde guardar. Se avisa claro en vez de dejar
    // que falle adentro de la libreria con un error que no dice nada.
    return NextResponse.json(
      {
        error:
          "Falta configurar el almacenamiento de fotos (BLOB_READ_WRITE_TOKEN). Avisale a quien administra el sitio.",
      },
      { status: 503 }
    );
  }

  const formulario = await request.formData().catch(() => null);
  const archivo = formulario?.get("archivo");
  if (!(archivo instanceof File)) {
    return NextResponse.json({ error: "No llegó ninguna foto." }, { status: 400 });
  }

  if (!TIPOS.has(archivo.type)) {
    return NextResponse.json(
      { error: "Esa foto tiene que ser JPG, PNG, WEBP o AVIF." },
      { status: 400 }
    );
  }
  if (archivo.size > MAXIMO) {
    const mb = (archivo.size / 1024 / 1024).toFixed(1);
    return NextResponse.json(
      { error: `La foto pesa ${mb} MB y el máximo son 12 MB. Sacale una más chica o reducila.` },
      { status: 400 }
    );
  }

  /*
   * `addRandomSuffix` evita que dos fotos con el mismo nombre —"IMG_0001.jpg"
   * sale de cualquier telefono— se pisen entre si. El nombre original se
   * conserva adelante nada mas que para poder reconocerla en el panel de
   * Blob el dia que haya que mirar.
   */
  const limpio = archivo.name.replace(/[^\w.-]+/g, "-").slice(-60) || "foto.jpg";

  try {
    const subida = await put(`informativo/${limpio}`, archivo, {
      access: "public",
      addRandomSuffix: true,
      contentType: archivo.type,
    });

    await registrar({
      actor: sesion.actor,
      accion: ACCION.informativoFotoSubida,
      objeto: "informativo-foto",
      detalle: { url: subida.url, bytes: archivo.size, tipo: archivo.type },
      ip: ipDePedido(request),
    });

    return NextResponse.json({ ok: true, url: subida.url });
  } catch (err) {
    console.error("[informativo/foto] no se pudo subir", err);
    return NextResponse.json(
      { error: "No se pudo guardar la foto. Probá de nuevo en un momento." },
      { status: 502 }
    );
  }
}

import { notFound } from "next/navigation";
import { puede, sesionActiva } from "@/lib/admin-auth";
import { edicionPorSlug } from "@/lib/informativo-datos";
import { pdfDelInformativo, nombreDelArchivo } from "@/lib/informativo-pdf";

/*
 * El PDF de una edicion, incluso en borrador.
 *
 * Existe por lo mismo que la vista previa del panel vive en /admin y no
 * en /informativo con un "?vista=previa": el que arma la revista tiene
 * que poder mirar como queda el archivo antes de publicarlo, y la ruta
 * publica solo sirve lo publicado.
 */

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/admin/informativo/[slug]/revista.pdf">
) {
  const sesion = await sesionActiva();
  // 404 y no 401: quien no tiene el permiso no tiene por que enterarse de
  // que esta ruta existe. Es la regla del comprobante de un aporte.
  if (!sesion || !puede(sesion, "informativo.ver")) notFound();

  const { slug } = await params;
  const e = await edicionPorSlug(slug, { conBorradores: true });
  if (!e) notFound();

  const bytes = await pdfDelInformativo(e);
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${nombreDelArchivo(e)}"`,
      "Cache-Control": "no-store",
    },
  });
}

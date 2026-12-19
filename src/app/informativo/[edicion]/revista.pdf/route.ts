import { notFound } from "next/navigation";
import { edicionPorSlug } from "@/lib/informativo-datos";
import { pdfDelInformativo, nombreDelArchivo } from "@/lib/informativo-pdf";
import { exigirSeccion } from "@/lib/secciones";

/*
 * El Informativo en A4, para bajar y mandar por WhatsApp.
 *
 * Pasa por el mismo porton que la pantalla (`exigirSeccion`): si manana
 * el distrito reserva el Informativo a socios, el PDF no puede ser la
 * puerta de atras que lo deja a la vista de cualquiera.
 *
 * No se cachea. Se arma en el momento, como la pantalla, y por el mismo
 * motivo: una edicion corregida que sigue bajandose vieja es peor que
 * medio segundo de espera, y esto se baja unas pocas veces por mes.
 */

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/informativo/[edicion]/revista.pdf">
) {
  await exigirSeccion("informativo");

  const { edicion } = await params;
  const e = await edicionPorSlug(edicion);
  if (!e) notFound();

  const bytes = await pdfDelInformativo(e);
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      // `inline` y no `attachment`: en el celular abre el visor y de ahi
      // se comparte, que es lo que se va a hacer con esto.
      "Content-Disposition": `inline; filename="${nombreDelArchivo(e)}"`,
      "Cache-Control": "no-store",
    },
  });
}

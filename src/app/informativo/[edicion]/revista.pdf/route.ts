import { notFound } from "next/navigation";
import { edicionPorSlug } from "@/lib/informativo-datos";
import { pdfDelInformativo, nombreDelArchivo } from "@/lib/informativo-pdf";
import { desvioDeSeccion } from "@/lib/secciones";

/*
 * El Informativo en A4, para bajar y mandar por WhatsApp.
 *
 * Pasa por el mismo porton que la pantalla: si manana el distrito
 * reserva el Informativo a socios, el PDF no puede ser la puerta de
 * atras que lo deja a la vista de cualquiera. Como es un archivo y no
 * una pantalla, el porton no dibuja el cartel: manda a la edicion, que
 * es la que lo dibuja.
 *
 * No se cachea. Se arma en el momento, como la pantalla, y por el mismo
 * motivo: una edicion corregida que sigue bajandose vieja es peor que
 * medio segundo de espera, y esto se baja unas pocas veces por mes.
 */

export const dynamic = "force-dynamic";

export async function GET(
  pedido: Request,
  { params }: RouteContext<"/informativo/[edicion]/revista.pdf">
) {
  const { edicion } = await params;

  const fuera = await desvioDeSeccion("informativo", `/informativo/${edicion}`, pedido);
  if (fuera) return fuera;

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

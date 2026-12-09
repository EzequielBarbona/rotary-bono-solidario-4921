import { eventoDeSlug } from "@/lib/calendario";
import { armarIcs } from "@/lib/ics";
import { raffleConfig } from "@/lib/config";

/*
 * Un solo evento, para el boton "Agregar al calendario".
 *
 * A diferencia de /calendario.ics, esto entra una vez y queda congelado:
 * si despues cambia la hora, el calendario de la persona no se entera.
 * Por eso la pantalla ofrece las dos cosas y la suscripcion va primero.
 */
export const revalidate = 600;

export async function GET(
  _pedido: Request,
  { params }: { params: Promise<{ evento: string }> }
) {
  const { evento } = await params;
  const e = await eventoDeSlug(evento);
  // Igual que la pagina: sin publicar no existe para nadie de afuera.
  if (!e || !e.publicado) return new Response("No existe.", { status: 404 });

  return new Response(armarIcs([e], raffleConfig.siteUrl, e.titulo), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${e.slug}.ics"`,
      "Cache-Control": "public, max-age=600, s-maxage=600",
    },
  });
}

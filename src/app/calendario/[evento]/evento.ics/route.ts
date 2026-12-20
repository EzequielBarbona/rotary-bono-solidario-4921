import { eventoDeSlug } from "@/lib/calendario";
import { armarIcs } from "@/lib/ics";
import { raffleConfig } from "@/lib/config";
import { exigirSeccion } from "@/lib/secciones";

/*
 * Un solo evento, para el boton "Agregar al calendario".
 *
 * A diferencia de /calendario.ics, esto entra una vez y queda congelado:
 * si despues cambia la hora, el calendario de la persona no se entera.
 * Por eso la pantalla ofrece las dos cosas y la suscripcion va primero.
 */
/*
 * Dinamica desde que la seccion se puede reservar.
 *
 * Antes se servia cacheada diez minutos. Una pantalla que muestra
 * distinto segun quien mira no se puede servir de un cache compartido:
 * el primero que entra deja su version guardada para todos. El costo es
 * una consulta mas por visita y lo amortigua la memoria corta de
 * lib/secciones.ts. Ver "Quien ve cada seccion" en CLAUDE.md.
 */
export const dynamic = "force-dynamic";

export async function GET(
  _pedido: Request,
  { params }: { params: Promise<{ evento: string }> }
) {
  // El porton: si esta seccion esta reservada y esta persona no
  // entra, contesta 404. Ver lib/secciones.ts.
  await exigirSeccion("calendario");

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

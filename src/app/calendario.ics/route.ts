import { eventosPublicados } from "@/lib/calendario";
import { armarIcs } from "@/lib/ics";
import { raffleConfig } from "@/lib/config";
import { exigirSeccion } from "@/lib/secciones";

/*
 * El calendario del distrito para suscribirse desde Google, Apple u
 * Outlook.
 *
 * Es una ruta y no un archivo porque la gracia de suscribirse es que el
 * calendario de la persona vuelva a pedirlo: un evento que se corre de
 * fecha se corre solo en el telefono de todos, sin que nadie baje nada de
 * nuevo.
 *
 * Van **todos** los eventos publicados y no solo los que vienen. Si se
 * mandaran solo los futuros, el calendario de quien se suscribio borraria
 * de su historial cada evento al dia siguiente de pasar: desde su lado,
 * una entrada que desaparece del archivo es una entrada cancelada.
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

export async function GET() {
  // El porton: si esta seccion esta reservada y esta persona no
  // entra, contesta 404. Ver lib/secciones.ts.
  await exigirSeccion("calendario");

  const eventos = await eventosPublicados();
  const ics = armarIcs(eventos, raffleConfig.siteUrl, "Distrito Rotary 4921");

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      /*
       * inline y no attachment: en una computadora de escritorio, el que
       * abre el link quiere que se lo tome el calendario, no bajar un
       * archivo que despues no sabe donde quedo.
       */
      "Content-Disposition": 'inline; filename="distrito-4921.ics"',
      "Cache-Control": "public, max-age=600, s-maxage=600",
    },
  });
}

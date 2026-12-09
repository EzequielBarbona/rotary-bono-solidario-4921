/*
 * El calendario en formato iCalendar (RFC 5545), que es lo unico que
 * Google Calendar, Apple y Outlook saben leer de verdad.
 *
 * Son dos usos distintos y conviene no confundirlos:
 *
 *   - **Suscribirse** a /calendario.ics: el calendario de la persona
 *     vuelve a pedir el archivo cada tanto, asi que un evento que el
 *     distrito corre de fecha se corre solo en el telefono de todos. Es
 *     lo que hay que ofrecer; el precio es que Google puede tardar horas
 *     en releer, y eso no lo decidimos nosotros.
 *   - **Bajar** un solo evento: entra una vez y queda congelado. Si
 *     despues cambia la hora, nadie se entera.
 *
 * El UID es lo que decide si dos entradas son la misma: tiene que ser
 * estable entre descargas, o cada vez que el calendario relee aparece un
 * evento duplicado en vez de actualizarse el que ya estaba. Por eso sale
 * del id de la base y del dominio, y no de la fecha ni del titulo, que
 * son justamente las dos cosas que cambian.
 */

import type { Evento } from "@/lib/calendario";
import { nombreDeModalidad, nombreDeRama, nombreDeTipo } from "@/lib/calendario";

/** El instante como lo escribe iCalendar en UTC: 20270514T213000Z. */
const enUtc = (d: Date): string => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** El dia como lo escribe iCalendar sin hora, en huso argentino. */
const soloDia = (d: Date): string =>
  new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10).replace(/-/g, "");

/**
 * Escapa un texto de iCalendar.
 *
 * La coma y el punto y coma separan campos en el formato, asi que un
 * evento llamado "Taller: liderazgo, servicio" sin escapar parte la
 * entrada al medio y el calendario la descarta entera, sin decir nada.
 */
const esc = (texto: string): string =>
  texto.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

/**
 * Corta las lineas a 75 octetos, como pide el RFC.
 *
 * No es decorativo: hay clientes que truncan la linea larga y se comen la
 * mitad de la descripcion. Se cuenta en bytes y no en caracteres porque
 * una "ñ" ocupa dos.
 */
function plegar(linea: string): string {
  const bytes = Buffer.from(linea, "utf8");
  if (bytes.length <= 75) return linea;
  const partes: string[] = [];
  let desde = 0;
  while (desde < bytes.length) {
    // 74 para la primera y 73 para las siguientes, que llevan un espacio
    // adelante; se retrocede hasta no cortar un caracter por la mitad.
    let hasta = Math.min(desde + (desde === 0 ? 74 : 73), bytes.length);
    while (hasta > desde && (bytes[hasta] & 0xc0) === 0x80) hasta--;
    partes.push((desde === 0 ? "" : " ") + bytes.subarray(desde, hasta).toString("utf8"));
    desde = hasta;
  }
  return partes.join("\r\n");
}

function descripcionDe(e: Evento, url: string): string {
  const partes: string[] = [];
  if (e.tipo !== "EVENTO") partes.push(nombreDeTipo(e.tipo).toUpperCase());
  if (e.ramas.length > 0) partes.push(e.ramas.map(nombreDeRama).join(" · "));
  if (e.tipo === "EVENTO" && e.modalidad !== "PRESENCIAL") {
    partes.push(nombreDeModalidad(e.modalidad));
  }
  if (e.descripcion) partes.push(e.descripcion);
  for (const r of e.cronograma) {
    const hora = new Date(r.desdeAt.getTime() - 3 * 60 * 60 * 1000)
      .toISOString()
      .slice(11, 16);
    partes.push(`${hora} ${r.titulo}`);
  }
  if (e.enlace) partes.push(e.enlace);
  partes.push(url);
  return partes.join("\n\n");
}

/** Las lineas de un VEVENT, sin el sobre del calendario. */
function entrada(e: Evento, sitio: string, sello: string): string[] {
  const url = `${sitio}/calendario/${e.slug}`;
  const lineas = [
    "BEGIN:VEVENT",
    `UID:evento-${e.id}@${new URL(sitio).host}`,
    `DTSTAMP:${sello}`,
  ];

  if (e.todoElDia) {
    /*
     * En un evento de todo el dia, DTEND es el dia **siguiente** al
     * ultimo: el formato lo trata como exclusivo. Sin el +1, una jornada
     * de un dia entra en el calendario como si no durara nada.
     */
    const fin = e.finAt ?? e.inicioAt;
    const finExclusivo = new Date(fin.getTime() + 24 * 60 * 60 * 1000);
    lineas.push(`DTSTART;VALUE=DATE:${soloDia(e.inicioAt)}`);
    lineas.push(`DTEND;VALUE=DATE:${soloDia(finExclusivo)}`);
  } else {
    lineas.push(`DTSTART:${enUtc(e.inicioAt)}`);
    /*
     * Una fecha limite no dura: se le da media hora para que no quede
     * como un evento de dia entero ni se pise con lo de al lado. Un
     * evento sin hora de fin toma dos horas, que es lo que dura una
     * reunion tipica y evita que el calendario lo dibuje como un punto.
     */
    const minutos = e.tipo === "EVENTO" ? 120 : 30;
    const fin = e.finAt ?? new Date(e.inicioAt.getTime() + minutos * 60 * 1000);
    lineas.push(`DTEND:${enUtc(fin)}`);
  }

  lineas.push(`SUMMARY:${esc(e.titulo)}`);
  lineas.push(`DESCRIPTION:${esc(descripcionDe(e, url))}`);
  lineas.push(`URL:${url}`);

  const donde = [e.lugar, e.direccion, e.localidad, e.provincia].filter(Boolean).join(", ");
  if (donde) lineas.push(`LOCATION:${esc(donde)}`);
  // Una fecha limite es un recordatorio, no una cita: asi el calendario
  // no se lo muestra a los demas como "ocupado".
  if (e.tipo !== "EVENTO") lineas.push("TRANSP:TRANSPARENT");

  lineas.push("END:VEVENT");
  return lineas;
}

/** El archivo entero, con sus saltos de linea CRLF como pide el formato. */
export function armarIcs(eventos: Evento[], sitio: string, nombre: string): string {
  // El sello es el mismo para todas las entradas de una respuesta: es
  // cuando se armo el archivo, no cuando se cargo cada evento.
  const sello = enUtc(new Date());
  const lineas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Distrito Rotary 4921//Calendario//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(nombre)}`,
    "X-WR-TIMEZONE:America/Argentina/Buenos_Aires",
    ...eventos.flatMap((e) => entrada(e, sitio, sello)),
    "END:VCALENDAR",
  ];
  return lineas.map(plegar).join("\r\n") + "\r\n";
}

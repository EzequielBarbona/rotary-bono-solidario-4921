// Argentina no tiene horario de verano, asi que el offset es fijo (UTC-3).
const ART_OFFSET_MS = -3 * 60 * 60 * 1000;

/** Instante UTC que corresponde a la medianoche de "hace `daysAgo` dias" en horario argentino. */
export function startOfArtDay(date: Date, daysAgo = 0): Date {
  const shifted = new Date(date.getTime() + ART_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  shifted.setUTCDate(shifted.getUTCDate() - daysAgo);
  return new Date(shifted.getTime() - ART_OFFSET_MS);
}

/** Instante UTC que corresponde al lunes a medianoche (horario argentino) de la semana de `date`. */
export function startOfArtWeek(date: Date): Date {
  const shifted = new Date(date.getTime() + ART_OFFSET_MS);
  const day = shifted.getUTCDay(); // 0 = domingo ... 6 = sabado
  const daysSinceMonday = (day + 6) % 7;
  return startOfArtDay(date, daysSinceMonday);
}

/** Una semana en milisegundos. Argentina no tiene DST, asi que siempre son 7 dias exactos. */
export const ART_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Formatea una fecha como "dd/mm" en horario argentino. */
export function formatArtDayMonth(date: Date): string {
  const shifted = new Date(date.getTime() + ART_OFFSET_MS);
  const dia = String(shifted.getUTCDate()).padStart(2, "0");
  const mes = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  return `${dia}/${mes}`;
}

const DIAS = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
];

/**
 * Formatea una fecha como "sábado 24/10 a las 18:00" en horario argentino.
 *
 * El dia de la semana escrito a mano y no con Intl: el texto lo arma el
 * servidor y lo vuelve a dibujar el navegador, y si cada uno elige la
 * traduccion por su cuenta React se queja de que el HTML no coincide.
 */
export function formatArtDayTime(date: Date): string {
  const shifted = new Date(date.getTime() + ART_OFFSET_MS);
  const hora = String(shifted.getUTCHours()).padStart(2, "0");
  const minuto = String(shifted.getUTCMinutes()).padStart(2, "0");
  return `${DIAS[shifted.getUTCDay()]} ${formatArtDayMonth(date)} a las ${hora}:${minuto}`;
}

/** Formatea una fecha como "dd/mm/aaaa" en horario argentino. */
export function formatArtDate(date: Date): string {
  const shifted = new Date(date.getTime() + ART_OFFSET_MS);
  const dia = String(shifted.getUTCDate()).padStart(2, "0");
  const mes = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  return `${dia}/${mes}/${shifted.getUTCFullYear()}`;
}

/**
 * El instante UTC de una fecha y hora escritas en horario argentino.
 *
 * Lo que manda un `<input type="date">` es "2027-05-14" y lo que manda un
 * `<input type="time">` es "18:30", sin huso. Pasarlos a `new Date()` los
 * interpreta en el huso del servidor, que en Vercel es UTC: un evento a
 * las 18:30 de Neuquen quedaria guardado a las 18:30 UTC, o sea tres
 * horas antes de lo que escribio la persona. Por eso se arma el ISO con
 * el offset pegado a mano.
 */
export function desdeArt(fecha: string, hora?: string | null): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
  const reloj = hora && /^\d{2}:\d{2}$/.test(hora) ? hora : "00:00";
  const fechaHora = new Date(`${fecha}T${reloj}:00.000-03:00`);
  return Number.isNaN(fechaHora.getTime()) ? null : fechaHora;
}

/** La fecha como la espera un `<input type="date">`, en horario argentino. */
export function paraInputFecha(date: Date): string {
  const shifted = new Date(date.getTime() + ART_OFFSET_MS);
  const mes = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const dia = String(shifted.getUTCDate()).padStart(2, "0");
  return `${shifted.getUTCFullYear()}-${mes}-${dia}`;
}

/** La hora como la espera un `<input type="time">`, en horario argentino. */
export function paraInputHora(date: Date): string {
  const shifted = new Date(date.getTime() + ART_OFFSET_MS);
  return `${String(shifted.getUTCHours()).padStart(2, "0")}:${String(
    shifted.getUTCMinutes()
  ).padStart(2, "0")}`;
}

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** "sábado 14 de mayo", y con el año si no es el que corre. */
export function formatArtDiaLargo(date: Date, anioActual?: number): string {
  const shifted = new Date(date.getTime() + ART_OFFSET_MS);
  const anio = shifted.getUTCFullYear();
  const base = `${DIAS[shifted.getUTCDay()]} ${shifted.getUTCDate()} de ${
    MESES[shifted.getUTCMonth()]
  }`;
  return anioActual !== undefined && anio !== anioActual ? `${base} de ${anio}` : base;
}

/** "mayo de 2027", para los titulos que agrupan por mes. */
export function formatArtMes(date: Date): string {
  const shifted = new Date(date.getTime() + ART_OFFSET_MS);
  return `${MESES[shifted.getUTCMonth()]} de ${shifted.getUTCFullYear()}`;
}

/** La clave "2027-05" del mes de una fecha, para agrupar sin repetir el formateo. */
export function claveDeMesArt(date: Date): string {
  const shifted = new Date(date.getTime() + ART_OFFSET_MS);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

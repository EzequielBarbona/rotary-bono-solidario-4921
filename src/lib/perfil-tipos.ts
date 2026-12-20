/*
 * Los datos de la persona, en funciones puras y **sin Prisma**.
 *
 * Vive aparte por la trampa de siempre: el formulario del perfil es un
 * componente de cliente y no puede importar nada que toque la base.
 */

/** Las provincias donde esta el distrito, mas el resto del pais. */
export const PROVINCIAS = [
  "Neuquén",
  "Río Negro",
  "La Pampa",
  "Buenos Aires",
  "Chubut",
  "Santa Cruz",
  "Tierra del Fuego",
  "Otra",
] as const;

export type Perfil = {
  nombre: string;
  telefono: string;
  documento: string;
  domicilio: string;
  localidad: string;
  provincia: string;
  /** "1978-04-23", como lo escribe un <input type="date">. */
  nacimiento: string;
  cargo: string;
  rotaryId: string;
};

export const PERFIL_VACIO: Perfil = {
  nombre: "",
  telefono: "",
  documento: "",
  domicilio: "",
  localidad: "",
  provincia: "",
  nacimiento: "",
  cargo: "",
  rotaryId: "",
};

/*
 * Lo que de verdad hace falta tener cargado, y por que cada cosa:
 *
 * - **telefono**: es por donde se avisa que entro un pago o que una
 *   subasta cerro. Sin el, el club llama al correo y nadie contesta.
 * - **documento**: lo pide la compra de una rifa y lo pide ofertar.
 * - **nacimiento**: para saludar, que es la mitad de lo que hace un club.
 *
 * El domicilio no esta: solo hace falta si alguna vez compra algo que se
 * manda por correo, y pedirlo a todos es pedir un dato que casi nadie
 * necesita dar. El id de My Rotary tampoco: al que no es rotario no le
 * existe.
 */
const BASICOS = ["telefono", "documento", "nacimiento"] as const;

/** Que le falta cargar, para poder decirselo sin que sea una traba. */
export const faltaEnElPerfil = (p: Perfil): string[] => {
  const falta: string[] = [];
  if (!p.telefono.trim()) falta.push("tu teléfono");
  if (!p.documento.trim()) falta.push("tu DNI");
  if (!p.nacimiento.trim()) falta.push("tu cumpleaños");
  return falta;
};

export const perfilCompleto = (p: Perfil): boolean =>
  BASICOS.every((c) => p[c].trim().length > 0);

/**
 * Las dos iniciales, para el circulito de arriba a la derecha cuando no
 * hay foto. Es lo que evita el muñequito gris igual para todos.
 */
export function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primera = partes[0][0] ?? "";
  const ultima = partes.length > 1 ? (partes[partes.length - 1][0] ?? "") : "";
  return (primera + ultima).toUpperCase();
}

/**
 * Si hoy es el cumpleaños, mirando solo dia y mes.
 *
 * Con el año adentro, nunca seria cierto.
 */
export function cumpleHoy(nacimiento: Date | null, hoy = new Date()): boolean {
  if (!nacimiento) return false;
  return (
    nacimiento.getUTCDate() === hoy.getUTCDate() &&
    nacimiento.getUTCMonth() === hoy.getUTCMonth()
  );
}

/*
 * Las publicidades de la portada, en funciones puras y sin Prisma.
 *
 * Sin Prisma a proposito, que es la trampa de siempre: el formulario del
 * panel es un componente de cliente y corre la misma `faltaParaPublicar`
 * que la ruta. La pantalla la corre para decir que falta antes de
 * apretar; la ruta porque el formulario se puede saltear y porque entre
 * que se dibujo la lista y el click la imagen pudo sacarse.
 */

/** Una publicidad como la ven la portada y el panel. */
export type BannerEnPanel = {
  id: number;
  titulo: string;
  bajada: string;
  imagen: string | null;
  imagenAlt: string;
  destino: string;
  boton: string;
  publicado: boolean;
  orden: number;
};

/** Lo que dice el boton cuando quien la carga no escribio nada. */
export const BOTON_POR_OMISION = "Ver más";

/**
 * A donde puede llevar una publicidad.
 *
 * Una ruta del sitio o una direccion completa con https, y nada mas.
 * Esto termina adentro de un `href`: aceptar cualquier texto es aceptar
 * `javascript:` en la portada del distrito. Tampoco entra `//otro.com`,
 * que el navegador lee como una direccion de afuera aunque empiece con
 * barra, ni `http://` pelado, que en un celular avisa "sitio no seguro"
 * encima del link del distrito.
 */
export function destinoValido(destino: string): boolean {
  const texto = destino.trim();
  if (texto.length === 0) return false;
  if (texto.startsWith("//")) return false;
  if (texto.startsWith("/")) return true;
  return texto.startsWith("https://");
}

/**
 * Que le falta para poder publicarse.
 *
 * Es la misma regla que la ficha de un vendedor, un bono o una edicion:
 * **se guarda incompleta y no se publica incompleta.** Quien arma la
 * publicidad casi nunca tiene la imagen y el texto el mismo dia;
 * obligarlo arriba termina en una pantalla abandonada.
 */
export function faltaParaPublicar(b: {
  titulo: string;
  imagen: string | null;
  destino: string;
}): string[] {
  const falta: string[] = [];
  if (b.titulo.trim().length < 2) falta.push("el título");
  // Sin imagen es un parrafo mas en la portada, no una publicidad.
  if (!b.imagen) falta.push("la imagen");
  if (!destinoValido(b.destino)) {
    falta.push("a dónde lleva (una ruta del sitio o una dirección https)");
  }
  return falta;
}

/** Si lleva afuera del sitio, para abrirla en otra pestaña. */
export const esDeAfuera = (destino: string) => destino.trim().startsWith("https://");

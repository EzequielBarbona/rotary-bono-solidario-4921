/*
 * En que parte del formulario de un producto va cada error.
 *
 * **Sin Prisma a proposito**: lo usan la ruta que guarda —para decir de
 * donde es el error— y el panel, que es un componente de cliente, para
 * dibujarlo ahi. Es la trampa de siempre.
 *
 * Que la ruta diga la parte y no la adivine la pantalla es lo mismo que
 * se hace con `porQueNoEntra()` en las subastas: el que sabe por que
 * fallo es el que rechazo, y una segunda tabla de "este texto va en
 * este campo" se desincroniza en cuanto alguien corrige un mensaje.
 */
export const PARTES_DE_PRODUCTO = [
  "club",
  "nombre",
  "descripcion",
  "precio",
  "fotos",
  "variantes",
  "entrega",
  "eventos",
] as const;

export type ParteDeProducto = (typeof PARTES_DE_PRODUCTO)[number];

/*
 * Que parte le toca a cada campo del formulario.
 *
 * La clave es el nombre del campo tal como lo valida zod, asi que lo
 * que llega del primer tramo del `path` del error se busca aca directo.
 * Los que no estan —un campo nuevo que alguien agregue y se olvide de
 * anotar— caen sin parte y el aviso vuelve arriba de todo: se ve peor,
 * pero se ve.
 */
const PARTE_DEL_CAMPO: Record<string, ParteDeProducto> = {
  titular: "club",
  nombre: "nombre",
  descripcion: "descripcion",
  precioArs: "precio",
  fotos: "fotos",
  variantes: "variantes",
  eventos: "eventos",
  // Todo lo de entregar viaja junto: son los tres casilleros, las
  // medidas, el peso, de donde sale y cuanto sale el envio.
  esFisico: "entrega",
  pesoGramos: "entrega",
  largoCm: "entrega",
  anchoCm: "entrega",
  altoCm: "entrega",
  localidadOrigen: "entrega",
  provinciaOrigen: "entrega",
  codigoPostalOrigen: "entrega",
  aceptaEnvio: "entrega",
  aceptaRetiroEnEventos: "entrega",
  aceptaRetiroAcordado: "entrega",
  detalleRetiro: "entrega",
  envioFijoArs: "entrega",
  envioGratisDesdeArs: "entrega",
};

/** La parte a la que pertenece un campo, o nada si no se sabe. */
export const parteDelCampo = (campo: unknown): ParteDeProducto | undefined =>
  typeof campo === "string" ? PARTE_DEL_CAMPO[campo] : undefined;

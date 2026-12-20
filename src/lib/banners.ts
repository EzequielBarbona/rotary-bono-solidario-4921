import { prisma } from "@/lib/prisma";
import { type BannerEnPanel, faltaParaPublicar } from "@/lib/banners-tipos";

export type { BannerEnPanel };
export {
  BOTON_POR_OMISION,
  destinoValido,
  esDeAfuera,
  faltaParaPublicar,
} from "@/lib/banners-tipos";

/*
 * Las publicidades de la portada contra la base. Las reglas puras estan
 * en `lib/banners-tipos.ts`, que es lo que importa el formulario del
 * panel.
 *
 * No hay memoria corta: son unas pocas filas con indice, se leen una vez
 * por visita a la portada y lo que se gana con un `Map` del proceso se
 * paga con que una publicidad recien publicada tarde medio minuto en
 * aparecer. Eso ya costo caro con el Informativo.
 */

const CAMPOS = {
  id: true,
  titulo: true,
  bajada: true,
  imagen: true,
  imagenAlt: true,
  destino: true,
  boton: true,
  publicado: true,
  orden: true,
} as const;

type Fila = {
  id: number;
  titulo: string;
  bajada: string | null;
  imagen: string | null;
  imagenAlt: string | null;
  destino: string | null;
  boton: string | null;
  publicado: boolean;
  orden: number;
};

const aBanner = (f: Fila): BannerEnPanel => ({
  id: f.id,
  titulo: f.titulo,
  bajada: f.bajada ?? "",
  imagen: f.imagen,
  // El alt vacio cae en el titulo: una imagen sin texto alternativo en
  // la portada es la pantalla que un lector de pantalla no sabe leer.
  imagenAlt: f.imagenAlt ?? f.titulo,
  destino: f.destino ?? "",
  boton: f.boton ?? "",
  publicado: f.publicado,
  orden: f.orden,
});

/**
 * Las que ve cualquiera que entre a la portada.
 *
 * Se vuelve a chequear que esten completas al leer, y no solo al
 * publicar: una publicidad publicada a la que despues le sacaron la
 * imagen quedaria como un recuadro vacio arriba de todo en la portada
 * del distrito. Es la misma regla que el producto que deja de poder
 * entregarse.
 */
export async function bannersPublicados(): Promise<BannerEnPanel[]> {
  const filas = await prisma.banner.findMany({
    where: { publicado: true },
    orderBy: [{ orden: "asc" }, { id: "asc" }],
    select: CAMPOS,
  });
  return filas.map(aBanner).filter((b) => faltaParaPublicar(b).length === 0);
}

/** Todas, publicadas o no, para el panel. */
export async function bannersDelPanel(): Promise<BannerEnPanel[]> {
  const filas = await prisma.banner.findMany({
    orderBy: [{ orden: "asc" }, { id: "asc" }],
    select: CAMPOS,
  });
  return filas.map(aBanner);
}

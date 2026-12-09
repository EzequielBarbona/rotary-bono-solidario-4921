import { prisma } from "@/lib/prisma";

/** El ranking por club se ve en la home solo si el subcomite lo publica. */
export const RANKING_PUBLICO = "rankingPublico";

/**
 * Lo que cobra el envio de la tienda cuando el producto no trae su propia
 * tarifa. Vive en la base y no en el codigo porque el correo aumenta mas
 * seguido de lo que se despliega este repositorio.
 */
export const ENVIO_FIJO = "envioFijoArs";

export async function getFlag(key: string): Promise<boolean> {
  // Si la fila no existe el interruptor esta apagado: el default es no
  // mostrar nada de mas en la pagina publica.
  const fila = await prisma.setting.findUnique({ where: { key } });
  return fila?.value === "true";
}

export async function setFlag(key: string, value: boolean): Promise<void> {
  await prisma.setting.upsert({
    where: { key },
    update: { value: String(value) },
    create: { key, value: String(value) },
  });
}

/**
 * Un numero guardado en Settings.
 *
 * La tabla guarda texto: un valor que alguien dejo a medias, o que quedo
 * de una version anterior, se lee como el respaldo en vez de volverse NaN
 * y aparecer como "$ NaN" en la pantalla de alguien que esta comprando.
 */
export async function getNumero(key: string, respaldo: number): Promise<number> {
  const fila = await prisma.setting.findUnique({ where: { key } });
  const n = Number(fila?.value);
  return Number.isFinite(n) && n >= 0 ? n : respaldo;
}

export async function setNumero(key: string, value: number): Promise<void> {
  await prisma.setting.upsert({
    where: { key },
    update: { value: String(value) },
    create: { key, value: String(value) },
  });
}

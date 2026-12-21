import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { conMemoriaCorta } from "@/lib/memoria-corta";
import { ACCION, registrar, type Actor } from "@/lib/auditoria";
import { COOKIE_APARIENCIA } from "@/lib/tema";
import {
  CARAS,
  caraDeTema,
  leerMarca,
  MARCA_DISTRITO,
  type CaraId,
  type Marca,
} from "@/lib/marca-tipos";

export * from "@/lib/marca-tipos";

/*
 * La cara de cada rama, del lado de la base.
 *
 * Se guarda en `Setting`, una fila por cara, igual que las secciones y
 * por lo mismo: son tres filas de configuracion del sitio, que es
 * exactamente para lo que existe `Setting`, y una tabla nueva seria una
 * migracion mas sobre una base con una venta en curso.
 *
 * **Que cara se dibuja sale de la cookie, no de la sesion.** Es la misma
 * decision que el color (ver `lib/tema.ts`): leer la sesion en el layout
 * raiz y en la portada seria una consulta mas por visita, de cada
 * persona, para elegir un logo y un titulo. La cookie `apariencia` ya
 * viaja en cada pedido y ya dice la rama, asi que esto no agrega ni una
 * consulta a la sesion.
 *
 * Que cualquiera pueda editar esa cookie **no abre nada**: lo unico que
 * consigue es ver su propia pantalla con el logo de Interact. El dia que
 * una cara mostrara algo reservado, esto pasaria a estar mal; por eso lo
 * que se esconde o se abre lo sigue decidiendo el porton de la seccion, que
 * mira la sesion.
 */

const clave = (id: CaraId) => `apariencia.${id}`;
const MEMORIA = "marcas";

/**
 * Las tres caras, **sin memoria corta**: es lo que dibuja el panel.
 *
 * El que acaba de subir el logo de Rotaract recarga para ver como quedo,
 * y mostrarle lo de hace veinte segundos se lee como que no se guardo.
 * Vaciar la memoria al guardar no sirve —la ruta que guarda y la
 * pantalla que dibuja no comparten el `Map`, que es la trampa de
 * `revalidatePath`—, asi que la pantalla de configuracion no la usa.
 */
export async function marcasFrescas(): Promise<Record<CaraId, Marca>> {
  const filas = await prisma.setting.findMany({
    where: { key: { in: CARAS.map((c) => clave(c.id)) } },
  });
  const porClave = new Map(filas.map((f) => [f.key, f.value]));

  const salida = {} as Record<CaraId, Marca>;
  for (const c of CARAS) {
    const crudo = porClave.get(clave(c.id));
    let leido: unknown = null;
    try {
      leido = crudo ? JSON.parse(crudo) : null;
    } catch {
      // Una fila escrita a mano y mal no puede dejar el sitio sin
      // encabezado: vale la del distrito, que es la que valia antes.
      leido = null;
    }
    salida[c.id] = leerMarca(leido);
  }
  return salida;
}

const todasLasMarcas = () =>
  conMemoriaCorta(MEMORIA, marcasFrescas, 20);

/**
 * La cara que le toca a quien esta mirando.
 *
 * Lee la cookie y nada mas. La consulta que hay detras sale casi siempre
 * de la memoria del proceso, asi que la portada y el layout no pagan una
 * vuelta a la base por visita.
 */
export async function marcaQueVeo(): Promise<Marca> {
  const galleta = (await cookies()).get(COOKIE_APARIENCIA)?.value;
  let tema: string | null = null;
  try {
    if (galleta) {
      const leido = JSON.parse(galleta) as { tema?: unknown };
      if (typeof leido.tema === "string") tema = leido.tema;
    }
  } catch {
    // Una cookie rota deja la cara del distrito, que es la de siempre.
  }

  const cual = caraDeTema(tema);
  try {
    return (await todasLasMarcas())[cual];
  } catch (error) {
    // Una base lenta o caida no puede dejar el sitio sin encabezado.
    console.error("[marca] no se pudo leer la cara de la rama", error);
    return { ...MARCA_DISTRITO };
  }
}

/** Guarda la cara de una rama. */
export async function guardarMarca(
  id: CaraId,
  marca: Marca,
  actor: Actor,
  ip?: string | null
): Promise<void> {
  const valor = JSON.stringify(marca);
  await prisma.setting.upsert({
    where: { key: clave(id) },
    create: { key: clave(id), value: valor },
    update: { value: valor },
  });

  await registrar({
    actor,
    accion: ACCION.aparienciaEditada,
    objeto: "rama",
    objetoId: id,
    // Que se cambio, no el texto entero: el registro se lee de corrido y
    // un parrafo de portada adentro lo vuelve ilegible.
    detalle: { logo: marca.logo !== null },
    ip,
  });
}

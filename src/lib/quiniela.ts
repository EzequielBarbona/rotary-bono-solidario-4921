/*
 * Preguntarle a la Loteria de la Ciudad que numero salio.
 *
 * La Loteria no tiene una API documentada, pero su pagina de resultados
 * se dibuja con un archivo que devuelve JSON
 * (`includes/resultados-data.php?sorteo=N`), y la portada trae el
 * desplegable con los ultimos sorteos. Con esas dos cosas alcanza: una
 * para saber que numero de sorteo es "la nocturna del 19/12", y la otra
 * para saber que salio en ese sorteo.
 *
 * Tres reglas, todas por el mismo motivo —esto se consulta mientras
 * alguien esta mirando una pantalla—:
 *
 * - **Nunca tira.** Devuelve null y la pantalla dice "todavia no esta".
 *   Que la Loteria este caida no puede dejar al panel sin abrirse.
 * - **Techo de tiempo.** `conLimite`, igual que los avisos push.
 * - **Memoria corta larga.** Un extracto no cambia nunca una vez
 *   publicado, y la lista de sorteos cambia cinco veces por dia: diez
 *   minutos de memoria bajan a una las consultas de toda una tanda de
 *   visitas. Es educado con un sitio que no nos dio permiso ni nos lo
 *   nego (no tiene robots.txt), y es lo que evita que una pantalla del
 *   panel que se refresca le pegue a la Loteria en cada dibujado.
 */

import { conLimite } from "@/lib/con-limite";
import { conMemoriaCorta } from "@/lib/memoria-corta";
import {
  buscarSorteo,
  leerExtracto,
  leerListaDeSorteos,
  type ExtractoQuiniela,
  type ModalidadQuiniela,
  type SorteoDeLaLista,
} from "@/lib/quiniela-tipos";

const BASE = "https://quiniela.loteriadelaciudad.gob.ar";

/** Lo que tarda en contestar la Loteria antes de darla por caida. */
const TECHO_MS = 6000;

async function traer(url: string): Promise<string | null> {
  try {
    const respuesta = await fetch(url, {
      // La Loteria tampoco cachea del lado nuestro: la memoria corta de
      // mas abajo es la que decide cada cuanto se le pregunta.
      cache: "no-store",
      headers: { Accept: "text/html,application/json,*/*" },
    });
    if (!respuesta.ok) {
      console.error(`[quiniela] ${url} contesto ${respuesta.status}`);
      return null;
    }
    return await respuesta.text();
  } catch (error) {
    console.error("[quiniela] no se pudo consultar la Loteria", error);
    return null;
  }
}

async function frescaLaLista(): Promise<SorteoDeLaLista[]> {
  const html = await traer(`${BASE}/`);
  if (!html) return [];
  return leerListaDeSorteos(html);
}

/** Los ultimos sorteos que publico la Loteria (unos 125, cinco por dia). */
export async function listaDeSorteos(): Promise<SorteoDeLaLista[]> {
  return conMemoriaCorta("quiniela-lista", () => conLimite(frescaLaLista(), [], TECHO_MS), 600);
}

async function frescoElExtracto(numero: number): Promise<ExtractoQuiniela | null> {
  const cuerpo = await traer(`${BASE}/includes/resultados-data.php?sorteo=${numero}`);
  if (!cuerpo) return null;
  return leerExtracto(cuerpo);
}

/** El extracto de un sorteo, por su numero. */
export async function extractoDeSorteo(
  numero: number
): Promise<ExtractoQuiniela | null> {
  return conMemoriaCorta(
    `quiniela-extracto-${numero}`,
    () => conLimite(frescoElExtracto(numero), null, TECHO_MS),
    600
  );
}

/**
 * El extracto de esa fecha y esa quiniela, si ya salio.
 *
 * Devuelve null cuando todavia no esta publicado, que es el caso normal
 * hasta la hora del sorteo. No distingue "todavia no" de "la Loteria no
 * contesta" a proposito: en los dos casos lo que hace la pantalla es lo
 * mismo, decir que todavia no hay numero y ofrecer volver a mirar.
 */
export async function extractoDelDia(
  fecha: string,
  modalidad: ModalidadQuiniela
): Promise<ExtractoQuiniela | null> {
  const lista = await listaDeSorteos();
  const numero = buscarSorteo(lista, fecha, modalidad);
  if (!numero) return null;
  return extractoDeSorteo(numero);
}

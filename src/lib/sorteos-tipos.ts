/*
 * El sorteo de una campaña, sin tocar la base.
 *
 * Que falta para poder publicar y como se nombra al ganador en la
 * pantalla publica. Aparte por lo de siempre: la pantalla del panel es un
 * componente de cliente, muestra la misma cuenta antes de guardar que la
 * ruta vuelve a hacer al recibir, y las dos tienen que correr la misma
 * funcion y no dos parecidas.
 */

import {
  CIFRAS_QUINIELA,
  esModalidadQuiniela,
  modalidadQuiniela,
} from "@/lib/quiniela-tipos";

/** Las loterias por las que se puede sortear. */
export const LOTERIAS = [
  {
    id: "ciudad",
    nombre: "Lotería de la Ciudad de Buenos Aires",
    /** Como se lee en la pagina publica de la campaña. */
    corto: "Lotería de la Ciudad",
  },
] as const;

export type Loteria = (typeof LOTERIAS)[number]["id"];

export function loteriaDe(id: string) {
  return LOTERIAS.find((l) => l.id === id) ?? null;
}

export type ConfigDeSorteo = {
  loteria: string;
  modalidad: string;
  /** El dia, como lo escribe el formulario: "2026-12-19". */
  fecha: string;
  cifras: number;
};

/**
 * Lo que impide configurar el sorteo, en castellano.
 *
 * Devuelve la lista vacia cuando esta todo. Lo corre la pantalla para
 * avisar antes de mandar y la ruta al recibir, porque el formulario se
 * puede saltear.
 */
export function faltaParaSortear(config: ConfigDeSorteo, digitos: number): string[] {
  const falta: string[] = [];

  if (!loteriaDe(config.loteria)) falta.push("elegir la lotería");
  if (!esModalidadQuiniela(config.modalidad)) falta.push("elegir la quiniela");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(config.fecha)) falta.push("el día del sorteo");

  if (!(CIFRAS_QUINIELA as readonly number[]).includes(config.cifras)) {
    falta.push("por cuántas cifras se sortea");
  } else if (config.cifras < digitos) {
    // Con menos cifras que la rifa, el extracto deja afuera los numeros
    // mas altos: una rifa de 000 a 999 sorteada por dos cifras nunca
    // podria ganar el 347. Es el error que no se ve hasta el dia del
    // sorteo, cuando ya se vendio todo.
    falta.push(
      `sortear por ${digitos} cifras y no por ${config.cifras}: la rifa tiene números de ${digitos} cifras`
    );
  }

  return falta;
}

/**
 * Como se nombra al ganador en la pantalla publica.
 *
 * El nombre de pila y la inicial del apellido: "María G.". Alcanza para
 * que el ganador se reconozca y para que el que compro en el mismo club
 * sepa de quien se habla, y no publica el nombre completo de alguien en
 * una pagina que indexa Google. El telefono y el documento quedan en el
 * panel, que tiene sesion.
 */
export function comoSeNombra(nombreCompleto: string): string {
  const partes = nombreCompleto
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);

  if (partes.length === 0) return "";
  if (partes.length === 1) return partes[0];
  return `${partes[0]} ${partes[1].charAt(0).toUpperCase()}.`;
}

/** El numero como se lee en el bono: con los ceros de adelante. */
export function conCeros(numero: number, digitos: number): string {
  return String(numero).padStart(digitos, "0");
}

/**
 * Por donde se sorteo, en una linea, para la pagina publica.
 *
 * "las 3 últimas cifras de La Nocturna de la Lotería de la Ciudad". Se
 * arma y no se guarda escrito a mano porque es lo mismo que ya dicen la
 * configuracion y el panel: dos textos para el mismo dato terminan
 * diciendo cosas distintas el dia que alguien corrige uno.
 */
export function comoSeSorteo(
  loteria: string,
  modalidad: string,
  cifras: number
): string {
  const quiniela = modalidadQuiniela(modalidad);
  const casa = loteriaDe(loteria);
  const cifrasTexto =
    cifras === 1 ? "la última cifra" : `las ${cifras} últimas cifras`;

  const partes = [cifrasTexto];
  if (quiniela) partes.push(`de la ${quiniela.corta}`);
  if (casa) partes.push(`de la ${casa.corto}`);
  return partes.join(" ");
}

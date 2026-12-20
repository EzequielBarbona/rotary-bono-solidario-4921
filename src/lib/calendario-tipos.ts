/*
 * Las listas y los tipos del calendario, sin nada que toque la base.
 *
 * Viven aparte de lib/calendario.ts porque los usa el filtro de la
 * pantalla publica, que es un componente de cliente: importarlos del
 * archivo que trae Prisma metia Prisma —y "fs", y "dns"— en el paquete
 * del navegador, y el build se caia. Es la misma razon por la que existe
 * lib/recargo.ts.
 */

/** Las ramas, en el orden en que se nombran y con como se leen. */
/*
 * La lista de ramas vive en lib/pertenencia-tipos.ts y se re-exporta
 * desde aca. Es una sola cosa: la rama para la que es un evento y la
 * rama a la que pertenece una persona son lo mismo, y con dos listas la
 * que se olvidaba de actualizar siempre iba a ser una.
 */
export { RAMAS, esRama, nombreDeRama, type Rama } from "@/lib/pertenencia-tipos";

/*
 * Las fechas limite comparten tabla con los eventos porque van al mismo
 * calendario y la gente las busca en el mismo lugar. Lo que cambia es
 * como se miran: a un cierre no se le pregunta el lugar ni dura dos dias,
 * es un dia y una hora a la que algo se termina.
 */
export const TIPOS = [
  { id: "EVENTO", nombre: "Evento", plural: "Eventos" },
  { id: "APERTURA", nombre: "Apertura", plural: "Aperturas" },
  { id: "CIERRE", nombre: "Fecha límite", plural: "Fechas límite" },
] as const;

export type TipoEvento = (typeof TIPOS)[number]["id"];

export const nombreDeTipo = (tipo: TipoEvento): string =>
  TIPOS.find((t) => t.id === tipo)?.nombre ?? tipo;

export const MODALIDADES = [
  { id: "PRESENCIAL", nombre: "Presencial" },
  { id: "VIRTUAL", nombre: "Virtual" },
  { id: "MIXTA", nombre: "Presencial y virtual" },
] as const;

export type Modalidad = (typeof MODALIDADES)[number]["id"];

export const nombreDeModalidad = (modalidad: Modalidad): string =>
  MODALIDADES.find((m) => m.id === modalidad)?.nombre ?? modalidad;

import { BarraDelSitio } from "@/components/BarraDelSitio";
import { BarraDeRotashop } from "@/components/BarraDeRotashop";
import { seccionesQueVeo, type SeccionId } from "@/lib/secciones";

/*
 * Que secciones se ofrecen en la barra de arriba, y en que orden.
 *
 * La barra es **plana**: siete items y ningun desplegable. Lo que
 * cuelga de una seccion se lista adentro de su pantalla
 * (`IndiceDeSeccion`), no en un menu que se abre. Un desplegable de dos
 * niveles en un celular se abre con el dedo encima de lo que uno queria
 * tocar, y la mitad de las visitas son desde el telefono.
 *
 * El orden es el del distrito y no el de SECCIONES: primero quienes
 * somos (las tres ramas), despues los programas, despues lo que se
 * vende y al final la agenda.
 *
 * `secciones` es que secciones tiene que poder ver alguien para que el
 * item este abierto: con una sola alcanza, porque la pantalla de adentro
 * filtra sus tarjetas.
 *
 * **Las cerradas se listan igual, con un candado.** Antes se
 * escondian, y esconderlas era coherente con el 404: el que no entraba
 * no se enteraba de que la seccion existia. Desde que la pantalla
 * explica para quien es, esconder el link es peor que mostrarlo: el
 * socio al que le falta que le confirmen el club no tiene como
 * enterarse de que hay un Informativo que se le va a abrir solo.
 */
const MENU: {
  secciones: SeccionId[];
  href: string;
  texto: string;
  /** Otras rutas que son "estar adentro" de este item, para marcarlo. */
  tambien?: string[];
}[] = [
  {
    secciones: ["rotary", "informativo"],
    href: "/rotary",
    texto: "Rotary",
    tambien: ["/informativo"],
  },
  { secciones: ["rotaract"], href: "/rotaract", texto: "Rotaract" },
  { secciones: ["interact"], href: "/interact", texto: "Interact" },
  {
    secciones: ["intercambios", "becas"],
    href: "/intercambios-y-becas",
    texto: "Intercambios y becas",
    tambien: ["/intercambios", "/becas"],
  },
  {
    secciones: ["rifas", "tienda", "subastas"],
    href: "/rotashop",
    texto: "Rotashop",
    tambien: ["/bonos", "/bono", "/tienda", "/subastas", "/carrito", "/comprar"],
  },
  { secciones: ["calendario"], href: "/calendario", texto: "Calendario" },
];

/*
 * Las dos solapas de adentro de Rotashop. Se arman aca y no en su
 * componente porque el que sabe que ve esta persona es el servidor, y
 * `veo` ya esta leido: pedirlo de nuevo seria otra consulta por visita.
 */
const ROTASHOP: { secciones: SeccionId[]; href: string; texto: string; tambien?: string[] }[] = [
  {
    secciones: ["tienda", "subastas"],
    href: "/rotashop",
    texto: "Tienda y subastas",
    tambien: ["/tienda", "/subastas", "/carrito"],
  },
  {
    secciones: ["rifas"],
    href: "/bonos",
    texto: "Bonos",
    tambien: ["/bono", "/comprar"],
  },
];

export async function MenuDelSitio() {
  const veo = await seccionesQueVeo();
  const conCandado = ({ secciones, href, texto, tambien }: (typeof MENU)[number]) => ({
    href,
    texto,
    tambien,
    cerrado: !secciones.some((s) => veo.has(s)),
  });
  const enlaces = MENU.map(conCandado);
  const rotashop = ROTASHOP.map(conCandado);
  return (
    <>
      <BarraDelSitio enlaces={enlaces} />
      <BarraDeRotashop entradas={rotashop} />
    </>
  );
}

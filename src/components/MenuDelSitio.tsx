import { BarraDelSitio } from "@/components/BarraDelSitio";
import { seccionesQueVeo, type SeccionId } from "@/lib/secciones";

/*
 * Que secciones se ofrecen en la barra de arriba, y en que orden.
 *
 * El orden es el del distrito y no el de SECCIONES: primero quienes
 * somos (las tres ramas), despues los programas, y al final lo que se
 * hace hoy.
 *
 * El texto es corto a proposito: en la barra entra "Bonos", no
 * "Rifas y bonos".
 */
const MENU: { id: SeccionId; href: string; texto: string }[] = [
  { id: "rotary", href: "/rotary", texto: "Rotary" },
  { id: "rotaract", href: "/rotaract", texto: "Rotaract" },
  { id: "interact", href: "/interact", texto: "Interact" },
  { id: "intercambios", href: "/intercambios", texto: "Intercambios" },
  { id: "becas", href: "/becas", texto: "Becas" },
  { id: "rifas", href: "/bonos", texto: "Bonos" },
  { id: "tienda", href: "/tienda", texto: "Tienda" },
  { id: "subastas", href: "/subastas", texto: "Subastas" },
  { id: "informativo", href: "/informativo", texto: "Informativo" },
  { id: "calendario", href: "/calendario", texto: "Calendario" },
];

export async function MenuDelSitio() {
  const veo = await seccionesQueVeo();
  const enlaces = MENU.filter((m) => veo.has(m.id)).map(({ href, texto }) => ({
    href,
    texto,
  }));
  return <BarraDelSitio enlaces={enlaces} />;
}

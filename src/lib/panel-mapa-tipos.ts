/**
 * La forma de la barra del panel, sin Prisma.
 *
 * Esta aparte de `panel-mapa.ts` por la trampa de siempre: la barra es un
 * componente de cliente —mira la ruta— y el mapa pide la sesion, que
 * arrastra `admin-auth` y con el Prisma entero. El build se cae con
 * "Can't resolve 'dns'". Aca viven el tipo y la cuenta de que ruta
 * ilumina que solapa, que es lo unico que necesita el navegador.
 */

export type SolapaDelPanel = { href: string; texto: string };

export type GrupoDelPanel = {
  id: string;
  texto: string;
  /** A donde lleva el nombre del grupo: su primera solapa visible. */
  href: string;
  solapas: SolapaDelPanel[];
};

/**
 * Si esa ruta cae adentro de esa solapa.
 *
 * "/admin" a secas es prefijo de todo el panel, asi que esa se compara
 * entera; las demas iluminan tambien lo que cuelga de ellas, porque la
 * pantalla de los anotados a un evento es el calendario y la barra tiene
 * que seguir diciendolo.
 */
export function rutaCaeEn(href: string, ruta: string): boolean {
  if (href === "/admin") return ruta === "/admin";
  return ruta === href || ruta.startsWith(`${href}/`);
}

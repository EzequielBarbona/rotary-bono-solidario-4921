import { puede, puedeSinAcotar, type SesionAdmin } from "@/lib/admin-auth";
import type { GrupoDelPanel, SolapaDelPanel } from "@/lib/panel-mapa-tipos";

export type { GrupoDelPanel, SolapaDelPanel } from "@/lib/panel-mapa-tipos";
export { rutaCaeEn } from "@/lib/panel-mapa-tipos";

/**
 * Que pantallas tiene el panel y como se agrupan.
 *
 * Antes la lista vivia en el layout: dieciocho links en una sola fila,
 * tres renglones en una pantalla grande, y nada decia que "Sorteos" iba
 * con "Campanias" ni que "Quienes venden" era de la tienda. Se agrupan en
 * cinco entradas con una segunda linea de solapas adentro, que es lo
 * mismo que ya hacia el Rotashop del lado publico y lo que hacia la
 * tienda por su cuenta con un layout propio.
 *
 * El mapa esta aca y no en el layout para que el que agrega una pantalla
 * tenga un solo lugar donde declararla, y para que no haya dos listas
 * —una para la barra y otra para saber en que grupo esta una ruta— que
 * se desincronizan a la primera pantalla nueva.
 */

type SolapaDeclarada = SolapaDelPanel & { visible: (s: SesionAdmin) => boolean };
type GrupoDeclarado = { id: string; texto: string; solapas: SolapaDeclarada[] };

const SIEMPRE = () => true;

const MAPA: GrupoDeclarado[] = [
  {
    id: "bonos",
    texto: "Bonos",
    solapas: [
      { href: "/admin", texto: "Órdenes", visible: (s) => puede(s, "ventas.ver") },
      {
        href: "/admin/ventas",
        texto: "Ventas por semana",
        visible: (s) => puede(s, "ventas.ver"),
      },
      /*
       * El ranking es de los 119 clubes y no se puede recortar a uno, asi
       * que pide el permiso sin acotar: con el permiso sobre un solo club
       * el link llevaria a un cartel de "no tenes acceso".
       */
      {
        href: "/admin/clubes",
        texto: "Ventas por club",
        visible: (s) => puedeSinAcotar(s, "socios.ver"),
      },
      {
        href: "/admin/campanias",
        texto: "Campañas",
        visible: (s) => puede(s, "campanias.editar"),
      },
      {
        href: "/admin/sorteos",
        texto: "Sorteos",
        visible: (s) => puede(s, "sorteo.configurar") || puede(s, "sorteo.publicar"),
      },
    ],
  },
  {
    id: "rotashop",
    texto: "Rotashop",
    solapas: [
      {
        href: "/admin/tienda",
        texto: "Productos",
        visible: (s) => puedeSinAcotar(s, "tienda.ver"),
      },
      {
        href: "/admin/tienda/pedidos",
        texto: "Pedidos",
        visible: (s) => puede(s, "tienda.pedidos"),
      },
      {
        href: "/admin/tienda/subastas",
        texto: "Subastas",
        visible: (s) => puede(s, "tienda.subastas"),
      },
      {
        href: "/admin/tienda/vendedores",
        texto: "Quiénes venden",
        visible: (s) => puedeSinAcotar(s, "tienda.vendedores"),
      },
    ],
  },
  {
    id: "socios",
    texto: "Socios",
    solapas: [
      /*
       * La ficha de cada socio se abre con el permiso sobre un solo club:
       * el que mas la usa es el presidente de un club, y pedirla sin
       * acotar dejaria la pantalla para el distrito solo. La lista
       * despues trae unicamente los clubes que le tocan.
       */
      { href: "/admin/socios", texto: "General", visible: (s) => puede(s, "socios.ver") },
      {
        href: "/admin/socios/estadisticas",
        texto: "Estadísticas",
        visible: (s) => puede(s, "socios.ver"),
      },
      {
        href: "/admin/pertenencias",
        texto: "Por confirmar",
        visible: (s) => puede(s, "socios.verificar"),
      },
      /*
       * Sin acotar: el que carga el padron carga los 119 clubes, y
       * `socios.importar` no admite alcance.
       */
      {
        href: "/admin/socios/importar",
        texto: "Cargar padrón",
        visible: (s) => puedeSinAcotar(s, "socios.importar"),
      },
      {
        href: "/admin/polioplus",
        texto: "PolioPlus",
        visible: (s) => puede(s, "polioplus.socios"),
      },
      {
        href: "/admin/distintivos",
        texto: "Distintivos",
        visible: (s) => puedeSinAcotar(s, "distintivos.editar"),
      },
      {
        href: "/admin/socios/difusion",
        texto: "Difusión",
        visible: (s) => puedeSinAcotar(s, "difusion.ver"),
      },
    ],
  },
  {
    id: "contenido",
    texto: "Contenido",
    solapas: [
      {
        href: "/admin/informativo",
        texto: "Informativo",
        visible: (s) => puedeSinAcotar(s, "informativo.ver"),
      },
      {
        href: "/admin/calendario",
        texto: "Calendario",
        visible: (s) => puedeSinAcotar(s, "calendario.ver"),
      },
      /*
       * Las publicidades de la portada van en Contenido y no en Ajustes:
       * se cargan y se cambian como se carga una edicion o un evento, no
       * se configuran una vez.
       */
      {
        href: "/admin/banners",
        texto: "Publicidades",
        visible: (s) => puedeSinAcotar(s, "banners.editar"),
      },
    ],
  },
  {
    id: "ajustes",
    texto: "Ajustes",
    solapas: [
      {
        href: "/admin/secciones",
        texto: "Quién ve cada sección",
        visible: (s) => puedeSinAcotar(s, "secciones.configurar"),
      },
      {
        href: "/admin/apariencia",
        texto: "La cara del sitio",
        visible: (s) => puedeSinAcotar(s, "apariencia.editar"),
      },
      { href: "/admin/pagos", texto: "Cómo se cobra", visible: (s) => puede(s, "pagos.ver") },
      {
        href: "/admin/usuarios",
        texto: "Usuarios",
        visible: (s) => puede(s, "usuarios.ver"),
      },
      /*
       * Los avisos no tienen permiso: los ve cualquiera que tenga cuenta,
       * lo que cambia es que le llega. Van ultimos porque se entra una
       * vez, a prenderlos, y no todos los dias.
       */
      { href: "/admin/avisos", texto: "Mis avisos", visible: SIEMPRE },
    ],
  },
];

/** El panel como lo ve esta persona: sin los grupos que le quedan vacios. */
export function panelQueVeo(sesion: SesionAdmin): GrupoDelPanel[] {
  const grupos: GrupoDelPanel[] = [];

  for (const grupo of MAPA) {
    const solapas = grupo.solapas
      .filter((s) => s.visible(sesion))
      .map(({ href, texto }) => ({ href, texto }));
    if (solapas.length === 0) continue;
    grupos.push({ id: grupo.id, texto: grupo.texto, href: solapas[0].href, solapas });
  }

  return grupos;
}

import { puede, puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { campaniaDe } from "@/lib/campanias-base";
import { CambiarClave } from "@/components/admin/CambiarClave";
import { NavAdmin } from "@/components/admin/NavAdmin";

/**
 * La barra de secciones, comun a todo el panel.
 *
 * Va en el layout y no en cada pagina para que sea una sola: cuando
 * vivia repetida en los cuatro archivos, cada pantalla ofrecia links
 * distintos segun quien la habia tocado ultimo.
 *
 * Solo se dibuja con sesion abierta. Sin ella cada pagina muestra el
 * formulario de ingreso, y una barra de navegacion arriba de un login
 * es una invitacion a hacer clic para nada.
 *
 * Que secciones ofrece sale de los permisos de la persona. Esconder un
 * link no es seguridad —la URL se escribe a mano y cada pagina chequea lo
 * suyo— pero si es lo que evita el clic que lleva a un cartel de "no
 * tenes acceso", que a la cuarta vez parece que el panel esta roto.
 */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const sesion = await sesionActiva();
  if (!sesion) return <>{children}</>;

  /*
   * Con la clave provisoria sin cambiar, el panel entero es esta pantalla.
   * No se dibujan ni la barra ni la pagina: el unico camino que queda es
   * elegir una contraseña. Las rutas de la API niegan todo igual mientras
   * `debeCambiarClave` este prendido, asi que no es solo la pantalla la
   * que lo sostiene.
   */
  if (sesion.debeCambiarClave) {
    return <CambiarClave obligatorio nombre={sesion.actor.nombre} />;
  }

  const campania = sesion.campania ? await campaniaDe(sesion.campania) : null;

  const secciones = [
    { href: "/admin", texto: "Órdenes", visible: puede(sesion, "ventas.ver") },
    {
      href: "/admin/ventas",
      texto: "Ventas por semana",
      visible: puede(sesion, "ventas.ver"),
    },
    {
      href: "/admin/clubes",
      texto: "Ventas por club",
      visible: puedeSinAcotar(sesion, "socios.ver"),
    },
    {
      href: "/admin/difusion",
      texto: "Difusión",
      visible: puedeSinAcotar(sesion, "difusion.ver"),
    },
    {
      href: "/admin/informativo",
      texto: "Informativo",
      visible: puedeSinAcotar(sesion, "informativo.ver"),
    },
    {
      href: "/admin/calendario",
      texto: "Calendario",
      visible: puedeSinAcotar(sesion, "calendario.ver"),
    },
    {
      href: "/admin/tienda",
      texto: "Tienda",
      visible: puedeSinAcotar(sesion, "tienda.ver"),
    },
    /*
     * Alcanza con tener el permiso sobre un club: el presidente de un
     * club tiene que ver la cola de su club. `puedeSinAcotar` esconderia
     * el link justo a quien mas lo usa.
     */
    {
      href: "/admin/pertenencias",
      texto: "Por confirmar",
      visible: puede(sesion, "socios.verificar"),
    },
    /*
     * Como la cola de pertenencias: el que junta los comprobantes de
     * PolioPlus casi siempre es alguien de un club.
     */
    {
      href: "/admin/polioplus",
      texto: "PolioPlus",
      visible: puede(sesion, "polioplus.socios"),
    },
    {
      href: "/admin/distintivos",
      texto: "Distintivos",
      visible: puedeSinAcotar(sesion, "distintivos.editar"),
    },
    {
      href: "/admin/pagos",
      texto: "Cómo se cobra",
      visible: puede(sesion, "pagos.ver"),
    },
    /*
     * Igual que la cola de pertenencias: alcanza con el permiso sobre un
     * club, porque el que da de alta su propia rifa es el club.
     */
    {
      href: "/admin/campanias",
      texto: "Rifas",
      visible: puede(sesion, "campanias.editar"),
    },
    {
      href: "/admin/apariencia",
      texto: "La cara del sitio",
      visible: puedeSinAcotar(sesion, "apariencia.editar"),
    },
    {
      href: "/admin/sorteos",
      texto: "Sorteos",
      visible:
        puede(sesion, "sorteo.configurar") || puede(sesion, "sorteo.publicar"),
    },
    {
      href: "/admin/secciones",
      texto: "Secciones",
      visible: puedeSinAcotar(sesion, "secciones.configurar"),
    },
    {
      href: "/admin/usuarios",
      texto: "Usuarios",
      visible: puede(sesion, "usuarios.ver"),
    },
    /*
     * Los avisos los ve cualquiera que tenga cuenta: no hay permiso que
     * los habilite, lo que cambia es que le llega. Va al final porque se
     * entra una vez, a prenderlos, y no todos los dias.
     */
    { href: "/admin/avisos", texto: "Avisos", visible: true },
  ]
    .filter((s) => s.visible)
    .map(({ href, texto }) => ({ href, texto }));

  return (
    <>
      <NavAdmin
        secciones={secciones}
        campania={campania?.nombreCorto ?? null}
        nombre={sesion.origen === "cuenta" ? sesion.actor.nombre : null}
      />
      {children}
    </>
  );
}

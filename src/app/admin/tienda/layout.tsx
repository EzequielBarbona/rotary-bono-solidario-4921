import Link from "next/link";
import { alcancesDe, puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";

/**
 * Las pantallas de la tienda, una al lado de la otra.
 *
 * Los productos son el trabajo de todos los días y las fichas de los
 * clubes se tocan una vez por club, así que los productos son la pantalla
 * de entrada y las fichas quedan a un clic. Van en un layout y no
 * repetidas en cada página por lo mismo que la barra del panel: cuando
 * los links viven en cada pantalla, a los dos meses cada una ofrece un
 * juego distinto.
 */
export default async function TiendaLayout({ children }: LayoutProps<"/admin/tienda">) {
  const sesion = await sesionActiva();
  if (!sesion || !puedeSinAcotar(sesion, "tienda.ver")) return <>{children}</>;

  const links = [
    { href: "/admin/tienda", texto: "Productos" },
    {
      href: "/admin/tienda/pedidos",
      texto: "Pedidos",
      // Acotado al club, como las subastas: alcanza con tenerlo sobre uno.
      visible: (() => {
        const alcance = alcancesDe(sesion, "tienda.pedidos");
        return alcance.todo || alcance.valores.length > 0;
      })(),
    },
    {
      href: "/admin/tienda/subastas",
      texto: "Subastas",
      // El permiso esta acotado al club, asi que alcanza con tenerlo
      // sobre uno: la pantalla despues muestra solo los suyos.
      visible: (() => {
        const alcance = alcancesDe(sesion, "tienda.subastas");
        return alcance.todo || alcance.valores.length > 0;
      })(),
    },
    {
      href: "/admin/tienda/vendedores",
      texto: "Quiénes venden",
      visible: puedeSinAcotar(sesion, "tienda.vendedores"),
    },
  ].filter((l) => l.visible !== false);

  // Con una sola pantalla a la vista, una barra de una sola pestaña es
  // ruido: no se dibuja.
  if (links.length < 2) return <>{children}</>;

  return (
    <>
      <div className="max-w-3xl w-full mx-auto px-4 pt-6 flex flex-wrap gap-2">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="rounded-full border border-rotary-ink/20 px-4 py-1.5 text-sm font-bold text-rotary-ink/70 hover:bg-rotary-ink/5"
          >
            {l.texto}
          </Link>
        ))}
      </div>
      {children}
    </>
  );
}

import { alcancesDe, puedeSinAcotar, puedeSobreTitular, sesionActiva } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { TITULAR_DISTRITO, titularDeClub } from "@/lib/titular";
import {
  esSimple,
  faltaParaPublicar,
  productosDelPanel,
  stockDe,
  vendedoresDelPanel,
} from "@/lib/tienda";
import { eventosConRetiro } from "@/lib/calendario";
import { formatArtDiaLargo } from "@/lib/dates";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import {
  PanelDeProductos,
  type ProductoEnPanel,
} from "@/components/admin/PanelDeProductos";

// Se lee en cada visita: el stock y lo reservado cambian solos con cada
// compra, y un panel que muestre los de hace diez minutos hace que
// alguien cargue stock encima de una venta.
export const dynamic = "force-dynamic";

export default async function ProductosPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puedeSinAcotar(sesion, "tienda.ver")) {
    return (
      <SinPermiso
        seccion="la tienda"
        detalle="Acá se cargan los productos de cada club y se publican."
      />
    );
  }

  /*
   * Que productos ve. El permiso de productos esta acotado al club, asi
   * que quien lo tiene sobre un solo club ve los suyos. "Todo" es quien
   * coordina la tienda desde el distrito.
   */
  const alcance = alcancesDe(sesion, "tienda.productos");
  const titulares = alcance.todo
    ? null
    : [
        ...alcance.valores.map((club) => titularDeClub(club) as string),
        // Lo que vende el distrito lo toca solo quien tiene el permiso sin
        // acotar, y ese ya cayo en la rama de arriba.
      ];

  const [productos, vendedores, eventos] = await Promise.all([
    productosDelPanel(titulares),
    vendedoresDelPanel(),
    eventosConRetiro(),
  ]);

  const porTitular = new Map(vendedores.map((v) => [v.titular, v]));
  const anioActual = new Date().getUTCFullYear();

  /*
   * Cuantas veces se vendio cada producto, en una consulta. Decide si el
   * boton de borrar se ofrece: lo vendido no se borra.
   */
  const vendidos = new Map(
    (
      await prisma.pedidoItem.groupBy({ by: ["productoId"], _count: { _all: true } })
    ).map((f) => [f.productoId, f._count._all])
  );

  const paraElPanel: ProductoEnPanel[] = productos.map((p) => {
    const vendedor = porTitular.get(p.titular) ?? null;
    return {
      id: p.id,
      slug: p.slug,
      titular: p.titular,
      vendedor: vendedor?.nombre ?? p.titular,
      nombre: p.nombre,
      descripcion: p.descripcion ?? "",
      precioArs: p.precioArs,
      estado: p.estado,
      aceptaDescuentos: p.aceptaDescuentos,
      esFisico: p.esFisico,
      pesoGramos: p.pesoGramos,
      largoCm: p.largoCm,
      anchoCm: p.anchoCm,
      altoCm: p.altoCm,
      localidadOrigen: p.localidadOrigen ?? "",
      provinciaOrigen: p.provinciaOrigen ?? "",
      codigoPostalOrigen: p.codigoPostalOrigen ?? "",
      aceptaEnvio: p.aceptaEnvio,
      aceptaRetiroEnEventos: p.aceptaRetiroEnEventos,
      aceptaRetiroAcordado: p.aceptaRetiroAcordado,
      detalleRetiro: p.detalleRetiro ?? "",
      envioFijoArs: p.envioFijoArs,
      envioGratisDesdeArs: p.envioGratisDesdeArs,
      fotos: p.fotos.map((f) => ({ url: f.url, alt: f.alt ?? "" })),
      variantes: p.variantes
        .filter((v) => v.activa)
        .map((v) => ({
          id: v.id,
          nombre: v.nombre,
          codigo: v.codigo ?? "",
          stock: v.stock,
          reservado: v.reservado,
          precioArs: v.precioArs,
          pesoGramos: v.pesoGramos,
        })),
      eventos: p.eventos.map((e) => e.eventoId),
      simple: esSimple(p),
      stock: stockDe(p),
      falta: faltaParaPublicar(p, vendedor),
      puedePublicar: puedeSobreTitular(sesion, "tienda.publicar", p.titular),
      vendidos: vendidos.get(p.id) ?? 0,
    };
  });

  /*
   * Para que clubes puede cargar. Un club desactivado no se ofrece: lo
   * que cargue ahi no se va a poder publicar igual.
   */
  const elegibles = vendedores
    .filter((v) => v.activo)
    .filter((v) => (titulares ? titulares.includes(v.titular) : true))
    .filter((v) => v.titular !== TITULAR_DISTRITO || puedeSinAcotar(sesion, "tienda.productos"))
    .map((v) => ({ titular: v.titular, nombre: v.nombre }));

  return (
    <PanelDeProductos
      productos={paraElPanel}
      vendedores={elegibles}
      eventos={eventos.map((e) => ({
        id: e.id,
        titulo: e.titulo,
        // El huso se resuelve en el servidor, como en el calendario.
        cuando: [formatArtDiaLargo(e.inicioAt, anioActual), e.localidad]
          .filter(Boolean)
          .join(", "),
      }))}
    />
  );
}

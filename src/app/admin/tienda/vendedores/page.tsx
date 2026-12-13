import { puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import {
  faltaParaVender,
  tarifaBaseDeEnvio,
  titularesLibres,
  vendedoresDelPanel,
} from "@/lib/tienda";
import { formatArtDate } from "@/lib/dates";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import {
  PanelDeVendedores,
  type VendedorEnPanel,
} from "@/components/admin/PanelDeVendedores";

// Se lee en cada visita: el que acaba de dar de alta un club tiene que
// verlo en la lista, no dentro de diez minutos.
export const dynamic = "force-dynamic";

export default async function TiendaPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puedeSinAcotar(sesion, "tienda.ver")) {
    return (
      <SinPermiso
        seccion="la tienda"
        detalle="Acá se cargan los clubes que venden y sus productos."
      />
    );
  }

  const vendedores = await vendedoresDelPanel();
  const puedeEditar = puedeSinAcotar(sesion, "tienda.vendedores");

  /*
   * Cuantos productos y pedidos tiene cada club, en dos consultas y no en
   * dos por fila. Con 121 clubes posibles, una consulta por fila son 242
   * viajes a la base para dibujar una lista.
   */
  const porProductos = await prisma.producto.groupBy({
    by: ["titular", "estado"],
    _count: { _all: true },
  });
  const porPedidos = await prisma.pedidoTienda.groupBy({
    by: ["titular"],
    _count: { _all: true },
  });

  const productos = new Map<string, { todos: number; publicados: number }>();
  for (const fila of porProductos) {
    const cuenta = productos.get(fila.titular) ?? { todos: 0, publicados: 0 };
    cuenta.todos += fila._count._all;
    if (fila.estado === "PUBLICADO") cuenta.publicados += fila._count._all;
    productos.set(fila.titular, cuenta);
  }
  const pedidos = new Map(porPedidos.map((p) => [p.titular, p._count._all]));

  const paraElPanel: VendedorEnPanel[] = vendedores.map((v) => ({
    titular: v.titular,
    nombre: v.nombre,
    razonSocial: v.razonSocial ?? "",
    cuit: v.cuit ?? "",
    domicilio: v.domicilio ?? "",
    localidad: v.localidad,
    provincia: v.provincia,
    codigoPostal: v.codigoPostal,
    contactoEmail: v.contactoEmail,
    contactoTelefono: v.contactoTelefono,
    politicaCambios: v.politicaCambios ?? "",
    cbu: v.cbu ?? "",
    alias: v.alias ?? "",
    activo: v.activo,
    falta: faltaParaVender(v),
    productos: productos.get(v.titular)?.todos ?? 0,
    publicados: productos.get(v.titular)?.publicados ?? 0,
    pedidos: pedidos.get(v.titular) ?? 0,
    // La fecha se arma en el servidor con el huso argentino, igual que en
    // el calendario: `toLocaleDateString` en el navegador mostraria la del
    // telefono de quien mira.
    cargado: v.editadoAt
      ? `corregido por ${v.editadoPor} el ${formatArtDate(v.editadoAt)}`
      : `cargado por ${v.creadoPor} el ${formatArtDate(v.creadoAt)}`,
  }));

  // Solo hace falta si va a dar de alta a alguien: son 121 nombres.
  const libres = puedeEditar ? await titularesLibres() : [];
  const tarifaEnvio = await tarifaBaseDeEnvio();

  return (
    <PanelDeVendedores
      vendedores={paraElPanel}
      libres={libres}
      puedeEditar={puedeEditar}
      tarifaEnvio={tarifaEnvio}
    />
  );
}

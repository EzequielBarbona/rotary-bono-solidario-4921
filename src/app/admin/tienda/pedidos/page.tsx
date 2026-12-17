import { alcancesDe, sesionActiva } from "@/lib/admin-auth";
import { titularDeClub } from "@/lib/titular";
import { vendedoresDelPanel } from "@/lib/tienda";
import { pedidosDelPanel, queEspera } from "@/lib/pedidos";
import { liberarPedidosVencidos } from "@/lib/tienda-publica";
import { formatArtDayTime } from "@/lib/dates";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import {
  PanelDePedidos,
  type PedidoEnPanel,
} from "@/components/admin/PanelDePedidos";

// Se lee en cada visita: un comprobante puede entrar en cualquier momento,
// y una lista de hace diez minutos muestra como pendiente lo que el
// webhook de Mercado Pago ya acredito.
export const dynamic = "force-dynamic";

const COMO_LLEGA = {
  ENVIO_DOMICILIO: "Envío a domicilio",
  RETIRO_EVENTO: "Retira en un evento",
  RETIRO_ACORDADO: "Retira, a coordinar",
} as const;

export default async function PedidosPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  /*
   * El porton es `tienda.pedidos` y no `tienda.ver`, que es el de los
   * productos. Con `tienda.ver` solo, la consulta no traia ningun pedido
   * y la pantalla decia "todavia no entro ningun pedido": se lee como que
   * nadie compro nada, cuando lo que falta es el permiso.
   *
   * Alcanza con tenerlo sobre un club, igual que las subastas: la lista
   * despues trae solo los de ese club.
   */
  const alcance = alcancesDe(sesion, "tienda.pedidos");
  if (!alcance.todo && alcance.valores.length === 0) {
    return (
      <SinPermiso
        seccion="los pedidos de la tienda"
        detalle="Acá se confirman las transferencias y se despacha lo que se vendió."
      />
    );
  }

  /*
   * Lo mismo que la grilla de la rifa: se liberan los vencidos **al leer**
   * y no con una tarea programada, que no hay. Aca ademas es el lugar
   * donde mas conviene, porque el que abre el panel es el que se iba a
   * confundir viendo como pendiente un pedido que ya no existe.
   */
  await liberarPedidosVencidos();

  // Acotado al club; sin acotar es quien coordina la tienda desde el
  // distrito y ve todo.
  const titulares = alcance.todo
    ? null
    : alcance.valores.map((club) => titularDeClub(club) as string);

  const [pedidos, vendedores] = await Promise.all([
    pedidosDelPanel(titulares),
    vendedoresDelPanel(),
  ]);
  const porTitular = new Map(vendedores.map((v) => [v.titular, v.nombre]));

  const paraElPanel: PedidoEnPanel[] = pedidos.map((p) => ({
    id: p.id,
    titular: p.titular,
    vendedor: porTitular.get(p.titular) ?? p.titular,
    estado: p.estado,
    medioPago: p.medioPago,
    comprador: p.compradorNombre,
    email: p.compradorEmail,
    telefono: p.compradorTelefono,
    documento: p.compradorDocumento,
    entrega:
      p.modoEntrega === "RETIRO_EVENTO" && p.evento
        ? `${COMO_LLEGA.RETIRO_EVENTO}: ${p.evento.titulo}`
        : COMO_LLEGA[p.modoEntrega],
    domicilio:
      p.modoEntrega === "ENVIO_DOMICILIO"
        ? [
            [p.envioCalle, p.envioNumero].filter(Boolean).join(" "),
            p.envioPisoDepto,
            p.envioLocalidad,
            p.envioProvincia,
            p.envioCodigoPostal ? `CP ${p.envioCodigoPostal}` : null,
          ]
            .filter(Boolean)
            .join(", ")
        : "",
    notasDelComprador: p.envioNotas ?? "",
    items: p.items.map((i) => ({
      que: `${i.nombreProducto}${
        i.nombreVariante && i.nombreVariante !== "Único"
          ? ` · ${i.nombreVariante}`
          : ""
      }`,
      cantidad: i.cantidad,
      cuanto: i.precioUnitarioArs * i.cantidad,
    })),
    subtotalArs: p.subtotalArs,
    descuentoArs: p.descuentoArs,
    descuentoMotivo: p.descuentoMotivo,
    envioArs: p.envioArs,
    recargoArs: p.recargoArs,
    totalArs: p.totalArs,
    tieneComprobante: Boolean(p.receiptMimeType),
    cuando: formatArtDayTime(p.creadoAt),
    espera: queEspera(p) ?? "",
    seguimiento: p.seguimiento ?? "",
    transportista: p.transportista ?? "",
    notasInternas: p.notasInternas ?? "",
    arrepentimientos: p.arrepentimientos.map((a) => ({
      id: a.id,
      motivo: a.motivo ?? "",
      cuando: formatArtDayTime(a.creadoAt),
      atendido: Boolean(a.atendidoAt),
      resolucion: a.resolucion ?? "",
    })),
  }));

  return (
    <main className="flex-1 flex flex-col">
      <div className="max-w-3xl w-full mx-auto px-4 py-8 flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-extrabold text-rotary-ink">
            Pedidos de la tienda
          </h1>
          <p className="text-sm text-rotary-ink/70 text-pretty">
            Acá se mira el comprobante de una transferencia y se la confirma, se
            despacha lo vendido y se contestan los arrepentimientos. Los pagos
            de Mercado Pago se confirman solos.
          </p>
        </header>
        <PanelDePedidos pedidos={paraElPanel} />
      </div>
    </main>
  );
}

import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { pesos } from "@/lib/pesos";
import { formatArtDayTime, formatArtDiaLargo } from "@/lib/dates";
import { DatosDelVendedor } from "@/components/tienda/DatosDelVendedor";
import { SubirComprobante } from "@/components/tienda/SubirComprobante";
import { EsperandoPago } from "@/components/tienda/EsperandoPago";

/*
 * El comprobante del pedido: que compro, cuanto sale, como lo recibe y
 * —si paga por transferencia— a donde transferir y donde subir la
 * captura.
 *
 * **No pasa por el porton de la seccion "tienda".** Es la misma razon que el
 * boton de arrepentimiento: el que ya compro tiene que poder ver su
 * pedido aunque mañana la tienda se reserve a socios.
 *
 * Lo ve el que compro, y se reconoce por el correo de su cuenta: el
 * pedido no guarda un `usuarioId` a proposito, porque lo que tiene que
 * seguir siendo cierto dentro de un año es a nombre de quien se vendio,
 * no que cuenta lo cargo.
 */

export const metadata = {
  title: "Mi pedido · Tienda del Distrito 4921",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

const COMO_LLEGA = {
  ENVIO_DOMICILIO: "Envío a domicilio",
  RETIRO_EVENTO: "Lo retirás en un evento",
  RETIRO_ACORDADO: "Lo retirás, a coordinar con el club",
} as const;

export default async function PedidoPage({ params }: PageProps<"/pedido/[id]">) {
  const { id } = await params;
  const pedidoId = Number(id);
  if (!Number.isInteger(pedidoId) || pedidoId <= 0) notFound();

  const sesion = await sesionActiva();
  if (!sesion?.usuarioId) {
    redirect(`/entrar?volverA=${encodeURIComponent(`/pedido/${id}`)}`);
  }

  const persona = await prisma.usuario.findUnique({
    where: { id: sesion.usuarioId },
    select: { email: true },
  });

  const pedido = await prisma.pedidoTienda.findUnique({
    where: { id: pedidoId },
    select: {
      id: true,
      estado: true,
      medioPago: true,
      compradorEmail: true,
      compradorNombre: true,
      modoEntrega: true,
      envioCalle: true,
      envioNumero: true,
      envioPisoDepto: true,
      envioLocalidad: true,
      envioProvincia: true,
      envioCodigoPostal: true,
      subtotalArs: true,
      descuentoArs: true,
      descuentoMotivo: true,
      envioArs: true,
      recargoArs: true,
      totalArs: true,
      creadoAt: true,
      expiresAt: true,
      seguimiento: true,
      transportista: true,
      receiptMimeType: true,
      items: {
        select: { nombreProducto: true, nombreVariante: true, cantidad: true, precioUnitarioArs: true },
      },
      evento: { select: { titulo: true, inicioAt: true, lugar: true, localidad: true } },
      vendedor: {
        select: {
          titular: true,
          nombre: true,
          razonSocial: true,
          cuit: true,
          domicilio: true,
          localidad: true,
          provincia: true,
          codigoPostal: true,
          contactoEmail: true,
          contactoTelefono: true,
          politicaCambios: true,
          activo: true,
          cbu: true,
          alias: true,
        },
      },
    },
  });

  /*
   * Un pedido de otro da 404 y no "no autorizado": los numeros de pedido
   * son correlativos, asi que un mensaje distinto convertiria la URL en
   * una forma de averiguar cuanto vende cada club.
   */
  const mio =
    pedido && persona?.email &&
    pedido.compradorEmail.trim().toLowerCase() === persona.email.trim().toLowerCase();
  if (!pedido || !mio) notFound();

  const { cbu, alias, ...vendedor } = pedido.vendedor;
  const porTransferencia = pedido.medioPago === "TRANSFERENCIA";
  const faltaElComprobante =
    porTransferencia && pedido.estado === "PENDIENTE" && !pedido.receiptMimeType;

  return (
    <main className="flex-1 flex flex-col">
      <div className="max-w-2xl w-full mx-auto px-4 py-8 sm:py-12 flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl sm:text-4xl font-extrabold">Pedido #{pedido.id}</h1>
          <p className="text-sm text-foreground/60">
            {formatArtDiaLargo(pedido.creadoAt)} · {pedido.vendedor.nombre}
          </p>
        </header>

        <Estado
          estado={pedido.estado}
          porTransferencia={porTransferencia}
          faltaElComprobante={faltaElComprobante}
          vence={pedido.expiresAt}
          vendedor={pedido.vendedor.nombre}
        />

        {pedido.estado === "PENDIENTE" && pedido.medioPago === "MERCADO_PAGO" && (
          <EsperandoPago />
        )}

        {faltaElComprobante && (
          <section className="rounded-3xl border-2 border-rotary-gold bg-rotary-gold/5 p-5 flex flex-col gap-4">
            <h2 className="font-extrabold">Transferí y subí la captura</h2>
            <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr] text-sm">
              {alias && (
                <>
                  <dt className="font-semibold">Alias</dt>
                  <dd className="font-mono">{alias}</dd>
                </>
              )}
              {cbu && (
                <>
                  <dt className="font-semibold">CBU</dt>
                  <dd className="font-mono break-all">{cbu}</dd>
                </>
              )}
              <dt className="font-semibold">A nombre de</dt>
              <dd>{pedido.vendedor.razonSocial ?? pedido.vendedor.nombre}</dd>
              <dt className="font-semibold">Importe</dt>
              <dd className="font-bold">{pesos(pedido.totalArs)}</dd>
            </dl>
            <SubirComprobante pedidoId={pedido.id} />
          </section>
        )}

        <section className="rounded-3xl border border-rotary-ink/10 bg-white overflow-hidden">
          <h2 className="bg-rotary-azure/5 px-5 py-3 font-extrabold text-rotary-azure">
            Lo que llevás
          </h2>
          <ul className="divide-y divide-rotary-ink/10 text-sm">
            {pedido.items.map((i, n) => (
              <li key={n} className="flex justify-between gap-4 px-5 py-3">
                <span>
                  {i.cantidad} × {i.nombreProducto}
                  {i.nombreVariante && i.nombreVariante !== "Único"
                    ? ` · ${i.nombreVariante}`
                    : ""}
                </span>
                <span className="font-bold shrink-0">
                  {pesos(i.precioUnitarioArs * i.cantidad)}
                </span>
              </li>
            ))}
          </ul>
          <div className="px-5 py-4 flex flex-col gap-1 text-sm border-t border-rotary-ink/10">
            <Renglon que="Productos" cuanto={pedido.subtotalArs} />
            {pedido.descuentoArs > 0 && (
              <Renglon
                que={pedido.descuentoMotivo ?? "Descuento"}
                cuanto={pedido.descuentoArs}
                resta
              />
            )}
            {pedido.envioArs > 0 && <Renglon que="Envío" cuanto={pedido.envioArs} />}
            {pedido.recargoArs > 0 && (
              <Renglon que="Recargo de Mercado Pago" cuanto={pedido.recargoArs} />
            )}
            <div className="flex justify-between items-baseline border-t border-rotary-ink/15 pt-2 mt-1">
              <span className="font-extrabold">Total</span>
              <span className="text-xl font-extrabold text-rotary-azure">
                {pesos(pedido.totalArs)}
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-rotary-ink/10 bg-white p-5 flex flex-col gap-2 text-sm">
          <h2 className="font-extrabold">{COMO_LLEGA[pedido.modoEntrega]}</h2>
          {pedido.modoEntrega === "ENVIO_DOMICILIO" && (
            <p className="text-foreground/80">
              {[pedido.envioCalle, pedido.envioNumero].filter(Boolean).join(" ")}
              {pedido.envioPisoDepto ? `, ${pedido.envioPisoDepto}` : ""} ·{" "}
              {pedido.envioLocalidad}, {pedido.envioProvincia} ({pedido.envioCodigoPostal})
            </p>
          )}
          {pedido.modoEntrega === "RETIRO_EVENTO" && pedido.evento && (
            <p className="text-foreground/80">
              {pedido.evento.titulo} · {formatArtDayTime(pedido.evento.inicioAt)}
              {pedido.evento.lugar ? ` · ${pedido.evento.lugar}` : ""}
              {pedido.evento.localidad ? `, ${pedido.evento.localidad}` : ""}
            </p>
          )}
          {pedido.modoEntrega === "RETIRO_ACORDADO" && (
            <p className="text-foreground/80">
              El club se contacta con vos para decirte dónde y cuándo.
            </p>
          )}
          {pedido.seguimiento && (
            <p className="text-foreground/80">
              <span className="font-semibold">Seguimiento:</span> {pedido.seguimiento}
              {pedido.transportista ? ` (${pedido.transportista})` : ""}
            </p>
          )}
        </section>

        <DatosDelVendedor v={vendedor} />

        <div className="flex flex-wrap gap-4 text-sm font-semibold">
          <Link href="/rotashop" className="text-rotary-azure hover:underline">
            Seguir viendo la tienda
          </Link>
          <Link href="/arrepentimiento" className="text-rotary-azure hover:underline">
            Arrepentirme de esta compra
          </Link>
        </div>
      </div>
    </main>
  );
}

function Renglon({
  que,
  cuanto,
  resta,
}: {
  que: string;
  cuanto: number;
  /** Un renglon que baja el total: en positivo y con un menos adelante. */
  resta?: boolean;
}) {
  return (
    <div className="flex justify-between items-baseline">
      <span className="text-foreground/80">{que}</span>
      <span className={`font-bold${resta ? " text-rotary-azure" : ""}`}>
        {resta ? "− " : ""}
        {pesos(cuanto)}
      </span>
    </div>
  );
}

/** Que le pasa al pedido ahora, en una frase y no con el nombre del estado. */
function Estado({
  estado,
  porTransferencia,
  faltaElComprobante,
  vence,
  vendedor,
}: {
  estado: string;
  porTransferencia: boolean;
  faltaElComprobante: boolean;
  vence: Date | null;
  vendedor: string;
}) {
  const caja = (clases: string, titulo: string, texto: string) => (
    <div className={`rounded-3xl border-2 p-5 flex flex-col gap-1 ${clases}`}>
      <p className="font-extrabold">{titulo}</p>
      <p className="text-sm text-pretty">{texto}</p>
    </div>
  );

  if (estado === "PENDIENTE" && faltaElComprobante) {
    return caja(
      "border-rotary-gold bg-rotary-gold/10",
      "Falta pagarlo",
      `Transferí el total y subí la captura acá abajo. ${vendedor} la mira y te confirma; mientras tanto lo que pediste te queda reservado.`
    );
  }
  if (estado === "PENDIENTE" && porTransferencia) {
    return caja(
      "border-rotary-gold bg-rotary-gold/10",
      "Estamos verificando tu pago",
      `Recibimos tu comprobante. Cuando alguien de ${vendedor} confirme que llegó la transferencia, el pedido pasa a preparación. Lo que pediste no se libera solo.`
    );
  }
  if (estado === "PENDIENTE") {
    return caja(
      "border-rotary-gold bg-rotary-gold/10",
      "Esperando el pago de Mercado Pago",
      vence
        ? `Si no se completa antes de las ${formatArtDayTime(vence)}, el pedido se cancela y lo que pediste vuelve a la tienda.`
        : "En cuanto Mercado Pago lo acredite, esta pantalla lo va a mostrar."
    );
  }
  if (estado === "PAGADO") {
    return caja(
      "border-rotary-teal bg-rotary-teal/10",
      "Pago confirmado",
      `${vendedor} ya lo sabe y lo prepara. Cualquier cosa, su contacto está más abajo.`
    );
  }
  if (estado === "EN_PREPARACION") {
    return caja("border-rotary-teal bg-rotary-teal/10", "Lo están preparando", "Falta poco.");
  }
  if (estado === "ENVIADO") {
    return caja(
      "border-rotary-teal bg-rotary-teal/10",
      "Ya salió",
      "Si cargaron el número de seguimiento, está más abajo."
    );
  }
  if (estado === "ENTREGADO") {
    return caja(
      "border-rotary-teal bg-rotary-teal/10",
      "Entregado",
      "Tenés 10 días corridos desde que lo recibiste para arrepentirte, si hace falta."
    );
  }
  if (estado === "EXPIRADO") {
    return caja(
      "border-red-700 bg-red-50 text-red-900",
      "El pedido venció sin pagarse",
      "Lo que habías pedido volvió a la tienda. Si lo seguís queriendo, hay que hacerlo de nuevo."
    );
  }
  if (estado === "DEVUELTO") {
    return caja(
      "border-rotary-ink/20 bg-rotary-ink/5",
      "Devuelto",
      "La devolución quedó cerrada."
    );
  }
  return caja(
    "border-red-700 bg-red-50 text-red-900",
    "El pedido está cancelado",
    `Si no sabés por qué, escribile a ${vendedor}: su contacto está más abajo.`
  );
}

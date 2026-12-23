import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { formatArs } from "@/lib/format";
import { startOfArtDay, startOfArtWeek } from "@/lib/dates";
import { campaniaDelPanel } from "@/lib/panel-sesion";
import { textosDePanel } from "@/lib/panel-campania";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { ListaOrdenes } from "@/components/admin/ListaOrdenes";

// Las ordenes y los totales se leen en cada visita.
export const dynamic = "force-dynamic";

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const sesion = await sesionActiva();

  if (!sesion) {
    /*
     * El error y "entrar con la clave del panel" llegan por la URL para
     * que el formulario ande sin javascript: la ruta redirige aca con
     * ?error=... y el cambio de modo es un link y no un boton.
     */
    const { error, clave } = await searchParams;
    return (
      <AdminLogin
        conClaveSuelta={clave === "1"}
        errorInicial={typeof error === "string" ? error : undefined}
      />
    );
  }

  /*
   * De que campaña son las ordenes que se ven.
   *
   * Con una clave de campaña, la suya y ninguna otra: no alcanza con no
   * ofrecerle el cambio en la pantalla, porque bastaria con escribir
   * ?campania= en la URL. Con la clave maestra se elige, y por defecto se
   * muestra la que esta vendiendo.
   */
  const { campania, puedeElegir, visibles } = await campaniaDelPanel(
    sesion,
    (await searchParams).campania
  );
  /*
   * Puede no tener las compras de ninguna campaña: el que escribe el
   * Informativo, por ejemplo. Antes esto no podia pasar, porque cualquier
   * clave que abria el panel abria al menos una campaña.
   */
  if (!campania) {
    return (
      <SinPermiso
        seccion="las compras"
        detalle="Tu cuenta no tiene el permiso para ver las compras de ninguna campaña."
      />
    );
  }

  const alcance = { campania: campania.slug };

  const now = new Date();
  const todayStart = startOfArtDay(now);
  const weekStart = startOfArtWeek(now);
  // Monto reservado (pendiente + confirmado), no solo lo ya confirmado por un
  // admin: sirve para cruzar contra el resumen bancario del dia sin esperar
  // a que alguien haga clic en "Confirmar pago".
  const claimedStatus: { in: ("PENDIENTE" | "PAGADO")[] } = { in: ["PENDIENTE", "PAGADO"] };

  const [orders, ticketCounts, todayTotal, weekTotal] = await Promise.all([
    // El select es explicito a proposito: sin el, Prisma trae TODAS las
    // columnas, receiptImage incluida, o sea la foto entera del
    // comprobante de cada orden en cada carga del panel. Con fotos de
    // celular y cientos de ordenes eso son cientos de megas por visita.
    prisma.order.findMany({
      select: {
        id: true,
        buyerName: true,
        buyerEmail: true,
        buyerPhone: true,
        buyerCuit: true,
        buyerClub: true,
        ticketCount: true,
        totalAmount: true,
        status: true,
        createdAt: true,
        expiresAt: true,
        confirmationSentAt: true,
        receiptHash: true,
        tickets: { select: { number: true } },
      },
      where: alcance,
      orderBy: { createdAt: "desc" },
    }),
    prisma.ticket.groupBy({ by: ["status"], where: alcance, _count: true }),
    prisma.order.aggregate({
      where: { ...alcance, status: claimedStatus, createdAt: { gte: todayStart } },
      _sum: { totalAmount: true },
    }),
    prisma.order.aggregate({
      where: { ...alcance, status: claimedStatus, createdAt: { gte: weekStart } },
      _sum: { totalAmount: true },
    }),
  ]);

  // Comprobantes repetidos: dos ordenes que subieron exactamente el mismo
  // archivo. Es la forma mas comun de intentar pagar dos bonos con una
  // sola transferencia, y tambien de mandar dos veces la misma foto sin
  // mala intencion. Se avisa; decidir es de una persona.
  const ordenesPorHash = new Map<string, number[]>();
  for (const order of orders) {
    if (!order.receiptHash) continue;
    // Las canceladas no cuentan: ya se dieron de baja y ensuciarian el aviso.
    if (order.status === "CANCELADO" || order.status === "EXPIRADO") continue;
    const lista = ordenesPorHash.get(order.receiptHash) ?? [];
    lista.push(order.id);
    ordenesPorHash.set(order.receiptHash, lista);
  }

  // El orden y el filtrado los hace ListaOrdenes en el navegador: buscar
  // por nombre tiene que responder en cada tecla, no en cada viaje al
  // servidor.
  const ordenesParaLista = orders.map((order) => ({
    id: order.id,
    buyerName: order.buyerName,
    buyerEmail: order.buyerEmail,
    buyerPhone: order.buyerPhone,
    buyerCuit: order.buyerCuit,
    buyerClub: order.buyerClub,
    ticketCount: order.ticketCount,
    totalAmount: order.totalAmount,
    status: order.status,
    createdAt: order.createdAt.toISOString(),
    confirmationSentAt: order.confirmationSentAt?.toISOString() ?? null,
    expiresAt: order.expiresAt.toISOString(),
    numbers: order.tickets.map((t) => t.number),
    comprobanteRepetidoEn: (order.receiptHash
      ? (ordenesPorHash.get(order.receiptHash) ?? [])
      : []
    ).filter((id) => id !== order.id),
  }));

  // El aviso tambien va arriba de todo: en la tarjeta de la orden solo lo
  // ve quien llega scrolleando hasta ella, y con cientos de ordenes eso
  // es no verlo nunca.
  const gruposRepetidos = [...ordenesPorHash.values()]
    .filter((ids) => ids.length > 1)
    .map((ids) => [...ids].sort((a, b) => a - b))
    .sort((a, b) => b[0] - a[0]);

  const countByStatus = Object.fromEntries(
    ticketCounts.map((c) => [c.status, c._count])
  ) as Record<string, number>;
  const pendingCount = orders.filter((o) => o.status === "PENDIENTE").length;

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-10 flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-extrabold text-rotary-ink">
          Órdenes · {campania.nombreCorto}
        </h1>
        {puedeElegir && (
          // Con la clave maestra se pasa de una campaña a la otra. Las dos
          // listas nunca se mezclan en la misma pantalla: los totales de
          // dos campañas sumados no significan nada.
          <div className="flex flex-wrap gap-2">
            {visibles.map((c) => (
              <Link
                key={c.slug}
                href={`/admin?campania=${c.slug}`}
                aria-current={c.slug === campania.slug ? "page" : undefined}
                className={`text-sm rounded-full px-3 py-1.5 border transition-colors ${
                  c.slug === campania.slug
                    ? "bg-rotary-azure text-white border-rotary-azure font-bold"
                    : "border-rotary-ink/15 text-rotary-ink/75 hover:border-rotary-azure"
                }`}
              >
                {c.nombreCorto}
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <Stat label="Vendidos" value={countByStatus.VENDIDO ?? 0} />
        <Stat label="Reservados" value={countByStatus.RESERVADO ?? 0} />
        <Stat label="Disponibles" value={countByStatus.DISPONIBLE ?? 0} />
        <Stat label="Órdenes pendientes de confirmar" value={pendingCount} highlight />
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <Stat label="Transferido hoy" value={formatArs(todayTotal._sum?.totalAmount ?? 0)} />
        <Stat label="Transferido esta semana" value={formatArs(weekTotal._sum?.totalAmount ?? 0)} />
      </div>
      <p className="text-xs text-rotary-ink/75 -mt-3">
        Incluye reservas todavía no confirmadas por un admin, para poder cruzarlo
        contra el resumen bancario del día.
      </p>

      {gruposRepetidos.length > 0 && (
        <div className="border border-red-300 bg-red-50 rounded-lg px-4 py-3 flex flex-col gap-1">
          <p className="text-sm font-bold text-red-800">
            {gruposRepetidos.length === 1
              ? "⚠ Hay un comprobante repetido"
              : `⚠ Hay ${gruposRepetidos.length} comprobantes repetidos`}
          </p>
          <p className="text-sm text-red-800">
            {gruposRepetidos.map(enumerarOrdenes).join(" · ")}
          </p>
          <p className="text-xs text-red-800/80">
            Esas órdenes subieron exactamente el mismo archivo. Puede ser una
            transferencia usada dos veces o la misma foto mandada por error:
            cotejá contra el resumen bancario antes de confirmarlas.
          </p>
        </div>
      )}

      <ListaOrdenes ordenes={ordenesParaLista} textos={textosDePanel(campania)} />
    </main>
  );
}

/** "#12 y #15", "#20, #22 y #23": con "y" repetida se lee pésimo. */
function enumerarOrdenes(ids: number[]) {
  const etiquetas = ids.map((id) => `#${id}`);
  const ultima = etiquetas.pop();
  return etiquetas.length ? `${etiquetas.join(", ")} y ${ultima}` : (ultima ?? "");
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number | string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`border rounded-lg px-4 py-2 ${
        highlight
          ? "border-rotary-gold/40 bg-rotary-gold/10 text-rotary-ink"
          : "border-rotary-ink/10 text-rotary-ink"
      }`}
    >
      <span className="font-extrabold">{value}</span> <span className="text-rotary-ink/75">{label}</span>
    </div>
  );
}

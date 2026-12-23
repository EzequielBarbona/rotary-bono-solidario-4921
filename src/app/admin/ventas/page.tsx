import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { formatArs } from "@/lib/format";
import { ART_WEEK_MS, formatArtDayMonth, startOfArtWeek } from "@/lib/dates";
import { campaniaDelPanel } from "@/lib/panel-sesion";
import { proyectarVentas } from "@/lib/proyeccion";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { ProyeccionVentas } from "@/components/admin/ProyeccionVentas";

// Los numeros tienen que reflejar las ordenes en tiempo real.
export const dynamic = "force-dynamic";

type SemanaFila = {
  inicio: Date;
  bonos: number;
  reservado: number;
  confirmado: number;
  acumulado: number;
};

export default async function VentasPorSemanaPage({
  searchParams,
}: PageProps<"/admin/ventas">) {
  const sesion = await sesionActiva();
  if (!sesion) {
    return <AdminLogin />;
  }

  // La misma campaña que las ordenes del panel, y por el mismo camino: el
  // que ve una campaña no puede ver las semanas de la otra.
  const { campania } = await campaniaDelPanel(sesion, (await searchParams).campania);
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


  // Mismo criterio que los totales del panel: cuenta lo reservado (aunque
  // un admin todavia no lo haya confirmado), porque lo que se cruza contra
  // el resumen bancario es la plata que entro, no el clic de confirmacion.
  const ordenes = await prisma.order.findMany({
    where: { campania: campania.slug, status: { in: ["PENDIENTE", "PAGADO"] } },
    select: { createdAt: true, totalAmount: true, ticketCount: true, status: true },
    orderBy: { createdAt: "asc" },
  });

  // Las mismas ordenes que alimentan la tabla: la proyeccion no puede
  // salir de un conteo distinto del que se ve abajo.
  // La fecha a la que se proyecta es la del cierre de la venta de esa
  // campaña. Vacia mientras no haya fecha: la proyeccion muestra el ritmo
  // igual, pero sin prometer un total para un dia que no existe.
  const fechaCierre = campania.cierreAt?.slice(0, 10) ?? "";
  const proyeccion = proyectarVentas({
    ventas: ordenes,
    totalBonos: campania.totalNumeros,
    drawDate: fechaCierre,
  });

  const semanas: SemanaFila[] = [];

  if (ordenes.length > 0) {
    const porSemana = new Map<number, { bonos: number; reservado: number; confirmado: number }>();
    for (const orden of ordenes) {
      const clave = startOfArtWeek(orden.createdAt).getTime();
      const acc = porSemana.get(clave) ?? { bonos: 0, reservado: 0, confirmado: 0 };
      acc.bonos += orden.ticketCount;
      acc.reservado += orden.totalAmount;
      if (orden.status === "PAGADO") acc.confirmado += orden.totalAmount;
      porSemana.set(clave, acc);
    }

    // Recorremos semana por semana desde la primera venta hasta hoy, para
    // que las semanas sin ventas aparezcan en cero en vez de desaparecer:
    // un hueco tambien es informacion.
    const primera = startOfArtWeek(ordenes[0].createdAt).getTime();
    const actual = startOfArtWeek(new Date()).getTime();
    let acumulado = 0;

    for (let t = primera; t <= actual; t += ART_WEEK_MS) {
      const datos = porSemana.get(t) ?? { bonos: 0, reservado: 0, confirmado: 0 };
      acumulado += datos.reservado;
      semanas.push({ inicio: new Date(t), ...datos, acumulado });
    }
    semanas.reverse();
  }

  const semanaActual = startOfArtWeek(new Date()).getTime();
  const totalBonos = semanas.reduce((s, f) => s + f.bonos, 0);
  const totalReservado = semanas.reduce((s, f) => s + f.reservado, 0);
  const totalConfirmado = semanas.reduce((s, f) => s + f.confirmado, 0);

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-10 flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-extrabold text-rotary-ink">
          Ventas por semana · {campania.nombreCorto}
        </h1>
        {/* Link comun y no fetch: la descarga la maneja el navegador y
            viaja con la cookie de admin. La campaña va en la URL para que
            la planilla sea la de la campaña que se esta mirando. */}
        <a
          href={`/api/admin/ventas/export?campania=${campania.slug}`}
          className="inline-flex items-center gap-2 bg-rotary-azure text-white text-sm font-bold px-4 py-2 rounded-full hover:bg-rotary-azure-dark transition-colors"
        >
          Descargar en Excel
        </a>
      </div>

      <ProyeccionVentas
        proyeccion={proyeccion}
        totalBonos={campania.totalNumeros}
        drawDate={fechaCierre}
      />

      <p className="text-sm text-rotary-ink/75">
        Cada semana va de lunes a domingo, en horario argentino, y se cuenta por
        la fecha en que se hizo la reserva. Incluye reservas que todavía no
        confirmó un administrador, para poder cruzarlo contra el resumen
        bancario.
      </p>

      {semanas.length === 0 ? (
        <p className="text-base text-rotary-ink/75">Todavía no hay ventas registradas.</p>
      ) : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabla de ventas">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-left text-rotary-ink/75 border-b border-rotary-ink/15">
                <th className="py-2 pr-4 font-semibold">Semana</th>
                <th className="py-2 pr-4 font-semibold text-right">Bonos</th>
                <th className="py-2 pr-4 font-semibold text-right">Reservado</th>
                <th className="py-2 pr-4 font-semibold text-right">Confirmado</th>
                <th className="py-2 font-semibold text-right">Acumulado</th>
              </tr>
            </thead>
            <tbody>
              {semanas.map((fila) => {
                const enCurso = fila.inicio.getTime() === semanaActual;
                const fin = new Date(fila.inicio.getTime() + ART_WEEK_MS - 1);
                return (
                  <tr
                    key={fila.inicio.toISOString()}
                    className={`border-b border-rotary-ink/10 ${
                      enCurso ? "bg-rotary-gold/10" : ""
                    }`}
                  >
                    <td className="py-2 pr-4 text-rotary-ink">
                      {formatArtDayMonth(fila.inicio)} al {formatArtDayMonth(fin)}
                      {enCurso && (
                        <span className="ml-2 text-xs font-semibold text-rotary-gold-texto">
                          en curso
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums">{fila.bonos}</td>
                    <td className="py-2 pr-4 text-right tabular-nums font-medium">
                      {formatArs(fila.reservado)}
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums text-rotary-ink/75">
                      {formatArs(fila.confirmado)}
                    </td>
                    <td className="py-2 text-right tabular-nums text-rotary-ink/75">
                      {formatArs(fila.acumulado)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="font-bold text-rotary-ink border-t-2 border-rotary-ink/20">
                <td className="py-3 pr-4">Total</td>
                <td className="py-3 pr-4 text-right tabular-nums">{totalBonos}</td>
                <td className="py-3 pr-4 text-right tabular-nums">
                  {formatArs(totalReservado)}
                </td>
                <td className="py-3 pr-4 text-right tabular-nums">
                  {formatArs(totalConfirmado)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <p className="text-xs text-rotary-ink/75">
        La semana en curso todavía se está moviendo: recién queda cerrada el
        domingo a la noche. El Excel trae todas las órdenes con los datos de
        cada comprador, más este resumen en una segunda hoja; las imágenes de
        los comprobantes no entran en la planilla.
      </p>
    </main>
  );
}

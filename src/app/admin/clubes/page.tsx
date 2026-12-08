import { puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { formatArs } from "@/lib/format";
import { DISTRICT_CLUBS } from "@/lib/clubs";
import { esGrupoAgrupado, rankingPorClub } from "@/lib/ranking";
import { getFlag, RANKING_PUBLICO } from "@/lib/settings";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { PublicarRankingToggle } from "@/components/admin/PublicarRankingToggle";

// Es un ranking en vivo: nunca cacheado.
export const dynamic = "force-dynamic";

export default async function VentasPorClubPage() {
  const sesion = await sesionActiva();
  if (!sesion) {
    return <AdminLogin />;
  }
  // El ranking es de los 119 clubes del distrito, no de una campaña, y la
  // tabla no se puede recortar a un club: hace falta el permiso sin acotar.
  if (!puedeSinAcotar(sesion, "socios.ver")) {
    return (
      <SinPermiso
        seccion="las ventas por club"
        detalle="Esta sección muestra el ranking de los 119 clubes del distrito, y tu cuenta no tiene el permiso para ver socios y autoridades."
      />
    );
  }

  const [filas, publicado] = await Promise.all([
    rankingPorClub(),
    getFlag(RANKING_PUBLICO),
  ]);

  const clubesConVentas = filas.filter((f) => !esGrupoAgrupado(f.club)).length;
  const totalBonos = filas.reduce((s, f) => s + f.bonos, 0);
  const totalReservado = filas.reduce((s, f) => s + f.reservado, 0);
  const totalConfirmado = filas.reduce((s, f) => s + f.confirmado, 0);

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-10 flex flex-col gap-6">
      <h1 className="text-2xl font-extrabold text-rotary-ink">Ventas por club</h1>

      <PublicarRankingToggle inicial={publicado} />

      <p className="text-sm text-rotary-ink/70">
        Cada bono se cuenta en el club que invitó al comprador, sea socio o
        no. Quienes indicaron un club de otro distrito o llegaron por su
        cuenta aparecen agrupados al final: suman al total recaudado, no al
        ranking entre clubes del 4921.
      </p>

      {filas.length === 0 ? (
        <p className="text-base text-rotary-ink/60">Todavía no hay ventas registradas.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-3 text-sm">
            <div className="border border-rotary-ink/10 rounded-lg px-4 py-2">
              <span className="font-extrabold">{clubesConVentas}</span>{" "}
              <span className="text-rotary-ink/70">
                de {DISTRICT_CLUBS.length} clubes vendieron al menos un bono
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="text-left text-rotary-ink/60 border-b border-rotary-ink/15">
                  <th className="py-2 pr-3 font-semibold w-8" />
                  <th className="py-2 pr-4 font-semibold">Club</th>
                  <th className="py-2 pr-4 font-semibold text-right">Bonos</th>
                  <th className="py-2 pr-4 font-semibold text-right">Reservado</th>
                  <th className="py-2 font-semibold text-right">Confirmado</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((fila) => {
                  const grupo = esGrupoAgrupado(fila.club);
                  return (
                    <tr
                      key={fila.club}
                      className={`border-b border-rotary-ink/10 ${
                        grupo ? "text-rotary-ink/60 italic" : ""
                      } ${fila.puesto === 1 ? "bg-rotary-gold/10" : ""}`}
                    >
                      <td className="py-2 pr-3 text-right tabular-nums text-rotary-ink/50">
                        {fila.puesto ?? ""}
                      </td>
                      <td className="py-2 pr-4 text-rotary-ink">{fila.club}</td>
                      <td className="py-2 pr-4 text-right tabular-nums font-medium">
                        {fila.bonos}
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums">
                        {formatArs(fila.reservado)}
                      </td>
                      <td className="py-2 text-right tabular-nums text-rotary-ink/70">
                        {formatArs(fila.confirmado)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="font-bold text-rotary-ink border-t-2 border-rotary-ink/20">
                  <td />
                  <td className="py-3 pr-4">Total</td>
                  <td className="py-3 pr-4 text-right tabular-nums">{totalBonos}</td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    {formatArs(totalReservado)}
                  </td>
                  <td className="py-3 text-right tabular-nums">
                    {formatArs(totalConfirmado)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}

      <p className="text-xs text-rotary-ink/50">
        Los clubes que todavía no vendieron ningún bono no aparecen en la tabla.
        Esta misma información viaja en el Excel, en la hoja «Por club».
      </p>
    </main>
  );
}

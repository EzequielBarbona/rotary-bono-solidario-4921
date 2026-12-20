import { alcancesDe, puede, sesionActiva } from "@/lib/admin-auth";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { clubesDelAlcance } from "@/lib/socios-panel";
import { estadisticasDeSocios } from "@/lib/socios-estadisticas";
import { PanelDeEstadisticasDeSocios } from "@/components/admin/PanelDeEstadisticasDeSocios";

// Los numeros son de hoy: cacheados, se leen como que el padron no se
// importo.
export const dynamic = "force-dynamic";

export default async function EstadisticasDeSocios() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puede(sesion, "socios.ver")) {
    return (
      <SinPermiso
        seccion="las estadísticas de socios"
        detalle="Acá están los números del padrón: cuántos son, cuántos entraron al sitio y quién se fue."
      />
    );
  }

  const clubes = clubesDelAlcance(alcancesDe(sesion, "socios.ver"));

  return (
    <PanelDeEstadisticasDeSocios
      datos={await estadisticasDeSocios(clubes)}
      clubes={clubes}
    />
  );
}

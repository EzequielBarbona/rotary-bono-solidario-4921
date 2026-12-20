import { puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { PanelDeImportacion } from "@/components/admin/PanelDeImportacion";
import { tokenDePadronVigente } from "@/lib/padron-token";

// Si hay un token vigente y hasta cuando es de ahora mismo: cacheado dice
// que no hay uno cuando si lo hay, y el que lo lee emite otro de mas y
// apaga el que su compañero esta usando.
export const dynamic = "force-dynamic";

export default async function ImportarPadron() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puedeSinAcotar(sesion, "socios.importar")) {
    return (
      <SinPermiso
        seccion="la carga del padrón"
        detalle="Desde acá se habilita la importación del padrón de My Rotary, que es de todo el distrito y no de un club."
      />
    );
  }

  const vigente = await tokenDePadronVigente();

  return (
    <PanelDeImportacion
      vigente={
        vigente
          ? { expiraAt: vigente.expiraAt.toISOString(), nombre: vigente.nombre }
          : null
      }
      origen={process.env.NEXT_PUBLIC_SITE_URL ?? ""}
    />
  );
}

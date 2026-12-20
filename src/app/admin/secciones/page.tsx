import { puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { accesosFrescos } from "@/lib/secciones";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { PanelDeSecciones } from "@/components/admin/PanelDeSecciones";

// Se lee en cada visita: es la pantalla donde se cambia esto, y tiene
// que mostrar lo que acaba de guardarse, no lo de hace diez minutos.
export const dynamic = "force-dynamic";

export default async function SeccionesPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puedeSinAcotar(sesion, "secciones.configurar")) {
    return (
      <SinPermiso
        seccion="la configuración de las secciones"
        detalle="Acá se decide qué secciones del sitio ve todo el mundo y cuáles son solo para la familia rotaria."
      />
    );
  }

  return <PanelDeSecciones inicial={await accesosFrescos()} />;
}

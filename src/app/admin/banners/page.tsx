import { puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { bannersDelPanel } from "@/lib/banners";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { PanelDeBanners } from "@/components/admin/PanelDeBanners";

// Se lee en cada visita: el que acaba de publicar una tiene que verla
// publicada.
export const dynamic = "force-dynamic";

export default async function BannersPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  /*
   * Sin acotar: la portada es una sola y la ven los 119 clubes. Ver el
   * comentario del permiso en lib/permisos.ts.
   */
  if (!puedeSinAcotar(sesion, "banners.editar")) {
    return (
      <SinPermiso
        seccion="las publicidades"
        detalle="Acá se cargan las franjas con imagen que se ven arriba de todo en el inicio del sitio."
      />
    );
  }

  return <PanelDeBanners banners={await bannersDelPanel()} />;
}

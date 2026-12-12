import { puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { CARAS, marcasFrescas } from "@/lib/marca";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import {
  PanelDeApariencia,
  type MarcaEnPanel,
} from "@/components/admin/PanelDeApariencia";

// Sin memoria corta y en cada visita: el que acaba de subir el logo
// recarga para ver como quedo (ver marcasFrescas()).
export const dynamic = "force-dynamic";

export default async function AparienciaPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  /*
   * Sin acotar: la cara de Rotaract la ven los rotaractianos de los 119
   * clubes, asi que no es algo que decida un club.
   */
  if (!puedeSinAcotar(sesion, "apariencia.editar")) {
    return (
      <SinPermiso
        seccion="la cara del sitio"
        detalle="Acá se cargan el logo y el encabezado de la portada que ve cada rama."
      />
    );
  }

  const marcas = await marcasFrescas();
  const paraElPanel: MarcaEnPanel[] = CARAS.map((c) => ({
    cara: c.id,
    ...marcas[c.id],
  }));

  return <PanelDeApariencia marcas={paraElPanel} />;
}

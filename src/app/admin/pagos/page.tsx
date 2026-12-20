import { puede, sesionActiva } from "@/lib/admin-auth";
import { campanias } from "@/lib/campanias-base";
import { cuentasConectadas, hayAplicacion } from "@/lib/mercadopago";
import { hayClaveDePagos } from "@/lib/secreto";
import { titularDeCampania } from "@/lib/titular";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { PanelDePagos, type RifaEnPagos } from "@/components/admin/PanelDePagos";

// Se lee en cada visita: una cuenta recien conectada tiene que verse al
// volver de Mercado Pago, no dentro de diez minutos.
export const dynamic = "force-dynamic";

export default async function PagosPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puede(sesion, "pagos.ver")) {
    return (
      <SinPermiso
        seccion="cómo se cobra"
        detalle="Acá se elige si una rifa acepta Mercado Pago y en qué cuenta cae la plata."
      />
    );
  }

  const conectadas = await cuentasConectadas();

  /*
   * Solo las rifas que esta persona puede mirar. El que organiza una rifa
   * de su club tiene el permiso acotado a su campaña: no tiene por que
   * ver con que cuenta cobra el club de al lado.
   */
  const rifas: RifaEnPagos[] = (await campanias())
    .filter((c) => puede(sesion, "pagos.ver", c.slug))
    .map((c) => {
      const cuenta = conectadas.find((x) => x.titular === titularDeCampania(c.slug));
      return {
        slug: c.slug,
        nombre: c.nombreCorto,
        alias: c.cuenta.alias,
        precio: c.precioArs,
        puedeConectar: puede(sesion, "pagos.conectar", c.slug),
        cuenta: cuenta
          ? {
              apodo: cuenta.apodo,
              mpUserId: cuenta.mpUserId,
              recargoPorciento: cuenta.recargoPorciento,
              conectadaPor: cuenta.conectadaPor,
              conectadaAt: cuenta.conectadaAt.toISOString(),
            }
          : null,
      };
    });

  return (
    <PanelDePagos
      rifas={rifas}
      // Sin esto configurado en Vercel, el boton no puede funcionar. Se
      // avisa en la pantalla en vez de dejar que falle al apretarlo.
      listoParaConectar={hayAplicacion() && hayClaveDePagos()}
    />
  );
}

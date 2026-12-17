import { alcancesDe, sesionActiva } from "@/lib/admin-auth";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import {
  porAnioRotario,
  queEsperaElSocio,
  sociosDelPanel,
} from "@/lib/polioplus-socios";
import {
  PanelDePolioPlus,
  type SocioEnPanel,
} from "@/components/admin/PanelDePolioPlus";

// Se lee en cada visita: el que acaba de aceptar un comprobante tiene
// que ver la cuenta actualizada.
export const dynamic = "force-dynamic";

export default async function PolioPlusPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  /*
   * Alcanza con el permiso sobre un club, como la cola de pertenencias:
   * el que junta los comprobantes casi siempre es alguien del club.
   */
  const alcance = alcancesDe(sesion, "polioplus.socios");
  if (!alcance.todo && alcance.valores.length === 0) {
    return (
      <SinPermiso
        seccion="los socios PolioPlus"
        detalle="Acá se aprueban las inscripciones, se cargan los comprobantes y se lleva la cuenta de los 100 dólares de cada socio."
      />
    );
  }

  const socios = await sociosDelPanel(alcance.todo ? null : alcance.valores);

  const paraElPanel: SocioEnPanel[] = socios.map((s) => ({
    id: s.id,
    nombre: s.nombre,
    email: s.email,
    telefono: s.telefono,
    documento: s.documento,
    club: s.club,
    estado: s.estado,
    compromisoUsd: s.compromisoUsd,
    desde: s.creadoAt.toISOString(),
    cartaAceptada: s.cartaAceptadaAt !== null,
    decididoPor: s.decididoPor,
    notas: s.notas ?? "",
    /** Lo que le falta hacer al club. Es lo que abre la ficha. */
    espera: queEsperaElSocio(s),
    anios: porAnioRotario(s),
    aportes: s.aportes.map((a) => ({
      id: a.id,
      fecha: a.fecha.toISOString(),
      montoArs: a.montoArs,
      montoUsd: a.montoUsd,
      aceptado: a.aceptado,
      cargadoPor: a.cargadoPor,
      nota: a.nota,
      tieneComprobante: a.comprobanteMime !== null,
    })),
    envios: s.envios.map((e) => ({
      id: e.id,
      anioRotario: e.anioRotario,
      montoUsd: e.montoUsd,
      enviadoPor: e.enviadoPor,
      recibido: e.recibidoAt !== null,
      entregado: e.entregadoAt !== null,
    })),
  }));

  return (
    <PanelDePolioPlus
      socios={paraElPanel}
      clubes={alcance.todo ? null : alcance.valores}
    />
  );
}

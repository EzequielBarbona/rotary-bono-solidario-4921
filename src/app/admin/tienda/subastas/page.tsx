import { alcancesDe, puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { TITULAR_DISTRITO, titularDeClub } from "@/lib/titular";
import { vendedoresDelPanel } from "@/lib/tienda";
import {
  adjudicar,
  ofertasDelPanel,
  reglasDe,
  subastasDelPanel,
} from "@/lib/subastas";
import { formatArtDayTime, paraInputFecha, paraInputHora } from "@/lib/dates";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import {
  PanelDeSubastas,
  type SubastaEnPanel,
} from "@/components/admin/PanelDeSubastas";

// Se lee en cada visita: una oferta puede entrar en cualquier momento, y
// un panel de hace diez minutos muestra la subasta abierta cuando ya
// cerro sola.
export const dynamic = "force-dynamic";

export default async function SubastasPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puedeSinAcotar(sesion, "tienda.ver")) {
    return (
      <SinPermiso
        seccion="las subastas"
        detalle="Acá se cargan las subastas de cada club y se cierran."
      />
    );
  }

  // Igual que los productos: el permiso esta acotado al club, y el que lo
  // tiene sin acotar es quien coordina la tienda desde el distrito.
  const alcance = alcancesDe(sesion, "tienda.subastas");
  const titulares = alcance.todo
    ? null
    : alcance.valores.map((club) => titularDeClub(club) as string);

  const [subastas, vendedores] = await Promise.all([
    subastasDelPanel(titulares),
    vendedoresDelPanel(),
  ]);

  const porTitular = new Map(vendedores.map((v) => [v.titular, v]));

  const paraElPanel: SubastaEnPanel[] = await Promise.all(
    subastas.map(async (s) => {
      const ofertas = await ofertasDelPanel(s.id);
      const validas = ofertas.filter((o) => !o.anulada);
      return {
        id: s.id,
        slug: s.slug,
        titular: s.titular,
        vendedor: porTitular.get(s.titular)?.nombre ?? s.titular,
        titulo: s.titulo,
        descripcion: s.descripcion ?? "",
        destino: s.destino ?? "",
        modalidad: s.modalidad,
        estado: s.estado,
        baseArs: s.baseArs,
        reservaArs: s.reservaArs,
        compraYaArs: s.compraYaArs,
        incrementoArs: s.incrementoArs,
        pisoArs: s.pisoArs,
        bajaCadaMin: s.bajaCadaMin,
        bajaArs: s.bajaArs,
        unidades: s.unidades,
        fechaAbre: paraInputFecha(s.abreAt),
        horaAbre: paraInputHora(s.abreAt),
        fechaCierra: paraInputFecha(s.cierraAt),
        horaCierra: paraInputHora(s.cierraAt),
        comoSeEntrega: s.comoSeEntrega ?? "",
        fotos: s.fotos.map((f) => ({ url: f.url, alt: f.alt ?? "" })),
        // El huso se resuelve en el servidor, como en el calendario.
        cuando: `${s.estado === "PUBLICADA" ? "cierra el" : "cerraba el"} ${formatArtDayTime(s.cierraAt)}`,
        ofertas: ofertas.map((o) => ({
          id: o.id,
          montoArs: o.montoArs,
          nombre: o.nombre,
          email: o.email,
          telefono: o.telefono,
          documento: o.documento,
          mensaje: o.mensaje ?? "",
          anulada: o.anulada,
          motivoAnulada: o.motivoAnulada ?? "",
          ganadora: o.ganadora,
          aPagarArs: o.aPagarArs,
          cuando: formatArtDayTime(o.creadaAt),
        })),
        mejorArs: validas.length > 0 ? Math.max(...validas.map((o) => o.montoArs)) : null,
        /*
         * Quien ganaria si se adjudicara ahora. Se calcula con la misma
         * funcion que usa la ruta al adjudicar de verdad, asi el club ve
         * antes de apretar lo que va a quedar guardado.
         */
        resultado:
          s.estado === "CERRADA"
            ? adjudicar(
                reglasDe(s),
                ofertas.map((o) => ({
                  id: o.id,
                  montoArs: o.montoArs,
                  creadaAt: o.creadaAt,
                  anulada: o.anulada,
                }))
              )
            : null,
      };
    })
  );

  // Un club desactivado no se ofrece: lo que cargue ahi no se va a poder
  // publicar igual.
  const elegibles = vendedores
    .filter((v) => v.activo)
    .filter((v) => (titulares ? titulares.includes(v.titular) : true))
    .filter((v) => v.titular !== TITULAR_DISTRITO || puedeSinAcotar(sesion, "tienda.subastas"))
    .map((v) => ({ titular: v.titular, nombre: v.nombre }));

  return <PanelDeSubastas subastas={paraElPanel} vendedores={elegibles} />;
}

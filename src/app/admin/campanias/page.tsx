import { alcancesDe, puede, puedeSobreTitular, sesionActiva } from "@/lib/admin-auth";
import { CAMPANIAS } from "@/lib/campanias";
import {
  campaniasDelPanel,
  faltaParaPublicar,
  filaACampania,
  numerosPorCampania,
  organizaDe,
} from "@/lib/campanias-base";
import { DISTRICT_CLUBS } from "@/lib/clubs";
import { paraInputFecha, paraInputHora } from "@/lib/dates";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { PanelDeCampanias, type FilaEnPanel } from "@/components/admin/PanelDeCampanias";

// Se lee en cada visita: el que acaba de dar de alta una rifa tiene que
// verla en la lista, no dentro de diez minutos.
export const dynamic = "force-dynamic";

export default async function CampaniasPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  /*
   * `puede()` sin acotar a nada: alcanza con poder sobre algun club. El
   * que puede sobre uno solo entra y ve las de su club, que es justo el
   * caso para el que se hizo esta pantalla.
   */
  if (!puede(sesion, "campanias.editar")) {
    return (
      <SinPermiso
        seccion="las campañas de bonos"
        detalle="Acá se dan de alta las rifas: el premio, el precio, la numeración y la cuenta donde se transfiere."
      />
    );
  }

  const alcance = alcancesDe(sesion, "campanias.editar");
  const filas = await campaniasDelPanel({ todo: alcance.todo, clubes: alcance.valores });
  const numeros = await numerosPorCampania(filas.map((f) => f.slug));

  const paraElPanel: FilaEnPanel[] = filas.map((f) => {
    // Pasa por filaACampania para que la ruta y las listas se lean igual
    // que en el sitio: un solo lugar que sabe armarlas.
    const campania = filaACampania(f);
    const cuenta = numeros.get(f.slug) ?? { total: 0, vendidos: 0 };
    return {
      id: f.id,
      slug: f.slug,
      ruta: campania.ruta,
      titulo: f.titulo,
      nombreCorto: f.nombreCorto,
      bajada: f.bajada,
      premio: f.premio,
      premioDetalle: f.premioDetalle ?? "",
      precioArs: f.precioArs,
      documento: campania.documento,
      pideClub: f.pideClub,
      totalNumeros: f.totalNumeros,
      primerNumero: f.primerNumero,
      digitos: f.digitos,
      /*
       * La fecha se parte en dia y hora **en el servidor**, con el huso
       * argentino. Mandada en ISO y partida por el navegador, el
       * formulario mostraria la hora del telefono de quien edita: alguien
       * de vacaciones en otro huso veria, y guardaria, una hora corrida.
       */
      fechaCierre: f.cierreAt ? paraInputFecha(f.cierreAt) : "",
      horaCierre: f.cierreAt ? paraInputHora(f.cierreAt) : "",
      sorteo: f.sorteo ?? "",
      cuentaTitular: f.cuentaTitular,
      cuentaCbu: f.cuentaCbu,
      cuentaAlias: f.cuentaAlias,
      cuentaCuit: f.cuentaCuit ?? "",
      cuentaNumero: f.cuentaNumero ?? "",
      soporte: campania.soporte,
      fotos: campania.fotos ?? [],
      logos: campania.instituciones,
      paletaFondo: f.paletaFondo,
      paletaTexto: f.paletaTexto,
      paletaAcento: f.paletaAcento,
      paletaAcentoTexto: f.paletaAcentoTexto,
      publicada: f.publicada,
      organiza: organizaDe(f.titular),
      vendidos: cuenta.vendidos,
      numerosEnLaBase: cuenta.total,
      falta: faltaParaPublicar(f),
      puedeEditar: puedeSobreTitular(sesion, "campanias.editar", f.titular),
      puedePublicar: puedeSobreTitular(sesion, "campanias.publicar", f.titular),
    };
  });

  /*
   * Los clubes que se le ofrecen al dar de alta. Acotado, los suyos; sin
   * acotar es el distrito y se le ofrece la lista del padron, porque el
   * distrito carga la rifa de cualquier club que se lo pida.
   */
  const clubes = alcance.todo ? DISTRICT_CLUBS : alcance.valores;

  return (
    <PanelDeCampanias
      campanias={paraElPanel}
      fijas={CAMPANIAS.map((c) => ({ nombreCorto: c.nombreCorto, ruta: c.ruta }))}
      clubes={clubes}
      puedeDistrito={alcance.todo}
      puedeCrear={clubes.length > 0 || alcance.todo}
    />
  );
}

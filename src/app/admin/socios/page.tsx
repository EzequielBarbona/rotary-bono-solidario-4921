import { alcancesDe, puede, sesionActiva } from "@/lib/admin-auth";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import {
  clubesConSusNumeros,
  clubesDelAlcance,
  fichasDeSocios,
  puedoMirarElClub,
} from "@/lib/socios-panel";
import { ListaDeSocios, TableroDeClubes } from "@/components/admin/PanelDeSocios";

// Lo que se mira acá cambia todo el tiempo: alguien se crea la cuenta, a
// alguien le confirman el club. Una pantalla cacheada muestra el padrón
// de ayer y se lee como que el sitio no se enteró.
export const dynamic = "force-dynamic";

export default async function SociosPanel({
  searchParams,
}: PageProps<"/admin/socios">) {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puede(sesion, "socios.ver")) {
    return (
      <SinPermiso
        seccion="los socios del distrito"
        detalle="Acá está el padrón de My Rotary cruzado con las cuentas del sitio."
      />
    );
  }

  const clubes = clubesDelAlcance(alcancesDe(sesion, "socios.ver"));

  const { club, buscar } = await searchParams;
  const clubPedido = typeof club === "string" ? club : undefined;
  const buscado = typeof buscar === "string" ? buscar.trim() : "";

  /*
   * El club llega por la URL, así que se chequea contra el alcance acá y
   * no solo al armar la consulta: sin esto, el presidente de un club
   * leería el padrón de otro pegando un nombre en la barra de
   * direcciones. Se contesta como si no existiera, que es lo que hace el
   * comprobante de un aporte PolioPlus.
   */
  if (clubPedido && !puedoMirarElClub(clubes, clubPedido)) {
    return (
      <SinPermiso
        seccion={`los socios de ${clubPedido}`}
        detalle="Tu permiso cubre otros clubes."
      />
    );
  }

  if (!clubPedido && !buscado) {
    return (
      <TableroDeClubes clubes={await clubesConSusNumeros(clubes)} buscar="" />
    );
  }

  const { fichas, hayMas } = await fichasDeSocios({
    clubes,
    club: clubPedido,
    buscar: buscado || undefined,
  });

  return (
    <ListaDeSocios
      titulo={clubPedido ?? `Resultados de “${buscado}”`}
      fichas={fichas}
      hayMas={hayMas}
      buscar={buscado}
    />
  );
}

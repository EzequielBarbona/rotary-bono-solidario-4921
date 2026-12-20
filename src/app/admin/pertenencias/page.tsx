import { alcancesDe, puede, sesionActiva } from "@/lib/admin-auth";
import { formatArtDiaLargo } from "@/lib/dates";
import { comoSePresenta, pendientes, ultimasDecididas } from "@/lib/pertenencia";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import {
  ColaDePertenencias,
  type EnLaCola,
} from "@/components/admin/ColaDePertenencias";

// Se lee en cada visita: el que acaba de confirmar a alguien tiene que
// verlo abajo, y el que entra tiene que ver lo que llego hace un minuto.
export const dynamic = "force-dynamic";

export default async function PertenenciasPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puede(sesion, "socios.verificar")) {
    return (
      <SinPermiso
        seccion="las pertenencias por confirmar"
        detalle="Acá se aprueba o se rechaza el club que alguien declaró al crearse la cuenta."
      />
    );
  }

  const { todo, valores } = alcancesDe(sesion, "socios.verificar");
  const clubes = todo ? null : valores;

  const [cola, decididas] = await Promise.all([
    pendientes(clubes),
    ultimasDecididas(clubes),
  ]);

  const anioActual = new Date().getUTCFullYear();
  const paraElPanel = (f: Awaited<ReturnType<typeof pendientes>>[number]): EnLaCola => ({
    id: f.id,
    nombre: f.nombre,
    email: f.email,
    quienDice: comoSePresenta({
      rama: f.rama,
      vinculo: f.vinculo,
      club: f.club,
      estado: f.vinculoEstado as EnLaCola["estado"],
    }),
    estado: f.vinculoEstado as EnLaCola["estado"],
    // Las fechas se arman en el servidor y con huso argentino, como las
    // del calendario: si las armara el navegador, el que mira desde
    // otro huso veria otro dia.
    desde: formatArtDiaLargo(f.creadoAt, anioActual),
    decidio: f.verificadoPor,
    cuando: f.verificadoAt ? formatArtDiaLargo(f.verificadoAt, anioActual) : null,
  });

  return (
    <ColaDePertenencias
      cola={cola.map(paraElPanel)}
      decididas={decididas.map(paraElPanel)}
      /*
       * Cuantos clubes le tocan. La pantalla lo dice cuando es un
       * puñado: una cola vacia no quiere decir lo mismo si alguien mira
       * un club que si mira los 119, y sin eso el presidente de un club
       * cree que el panel esta roto.
       */
      clubes={clubes}
    />
  );
}

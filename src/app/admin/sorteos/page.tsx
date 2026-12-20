import { alcancesDe, puede, sesionActiva } from "@/lib/admin-auth";
import { campanias } from "@/lib/campanias-base";
import {
  duenioDelNumero,
  numeroPropuesto,
  proponerGanador,
  sorteosDe,
} from "@/lib/sorteos";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { PanelDeSorteos, type SorteoEnPanel } from "@/components/admin/PanelDeSorteos";

// Se lee en cada visita, y de paso es lo que dispara la consulta a la
// loteria: el dia del sorteo, el que abre esta pantalla es el que trae el
// extracto. No hay cron en Vercel.
export const dynamic = "force-dynamic";

export default async function SorteosPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  const puedeConfigurar = puede(sesion, "sorteo.configurar");
  const puedePublicar = puede(sesion, "sorteo.publicar");
  if (!puedeConfigurar && !puedePublicar) {
    return (
      <SinPermiso
        seccion="los sorteos"
        detalle="Acá se dice por qué lotería se sortea cada rifa y se publica el número ganador."
      />
    );
  }

  const config = alcancesDe(sesion, "sorteo.configurar");
  const publica = alcancesDe(sesion, "sorteo.publicar");

  const todas = await campanias();
  const mias = todas.filter(
    (c) =>
      config.todo ||
      publica.todo ||
      config.valores.includes(c.slug) ||
      publica.valores.includes(c.slug)
  );

  const filas = await sorteosDe(mias.map((c) => c.slug));

  const paraElPanel: SorteoEnPanel[] = [];
  for (const campania of mias) {
    const guardado = filas.get(campania.slug) ?? null;

    /*
     * Preguntarle a la loteria al dibujar. `proponerGanador()` tiene su
     * propio techo —no vuelve a preguntar antes de diez minutos y no
     * pregunta antes del dia del sorteo—, asi que abrir el panel diez
     * veces por hora es una consulta, no diez.
     */
    const fila = guardado ? await proponerGanador(guardado) : null;

    // De quien es el numero que propone la loteria. Se busca solo cuando
    // hay propuesta y todavia no se publico: es la pregunta que el que
    // confirma necesita contestada antes de apretar.
    const propuesto = fila ? numeroPropuesto(fila) : null;
    const duenio =
      fila && propuesto && !fila.publicadoAt
        ? await duenioDelNumero(campania.slug, propuesto)
        : null;

    const publicadoDe =
      fila?.publicadoAt && fila.numero
        ? await duenioDelNumero(campania.slug, fila.numero)
        : null;

    paraElPanel.push({
      slug: campania.slug,
      nombreCorto: campania.nombreCorto,
      ruta: campania.ruta,
      digitos: campania.digitos,
      primerNumero: campania.primerNumero,
      totalNumeros: campania.totalNumeros,
      sorteoTexto: campania.sorteo ?? "",
      loteria: fila?.loteria ?? "ciudad",
      modalidad: fila?.modalidad ?? "",
      fecha: fila?.fecha ?? "",
      cifras: fila?.cifras ?? campania.digitos,
      configurado: Boolean(fila),
      sorteoNumero: fila?.sorteoNumero ?? null,
      cabeza: fila?.cabeza ?? null,
      propuesto,
      // El telefono del ganador va a la pantalla del panel, que tiene
      // sesion y permiso delicado: es con lo que se le avisa por
      // WhatsApp, que es como se avisa de verdad.
      duenio: duenio
        ? { nombre: duenio.nombre, telefono: duenio.telefono, club: duenio.club, mostrado: duenio.mostrado }
        : null,
      publicado:
        fila?.publicadoAt && fila.numero
          ? {
              numero: fila.numero,
              ganador: fila.ganadorMostrado,
              nombre: publicadoDe?.nombre ?? null,
              telefono: publicadoDe?.telefono ?? null,
              cuando: fila.publicadoAt.toISOString(),
              quien: fila.publicadoPor ?? "",
            }
          : null,
      puedeConfigurar: puede(sesion, "sorteo.configurar", campania.slug),
      puedePublicar: puede(sesion, "sorteo.publicar", campania.slug),
    });
  }

  return <PanelDeSorteos sorteos={paraElPanel} />;
}

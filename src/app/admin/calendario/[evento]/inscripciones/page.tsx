import { notFound } from "next/navigation";
import { puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { eventoDeSlug } from "@/lib/calendario";
import { formatArtDayTime } from "@/lib/dates";
import {
  inscripcionesDeEvento,
  liberarInscripcionesVencidas,
  queEsperaLaInscripcion,
} from "@/lib/inscripciones";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { VolverA } from "@/components/VolverA";
import {
  PanelDeInscripciones,
  type InscriptoEnPanel,
} from "@/components/admin/PanelDeInscripciones";

// Se lee en cada visita: el que acaba de confirmar un pago tiene que
// verlo en la lista, y el dia del evento la lista se mira parado en la
// puerta mientras entra gente.
export const dynamic = "force-dynamic";

export default async function InscripcionesPanel({
  params,
}: PageProps<"/admin/calendario/[evento]/inscripciones">) {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puedeSinAcotar(sesion, "calendario.inscripciones")) {
    return (
      <SinPermiso
        seccion="los anotados a un evento"
        detalle="Acá está la lista de inscriptos, con los pagos y el control de la puerta."
      />
    );
  }

  const { evento: slug } = await params;
  const evento = await eventoDeSlug(slug);
  if (!evento) notFound();

  // Antes de contar, soltar los lugares de los que empezaron a pagar por
  // Mercado Pago y no volvieron: no hay cron en Vercel.
  await liberarInscripcionesVencidas();
  const filas = await inscripcionesDeEvento(evento.id);

  const paraElPanel: InscriptoEnPanel[] = filas.map((i) => ({
    id: i.id,
    nombre: i.nombre,
    email: i.email,
    telefono: i.telefono,
    documento: i.documento,
    club: i.club,
    respuesta: i.respuesta,
    cantidad: i.cantidad,
    totalArs: i.totalArs,
    estado: i.estado,
    medioPago: i.medioPago,
    codigo: i.codigo,
    tieneComprobante: Boolean(i.receiptMimeType),
    acreditada: Boolean(i.acreditadaAt),
    notasInternas: i.notasInternas ?? "",
    // La fecha se arma en el servidor con el huso argentino, como en el
    // resto del panel: partida en el navegador mostraria la hora del
    // telefono de quien mira.
    cuando: formatArtDayTime(i.creadoAt),
    espera: queEsperaLaInscripcion(i),
  }));

  return (
    <>
      {/* La solapa "Calendario" queda encendida y por eso nadie la aprieta
          para volver: lo unico que esta pantalla ofrecia era el link al
          evento publico, que saca del panel. */}
      <VolverA href="/admin/calendario" texto="Todos los eventos" />
      <PanelDeInscripciones
        eventoSlug={evento.slug}
        eventoTitulo={evento.titulo}
        inscriptos={paraElPanel}
        cupo={evento.cupo}
        puedeTocar={puedeSinAcotar(sesion, "calendario.inscripciones")}
      />
    </>
  );
}

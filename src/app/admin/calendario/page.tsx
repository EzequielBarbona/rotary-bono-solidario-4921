import { puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { eventosDelPanel, yaPaso } from "@/lib/calendario";
import {
  formatArtDiaLargo,
  paraInputFecha,
  paraInputHora,
} from "@/lib/dates";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { PanelDeCalendario, type EventoEnPanel } from "@/components/admin/PanelDeCalendario";

// Se lee en cada visita: el que acaba de cargar un evento tiene que verlo
// en la lista, no dentro de diez minutos.
export const dynamic = "force-dynamic";

export default async function CalendarioPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puedeSinAcotar(sesion, "calendario.ver")) {
    return (
      <SinPermiso
        seccion="el calendario"
        detalle="Acá se cargan los eventos y las fechas importantes del distrito."
      />
    );
  }

  const eventos = await eventosDelPanel();

  /*
   * Cuantos pedidos eligieron retirar en cada evento. Se cuenta en una
   * sola consulta y no uno por uno: son pocos eventos, pero el panel se
   * abre seguido y no hace falta una consulta por fila.
   */
  const porEvento = await prisma.pedidoTienda.groupBy({
    by: ["eventoId"],
    where: { eventoId: { not: null } },
    _count: { _all: true },
  });
  const pedidos = new Map(porEvento.map((p) => [p.eventoId, p._count._all]));

  const anioActual = new Date().getUTCFullYear();

  /*
   * Las fechas se parten en dia y hora **en el servidor**, con el huso
   * argentino. Si se mandaran como ISO y las partiera el navegador, el
   * formulario mostraria la hora del telefono de quien edita: alguien de
   * vacaciones en otro huso veria, y guardaria, una hora corrida.
   */
  const paraElPanel: EventoEnPanel[] = eventos.map((e) => ({
    id: e.id,
    slug: e.slug,
    titulo: e.titulo,
    descripcion: e.descripcion,
    fechaInicio: paraInputFecha(e.inicioAt),
    horaInicio: e.todoElDia ? "" : paraInputHora(e.inicioAt),
    fechaFin: e.finAt ? paraInputFecha(e.finAt) : "",
    horaFin: e.finAt && !e.todoElDia ? paraInputHora(e.finAt) : "",
    todoElDia: e.todoElDia,
    lugar: e.lugar ?? "",
    direccion: e.direccion ?? "",
    localidad: e.localidad ?? "",
    provincia: e.provincia ?? "",
    habilitaRetiro: e.habilitaRetiro,
    fechaRetiroHasta: e.retiroHastaAt ? paraInputFecha(e.retiroHastaAt) : "",
    ramas: e.ramas,
    tipo: e.tipo,
    modalidad: e.modalidad,
    enlace: e.enlace ?? "",
    cronograma: e.cronograma.map((r) => ({
      fecha: paraInputFecha(r.desdeAt),
      hora: paraInputHora(r.desdeAt),
      horaFin: r.hastaAt ? paraInputHora(r.hastaAt) : "",
      titulo: r.titulo,
      detalle: r.detalle ?? "",
    })),
    publicado: e.publicado,
    cuando: formatArtDiaLargo(e.inicioAt, anioActual),
    yaPaso: yaPaso(e),
    pedidos: pedidos.get(e.id) ?? 0,
  }));

  return (
    <PanelDeCalendario
      eventos={paraElPanel}
      puedeEditar={puedeSinAcotar(sesion, "calendario.editar")}
      puedePublicar={puedeSinAcotar(sesion, "calendario.publicar")}
    />
  );
}

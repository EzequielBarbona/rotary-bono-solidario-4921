import { prisma } from "@/lib/prisma";
import { puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { distintivosDelPanel } from "@/lib/distintivos";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import {
  PanelDeDistintivos,
  type DistintivoEnPanel,
  type PuestoEnPanel,
} from "@/components/admin/PanelDeDistintivos";

// Se lee en cada visita: el que acaba de poner una chapita tiene que
// verla puesta.
export const dynamic = "force-dynamic";

export default async function DistintivosPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  /*
   * Sin acotar: una chapita descuenta en la tienda de todos los clubes,
   * asi que un club que pudiera crear la suya estaria haciendo un
   * descuento sobre lo que venden los demas.
   */
  if (!puedeSinAcotar(sesion, "distintivos.editar")) {
    return (
      <SinPermiso
        seccion="los distintivos"
        detalle="Acá se crean las chapitas del perfil, se les pone a quién corresponde y se dice cuánto descuentan en la tienda."
      />
    );
  }

  const [chapitas, puestas] = await Promise.all([
    distintivosDelPanel(),
    prisma.distintivoUsuario.findMany({
      take: 300,
      orderBy: { desdeAt: "desc" },
      select: {
        id: true,
        desdeAt: true,
        hastaAt: true,
        puestoPor: true,
        nota: true,
        distintivo: { select: { slug: true, nombre: true } },
        usuario: { select: { id: true, nombre: true, email: true, club: true } },
      },
    }),
  ]);

  const paraElPanel: DistintivoEnPanel[] = chapitas.map((c) => ({
    id: c.id,
    slug: c.slug,
    nombre: c.nombre,
    detalle: c.detalle ?? "",
    color: c.color,
    icono: c.icono,
    descuentoPorciento: c.descuentoPorciento,
    activo: c.activo,
    orden: c.orden,
    cuantos: c._count.otorgados,
  }));

  const puestasEnPanel: PuestoEnPanel[] = puestas.map((p) => ({
    id: p.id,
    slug: p.distintivo.slug,
    distintivo: p.distintivo.nombre,
    usuarioId: p.usuario.id,
    persona: p.usuario.nombre,
    email: p.usuario.email,
    club: p.usuario.club,
    desde: p.desdeAt.toISOString(),
    hasta: p.hastaAt ? p.hastaAt.toISOString() : null,
    puestoPor: p.puestoPor,
    nota: p.nota,
  }));

  return <PanelDeDistintivos chapitas={paraElPanel} puestas={puestasEnPanel} />;
}

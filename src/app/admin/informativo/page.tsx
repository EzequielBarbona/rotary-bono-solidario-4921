import { puede, sesionActiva } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { ListaEdiciones, type EdicionEnLaLista } from "@/components/admin/ListaEdiciones";

// Se lee en cada visita: si otra persona del comité acaba de guardar, hay
// que verlo al recargar y no dentro de diez minutos.
export const dynamic = "force-dynamic";

export default async function InformativoPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puede(sesion, "informativo.ver")) {
    return (
      <SinPermiso
        seccion="el Informativo"
        detalle="Acá se arman las ediciones del Informativo del comité: los textos, las fotos y los números del mes."
      />
    );
  }

  const filas = await prisma.informativoEdicion.findMany({
    orderBy: { slug: "desc" },
    select: {
      slug: true,
      numero: true,
      periodo: true,
      titulo: true,
      estado: true,
      editadoPor: true,
      editadoAt: true,
      _count: { select: { filas: true, proyectos: true } },
    },
  });

  const ediciones: EdicionEnLaLista[] = filas.map((f) => ({
    slug: f.slug,
    numero: f.numero,
    periodo: f.periodo,
    titulo: f.titulo,
    estado: f.estado === "publicada" ? "publicada" : "borrador",
    clubes: f._count.filas,
    proyectos: f._count.proyectos,
    editadoPor: f.editadoPor,
    editadoAt: f.editadoAt.toISOString(),
  }));

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-10 flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold text-rotary-ink">Informativo</h1>
        <p className="text-sm text-rotary-ink/60">
          Cada edición se arma acá: se sube la planilla de contribuciones y la revista calcula
          sola las tablas, los podios y el acumulado. Lo único que se escribe son los textos y
          las fotos.
        </p>
      </div>

      <ListaEdiciones ediciones={ediciones} puedeEditar={puede(sesion, "informativo.editar")} />
    </main>
  );
}

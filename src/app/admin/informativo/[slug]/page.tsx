import Link from "next/link";
import { notFound } from "next/navigation";
import { puede, sesionActiva } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { EditorEdicion } from "@/components/admin/EditorEdicion";
import { edicionPorSlug, integrantesFrescos } from "@/lib/informativo-datos";
import type { DatosEdicion, IntegranteForm } from "@/lib/informativo-formulario";

export const dynamic = "force-dynamic";

export default async function EdicionDelPanel({
  params,
}: PageProps<"/admin/informativo/[slug]">) {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puede(sesion, "informativo.ver")) {
    return (
      <SinPermiso
        seccion="el Informativo"
        detalle="Acá se arman las ediciones del Informativo del comité."
      />
    );
  }

  const { slug } = await params;
  const e = await prisma.informativoEdicion.findUnique({
    where: { slug },
    include: {
      notas: { orderBy: { orden: "asc" }, include: { firmas: { orderBy: { orden: "asc" } } } },
      proyectos: { orderBy: { orden: "asc" }, include: { fotos: { orderBy: { orden: "asc" } } } },
      subvenciones: { orderBy: { orden: "asc" } },
      placas: { orderBy: { orden: "asc" } },
      _count: { select: { filas: true } },
    },
  });
  if (!e) notFound();

  /*
   * Los montos vuelven a texto para el formulario y no a number: un campo
   * numerico que arranca en 0 hace que alguien publique "US$ 0" sin
   * haberlo escrito, y vacio tiene que poder significar "no lo sé".
   */
  const monto = (d: { toString(): string } | null) => (d === null ? "" : d.toString());

  const inicial: DatosEdicion = {
    slug: e.slug,
    numero: e.numero,
    periodo: e.periodo,
    lapso: e.lapso,
    titulo: e.titulo,
    bajada: e.bajada,
    anioRotario: e.anioRotario,
    corte: e.corte.toISOString().slice(0, 10),
    fotoTapa: e.fotoTapa,
    fotoTapaPie: e.fotoTapaPie,
    enEstaEdicion: e.enEstaEdicion ?? "",
    secciones: e.secciones ?? "",
    estado: e.estado === "publicada" ? "publicada" : "borrador",
    clubesCargados: e._count.filas,
    archivo: e.archivo,
    notas: e.notas.map((n) => ({
      titulo: n.titulo,
      bajada: n.bajada ?? "",
      cuerpo: n.cuerpo,
      firmas: n.firmas.map((f) => ({ nombre: f.nombre, cargo: f.cargo ?? "" })),
    })),
    proyectos: e.proyectos.map((p) => ({
      titulo: p.titulo,
      bajada: p.bajada ?? "",
      subvencion: p.subvencion ?? "",
      montoUsd: monto(p.montoUsd),
      tipo: p.tipo ?? "",
      club: p.club,
      localidad: p.localidad ?? "",
      socios: p.socios ?? "",
      donante: p.donante ?? "",
      comision: p.comision ?? "",
      cuerpo: p.cuerpo,
      contacto: p.contacto ?? "",
      fotos: p.fotos.map((f) => ({ url: f.url, pie: f.pie ?? "" })),
    })),
    subvenciones: e.subvenciones.map((s) => ({
      numero: s.numero,
      club: s.club,
      montoUsd: monto(s.montoUsd),
    })),
    placas: e.placas.map((p) => ({
      imagen: p.imagen,
      texto: p.texto,
      enlace: p.enlace ?? "",
    })),
  };

  /*
   * La edicion entera, con las filas de la planilla: es lo que el
   * formulario necesita para dibujar la revista al lado con numeros de
   * verdad. Pasa por conBorradores porque esta se esta escribiendo.
   */
  const guardada = await edicionPorSlug(slug, { conBorradores: true });
  if (!guardada) notFound();

  const equipoInicial: IntegranteForm[] = (
    await integrantesFrescos(e.anioRotario)
  ).map((i) => ({
    nombre: i.nombre,
    cargo: i.cargo ?? "",
    subcomite: i.subcomite ?? "",
    club: i.club ?? "",
    foto: i.foto ?? "",
    detalle: i.detalle ?? "",
  }));

  const puedeEditar = puede(sesion, "informativo.editar");

  return (
    <main className="flex-1 max-w-[110rem] w-full mx-auto px-4 py-10 flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href="/admin/informativo" className="text-sm text-rotary-azure-dark font-semibold">
          ← Todas las ediciones
        </Link>
        <h1 className="text-2xl font-extrabold text-rotary-ink">
          Informativo n.º {e.numero} · {e.periodo}
        </h1>
      </div>

      {puedeEditar ? (
        <EditorEdicion
          inicial={inicial}
          guardada={guardada}
          equipoInicial={equipoInicial}
          puedeImportar={puede(sesion, "informativo.importar")}
          puedePublicar={puede(sesion, "informativo.publicar")}
        />
      ) : (
        <p className="text-sm text-rotary-ink/75">
          Podés leer esta edición pero no modificarla.{" "}
          <Link href={`/admin/informativo/${e.slug}/vista`} className="underline font-semibold">
            Verla como queda publicada
          </Link>
          .
        </p>
      )}
    </main>
  );
}

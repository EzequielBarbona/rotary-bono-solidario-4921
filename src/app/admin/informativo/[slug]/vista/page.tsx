import { notFound } from "next/navigation";
import { puede, sesionActiva } from "@/lib/admin-auth";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { VolverA } from "@/components/VolverA";
import { RevistaEdicion } from "@/components/informativo/RevistaEdicion";
import { edicionPorSlug, edicionesPublicadas } from "@/lib/informativo-datos";

/*
 * La vista previa de una edicion, incluso en borrador.
 *
 * Vive bajo /admin y no bajo /informativo con un "?vista=previa" por una
 * razon concreta: leer la query convierte la pagina publica en dinamica y
 * le saca el cacheado a todas las visitas del distrito, para que una
 * persona del comite pueda mirar un borrador.
 *
 * Dibuja con el mismo componente que la pagina publica. Una vista previa
 * que se dibuja distinto de lo que se publica no sirve para decidir si
 * publicar.
 */
export const dynamic = "force-dynamic";

export default async function VistaPrevia({
  params,
}: PageProps<"/admin/informativo/[slug]/vista">) {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;
  if (!puede(sesion, "informativo.ver")) {
    return (
      <SinPermiso
        seccion="el Informativo"
        detalle="Acá se miran las ediciones antes de publicarlas."
      />
    );
  }

  const { slug } = await params;
  const e = await edicionPorSlug(slug, { conBorradores: true });
  if (!e) notFound();

  const otras = (await edicionesPublicadas()).filter((x) => x.slug !== e.slug);

  return (
    <>
      {/* La salida va afuera del cartel de borrador y no adentro. Estaba
          adentro, asi que una edicion ya publicada se miraba y no se
          volvia: se entra desde "Ver como queda" y no habia vuelta. */}
      <VolverA href={`/admin/informativo/${e.slug}`} texto="Volver a editarlo" />
      {e.estado !== "publicada" && (
        <p className="bg-amber-500 text-rotary-ink px-4 py-2.5 text-center text-sm font-semibold">
          Es un borrador: así va a quedar cuando lo publiques. Todavía no lo ve nadie más.
        </p>
      )}
      <main className="flex-1 flex flex-col">
        {/* El del panel y no el publico: asi el borrador tambien se baja. */}
        <RevistaEdicion
          e={e}
          otras={otras}
          pdf={`/admin/informativo/${e.slug}/revista.pdf`}
        />
      </main>
    </>
  );
}

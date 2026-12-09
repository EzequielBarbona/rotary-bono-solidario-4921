import { notFound } from "next/navigation";
import { RevistaEdicion } from "@/components/informativo/RevistaEdicion";
import { edicionPorSlug, edicionesPublicadas } from "@/lib/informativo-datos";

/*
 * Una edicion del Informativo, tal como la ve el distrito.
 *
 * La pagina no "maqueta" una revista: la calcula. Todo lo que se ve sale
 * de los dos informes de la edicion —el corte de este mes y el del mes
 * pasado— menos los textos y las fotos, que son lo unico que alguien
 * escribe.
 *
 * El dibujo esta en RevistaEdicion porque la vista previa del panel usa
 * exactamente el mismo componente.
 *
 * Se rearma cada diez minutos en vez de quedar congelada en el build.
 * Antes era `force-static` porque las ediciones estaban escritas en el
 * codigo y la unica forma de que cambiaran era un deploy. Ahora las carga
 * una persona desde el panel, y una edicion recien publicada que no
 * aparece hasta el proximo deploy es una edicion que no se publico. Al
 * publicar, el panel pide la revalidacion de estas rutas, asi que en la
 * practica aparece enseguida; los diez minutos son la red de abajo.
 */
export const revalidate = 600;

export async function generateStaticParams() {
  const todas = await edicionesPublicadas();
  return todas.map((e) => ({ edicion: e.slug }));
}

export async function generateMetadata({ params }: PageProps<"/informativo/[edicion]">) {
  const { edicion } = await params;
  const e = await edicionPorSlug(edicion);
  if (!e) return {};
  const titulo = `${e.titulo} · Informativo del Distrito 4921`;
  return {
    title: titulo,
    description: e.bajada,
    openGraph: { type: "article" as const, locale: "es_AR", title: titulo, description: e.bajada },
  };
}

export default async function EdicionPage({ params }: PageProps<"/informativo/[edicion]">) {
  const { edicion } = await params;
  const e = await edicionPorSlug(edicion);
  if (!e) notFound();

  const otras = (await edicionesPublicadas()).filter((x) => x.slug !== e.slug);
  return <RevistaEdicion e={e} otras={otras} />;
}

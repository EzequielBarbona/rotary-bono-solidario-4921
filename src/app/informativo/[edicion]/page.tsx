import { notFound } from "next/navigation";
import { RevistaEdicion } from "@/components/informativo/RevistaEdicion";
import { pdfDeEdicion } from "@/lib/informativo";
import { edicionPorSlug, edicionesPublicadas } from "@/lib/informativo-datos";
import { exigirSeccion } from "@/lib/secciones";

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
/*
 * Dinamica desde que la seccion se puede reservar.
 *
 * Antes se servia cacheada diez minutos. Una pantalla que muestra
 * distinto segun quien mira no se puede servir de un cache compartido:
 * el primero que entra deja su version guardada para todos. El costo es
 * una consulta mas por visita y lo amortigua la memoria corta de
 * lib/secciones.ts. Ver "Quien ve cada seccion" en CLAUDE.md.
 */
export const dynamic = "force-dynamic";

export async function generateStaticParams() {
  // El porton: si esta seccion esta reservada y esta persona no
  // entra, contesta 404. Ver lib/secciones.ts.
  await exigirSeccion("informativo");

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
  /*
   * El <main> queda aca y no adentro de RevistaEdicion: el formulario del
   * panel dibuja la misma revista al lado de los campos, y ahi seria un
   * <main> adentro de otro.
   */
  return (
    <main className="flex-1 flex flex-col">
      <RevistaEdicion e={e} otras={otras} pdf={pdfDeEdicion(e)} />
    </main>
  );
}

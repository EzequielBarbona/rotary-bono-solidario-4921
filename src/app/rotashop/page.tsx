import { notFound } from "next/navigation";
import { IndiceDeSeccion, type TarjetaDeIndice } from "@/components/IndiceDeSeccion";
import { seccionesQueVeo } from "@/lib/secciones";

/*
 * Rotashop: todo lo que el distrito y sus clubes venden o rematan.
 *
 * Es una pantalla indice y no una seccion con contenido propio: los
 * bonos, la tienda y las subastas ya existen cada uno por su lado y
 * siguen en su URL de siempre, que es la que se reparte por WhatsApp.
 * Lo unico que agrega esto es un lugar donde los tres estan juntos, que
 * es como los nombra el distrito.
 *
 * Por eso tampoco tiene seccion propia en `lib/secciones-tipos.ts`: se
 * ve si se ve alguno de los tres, y adentro se listan solo esos. Una
 * seccion mas seria un casillero mas en el panel que puede dejar
 * escondida una tienda que esta abierta.
 */

export const dynamic = "force-dynamic";

const TITULO = "Rotashop";
const BAJADA =
  "Los bonos solidarios, la tienda de los clubes y las subastas a beneficio del Distrito 4921.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: {
    type: "website" as const,
    locale: "es_AR",
    url: "/rotashop",
    siteName: TITULO,
    title: TITULO,
    description: BAJADA,
  },
  twitter: { card: "summary_large_image" as const, title: TITULO, description: BAJADA },
};

export default async function RotashopPage() {
  const veo = await seccionesQueVeo();

  const tarjetas: TarjetaDeIndice[] = [
    veo.has("rifas")
      ? {
          href: "/bonos",
          titulo: "Bonos solidarios",
          detalle:
            "Las rifas del distrito y de los clubes: cuál está abierta, qué se sortea y cuándo.",
        }
      : null,
    veo.has("tienda")
      ? {
          href: "/tienda",
          titulo: "Tienda",
          detalle:
            "Remeras, tazas y todo lo que venden los clubes, con envío a domicilio o retiro en un evento.",
        }
      : null,
    veo.has("subastas")
      ? {
          href: "/subastas",
          titulo: "Subastas a beneficio",
          detalle:
            "Lo que los clubes ponen a subasta y el formulario para ofertar.",
        }
      : null,
  ].filter((t) => t !== null);

  // Sin ninguno de los tres esta pantalla seria un titulo sobre nada.
  if (tarjetas.length === 0) notFound();

  return (
    <IndiceDeSeccion
      titulo={TITULO}
      bajada={BAJADA}
      tarjetas={tarjetas}
      nota={
        <>
          Lo que se recauda queda en el club que vende u organiza: el distrito
          no cobra nada en el medio.
        </>
      }
    />
  );
}

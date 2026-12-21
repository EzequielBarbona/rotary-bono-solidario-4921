import { porticoDeSeccion } from "@/components/SeccionCerrada";
import { PantallaCarrito } from "@/components/tienda/PantallaCarrito";

/*
 * El carrito vive en el navegador, asi que esta pantalla es casi toda de
 * cliente. Lo unico que hace el servidor es el porton: si la tienda esta
 * reservada a socios, el carrito tampoco se abre.
 */

export const metadata = {
  title: "Mi carrito · Tienda del Distrito 4921",
  // No tiene nada que indexar y cambia por persona.
  robots: { index: false },
};

export const dynamic = "force-dynamic";

export default async function CarritoPage() {
  // El porton: si esta seccion esta reservada y esta persona no entra,
  // en lugar de la pantalla va el cartel que dice para quien es. Ver
  // components/SeccionCerrada.tsx.
  const reservada = await porticoDeSeccion("tienda");
  if (reservada) return reservada;

  return (
    <main className="flex-1 flex flex-col">
      <div className="max-w-3xl w-full mx-auto px-4 py-8 sm:py-12 flex flex-col gap-6">
        <h1 className="text-3xl sm:text-4xl font-extrabold">Mi carrito</h1>
        <PantallaCarrito />
      </div>
    </main>
  );
}

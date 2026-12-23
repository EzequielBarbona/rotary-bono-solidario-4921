import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EnlaceAlCarrito } from "@/components/tienda/EnlaceAlCarrito";
import { AvisoPolioPlus } from "@/components/tienda/AvisoPolioPlus";
import { FiltroRotashop } from "@/components/tienda/FiltroRotashop";
import { sesionActiva } from "@/lib/admin-auth";
import { descuentoDeUsuario, descuentoPolioPlus } from "@/lib/distintivos";
import { seccionesQueVeo } from "@/lib/secciones";
import {
  TarjetaProducto,
  TarjetaSubasta,
} from "@/components/tienda/TarjetasDeRotashop";
import { subastasParaTarjetas } from "@/lib/rotashop";
import {
  liberarPedidosVencidos,
  productosPublicados,
  type ProductoPublico,
} from "@/lib/tienda-publica";

/*
 * Rotashop: lo que el distrito y sus clubes venden.
 *
 * **La tienda y las subastas son un solo lugar.** Eran dos pantallas y
 * la diferencia entre ellas le importa a quien las carga, no a quien
 * mira: el que entra busca algo para comprar y no le interesa si eso se
 * paga a precio fijo o se oferta. Separadas, cada una se veia medio
 * vacia y la de subastas no la encontraba nadie. Lo que sigue siendo
 * distinto —el stock, el carrito, el cierre— esta en la tarjeta de cada
 * una, no en dos secciones del menu.
 *
 * Los bonos quedan al lado, en su solapa (`BarraDeRotashop`): son
 * bonos, con numeracion y sorteo, y mezclar una grilla de numeros con
 * una grilla de remeras no ayuda a nadie.
 */

const TITULO = "Rotashop";
const BAJADA =
  "Lo que venden y subastan los clubes del Distrito 4921. Lo que se recauda queda en el club: el distrito no cobra nada en el medio.";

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

/*
 * El stock cambia con cada compra, una oferta entra en cualquier
 * momento y la seccion se puede reservar a socios: las tres cosas
 * impiden servir una version guardada.
 */
export const dynamic = "force-dynamic";

export default async function RotashopPage() {
  const veo = await seccionesQueVeo();
  const veoTienda = veo.has("tienda");
  const veoSubastas = veo.has("subastas");

  /*
   * Sin tienda ni subastas esta pantalla no tiene nada que mostrar. Si
   * igual ve los bonos, se lo manda ahi en vez de a un 404: la barra le
   * ofrecio Rotashop porque algo hay.
   */
  if (!veoTienda && !veoSubastas) {
    if (veo.has("rifas")) redirect("/bonos");
    notFound();
  }

  // Antes de mostrar el stock, soltar el de los checkouts abandonados.
  // No hay cron en Vercel: la limpieza se cuelga de que alguien mire.
  if (veoTienda) await liberarPedidosVencidos();

  const productos = veoTienda ? await productosPublicados() : [];
  const tarjetasDeSubasta = veoSubastas ? await subastasParaTarjetas() : [];

  const sesion = await sesionActiva();
  const [polioPorciento, chapita] = await Promise.all([
    descuentoPolioPlus(),
    sesion?.usuarioId ? descuentoDeUsuario(sesion.usuarioId) : null,
  ]);

  const porClub = new Map<string, { nombre: string; productos: ProductoPublico[] }>();
  for (const p of productos) {
    const grupo = porClub.get(p.titular) ?? { nombre: p.vendedor.nombre, productos: [] };
    grupo.productos.push(p);
    porClub.set(p.titular, grupo);
  }
  const clubes = [...porClub.values()].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es")
  );

  const vacio = productos.length === 0 && tarjetasDeSubasta.length === 0;

  return (
    <main className="flex-1 flex flex-col">
      <header className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col items-center gap-3 text-center">
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold-claro">
            Distrito 4921
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            Rotashop
          </h1>
          <p className="max-w-2xl text-base sm:text-lg opacity-90 text-pretty">
            Lo que venden y subastan los clubes del distrito. Cada compra va
            directo al club que la vende.
          </p>
          {veoTienda && <EnlaceAlCarrito claro />}
        </div>
      </header>

      <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-10">
        {veoTienda && <AvisoPolioPlus porciento={polioPorciento} chapita={chapita} />}

        {vacio && (
          <p className="text-center text-foreground/75 text-pretty">
            Todavía no hay nada a la venta. Cuando un club publique algo,
            aparece acá.
          </p>
        )}

        {!vacio && (
          <FiltroRotashop
            cuantosProductos={productos.length}
            cuantasSubastas={tarjetasDeSubasta.length}
            tienda={
              clubes.length > 0 ? (
                <section className="flex flex-col gap-10">
                  {clubes.map((club) => (
                    <div key={club.nombre} className="flex flex-col gap-4">
                      <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
                        {club.nombre}
                      </h2>
                      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {club.productos.map((p) => (
                          <TarjetaProducto key={p.id} p={p} />
                        ))}
                      </ul>
                    </div>
                  ))}
                </section>
              ) : null
            }
            subastas={
              tarjetasDeSubasta.length > 0 ? (
                <section className="flex flex-col gap-4">
                  <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
                    Subastas a beneficio
                  </h2>
                  <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {tarjetasDeSubasta.map((t) => (
                      <TarjetaSubasta key={t.subasta.id} {...t} />
                    ))}
                  </ul>
                </section>
              ) : null
            }
          />
        )}

        <div className="flex flex-wrap gap-4 text-sm">
          {veoTienda && (
            <Link href="/carrito" className="font-semibold text-rotary-azure hover:underline">
              Ver mi carrito
            </Link>
          )}
          {veo.has("rifas") && (
            <Link href="/bonos" className="font-semibold text-rotary-azure hover:underline">
              Bonos solidarios
            </Link>
          )}
          <Link href="/" className="font-semibold text-rotary-azure hover:underline">
            ← Volver a la portada
          </Link>
        </div>
      </div>
    </main>
  );
}

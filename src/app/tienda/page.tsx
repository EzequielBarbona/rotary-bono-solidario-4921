import Link from "next/link";
import { EnlaceAlCarrito } from "@/components/tienda/EnlaceAlCarrito";
import { AvisoPolioPlus } from "@/components/tienda/AvisoPolioPlus";
import { sesionActiva } from "@/lib/admin-auth";
import { descuentoDeUsuario, descuentoPolioPlus } from "@/lib/distintivos";
import { exigirSeccion } from "@/lib/secciones";
import { pesos } from "@/lib/pesos";
import {
  desdeArs,
  hayStock,
  liberarPedidosVencidos,
  productosPublicados,
  tieneQueElegir,
  type ProductoPublico,
} from "@/lib/tienda-publica";

/*
 * El catalogo de la tienda del distrito.
 *
 * Los productos los carga cada club desde el panel y se muestran todos
 * juntos, agrupados por club: lo que el comprador busca es la remera, no
 * el club que la vende, pero a quien le compra tiene que estar a la
 * vista antes de pagar (Ley de Defensa del Consumidor).
 *
 * Las subastas no estan aca y es a proposito: lo que se subasta no tiene
 * precio hasta que cierra y no se paga en el sitio. Tienen su propia
 * pantalla.
 */

const TITULO = "Tienda del Distrito 4921";
const BAJADA =
  "Lo que venden los clubes del distrito para juntar fondos. Cada compra va directo al club que la vende.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: { type: "website" as const, locale: "es_AR", title: TITULO, description: BAJADA },
};

/*
 * El stock cambia con cada compra y la seccion se puede reservar a
 * socios: las dos cosas impiden servir una version guardada. Es lo mismo
 * que pasa con las subastas y el Informativo.
 */
export const dynamic = "force-dynamic";

export default async function TiendaPage() {
  await exigirSeccion("tienda");

  // Antes de mostrar el stock, soltar el de los checkouts abandonados.
  // No hay cron en Vercel: la limpieza se cuelga de que alguien mire.
  await liberarPedidosVencidos();

  const productos = await productosPublicados();

  // La publicidad de arriba: el porcentaje sale de la chapita, y la de
  // quien mira decide si el cartel invita o confirma.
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
  const clubes = [...porClub.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  return (
    <main className="flex-1 flex flex-col">
      <header className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col items-center gap-3 text-center">
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold">
            Distrito 4921
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            Tienda solidaria
          </h1>
          <p className="max-w-2xl text-base sm:text-lg opacity-90 text-pretty">{BAJADA}</p>
          <EnlaceAlCarrito claro />
        </div>
      </header>

      <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-12">
        <AvisoPolioPlus porciento={polioPorciento} chapita={chapita} />

        {clubes.length === 0 && (
          <p className="text-center text-foreground/70 text-pretty">
            Todavía no hay nada a la venta. Cuando un club publique algo, aparece acá.
          </p>
        )}

        {clubes.map((club) => (
          <section key={club.nombre} className="flex flex-col gap-4">
            <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
              {club.nombre}
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {club.productos.map((p) => (
                <Tarjeta key={p.id} p={p} />
              ))}
            </ul>
          </section>
        ))}

        <div className="flex flex-wrap gap-4 text-sm">
          <Link href="/carrito" className="font-semibold text-rotary-azure hover:underline">
            Ver mi carrito
          </Link>
          <Link href="/subastas" className="font-semibold text-rotary-azure hover:underline">
            Subastas solidarias
          </Link>
          <Link href="/" className="font-semibold text-rotary-azure hover:underline">
            ← Volver a la portada
          </Link>
        </div>
      </div>
    </main>
  );
}

function Tarjeta({ p }: { p: ProductoPublico }) {
  const foto = p.fotos[0] ?? null;
  const agotado = !hayStock(p);
  const desde = desdeArs(p);

  return (
    <li className="flex flex-col overflow-hidden rounded-3xl border border-rotary-ink/10 bg-white">
      <Link href={`/tienda/${p.slug}`} className="flex flex-col h-full">
        {foto ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={foto.url}
            alt={foto.alt ?? p.nombre}
            className={`w-full aspect-square object-cover ${agotado ? "opacity-50" : ""}`}
            loading="lazy"
          />
        ) : (
          <div className="w-full aspect-square bg-rotary-azure/5 grid place-items-center text-rotary-azure/40 text-sm">
            sin foto
          </div>
        )}
        <div className="flex-1 flex flex-col gap-1 p-4">
          <p className="font-extrabold leading-tight text-pretty">{p.nombre}</p>
          <p className="text-lg font-extrabold text-rotary-azure">
            {tieneQueElegir(p) && <span className="text-sm font-semibold">desde </span>}
            {pesos(desde)}
          </p>
          {agotado && (
            <p className="text-sm font-semibold text-foreground/60">Por ahora no queda stock</p>
          )}
        </div>
      </Link>
    </li>
  );
}

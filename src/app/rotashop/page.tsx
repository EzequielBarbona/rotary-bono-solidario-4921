import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EnlaceAlCarrito } from "@/components/tienda/EnlaceAlCarrito";
import { AvisoPolioPlus } from "@/components/tienda/AvisoPolioPlus";
import { FiltroRotashop } from "@/components/tienda/FiltroRotashop";
import { sesionActiva } from "@/lib/admin-auth";
import { descuentoDeUsuario, descuentoPolioPlus } from "@/lib/distintivos";
import { seccionesQueVeo } from "@/lib/secciones";
import { pesos } from "@/lib/pesos";
import { formatArtDayTime } from "@/lib/dates";
import {
  desdeArs,
  hayStock,
  liberarPedidosVencidos,
  productosPublicados,
  tieneQueElegir,
  type ProductoPublico,
} from "@/lib/tienda-publica";
import {
  estaAbierta,
  modalidad,
  montoMinimo,
  ofertasSinDatos,
  reglasDe,
  seVenLasOfertas,
  subastasPublicas,
} from "@/lib/subastas";
import { vendedoresDelPanel } from "@/lib/tienda";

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
  const tarjetasDeSubasta = veoSubastas ? await subastasDibujables() : [];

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
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold">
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
          <p className="text-center text-foreground/70 text-pretty">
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

// ----------------------------------------------------- las tarjetas

function TarjetaProducto({ p }: { p: ProductoPublico }) {
  const foto = p.fotos[0] ?? null;
  const agotado = !hayStock(p);
  const desde = desdeArs(p);

  return (
    /*
     * `group` + `overflow-hidden`: la foto crece y el recuadro la recorta,
     * asi la tarjeta no empuja a las de al lado. Es el unico aviso de que
     * la tarjeta entera es un link; con el dedo no pasa nada, que esta
     * bien, porque ahi se toca directamente.
     */
    <li className="group flex flex-col overflow-hidden rounded-3xl border border-rotary-ink/10 bg-white">
      <Link href={`/tienda/${p.slug}`} className="flex flex-col h-full">
        {foto ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={foto.url}
            alt={foto.alt ?? p.nombre}
            className={`w-full aspect-square object-cover transition-transform duration-300 group-hover:scale-105 ${agotado ? "opacity-50" : ""}`}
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

/**
 * Lo que hace falta saber de cada subasta para dibujarla.
 *
 * Se arma en el servidor porque `montoMinimo` y las reglas viven en
 * archivos que tocan la base.
 */
async function subastasDibujables() {
  const subastas = await subastasPublicas();
  const vendedores = await vendedoresDelPanel();
  const porTitular = new Map(vendedores.map((v) => [v.titular, v.nombre]));
  const ahora = new Date();

  const tarjetas = await Promise.all(
    subastas.map(async (s) => {
      const ofertas = await ofertasSinDatos(s.id);
      const validas = ofertas.filter((o) => !o.anulada);
      const reglas = reglasDe(s);
      return {
        subasta: s,
        abierta: estaAbierta(reglas, ahora),
        cuantas: validas.length,
        minimo: montoMinimo(reglas, ofertas, ahora),
        mejor: validas.length > 0 ? Math.max(...validas.map((o) => o.montoArs)) : null,
        club: porTitular.get(s.titular) ?? "un club del distrito",
      };
    })
  );

  // Las abiertas primero: una subasta cerrada no se puede ofertar y
  // arriba de todo ocupa el lugar de una que si.
  return tarjetas.sort((a, b) => Number(b.abierta) - Number(a.abierta));
}

type TarjetaDeSubasta = Awaited<ReturnType<typeof subastasDibujables>>[number];

function TarjetaSubasta({
  subasta: s,
  abierta,
  cuantas,
  minimo,
  mejor,
  club,
}: TarjetaDeSubasta) {
  const foto = s.fotos[0] ?? null;
  return (
    <li className="group flex flex-col overflow-hidden rounded-3xl border-2 border-rotary-gold bg-white">
      <Link href={`/subastas/${s.slug}`} className="flex flex-col h-full">
        {foto ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={foto.url}
            alt={foto.alt ?? s.titulo}
            className={`w-full aspect-square object-cover transition-transform duration-300 group-hover:scale-105 ${abierta ? "" : "opacity-50"}`}
            loading="lazy"
          />
        ) : (
          <div className="w-full aspect-square bg-rotary-gold/10 grid place-items-center text-rotary-azure/40 text-sm">
            sin foto
          </div>
        )}
        <div className="flex-1 flex flex-col gap-1 p-4">
          {/*
            La etiqueta es lo que hace que la tarjeta se entienda en una
            grilla mezclada con productos: sin ella, un precio que sube
            se lee como el precio de algo que se puede comprar ya.
          */}
          <span className="self-start rounded-full bg-rotary-gold px-2 py-0.5 text-[0.7rem] font-extrabold uppercase tracking-wide text-rotary-ink">
            Subasta
          </span>
          <p className="font-extrabold leading-tight text-pretty">{s.titulo}</p>
          <p className="text-xs text-foreground/60">
            {modalidad(s.modalidad).nombre} · {club}
          </p>
          <p className="text-lg font-extrabold text-rotary-azure">
            {abierta ? (
              seVenLasOfertas(s.modalidad) && mejor !== null ? (
                <>
                  {pesos(mejor)}
                  <span className="text-sm font-semibold text-foreground/70">
                    {" "}
                    {cuantas === 1 ? "· 1 oferta" : `· ${cuantas} ofertas`}
                  </span>
                </>
              ) : (
                <>
                  {pesos(minimo)}
                  <span className="text-sm font-semibold text-foreground/70">
                    {" "}
                    {s.modalidad === "HOLANDESA" ? "· y baja" : "· para abrir"}
                  </span>
                </>
              )
            ) : (
              <span className="text-base text-foreground/60">Ya cerró</span>
            )}
          </p>
          <p className="text-sm text-foreground/70">
            {abierta ? `Cierra el ${formatArtDayTime(s.cierraAt)}` : "Terminada"}
          </p>
        </div>
      </Link>
    </li>
  );
}

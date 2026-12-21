import Link from "next/link";
import { EnlaceAlCarrito } from "@/components/tienda/EnlaceAlCarrito";
import { notFound } from "next/navigation";
import { porticoDeSeccion } from "@/components/SeccionCerrada";
import { formatArtDayTime } from "@/lib/dates";
import { pesos } from "@/lib/pesos";
import {
  eventosParaRetirar,
  liberarPedidosVencidos,
  precioDe,
  productoALaVenta,
  quedan,
  tieneQueElegir,
} from "@/lib/tienda-publica";
import { AgregarAlCarrito } from "@/components/tienda/AgregarAlCarrito";
import { DatosDelVendedor } from "@/components/tienda/DatosDelVendedor";

/*
 * La ficha de un producto.
 *
 * Un producto sin publicar da 404 y no una pagina que diga
 * "proximamente", igual que una edicion del Informativo o un evento del
 * calendario: el club carga a medias sin que el link circule antes de
 * tiempo.
 */

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/tienda/[slug]">) {
  const { slug } = await params;
  const p = await productoALaVenta(slug);
  if (!p) return { title: "Producto no encontrado" };
  const descripcion = (p.descripcion ?? "").slice(0, 160) || `A la venta por ${p.vendedor.nombre}.`;
  return {
    title: `${p.nombre} · Tienda del Distrito 4921`,
    description: descripcion,
    openGraph: {
      type: "website" as const,
      locale: "es_AR",
      title: p.nombre,
      description: descripcion,
      images: p.fotos[0] ? [{ url: p.fotos[0].url }] : undefined,
    },
  };
}

export default async function ProductoPage({ params }: PageProps<"/tienda/[slug]">) {
  // El porton: si esta seccion esta reservada y esta persona no entra,
  // en lugar de la pantalla va el cartel que dice para quien es. Ver
  // components/SeccionCerrada.tsx.
  const reservada = await porticoDeSeccion("tienda");
  if (reservada) return reservada;
  await liberarPedidosVencidos();

  const { slug } = await params;
  const p = await productoALaVenta(slug);
  if (!p) notFound();

  const eventos = eventosParaRetirar(p);
  const variantes = p.variantes.map((v) => ({
    id: v.id,
    nombre: v.nombre,
    precioArs: precioDe(p, v),
    quedan: quedan(v),
  }));

  return (
    <main className="flex-1 flex flex-col">
      <div className="max-w-5xl w-full mx-auto px-4 py-8 sm:py-12 flex flex-col gap-8">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/rotashop" className="font-semibold text-rotary-azure hover:underline">
            ← Volver a Rotashop
          </Link>
          <EnlaceAlCarrito />
        </nav>

        <div className="grid gap-8 lg:grid-cols-2 items-start">
          {/* --------------------------------------------------- fotos */}
          <div className="flex flex-col gap-3">
            {p.fotos[0] ? (
              /*
               * El marco lo pone el div y no la foto: el recorte tiene que
               * quedar afuera de lo que se agranda, o al crecer la foto se
               * le comen las esquinas redondeadas.
               */
              <div className="overflow-hidden rounded-3xl border border-rotary-ink/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.fotos[0].url}
                  alt={p.fotos[0].alt ?? p.nombre}
                  className="w-full object-cover aspect-square transition-transform duration-300 hover:scale-105"
                />
              </div>
            ) : (
              <div className="w-full aspect-square rounded-3xl bg-rotary-azure/5 grid place-items-center text-rotary-azure/40">
                sin foto
              </div>
            )}
            {p.fotos.length > 1 && (
              <ul className="grid grid-cols-4 gap-2">
                {p.fotos.slice(1).map((f) => (
                  <li
                    key={f.id}
                    className="overflow-hidden rounded-xl border border-rotary-ink/10"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={f.url}
                      alt={f.alt ?? ""}
                      className="w-full aspect-square object-cover transition-transform duration-300 hover:scale-105"
                      loading="lazy"
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* ------------------------------------------------- la venta */}
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold text-rotary-azure">{p.vendedor.nombre}</p>
              <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight text-balance">
                {p.nombre}
              </h1>
              {!tieneQueElegir(p) && (
                <p className="text-3xl font-extrabold text-rotary-azure">{pesos(p.precioArs)}</p>
              )}
            </div>

            <AgregarAlCarrito variantes={variantes} mostrarVariantes={tieneQueElegir(p)} />

            {/* Como llega. Va arriba de la descripcion a proposito: es lo
                que decide si lo puede comprar alguien de Bariloche. */}
            <section className="rounded-3xl border border-rotary-ink/10 bg-white p-5 flex flex-col gap-2">
              <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
                Cómo lo recibís
              </h2>
              {!p.esFisico && (
                <p className="text-sm text-foreground/80 text-pretty">
                  No hay nada que mandar: el club se contacta con vos después de la compra.
                </p>
              )}
              {p.esFisico && (
                <ul className="flex flex-col gap-1.5 text-sm text-foreground/85">
                  {p.aceptaEnvio && (
                    <li>
                      <strong>Envío a domicilio.</strong> El costo se calcula al terminar la
                      compra, con tu código postal.
                      {p.envioGratisDesdeArs ? (
                        <> Es gratis a partir de {pesos(p.envioGratisDesdeArs)}.</>
                      ) : null}
                    </li>
                  )}
                  {eventos.length > 0 && (
                    <li>
                      <strong>Retiro en un evento del distrito:</strong>{" "}
                      {eventos.map((e) => e.titulo).join(", ")}.
                    </li>
                  )}
                  {p.aceptaRetiroAcordado && (
                    <li>
                      <strong>Retiro acordado con el club.</strong>{" "}
                      {p.detalleRetiro ?? "El club te dice dónde y cuándo."}
                    </li>
                  )}
                  {!p.aceptaEnvio && eventos.length === 0 && !p.aceptaRetiroAcordado && (
                    <li>El club todavía no dijo cómo se entrega. Escribile antes de comprar.</li>
                  )}
                </ul>
              )}
              {eventos.length > 0 && (
                <ul className="flex flex-col gap-1 text-xs text-foreground/60">
                  {eventos.map((e) => (
                    <li key={e.id}>
                      {e.titulo} · {formatArtDayTime(e.inicioAt)}
                      {e.lugar ? ` · ${e.lugar}` : ""}
                      {e.retiroHastaAt
                        ? ` · se compra hasta el ${formatArtDayTime(e.retiroHastaAt)}`
                        : ""}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {p.descripcion && (
              <section className="flex flex-col gap-3">
                {p.descripcion
                  .split(/\n\s*\n/)
                  .map((x) => x.trim())
                  .filter(Boolean)
                  .map((parrafo, i) => (
                    <p key={i} className="text-foreground/85 text-pretty leading-relaxed">
                      {parrafo}
                    </p>
                  ))}
              </section>
            )}

            <DatosDelVendedor v={p.vendedor} />
          </div>
        </div>
      </div>
    </main>
  );
}

import Link from "next/link";
import { Carrusel } from "@/components/Carrusel";
import { BOTON_POR_OMISION, type BannerEnPanel, esDeAfuera } from "@/lib/banners-tipos";

/*
 * Las franjas que el distrito elige mostrar arriba de todo en el inicio.
 *
 * El texto va **encima** de la imagen y no al lado: una publicidad que
 * se lee como una tarjeta mas se pierde entre las tarjetas, y lo que
 * esto tiene que hacer es frenar al que entro a mirar.
 *
 * Con una sola va la franja sola; con varias van en el mismo carrusel
 * que el Rotashop, a ancho completo. Apiladas, tres franjas de ese alto
 * son toda la pantalla del celular y el que entro no llega nunca a ver
 * qué se está vendiendo.
 */

function Franja({ b, clase = "" }: { b: BannerEnPanel; clase?: string }) {
  const afuera = esDeAfuera(b.destino);
  const adentro = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={b.imagen!}
        alt={b.imagenAlt}
        className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
      {/*
        El degradado no es decoracion: sin el, un titulo blanco sobre una
        foto clara no se lee, y la foto la elige otra persona.
      */}
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-rotary-ink/85 via-rotary-ink/45 to-transparent"
      />
      <div className="relative w-full flex flex-col items-start gap-2 p-5 sm:p-8 mt-auto text-white">
        <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight text-balance drop-shadow">
          {b.titulo}
        </h2>
        {b.bajada && (
          <p className="max-w-xl text-sm sm:text-base opacity-95 text-pretty drop-shadow">
            {b.bajada}
          </p>
        )}
        <span className="mt-1 rounded-full bg-rotary-gold text-rotary-ink px-5 py-2 font-extrabold text-sm group-hover:bg-rotary-gold-dark transition">
          {b.boton || BOTON_POR_OMISION}
          {afuera && <span aria-hidden> ↗</span>}
        </span>
      </div>
    </>
  );

  const clases = `group relative flex min-h-56 sm:min-h-72 overflow-hidden rounded-3xl bg-rotary-ink ${clase}`;

  /*
   * Un link a otro sitio va como `<a>` con `target`, no como `<Link>`:
   * `<Link>` prefetchea una pantalla de Next que no existe afuera. El
   * `rel` es obligatorio con `target="_blank"`, o la pagina de afuera
   * queda con acceso a esta.
   */
  return afuera ? (
    <a href={b.destino} target="_blank" rel="noopener noreferrer" className={clases}>
      {adentro}
    </a>
  ) : (
    <Link href={b.destino} className={clases}>
      {adentro}
    </Link>
  );
}

export function Publicidades({ banners }: { banners: BannerEnPanel[] }) {
  if (banners.length === 0) return null;

  if (banners.length === 1) {
    return (
      <section aria-label="Lo que el distrito destaca">
        <Franja b={banners[0]} />
      </section>
    );
  }

  // En el celular no hay flechas: el borde de la que sigue es lo unico que
  // dice que hay mas para el costado.
  return (
    <section aria-label="Lo que el distrito destaca">
      <Carrusel etiqueta="avisos">
        {banners.map((b) => (
          <li key={b.id} className="w-[92%] sm:w-full shrink-0 snap-center flex">
            <Franja b={b} clase="w-full" />
          </li>
        ))}
      </Carrusel>
    </section>
  );
}

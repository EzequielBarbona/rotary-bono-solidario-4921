import Link from "next/link";
import { pesos } from "@/lib/pesos";
import { formatArtDayTime } from "@/lib/dates";
import { modalidad, seVenLasOfertas } from "@/lib/subastas-tipos";
import type { TarjetaDeSubasta } from "@/lib/rotashop";
import {
  desdeArs,
  hayStock,
  tieneQueElegir,
  type ProductoPublico,
} from "@/lib/tienda-publica";

/*
 * Las dos tarjetas del Rotashop: un producto y una subasta.
 *
 * Estaban escritas adentro de /rotashop, que era el unico lugar donde se
 * dibujaban. Ahora tambien van en el carrusel de la portada, y una
 * segunda copia serian dos tarjetas que se separan en cuanto se corrija
 * una: la etiqueta "Subasta", el borde dorado y el "desde" del producto
 * con variantes son justo lo que hace que la tarjeta se entienda.
 *
 * `clase` es lo unico que cambia entre las dos pantallas: en el catalogo
 * la tarjeta la estira la grilla, y en el carrusel tiene que tener ancho
 * propio para poder arrastrarse al costado.
 *
 * Las dos importan de `lib/subastas-tipos` y no de `lib/subastas`, que
 * arrastra Prisma: asi la tarjeta se puede dibujar donde haga falta.
 */

export function TarjetaProducto({
  p,
  clase = "",
}: {
  p: ProductoPublico;
  clase?: string;
}) {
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
    <li
      className={`group flex flex-col overflow-hidden rounded-3xl border border-rotary-ink/10 bg-white ${clase}`}
    >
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
            <p className="text-sm font-semibold text-foreground/60">
              Por ahora no queda stock
            </p>
          )}
        </div>
      </Link>
    </li>
  );
}

export function TarjetaSubasta({
  subasta: s,
  abierta,
  cuantas,
  minimo,
  mejor,
  club,
  clase = "",
}: TarjetaDeSubasta & { clase?: string }) {
  const foto = s.fotos[0] ?? null;
  return (
    <li
      className={`group flex flex-col overflow-hidden rounded-3xl border-2 border-rotary-gold bg-white ${clase}`}
    >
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

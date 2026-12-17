import Link from "next/link";
import type { Chapita } from "@/lib/distintivos-tipos";
import { SLUG_POLIOPLUS } from "@/lib/distintivos-tipos";

/*
 * La publicidad de arriba de la tienda: hacete socio PolioPlus y comprá
 * con descuento.
 *
 * No lleva "use client" a proposito: no tiene estado, y asi la usan tanto
 * el catalogo —que es del servidor— como el carrito y el checkout, que
 * son de cliente. Dos versiones de este cartel terminan con un
 * porcentaje distinto en cada pantalla.
 *
 * Cuando la persona ya tiene la chapita, el cartel no desaparece: pasa a
 * decirle que el descuento ya esta aplicado. Un descuento que aparece en
 * el total sin que nada lo explique se lee como un precio mal calculado.
 */
export function AvisoPolioPlus({
  porciento,
  chapita,
}: {
  /** Lo que descuenta hoy la chapita de socio PolioPlus. Cero: no se dibuja. */
  porciento: number;
  /** La chapita con la que esta comprando, si tiene alguna. */
  chapita: Chapita | null;
}) {
  if (porciento <= 0) return null;

  const yaEsSocio = chapita?.slug === SLUG_POLIOPLUS;
  // Otra chapita que descuenta mas: la publicidad sobraria, porque
  // hacerse socio no le cambiaria el precio.
  if (chapita && !yaEsSocio && chapita.descuentoPorciento >= porciento) return null;

  if (yaEsSocio) {
    return (
      <p className="rounded-2xl bg-rotary-gold/20 border border-rotary-gold px-4 py-3 text-sm font-semibold text-pretty">
        Sos Socio PolioPlus: tenés {porciento}% de descuento en lo que compres acá.
      </p>
    );
  }

  return (
    <div className="rounded-2xl bg-rotary-gold/20 border border-rotary-gold px-4 py-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-col gap-1 max-w-xl">
        <p className="font-extrabold text-pretty">
          Siendo Socio PolioPlus tenés {porciento}% de descuento en la tienda.
        </p>
        <p className="text-sm text-foreground/75 text-pretty">
          Son cien dólares por año al Fondo PolioPlus, que se pueden ir
          aportando mes a mes, hasta que la polio esté erradicada. Te llega el
          pin y el certificado de La Fundación Rotaria.
        </p>
      </div>
      <Link
        href="/socio-polioplus"
        className="rounded-full bg-rotary-azure text-white font-extrabold px-5 py-2.5 hover:bg-rotary-azure-dark"
      >
        Quiero ser socio
      </Link>
    </div>
  );
}

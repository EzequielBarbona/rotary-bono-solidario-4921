import { estadoDe, type Campania } from "@/lib/campanias";
import { campanias } from "@/lib/campanias-base";
import { alcancesDe, type SesionAdmin } from "@/lib/admin-auth";

/*
 * Que campañas mira el panel, resuelto en un solo lugar.
 *
 * Antes la pregunta era "con que clave entro": la maestra elegia entre
 * todas y una clave de campaña quedaba atada a la suya. Ahora sale de los
 * permisos, que es lo mismo pero mas fino: alguien puede tener las
 * compras de dos campañas de tres, y entonces elige entre esas dos.
 *
 * El `?campania=` de la URL se valida contra lo que la persona puede ver,
 * no solo contra lo que existe. No alcanza con no ofrecerle el cambio en
 * la pantalla: bastaria con escribirlo en la barra de direcciones.
 */

/**
 * Las campañas de las que puede ver compras, en el orden del registro.
 *
 * Es asincronica desde que una campaña se puede dar de alta en el panel:
 * las dos viejas estan en el codigo, las nuevas en la base, y
 * `campanias()` las junta.
 */
export async function campaniasVisibles(sesion: SesionAdmin): Promise<Campania[]> {
  const todas = await campanias();
  const { todo, valores } = alcancesDe(sesion, "ventas.ver");
  if (todo) return todas;
  return todas.filter((c) => valores.includes(c.slug));
}

export async function campaniaDelPanel(
  sesion: SesionAdmin,
  pedida: string | string[] | undefined
): Promise<{
  /** Null cuando no puede ver las compras de ninguna campaña. */
  campania: Campania | null;
  puedeElegir: boolean;
  visibles: Campania[];
}> {
  const visibles = await campaniasVisibles(sesion);
  if (visibles.length === 0) {
    return { campania: null, puedeElegir: false, visibles };
  }

  const slug = Array.isArray(pedida) ? pedida[0] : pedida;
  // Solo entre las visibles: pedir una que no puede ver cae en la de por
  // defecto, no en la ajena.
  const elegida = slug ? visibles.find((c) => c.slug === slug) : null;

  // Por defecto, la que esta vendiendo: es donde esta el trabajo del dia.
  const porDefecto = visibles.find((c) => estadoDe(c) === "abierta") ?? visibles[0];

  return {
    campania: elegida ?? porDefecto,
    puedeElegir: visibles.length > 1,
    visibles,
  };
}

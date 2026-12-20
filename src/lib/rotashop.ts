import {
  estaAbierta,
  montoMinimo,
  ofertasSinDatos,
  reglasDe,
  subastasPublicas,
  type Subasta,
} from "@/lib/subastas";
import { vendedoresDelPanel } from "@/lib/tienda";

/*
 * Lo que hace falta saber de cada subasta para dibujar su tarjeta.
 *
 * Vive acá y no adentro de /rotashop porque la misma tarjeta se dibuja
 * en dos pantallas: el catalogo y el carrusel de la portada. Cuando
 * estaba en la pagina, la portada hubiera tenido que escribir su propia
 * version de "cuanto hay que ofertar" y "quien va ganando", que son
 * justo las cuentas que no pueden estar mal en una sola de las dos.
 *
 * Se arma en el servidor porque `montoMinimo` y las reglas necesitan las
 * ofertas, que salen de la base.
 */

export type TarjetaDeSubasta = {
  subasta: Subasta;
  abierta: boolean;
  cuantas: number;
  minimo: number;
  mejor: number | null;
  club: string;
};

export async function subastasParaTarjetas(): Promise<TarjetaDeSubasta[]> {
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

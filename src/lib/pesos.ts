/**
 * Un monto como "$ 51.000".
 *
 * A mano y no con `toLocaleString`: el texto lo arma el servidor y lo
 * vuelve a dibujar el navegador, y si cada uno elige su separador React
 * se queja de que el HTML no coincide. Es la misma razon por la que los
 * dias de la semana estan escritos en `lib/dates.ts`.
 *
 * Vive aparte y sin Prisma porque lo usan las dos orillas: las pantallas
 * publicas de las subastas, que son de cliente, y las rutas que arman el
 * texto de un aviso.
 */
export function pesos(montoArs: number): string {
  const entero = String(Math.round(montoArs));
  const grupos: string[] = [];
  for (let fin = entero.length; fin > 0; fin -= 3) {
    grupos.unshift(entero.slice(Math.max(0, fin - 3), fin));
  }
  return `$ ${grupos.join(".")}`;
}

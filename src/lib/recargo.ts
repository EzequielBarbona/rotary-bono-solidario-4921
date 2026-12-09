/**
 * El precio con el recargo de pagar por Mercado Pago.
 *
 * Vive en su propio archivo, suelto de todo, porque lo necesitan las dos
 * orillas: el servidor para armar el cobro y la pantalla para mostrar
 * cuanto va a salir. Si estuviera en lib/mercadopago.ts, importarlo desde
 * un componente de cliente arrastraria Prisma y node:crypto al navegador.
 */
export function conRecargo(monto: number, recargoPorciento: number): number {
  if (recargoPorciento <= 0) return monto;
  // Se redondea para arriba al peso: cobrar centavos en una rifa de bonos
  // no tiene sentido y el redondeo para abajo lo pagaria el club.
  return Math.ceil(monto * (1 + recargoPorciento / 100));
}

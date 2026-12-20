/*
 * El CUIT del que vende.
 *
 * No alcanza con "son once numeros". La Ley de Defensa del Consumidor
 * obliga a publicar el CUIT del vendedor, y un CUIT con un digito mal
 * tipeado se publica igual de bien que uno correcto: nadie se entera
 * hasta que un comprador quiere reclamar. El ultimo digito es un
 * verificador, asi que un error de tipeo se puede atajar en el formulario
 * en vez de descubrirlo despues.
 *
 * Esta aparte de `lib/tienda.ts` a proposito: el formulario del panel es
 * un componente de cliente y no puede importar un archivo que toque la
 * base (ver la trampa en CLAUDE.md).
 */

const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** Se queda con los numeros: la gente lo escribe con guiones y con puntos. */
export const soloDigitos = (texto: string) => texto.replace(/\D/g, "");

/**
 * El verificador de AFIP: pesos fijos sobre los primeros diez digitos.
 *
 * El caso `10` es la rareza conocida del algoritmo: AFIP lo resuelve
 * cambiando el prefijo (de 20 a 23, por ejemplo) y dejando el 9 como
 * verificador, asi que se acepta igual. Tratarlo como invalido rechazaria
 * CUIT que existen de verdad.
 */
export function cuitValido(texto: string): boolean {
  const n = soloDigitos(texto);
  if (n.length !== 11) return false;
  // Un CUIT de ceros pasa el verificador y no es de nadie.
  if (/^0+$/.test(n)) return false;

  let total = 0;
  for (let i = 0; i < 10; i++) total += Number(n[i]) * PESOS[i];
  let dv = 11 - (total % 11);
  if (dv === 11) dv = 0;
  if (dv === 10) dv = 9;
  return dv === Number(n[10]);
}

/** Como se muestra: 30-12345678-9. */
export function formatearCuit(texto: string): string {
  const n = soloDigitos(texto);
  if (n.length !== 11) return texto;
  return `${n.slice(0, 2)}-${n.slice(2, 10)}-${n.slice(10)}`;
}

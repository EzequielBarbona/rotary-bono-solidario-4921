/*
 * Prueba del hash de contraseñas. Se corre a mano:
 *
 *     npx tsx scripts/probar-clave.ts
 *
 * Existe por un bug concreto. La primera version derivaba tantos bytes
 * como tuviera el hash guardado, en vez de los 64 fijos. Como base64 se
 * decodifica sin quejarse aunque falte el ultimo grupo, un hash recortado
 * decodificaba a menos bytes, scrypt derivaba justo esa cantidad, y como
 * deriva por bloques el resultado era el prefijo del hash completo: **la
 * clave correcta abria con un hash mutilado**. Lo encontro este archivo,
 * no una revision a ojo.
 */

import { scrypt } from "node:crypto";
import { promisify } from "node:util";
import {
  claveProvisoria,
  hashearClave,
  LARGO_MINIMO,
  motivoClaveDebil,
  verificarClave,
} from "../src/lib/clave";

const derivar = promisify(scrypt) as (
  clave: string,
  sal: Buffer,
  largo: number,
  opciones: object
) => Promise<Buffer>;

let fallas = 0;
function chequear(nombre: string, ok: boolean) {
  if (!ok) fallas++;
  console.log(`${ok ? "  ok " : "FALLA"}  ${nombre}`);
}

const CLAVE = "una frase larga y tranquila";

async function main() {
  console.log("\n--- el hash ---");
  const t0 = Date.now();
  const hash = await hashearClave(CLAVE);
  const ms = Date.now() - t0;
  console.log(`   ${hash.slice(0, 44)}...  (${hash.length} chars, ${ms} ms)`);

  chequear(
    "lleva los parametros y el largo a la vista",
    hash.startsWith("scrypt$65536$8$1$64$")
  );
  chequear("tarda lo suficiente para frenar la fuerza bruta (>50 ms)", ms > 50);
  chequear("la clave correcta valida", (await verificarClave(CLAVE, hash)).valida);
  chequear(
    "una clave con una letra de diferencia no valida",
    !(await verificarClave("una frase larga y tranquilo", hash)).valida
  );
  chequear("la clave vacia no valida", !(await verificarClave("", hash)).valida);
  chequear(
    "no pide rehashear lo recien hasheado",
    !(await verificarClave(CLAVE, hash)).conviene_rehashear
  );

  const otro = await hashearClave(CLAVE);
  chequear("dos hashes de la misma clave difieren (hay sal)", otro !== hash);
  chequear("el segundo hash tambien valida", (await verificarClave(CLAVE, otro)).valida);

  console.log("\n--- hashes rotos: ninguno abre, ninguno lanza ---");
  const rotos: [string, string][] = [
    ["vacio", ""],
    ["solo el algoritmo", "scrypt"],
    ["parametros que no son numeros", "scrypt$a$b$c$d$e$f"],
    ["otro algoritmo", "bcrypt$65536$8$1$64$aaaa$bbbb"],
    ["sal y hash vacios", "scrypt$65536$8$1$64$$"],
    ["N absurdo, que pediria horas de CPU", "scrypt$999999999$8$1$64$aaaa$bbbb"],
    ["el formato viejo, sin el largo", hash.replace("$64$", "$")],
    ["recortado 3 chars de base64, pierde 1 byte", hash.slice(0, -3)],
    ["recortado 4 chars, pierde 3 bytes: el bug original", hash.slice(0, -4)],
    ["recortado 8 chars", hash.slice(0, -8)],
    ["recortado 12 chars", hash.slice(0, -12)],
    ["largo declarado 61 con 64 bytes adentro", hash.replace("$64$", "$61$")],
    ["largo declarado 32 con 64 bytes adentro", hash.replace("$64$", "$32$")],
    ["N por debajo de la cota", hash.replace("scrypt$65536", "scrypt$512")],
    ["r por encima de la cota", hash.replace("$8$1$64$", "$64$1$64$")],
  ];
  for (const [nombre, roto] of rotos) {
    chequear(nombre, !(await verificarClave(CLAVE, roto)).valida);
  }

  /*
   * El relleno de base64 **no es dato**: 64 bytes son 88 caracteres que
   * terminan en "==", y sacarle uno o dos deja exactamente los mismos 64
   * bytes. Que eso siga abriendo es correcto, y esta escrito como prueba
   * para que nadie lo "arregle" mas adelante creyendo que es un agujero.
   */
  console.log("\n--- el relleno de base64 no es dato: estos SI abren ---");
  chequear(
    "sin un = final valida igual",
    (await verificarClave(CLAVE, hash.slice(0, -1))).valida
  );
  chequear(
    "sin los dos = finales valida igual",
    (await verificarClave(CLAVE, hash.slice(0, -2))).valida
  );

  console.log("\n--- un hash con parametros viejos abre y pide actualizarse ---");
  // Se calcula de verdad con N mas bajo, y no cambiando el texto del hash:
  // si se cambiara el texto, el hash dejaria de corresponder a esa sal.
  const sal = Buffer.from(hash.split("$")[5], "base64");
  const derivada = await derivar(CLAVE.normalize("NFKC"), sal, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  const conNViejo = [
    "scrypt",
    16384,
    8,
    1,
    64,
    sal.toString("base64"),
    derivada.toString("base64"),
  ].join("$");
  const viejo = await verificarClave(CLAVE, conNViejo);
  chequear("un hash con N viejo abre", viejo.valida);
  chequear("y avisa que conviene rehashearlo", viejo.conviene_rehashear);

  console.log("\n--- la politica de claves ---");
  chequear(
    `rechaza menos de ${LARGO_MINIMO} caracteres`,
    motivoClaveDebil("corta") !== null
  );
  chequear(
    "rechaza la que nombra al proyecto",
    motivoClaveDebil("rotary4921distrito") !== null
  );
  chequear("rechaza una sola letra repetida", motivoClaveDebil("aaaaaaaaaaaaaa") !== null);
  chequear("rechaza espacio al final", motivoClaveDebil("frase tranquila ") !== null);
  chequear(
    "rechaza la que contiene el nombre de la persona",
    motivoClaveDebil("ezequiel tiene frio", ["Ezequiel"]) !== null
  );
  chequear("rechaza la larguisima", motivoClaveDebil("x".repeat(300)) !== null);
  chequear("acepta una frase comun", motivoClaveDebil("el gato duerme afuera") === null);
  console.log(`   motivo de "corta": ${motivoClaveDebil("corta")}`);

  console.log("\n--- la clave provisoria ---");
  const provisoria = claveProvisoria();
  console.log(`   de muestra: ${provisoria}`);
  chequear(
    "tiene el formato de cuatro grupos de cuatro",
    /^[a-z0-9]{4}(-[a-z0-9]{4}){3}$/.test(provisoria)
  );
  chequear(
    "pasa la politica que le vamos a exigir al que la cambie",
    motivoClaveDebil(provisoria) === null
  );
  chequear(
    "no se repite en 50 tiradas",
    new Set(Array.from({ length: 50 }, claveProvisoria)).size === 50
  );
  chequear(
    "no trae vocales ni caracteres que se confundan al dictarla",
    !/[aeiou01l]/.test(provisoria.split("-").join(""))
  );
  chequear(
    "sirve para entrar",
    (await verificarClave(provisoria, await hashearClave(provisoria))).valida
  );

  console.log(fallas === 0 ? "\nTodo bien.\n" : `\n${fallas} FALLAS\n`);
  process.exitCode = fallas === 0 ? 0 : 1;
}

main();

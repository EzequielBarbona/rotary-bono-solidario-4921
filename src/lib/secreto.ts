import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/*
 * Cifrar y descifrar lo que se guarda en la base y no es nuestro.
 *
 * Hoy esto lo usan los tokens de Mercado Pago de cada club. El token que
 * un club nos autoriza no sirve solo para cobrar: con el se puede operar
 * su cuenta. Guardarlo en texto plano significaria que un respaldo
 * filtrado —y "scripts/respaldo.mjs" hace respaldos— alcanza para
 * manejarle la plata a 119 clubes.
 *
 * La clave vive en PAGOS_CLAVE, en Vercel, y no en la base: quien se lleva
 * un dump no se lleva la clave. Si algun dia hay que rotarla, los tokens
 * guardados dejan de poder leerse y cada club tiene que volver a
 * autorizar; es molesto y es la unica forma honesta, porque si el codigo
 * pudiera descifrar lo viejo con la clave nueva no habria cifrado nada.
 *
 * AES-256-GCM y no AES-CBC porque GCM ademas autentica: si alguien con
 * acceso de escritura a la base cambia un byte del token, el descifrado
 * falla en vez de devolver basura que despues se le manda a MP.
 */

/** Se guarda con version adelante para poder cambiar de algoritmo sin adivinar. */
const VERSION = "v1";

function clave(): Buffer {
  const crudo = process.env.PAGOS_CLAVE;
  if (!crudo) {
    throw new Error(
      "Falta PAGOS_CLAVE. Se genera con: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\""
    );
  }
  const bytes = Buffer.from(crudo, "base64");
  if (bytes.length !== 32) {
    throw new Error("PAGOS_CLAVE tiene que ser 32 bytes en base64 (AES-256).");
  }
  return bytes;
}

/** Si esta configurada. Sirve para avisar en el panel antes de fallar. */
export function hayClaveDePagos(): boolean {
  try {
    clave();
    return true;
  } catch {
    return false;
  }
}

export function cifrar(texto: string): string {
  // El IV es de 12 bytes porque es el largo que GCM espera; con otro, Node
  // acepta pero el modo pierde las garantias que lo hacen valer la pena.
  const iv = randomBytes(12);
  const cifrador = createCipheriv("aes-256-gcm", clave(), iv);
  const cuerpo = Buffer.concat([cifrador.update(texto, "utf8"), cifrador.final()]);
  return [
    VERSION,
    iv.toString("base64url"),
    cifrador.getAuthTag().toString("base64url"),
    cuerpo.toString("base64url"),
  ].join(".");
}

export function descifrar(guardado: string): string {
  const [version, iv, tag, cuerpo] = guardado.split(".");
  if (version !== VERSION || !iv || !tag || !cuerpo) {
    throw new Error("El valor guardado no tiene el formato esperado.");
  }
  const descifrador = createDecipheriv(
    "aes-256-gcm",
    clave(),
    Buffer.from(iv, "base64url")
  );
  descifrador.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    descifrador.update(Buffer.from(cuerpo, "base64url")),
    descifrador.final(),
  ]).toString("utf8");
}

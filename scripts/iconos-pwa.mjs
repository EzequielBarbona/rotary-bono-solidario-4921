/*
 * Arma los iconos que pide el celular cuando alguien instala el sitio.
 *
 * Queda como script y no como "los hice una vez a mano" porque el dia
 * que cambie el logo hay que rehacer los tres con las mismas medidas, y
 * de memoria eso sale mal: el maskable es el unico que lleva margen, y
 * un maskable sin margen es un logo con los bordes comidos en la mitad
 * de los telefonos Android.
 *
 *   node ./scripts/iconos-pwa.mjs
 */
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOGO = join(raiz, "src/app/icon.png");
const SALIDA = join(raiz, "public");

const AZUL = "#0067c8";

/**
 * El logo centrado sobre el azul de Rotary.
 *
 * `parte` es cuanto del lado ocupa la rueda. En el icono comun va casi
 * entero; en el maskable va al 60%, porque Android le recorta un circulo
 * y lo que queda afuera del 80% central no se ve.
 */
async function icono(lado, parte, archivo) {
  const rueda = await sharp(LOGO)
    .resize(Math.round(lado * parte), Math.round(lado * parte), {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: "lanczos3",
    })
    .toBuffer();

  await sharp({
    create: { width: lado, height: lado, channels: 4, background: AZUL },
  })
    .composite([{ input: rueda, gravity: "centre" }])
    .png()
    .toFile(join(SALIDA, archivo));

  console.log(`  ${archivo}  ${lado}x${lado}`);
}

await icono(192, 0.78, "icono-192.png");
await icono(512, 0.78, "icono-512.png");
await icono(512, 0.6, "icono-maskable-512.png");
console.log("listo");

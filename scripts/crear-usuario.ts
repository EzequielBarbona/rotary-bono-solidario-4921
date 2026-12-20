/*
 * Da de alta una cuenta del panel desde la linea de comandos.
 *
 *   npx tsx scripts/crear-usuario.ts --primero --usuario ezequiel --nombre "Ezequiel Barbona"
 *   npx tsx scripts/crear-usuario.ts --usuario mgomez --nombre "Marcela Gomez" --permisos ventas
 *
 * Existe por una sola razon: **el huevo y la gallina**. Dar de alta una
 * cuenta pide el permiso usuarios.administrar, y ese permiso lo tiene una
 * cuenta, que todavia no existe. Con `--primero` se crea la primera, con
 * todos los permisos, y de ahi en adelante todo se hace desde
 * /admin/usuarios, que es donde tiene que hacerse.
 *
 * Es un .ts y no un .mjs como los demas scripts a proposito: asi importa
 * el hash de contraseñas y el catalogo de permisos de la aplicacion en vez
 * de llevar una copia. Una copia del hash que se desincronice del original
 * es una cuenta que no puede entrar, y el dia que pase nadie se va a
 * acordar de que habia dos.
 *
 * Despues del alta, lo primero que hace la persona al entrar es elegir su
 * contraseña: la que imprime este script es provisoria y no sirve para
 * nada mas.
 */

import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { claveProvisoria, hashearClave } from "../src/lib/clave";
import { PLANTILLAS, TODOS_LOS_PERMISOS, type Permiso } from "../src/lib/permisos";

for (const linea of readFileSync("./.env.local", "utf8").split(/\r?\n/)) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

// La directa, no la pooleada: este script escribe y se corre una vez.
const cadena = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!cadena) {
  console.error("Falta DATABASE_URL_UNPOOLED en .env.local.");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: cadena }) });

/** Lee --clave valor de la linea de comandos. */
function argumento(nombre: string): string | null {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}
const bandera = (nombre: string) => process.argv.includes(`--${nombre}`);

function ayuda(): never {
  console.log(`
Uso:
  npx tsx scripts/crear-usuario.ts --usuario <usuario> --nombre "<nombre>" [opciones]

Opciones:
  --primero           Le da todos los permisos. Solo funciona si no hay
                      ninguna cuenta activa todavia.
  --email <correo>    Opcional. Tambien sirve para entrar.
  --permisos <id>     Una plantilla, en vez de --primero. Las que hay:
${PLANTILLAS.map((p) => `                        ${p.id.padEnd(16)} ${p.nombre}`).join("\n")}
`);
  process.exit(1);
}

async function main() {
  const usuario = argumento("usuario")?.trim().toLowerCase().replace(/\s+/g, "");
  const nombre = argumento("nombre")?.trim();
  const email = argumento("email")?.trim().toLowerCase() ?? null;
  const plantillaId = argumento("permisos");
  const primero = bandera("primero");

  if (!usuario || !nombre) ayuda();
  if (!/^[a-z0-9._-]+$/.test(usuario) || usuario.length < 3) {
    console.error(
      `El usuario "${usuario}" no sirve: solo letras sin acento, numeros, puntos, guiones y guiones bajos, y al menos 3 caracteres.`
    );
    process.exit(1);
  }

  // Que permisos le toca.
  let permisos: Permiso[];
  if (primero) {
    const activas = await prisma.usuario.count({ where: { activo: true } });
    if (activas > 0) {
      console.error(
        `Ya hay ${activas} cuenta(s) activa(s): --primero no corre.\n` +
          `Las cuentas nuevas se dan de alta desde /admin/usuarios, que es donde queda anotado quien las creo.`
      );
      process.exit(1);
    }
    permisos = TODOS_LOS_PERMISOS;
  } else if (plantillaId) {
    const plantilla = PLANTILLAS.find((p) => p.id === plantillaId);
    if (!plantilla) {
      console.error(`No existe la plantilla "${plantillaId}".`);
      ayuda();
    }
    permisos = plantilla.permisos;
  } else {
    console.error("Falta --primero o --permisos <plantilla>.");
    ayuda();
  }

  const tomado = await prisma.usuario.findFirst({
    where: { OR: [{ usuario }, ...(email ? [{ email }] : [])] },
    select: { usuario: true },
  });
  if (tomado) {
    console.error(`Ya hay una cuenta con ese usuario o correo ("${tomado.usuario}").`);
    process.exit(1);
  }

  const clave = claveProvisoria();
  const creada = await prisma.usuario.create({
    data: {
      usuario,
      nombre,
      email,
      claveHash: await hashearClave(clave),
      // Siempre: la clave que imprime una terminal y queda en el historial
      // del shell no puede ser la definitiva.
      debeCambiarClave: true,
      creadoPor: "scripts/crear-usuario.ts",
      permisos: {
        create: permisos.map((permiso) => ({
          permiso,
          alcance: "*",
          otorgadoPor: "scripts/crear-usuario.ts",
        })),
      },
    },
  });

  console.log(`
Cuenta creada.

  nombre     ${nombre}
  usuario    ${usuario}${email ? `\n  correo     ${email}` : ""}
  permisos   ${permisos.length} (sin acotar a ninguna campaña ni club)
  id         ${creada.id}

  CONTRASENA PROVISORIA:  ${clave}

Esta contraseña se ve una sola vez y no queda guardada en ningun lado.
Al entrar, el panel va a pedir que la cambie antes de dejar hacer otra cosa.

Borra esta linea del historial de la terminal cuando termines.
`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

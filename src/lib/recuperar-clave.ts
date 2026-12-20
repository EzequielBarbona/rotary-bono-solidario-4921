import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { hashearClave, motivoClaveDebil } from "@/lib/clave";
import {
  cerrarTodasLasSesiones,
  igualesEnTiempoConstante,
} from "@/lib/sesion-usuario";
import { normalizarEmail } from "@/lib/usuarios";

/*
 * El "olvidé mi contraseña" por correo.
 *
 * Hasta acá la unica forma de recuperar una cuenta era que otra persona
 * con permiso la reseteara desde `/admin/usuarios` y le dictara la
 * provisoria. Eso **no se saca** y sigue siendo el camino de la cuenta sin
 * correo; lo que esto agrega es el camino de la persona sola, que es lo
 * que hace falta cuando hay una sola cuenta de panel en todo el distrito y
 * el unico repuesto es la llave de emergencia.
 *
 * La objecion que estaba escrita en `resetearClave()` sigue siendo cierta:
 * una recuperacion que depende de que el correo llegue es una recuperacion
 * que a veces no existe. Por eso son **dos caminos y no uno**, y por eso
 * esta pantalla dice que si el correo no llega hay que pedirle a alguien
 * del comite que resetee la clave desde el panel.
 */

/** Cuanto vale el link. Una hora: lo que tarda alguien en abrir el mail. */
const HORAS = 1;

/*
 * No se manda otro correo si el anterior salio hace menos de esto. Sin
 * freno, el formulario es una forma de llenarle la casilla a cualquiera
 * cuyo correo se conozca; y el que no vio el primer mail tampoco va a ver
 * mas rapido el segundo.
 */
const ESPERA_MINUTOS = 2;

/** La fila de `Setting` donde vive el pedido de una cuenta. */
const clave_ = (usuarioId: number) => `clave.recuperar.${usuarioId}`;

type Pedido = { hash: string; expiraAt: string; pedidoAt: string };

/*
 * sha256 y no scrypt, por lo mismo que el token del padron: no es una
 * contraseña que alguien elija, es un valor al azar de 256 bits.
 */
const huella = (secreto: string) =>
  createHash("sha256").update(secreto, "utf8").digest("hex");

/*
 * Lo que viaja en el link: el id de la cuenta y el secreto. El id va
 * adelante porque sin el habria que probar el secreto contra todas las
 * filas, y eso es justo lo que no se puede hacer en tiempo constante.
 * Que el id se vea no abre nada: son correlativos y cualquiera los
 * adivina; lo que no se adivina es el secreto.
 */
const armarCodigo = (usuarioId: number, secreto: string) =>
  `${usuarioId}-${secreto}`;

function partirCodigo(codigo: string): { usuarioId: number; secreto: string } | null {
  const corte = codigo.indexOf("-");
  if (corte < 1) return null;
  const usuarioId = Number(codigo.slice(0, corte));
  const secreto = codigo.slice(corte + 1);
  if (!Number.isInteger(usuarioId) || usuarioId < 1 || !secreto) return null;
  return { usuarioId, secreto };
}

/** Lee el pedido de una cuenta. `null` tambien si la fila quedo rota. */
async function leer(usuarioId: number): Promise<Pedido | null> {
  const fila = await prisma.setting.findUnique({ where: { key: clave_(usuarioId) } });
  if (!fila) return null;
  try {
    const dato = JSON.parse(fila.value) as Pedido;
    if (!dato?.hash || !dato?.expiraAt) return null;
    return dato;
  } catch {
    /*
     * Una fila rota no puede dejar a nadie sin poder pedir otro link: se
     * trata como si no hubiera pedido, y el proximo la pisa.
     */
    return null;
  }
}

export type ResultadoDePedido =
  /** Se mando el correo. `clave` es el link, para escribirlo en el mail. */
  | { mandar: true; email: string; nombre: string; codigo: string; expiraAt: Date }
  /** No hay a quien mandarle, o ya se le mando hace muy poco. */
  | { mandar: false };

/**
 * Prepara la recuperacion de la cuenta que tenga ese correo.
 *
 * Devuelve `mandar: false` cuando no hay cuenta con ese correo, cuando
 * esta desactivada o cuando ya se le mando uno hace menos de dos minutos.
 * **La pantalla contesta lo mismo en todos los casos**: si dijera "no hay
 * ninguna cuenta con ese correo", el formulario pasaria a ser la forma de
 * averiguar quien del distrito tiene cuenta.
 */
export async function pedirRecuperacion(
  emailEscrito: string
): Promise<ResultadoDePedido> {
  const email = normalizarEmail(emailEscrito);
  if (!email) return { mandar: false };

  const persona = await prisma.usuario.findFirst({
    where: { email, activo: true },
    select: { id: true, nombre: true, email: true },
  });
  if (!persona?.email) return { mandar: false };

  const anterior = await leer(persona.id);
  if (anterior) {
    const desde = new Date(anterior.pedidoAt ?? 0).getTime();
    if (Date.now() - desde < ESPERA_MINUTOS * 60_000) return { mandar: false };
  }

  const secreto = randomBytes(32).toString("base64url");
  const expiraAt = new Date(Date.now() + HORAS * 60 * 60_000);
  const dato: Pedido = {
    hash: huella(secreto),
    expiraAt: expiraAt.toISOString(),
    pedidoAt: new Date().toISOString(),
  };
  await prisma.setting.upsert({
    where: { key: clave_(persona.id) },
    create: { key: clave_(persona.id), value: JSON.stringify(dato) },
    update: { value: JSON.stringify(dato) },
  });

  return {
    mandar: true,
    email: persona.email,
    nombre: persona.nombre,
    codigo: armarCodigo(persona.id, secreto),
    expiraAt,
  };
}

/**
 * De que cuenta es un codigo, si todavia vale.
 *
 * Lo usa la pantalla para decidir si dibuja el formulario o el cartel de
 * "este link ya no sirve", y lo vuelve a usar la ruta al guardar: entre
 * que se dibujo la pantalla y el click el link pudo vencer.
 */
export async function cuentaDelCodigo(
  codigo: string
): Promise<{ usuarioId: number; nombre: string; usuario: string | null } | null> {
  const partes = partirCodigo(codigo);
  if (!partes) return null;

  const pedido = await leer(partes.usuarioId);
  if (!pedido) return null;
  if (new Date(pedido.expiraAt).getTime() < Date.now()) return null;
  if (!igualesEnTiempoConstante(huella(partes.secreto), pedido.hash)) return null;

  const persona = await prisma.usuario.findFirst({
    where: { id: partes.usuarioId, activo: true },
    select: { id: true, nombre: true, usuario: true },
  });
  if (!persona) return null;
  return { usuarioId: persona.id, nombre: persona.nombre, usuario: persona.usuario };
}

/**
 * Cambia la clave con un codigo de recuperacion y quema el codigo.
 *
 * La clave nueva pasa por el mismo control de debilidad que el cambio
 * normal: una recuperacion no puede ser la puerta por la que entra una
 * clave de seis letras.
 */
export async function usarRecuperacion(
  codigo: string,
  claveNueva: string
): Promise<{ ok: true; usuarioId: number; nombre: string } | { ok: false; motivo: string }> {
  const cuenta = await cuentaDelCodigo(codigo);
  if (!cuenta) {
    return {
      ok: false,
      motivo: "Este link ya no sirve. Pedí uno nuevo desde «Olvidé mi contraseña».",
    };
  }

  const debil = motivoClaveDebil(claveNueva, [
    cuenta.nombre,
    cuenta.usuario ?? "",
  ]);
  if (debil) return { ok: false, motivo: debil };

  await prisma.usuario.update({
    where: { id: cuenta.usuarioId },
    data: {
      claveHash: await hashearClave(claveNueva),
      // La eligio la persona: no hay nada que cambiar despues.
      debeCambiarClave: false,
      intentosFallidos: 0,
      bloqueadoHasta: null,
    },
  });

  /*
   * El codigo se borra antes de cerrar las sesiones y en una sola
   * operacion: si el mail se reenvio o alguien abrio el link dos veces,
   * el segundo intento tiene que encontrar la fila ya borrada.
   */
  await prisma.setting
    .delete({ where: { key: clave_(cuenta.usuarioId) } })
    .catch(() => null);

  /*
   * Todas, por lo mismo que `resetearClave()`: si se llego hasta aca es
   * porque la persona perdio el control de la cuenta, y las sesiones
   * abiertas son justo lo que hay que cortar.
   */
  await cerrarTodasLasSesiones(cuenta.usuarioId);

  return { ok: true, usuarioId: cuenta.usuarioId, nombre: cuenta.nombre };
}

/** Para la prueba y para el panel: cuantos pedidos vivos hay. */
export const hayPedidoVigente = async (usuarioId: number) => {
  const p = await leer(usuarioId);
  return !!p && new Date(p.expiraAt).getTime() > Date.now();
};

/*
 * Se exporta para que la pantalla diga cuanto vale el link sin repetir el
 * numero, que es como una pantalla termina diciendo una hora y el codigo
 * usando otra.
 */
export const HORAS_DEL_LINK = HORAS;

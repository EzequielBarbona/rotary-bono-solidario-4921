// Nombrados y no `import webpush from`: web-push 4 es ESM y no tiene
// export default. Con el default, el build se cae recien al compilar.
import { sendNotification, setVapidDetails } from "web-push";
import { prisma } from "@/lib/prisma";
import { conLimite } from "@/lib/con-limite";
import { raffleConfig } from "@/lib/config";
import { leerTitular } from "@/lib/titular";
import { TODO, armarAlcance } from "@/lib/admin-auth";
import type { Permiso } from "@/lib/permisos";

/*
 * Los avisos que le llegan al celular de quien atiende el panel.
 *
 * Son para lo que alguien tiene que ir a hacer: un comprobante que
 * espera que lo miren, una oferta nueva, una subasta que cerro y hay que
 * adjudicar. **No son un canal para hablarle al comprador**: el que
 * oferta o compra no tiene cuenta y no recibe nada por aca; se le avisa
 * por telefono, como siempre.
 *
 * El aviso se arma en el momento y se manda. No se guarda: el historial
 * de lo que paso ya esta en las ordenes, en las ofertas y en la
 * auditoria, y una tabla de avisos sin leer seria una segunda version de
 * esa historia, que a los dos meses no coincide.
 *
 * Quien recibe sale de los permisos que ya existen: el que puede
 * confirmar las ventas de una campaña recibe los avisos de esa campaña,
 * y el que maneja las subastas de un club recibe las de ese club. No hay
 * una lista de suscriptores aparte, que es lo que se desactualiza cuando
 * cambia la comision del club.
 */

export type Aviso = {
  titulo: string;
  cuerpo: string;
  /** A donde lleva al tocarlo. Siempre una ruta del panel. */
  url: string;
  /**
   * Avisos con la misma etiqueta se pisan en la pantalla del telefono.
   * Es lo que evita que una subasta movida deje treinta notificaciones
   * apiladas: queda la ultima, que es la que importa.
   */
  etiqueta?: string;
};

export const hayPush = () =>
  Boolean(process.env.PUSH_VAPID_PUBLICA && process.env.PUSH_VAPID_PRIVADA);

/** La clave que el navegador necesita para suscribirse. Es publica. */
export const clavePublica = () => process.env.PUSH_VAPID_PUBLICA ?? null;

let configurado = false;

function configurar() {
  if (configurado) return;
  setVapidDetails(
    /*
     * El "subject" va en cada envio y es a donde escribe el servicio de
     * push si algo anda mal. Se usa el sitio y no un correo de nadie:
     * los correos de las personas cambian con cada cambio de autoridades
     * y quedarian viejos adentro de una variable de Vercel.
     */
    raffleConfig.siteUrl,
    process.env.PUSH_VAPID_PUBLICA!,
    process.env.PUSH_VAPID_PRIVADA!
  );
  configurado = true;
}

/**
 * Las cuentas activas que tienen ese permiso sobre alguno de esos alcances.
 *
 * `alcances` ya viene con los valores concretos ("club:Neuquén"); el "*"
 * se agrega siempre, porque quien tiene el permiso sin acotar lo tiene
 * sobre todo.
 */
async function quienesPueden(permiso: Permiso, alcances: string[]): Promise<number[]> {
  const filas = await prisma.usuarioPermiso.findMany({
    where: {
      permiso,
      alcance: { in: [TODO, ...alcances] },
      usuario: { activo: true },
    },
    select: { usuarioId: true },
    distinct: ["usuarioId"],
  });
  return filas.map((f) => f.usuarioId);
}

/**
 * Manda el aviso a todos los telefonos de esas cuentas.
 *
 * Devuelve a cuantos telefonos se mando. **Nunca tira y nunca tarda**: un
 * aviso que no sale no puede voltear la confirmacion de un pago ni la
 * oferta de alguien, y tampoco puede dejar al comprador mirando una
 * pantalla que gira porque el servicio de push no contesta. Lo peor que
 * pasa es que la persona se entere al entrar al panel, que es como se
 * enteraba antes de que esto existiera.
 *
 * Los 4 segundos no son para que el aviso llegue mas rapido: son para
 * dejar de esperarlo. El envio sigue su camino igual.
 */
export async function avisarA(usuarioIds: number[], aviso: Aviso): Promise<number> {
  return conLimite(mandar(usuarioIds, aviso), 0, 4000);
}

async function mandar(usuarioIds: number[], aviso: Aviso): Promise<number> {
  if (!hayPush() || usuarioIds.length === 0) return 0;

  const suscripciones = await prisma.suscripcionPush.findMany({
    where: { usuarioId: { in: usuarioIds } },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });
  if (suscripciones.length === 0) return 0;

  configurar();
  const cuerpo = JSON.stringify(aviso);
  let mandados = 0;

  await Promise.all(
    suscripciones.map(async (s) => {
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          cuerpo,
          { TTL: 60 * 60 * 12 }
        );
        mandados++;
        await prisma.suscripcionPush.update({
          where: { id: s.id },
          data: { ultimoEnvio: new Date(), fallos: 0 },
        });
      } catch (error) {
        /*
         * 404 y 410 son el servicio de push diciendo que ese telefono ya
         * no existe —se desinstalo la app, se limpiaron los datos del
         * navegador—. Esa fila se borra en el acto: reintentarla es
         * frenar los envios de los demas para siempre.
         */
        const codigo = (error as { statusCode?: number }).statusCode;
        if (codigo === 404 || codigo === 410) {
          await prisma.suscripcionPush.delete({ where: { id: s.id } }).catch(() => {});
          return;
        }
        // Cualquier otra falla puede ser pasajera. A la tercera seguida
        // se borra igual.
        const fila = await prisma.suscripcionPush
          .update({ where: { id: s.id }, data: { fallos: { increment: 1 } } })
          .catch(() => null);
        if (fila && fila.fallos >= 3) {
          await prisma.suscripcionPush.delete({ where: { id: s.id } }).catch(() => {});
        }
        console.error(`[push] no se pudo avisar (${codigo ?? "sin codigo"})`);
      }
    })
  );

  return mandados;
}

/** A los que manejan lo que vende ese club (o el distrito). */
export async function avisarPorTitular(
  permiso: Permiso,
  titular: string,
  aviso: Aviso
): Promise<number> {
  const leido = leerTitular(titular);
  if (!leido) return 0;
  // Lo del distrito lo ve quien tiene el permiso sin acotar, igual que en
  // `puedeSobreTitular()`: "distrito" no es un valor de alcance.
  const alcances = leido.tipo === "club" ? [armarAlcance("club", leido.valor)] : [];
  return avisarA(await quienesPueden(permiso, alcances), aviso);
}

/**
 * A todos los que tienen un permiso que no se acota.
 *
 * Es para lo que es del distrito entero y no de un club ni de una
 * campaña: los anotados a un evento del calendario, por ejemplo.
 */
export async function avisarPorPermiso(permiso: Permiso, aviso: Aviso): Promise<number> {
  return avisarA(await quienesPueden(permiso, []), aviso);
}

/** A los que atienden las ventas de esa campaña. */
export async function avisarPorCampania(
  permiso: Permiso,
  slug: string,
  aviso: Aviso
): Promise<number> {
  return avisarA(
    await quienesPueden(permiso, [armarAlcance("campania", slug)]),
    aviso
  );
}

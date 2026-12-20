import { NextResponse } from "next/server";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { enviarCorreoDeRecuperacion } from "@/lib/email";
import { HORAS_DEL_LINK, pedirRecuperacion } from "@/lib/recuperar-clave";
import { siteOrigin } from "@/lib/config";

/*
 * Pedir el link para elegir una contraseña nueva.
 *
 * Contesta **siempre lo mismo**, haya cuenta con ese correo o no: si
 * distinguiera, el formulario pasaria a ser la forma de averiguar quien
 * del distrito tiene cuenta, y encima sin dejar rastro, porque no hace
 * falta acertar ninguna clave para preguntar.
 *
 * Anda sin javascript, igual que el ingreso y por el mismo motivo: es la
 * pantalla a la que se llega cuando ya no se puede entrar, asi que no
 * puede depender de que cargue un chunk.
 */

const esFormularioCrudo = (request: Request) =>
  (request.headers.get("content-type") ?? "").includes(
    "application/x-www-form-urlencoded"
  );

// La misma respuesta para todos los casos. Ver arriba.
const LISTO =
  "Si hay una cuenta con ese correo, te mandamos un link para elegir una contraseña nueva. Puede tardar unos minutos; mirá también el correo no deseado.";

export async function POST(request: Request) {
  const crudo = esFormularioCrudo(request);
  const cuerpo = crudo
    ? Object.fromEntries(await request.formData())
    : await request.json().catch(() => null);
  const email = typeof cuerpo?.email === "string" ? cuerpo.email : "";

  const resultado = await pedirRecuperacion(email);

  if (resultado.mandar) {
    /*
     * El origen sale de `NEXT_PUBLIC_SITE_URL` y **no de `request.url`**,
     * que es de donde lo saca el resto de esta ruta y el ingreso.
     *
     * Es al reves que el link de difusion, que sale del navegador a
     * proposito para que lo que se manda desde una vista previa apunte a
     * esa vista previa. Un correo no: se abre en otro aparato y horas
     * despues, asi que tiene que llevar la direccion de verdad del sitio y
     * no la del pedido que lo disparo. Con `request.url` el link quedaria
     * apuntando a la URL larga del deploy, o —probando con `next start`—
     * directamente a `localhost:3000`, que en el telefono de la persona no
     * es ningun lado. Y es el unico link del tramite: si no sirve, no hay
     * recuperacion.
     */
    const origen = siteOrigin();
    const link = `${origen}/recuperar?c=${encodeURIComponent(resultado.codigo)}`;

    /*
     * Se anota el pedido y no el link: el registro de auditoria lo lee
     * cualquiera que administre el panel, y con el codigo adentro
     * cualquiera de ellos podria cambiarle la clave a otro.
     */
    await registrar({
      actor: { usuarioId: null, nombre: email },
      accion: ACCION.claveRecuperacionPedida,
      objeto: "usuario",
      detalle: { expiraAt: resultado.expiraAt.toISOString() },
      ip: ipDePedido(request),
    });

    /*
     * Si el correo no sale, la persona igual tiene que ver el mismo
     * mensaje: decirle "no se pudo mandar" le confirma que la cuenta
     * existe. Queda en el log del servidor, que es desde donde se
     * rescata el link si Resend esta caido.
     */
    try {
      await enviarCorreoDeRecuperacion({
        para: resultado.email,
        nombre: resultado.nombre,
        link,
        horas: HORAS_DEL_LINK,
      });
    } catch (error) {
      console.error("[recuperar] no se pudo mandar el correo:", error);
      console.log(`[recuperar] link para ${resultado.email}: ${link}`);
    }
  }

  if (crudo) {
    const url = new URL("/recuperar", new URL(request.url).origin);
    url.searchParams.set("listo", "1");
    return NextResponse.redirect(url, 303);
  }
  return NextResponse.json({ ok: true, mensaje: LISTO });
}

import { Resend } from "resend";
import type { Campania } from "@/lib/campanias";
import { textosDePanel } from "@/lib/panel-campania";

type ConfirmationEmailInput = {
  /** La campaña de la orden: pone el asunto, el sorteo y el cierre del mail. */
  campania: Campania;
  buyerName: string;
  buyerEmail: string;
  ticketNumbers: number[];
  totalAmount: number;
  orderId: number;
};

export async function sendConfirmationEmail(input: ConfirmationEmailInput) {
  const { campania, buyerName, buyerEmail, ticketNumbers, totalAmount, orderId } =
    input;
  // El sorteo, el agradecimiento y el relleno con ceros son los mismos que
  // usa el aviso de WhatsApp del panel: un comprador no puede recibir dos
  // mensajes que digan cosas distintas.
  const textos = textosDePanel(campania);
  const numbersText = ticketNumbers
    .sort((a, b) => a - b)
    .map((n) => n.toString().padStart(textos.digitos, "0"))
    .join(", ");

  const subject = `Confirmación de compra - ${campania.titulo}`;
  const body = [
    `Hola ${buyerName},`,
    "",
    `Tu compra fue confirmada. Número de orden: ${orderId}.`,
    `Tus números: ${numbersText}`,
    `Monto total: $${totalAmount} ARS`,
    textos.sorteo,
    "",
    textos.gracias,
  ].join("\n");

  if (!process.env.RESEND_API_KEY) {
    /*
     * El cuerpo solo se escribe fuera de produccion. Lleva el nombre y el
     * correo de quien compro, y el registro de Vercel lo lee cualquiera
     * que tenga acceso al proyecto.
     */
    console.log("[email] RESEND_API_KEY no configurada, no se envio el correo de confirmacion.");
    if (process.env.NODE_ENV !== "production") {
      console.log(`Para: ${buyerEmail}\nAsunto: ${subject}\n\n${body}`);
    }
    return { sent: false as const };
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  await resend.emails.send({
    from:
      process.env.RESEND_FROM_EMAIL ??
      "Bonos solidarios de Rotary <onboarding@resend.dev>",
    to: buyerEmail,
    subject,
    text: body,
  });

  return { sent: true as const };
}

type RecuperacionInput = {
  para: string;
  nombre: string;
  /** El link entero, ya armado con el origen del sitio. */
  link: string;
  horas: number;
};

/**
 * El correo con el link para elegir una contraseña nueva.
 *
 * Va en **texto plano y con el link escrito entero**, no detras de un
 * boton: los clientes de correo que no dibujan HTML son justo los del
 * telefono viejo desde el que se entra, y un "hacé clic acá" que no se
 * puede copiar deja a la persona sin forma de seguir. Por lo mismo no
 * lleva logo ni colores: lo unico que tiene que hacer es llegar.
 *
 * **Nunca lleva la contraseña**, ni una provisoria: lo que viaja es un
 * codigo que vence y que solo sirve para elegir una nueva. Un correo es
 * texto guardado para siempre en dos casillas y en el servidor del medio.
 */
export async function enviarCorreoDeRecuperacion(input: RecuperacionInput) {
  const { para, nombre, link, horas } = input;

  const subject = "Recuperá tu contraseña · Distrito Rotary 4921";
  const body = [
    `Hola ${nombre},`,
    "",
    "Alguien pidió recuperar la contraseña de tu cuenta en el sitio del",
    "Distrito 4921. Si fuiste vos, entrá acá y elegí una nueva:",
    "",
    link,
    "",
    `El link vale ${horas} hora${horas === 1 ? "" : "s"} y se usa una sola vez.`,
    "",
    "Si no lo pediste, no hace falta que hagas nada: tu contraseña sigue",
    "siendo la de siempre y este link vence solo.",
  ].join("\n");

  if (!process.env.RESEND_API_KEY) {
    /*
     * Sin clave de Resend no se tira, pero el cuerpo **solo** se escribe
     * fuera de produccion: lleva el link, y el link es una llave que
     * cambia la contrasena de esa cuenta. Escribirlo en el registro de
     * Vercel convierte "ver los logs del proyecto" en "entrar como
     * cualquiera", que es peor que quedarse sin recuperacion. En local, en
     * cambio, es la unica forma de probar esto sin mandar un correo.
     */
    console.log(
      "[email] RESEND_API_KEY no configurada, no salio el correo de recuperacion.",
    );
    if (process.env.NODE_ENV !== "production") {
      console.log(`Para: ${para}\nAsunto: ${subject}\n\n${body}`);
    }
    return { sent: false as const };
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  await resend.emails.send({
    from:
      process.env.RESEND_FROM_EMAIL ??
      "Distrito Rotary 4921 <onboarding@resend.dev>",
    to: para,
    subject,
    text: body,
  });

  return { sent: true as const };
}

/*
 * Digital Asset Links: lo que une la app de Play Store con este sitio.
 *
 * La app de Android no es una app: es este mismo sitio adentro de una
 * TWA (Trusted Web Activity). Chrome la abre a pantalla completa **solo
 * si** encuentra en este archivo la huella del certificado con el que
 * se firmo el .aab que esta en Play. Sin eso la app igual funciona,
 * pero arriba queda la barra del navegador con la URL, y entonces no se
 * entiende para que se instalo.
 *
 * Va en una ruta y no en un archivo de `public/` porque la huella no se
 * sabe hasta que Google firma la app, y porque son dos: la de la clave
 * de carga y la que genera Play al firmar de nuevo (Play App Signing).
 * Olvidarse de la segunda es el error clasico: en el celular del que
 * compilo anda, y en el que baja de Play aparece la barra.
 *
 * Mientras no esten las variables contesta 404, a proposito: un archivo
 * con una huella de mentira hace que Chrome lo tome por bueno y deje de
 * reintentar, y despues no se entiende por que sigue mostrando la barra.
 */

export const dynamic = "force-dynamic";

const SHA256 = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/;

export function GET() {
  const paquete = process.env.TWA_PAQUETE?.trim();
  const huellas = (process.env.TWA_HUELLAS ?? "")
    .split(",")
    .map((h) => h.trim().toUpperCase())
    .filter((h) => SHA256.test(h));

  if (!paquete || huellas.length === 0) {
    return new Response("Not found", { status: 404 });
  }

  const enlace = [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: paquete,
        sha256_cert_fingerprints: huellas,
      },
    },
  ];

  return new Response(JSON.stringify(enlace, null, 2), {
    headers: {
      "Content-Type": "application/json",
      // Chrome lo relee cada tanto; una hora alcanza y no deja el sitio
      // atado a una huella vieja si hay que rotar la clave.
      "Cache-Control": "public, max-age=3600",
    },
  });
}

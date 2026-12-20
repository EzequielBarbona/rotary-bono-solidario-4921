import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, sesionDeClave } from "@/lib/admin-auth";
import { ACCION, agenteDePedido, ipDePedido, registrar } from "@/lib/auditoria";
import { COOKIE_SESION, OPCIONES_COOKIE, crearSesion } from "@/lib/sesion-usuario";
import { ingresar } from "@/lib/usuarios";
import { aparienciaDeCuenta } from "@/lib/pertenencia";
import { COOKIE_APARIENCIA, OPCIONES_APARIENCIA } from "@/lib/tema";

/*
 * El ingreso al sitio, con cuenta.
 *
 * Vivia en /api/admin/login, de cuando la unica cuenta era la del
 * panel. Es una sola ruta y no una para el panel y otra para el que
 * compra: la cuenta es la misma, las reglas de intentos fallidos y
 * bloqueo son las mismas, y dos rutas iguales terminan con una de las
 * dos sin el limite de intentos.
 *
 * Dos caminos, y el orden importa:
 *
 * 1. **Usuario y contraseña.** Es el normal. Abre una sesion en la base y
 *    la cookie se lleva un token al azar, no la clave.
 * 2. **Solo la clave**, sin usuario: las claves de antes
 *    (`ADMIN_SECRET` y las de cada campaña). Sigue andando mientras dure
 *    la transicion, y es la unica forma de entrar cuando todavia no se
 *    dio de alta a nadie. La cookie es la vieja, con otro nombre, asi que
 *    los dos sistemas conviven sin pisarse.
 *
 * Hay un solo formulario para los dos casos y no uno por campaña: nadie
 * tiene que elegir "quien soy" antes de escribir su clave.
 */

// Las mismas que usa el ingreso con Google: viven en sesion-usuario.
const opcionesCookie = OPCIONES_COOKIE;

/*
 * Esta ruta la llaman de dos maneras, y las dos tienen que andar.
 *
 * Con javascript, el formulario manda JSON por fetch y lee el error de la
 * respuesta sin recargar. **Sin javascript, el navegador manda el
 * formulario crudo** (`application/x-www-form-urlencoded`), y entonces lo
 * que espera es una redireccion, no un JSON: un JSON lo dibujaria como
 * texto pelado en la pantalla.
 *
 * El camino sin javascript no es un lujo. Desde el celular, hasta que no
 * llega React el `onSubmit` no existe, y con una raya de señal eso puede
 * no llegar nunca: el que apretaba Ingresar veia la pantalla parpadear y
 * volver vacia, sin un solo mensaje, y en el servidor no quedaba ni el
 * intento. Si el ingreso depende de que haya javascript, el dia que no
 * cargue nadie puede entrar al panel.
 */
function esFormularioCrudo(request: Request): boolean {
  return (request.headers.get("content-type") ?? "").includes(
    "application/x-www-form-urlencoded"
  );
}

/*
 * 303 y no 307: despues de un POST, el 303 hace que el navegador pida el
 * destino con GET. Con un 307 repetiria el POST contra la pantalla.
 */
function irA(request: Request, destino: string, error?: string) {
  const url = new URL(destino, new URL(request.url).origin);
  if (error) url.searchParams.set("error", error);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  const crudo = esFormularioCrudo(request);
  const cuerpo = crudo
    ? Object.fromEntries(await request.formData())
    : await request.json().catch(() => null);
  const clave = typeof cuerpo?.password === "string" ? cuerpo.password : "";
  const identificador = typeof cuerpo?.usuario === "string" ? cuerpo.usuario.trim() : "";
  /*
   * A donde vuelve el navegador cuando no hay javascript. Sale de un campo
   * escondido del formulario y no de `Referer`, que los navegadores
   * recortan: `desde` es la pantalla del formulario, para poder mostrar el
   * error ahi mismo, y `volverA` es a donde va si entro.
   */
  const desde = typeof cuerpo?.desde === "string" && cuerpo.desde.startsWith("/")
    ? cuerpo.desde
    : "/admin";
  const volverA = typeof cuerpo?.volverA === "string" && cuerpo.volverA.startsWith("/")
    ? cuerpo.volverA
    : desde;
  const ip = ipDePedido(request);

  /*
   * El pedido que trae el campo `usuario`, aunque venga vacio, quiso
   * entrar con su cuenta: no se lo manda al camino de la clave suelta.
   * Sin esto, un usuario en blanco caia ahi y contestaba "Contraseña
   * incorrecta." —el mensaje de la llave de emergencia— sobre una clave
   * de cuenta que podia estar bien, que es el peor error posible: manda a
   * cambiar lo unico que no estaba mal.
   */
  if (cuerpo && "usuario" in cuerpo && !identificador) {
    const mensaje = "Escribí tu usuario o tu correo.";
    if (crudo) return irA(request, desde, mensaje);
    return NextResponse.json({ error: mensaje }, { status: 400 });
  }

  // ---------------------------------------------- con cuenta
  if (identificador) {
    const resultado = await ingresar(identificador, clave);

    if (!resultado.ok) {
      /*
       * Se anota el rechazo, que es la mitad del valor de tener un
       * registro: cinco intentos fallidos sobre la misma cuenta un
       * domingo a la noche es exactamente lo que uno quiere poder ver
       * despues. No se anotan los intentos sobre una cuenta ya bloqueada,
       * para que el que esta probando no pueda llenar la tabla.
       */
      if (!resultado.bloqueadaHasta) {
        await registrar({
          actor: { usuarioId: null, nombre: identificador },
          accion: ACCION.sesionRechazada,
          objeto: "sesion",
          detalle: { identificador },
          ip,
        });
      }
      if (crudo) return irA(request, desde, resultado.motivo);
      return NextResponse.json({ error: resultado.motivo }, { status: 401 });
    }

    const token = await crearSesion(resultado.usuarioId, agenteDePedido(request));
    await registrar({
      actor: { usuarioId: resultado.usuarioId, nombre: identificador },
      accion: ACCION.sesionIniciada,
      objeto: "sesion",
      ip,
    });

    // Con la clave provisoria el panel no deja hacer nada hasta cambiarla,
    // asi que sin javascript se va directo ahi y no a lo que pidio.
    const respuesta = crudo
      ? irA(request, resultado.debeCambiarClave ? "/admin" : volverA)
      : NextResponse.json({
          ok: true,
          // La pantalla manda a cambiar la clave antes de dejar hacer nada
          // mas. Hasta que no se cambie, sesionConPermiso() niega todo.
          debeCambiarClave: resultado.debeCambiarClave,
        });
    respuesta.cookies.set(COOKIE_SESION, token, opcionesCookie);
    // Por si quedo la cookie del sistema viejo: una sola sesion a la vez.
    respuesta.cookies.set(ADMIN_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    const apariencia = await aparienciaDeCuenta(resultado.usuarioId);
    if (apariencia) respuesta.cookies.set(COOKIE_APARIENCIA, apariencia, OPCIONES_APARIENCIA);
    return respuesta;
  }

  // ---------------------------------------------- con una clave de antes
  const sesion = sesionDeClave(clave);
  if (!sesion) {
    await registrar({
      actor: { usuarioId: null, nombre: "sin usuario" },
      accion: ACCION.sesionRechazada,
      objeto: "sesion",
      detalle: { conClaveSuelta: true },
      ip,
    });
    if (crudo) return irA(request, desde, "Contraseña incorrecta.");
    return NextResponse.json({ error: "Contraseña incorrecta." }, { status: 401 });
  }

  await registrar({
    actor: sesion.actor,
    accion: ACCION.sesionIniciada,
    objeto: "sesion",
    detalle: { origen: sesion.origen },
    ip,
  });

  const respuesta = crudo
    ? irA(request, volverA)
    : NextResponse.json({
        ok: true,
        campania: sesion.campania,
        debeCambiarClave: false,
      });
  // La clave en la cookie: es lo que despues vuelve a resolverse a una
  // sesion. Se conserva tal cual para no romper las sesiones abiertas
  // durante la transicion, y se va cuando se borren las claves viejas.
  respuesta.cookies.set(ADMIN_COOKIE_NAME, clave, opcionesCookie);
  // La llave de emergencia no es una persona: ni nombre que mostrar ni
  // rama que pintar.
  respuesta.cookies.set(COOKIE_APARIENCIA, "", { path: "/", maxAge: 0 });
  return respuesta;
}

import { NextResponse } from "next/server";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { usarRecuperacion } from "@/lib/recuperar-clave";

/*
 * Elegir la contraseña nueva con el codigo que llego por correo.
 *
 * El codigo se vuelve a chequear acá y no alcanza con que la pantalla lo
 * haya encontrado valido: entre que se dibujo el formulario y el click el
 * link pudo vencer, o alguien pudo usarlo desde otro lado. Es la misma
 * regla que `porQueNoEntra()` en las subastas.
 */

const esFormularioCrudo = (request: Request) =>
  (request.headers.get("content-type") ?? "").includes(
    "application/x-www-form-urlencoded"
  );

export async function POST(request: Request) {
  const crudo = esFormularioCrudo(request);
  const cuerpo = crudo
    ? Object.fromEntries(await request.formData())
    : await request.json().catch(() => null);
  const codigo = typeof cuerpo?.codigo === "string" ? cuerpo.codigo : "";
  const clave = typeof cuerpo?.clave === "string" ? cuerpo.clave : "";
  const repetida = typeof cuerpo?.repetida === "string" ? cuerpo.repetida : "";

  const volverAlFormulario = (mensaje: string) => {
    if (crudo) {
      const url = new URL("/recuperar", new URL(request.url).origin);
      url.searchParams.set("c", codigo);
      url.searchParams.set("error", mensaje);
      return NextResponse.redirect(url, 303);
    }
    return NextResponse.json({ error: mensaje }, { status: 400 });
  };

  // Se compara acá tambien, y no solo en la pantalla: sin javascript la
  // pantalla no compara nada.
  if (repetida && clave !== repetida) {
    return volverAlFormulario("Las dos contraseñas no son iguales.");
  }

  const resultado = await usarRecuperacion(codigo, clave);
  if (!resultado.ok) return volverAlFormulario(resultado.motivo);

  await registrar({
    actor: { usuarioId: resultado.usuarioId, nombre: resultado.nombre },
    accion: ACCION.claveRecuperada,
    objeto: "usuario",
    objetoId: resultado.usuarioId,
    ip: ipDePedido(request),
  });

  /*
   * No se abre sesion sola: se manda a entrar con la clave recien
   * elegida. Entrar sin escribirla deja a la persona adentro sin haberla
   * usado nunca, que es como se olvida en el acto la que acaba de poner;
   * y ademas `usarRecuperacion()` cerro todas las sesiones, asi que abrir
   * una acá seria contradecir lo que se acaba de hacer.
   */
  if (crudo) {
    const url = new URL("/entrar", new URL(request.url).origin);
    url.searchParams.set("listo", "clave");
    return NextResponse.redirect(url, 303);
  }
  return NextResponse.json({ ok: true });
}

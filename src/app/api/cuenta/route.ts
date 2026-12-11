import { NextResponse } from "next/server";
import { z } from "zod";
import { ADMIN_COOKIE_NAME, sesionUsableDePedido } from "@/lib/admin-auth";
import { ACCION, agenteDePedido, ipDePedido, registrar } from "@/lib/auditoria";
import { COOKIE_SESION, OPCIONES_COOKIE, crearSesion } from "@/lib/sesion-usuario";
import { registrarse } from "@/lib/usuarios";
import { aparienciaDeCuenta, declarar, esRama, esVinculo } from "@/lib/pertenencia";
import { guardarFoto, guardarPerfil } from "@/lib/perfil";
import { COOKIE_APARIENCIA, OPCIONES_APARIENCIA } from "@/lib/tema";

/*
 * La cuenta de una persona: crearla y decir quien es.
 *
 * Crear la cuenta deja la sesion abierta en el acto. Mandar a la
 * pantalla de ingreso a escribir de nuevo lo que acaba de escribir es la
 * forma mas rapida de perder a alguien que ya habia decidido entrar.
 */

const malo = (error: string, estado = 400) =>
  NextResponse.json({ error }, { status: estado });

const Nueva = z.object({
  nombre: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  clave: z.string().min(1).max(200),
});

const Datos = z.object({
  nombre: z.string().trim().min(2).max(120),
  telefono: z.string().trim().max(40),
  documento: z.string().trim().max(20),
  domicilio: z.string().trim().max(160),
  localidad: z.string().trim().max(80),
  provincia: z.string().trim().max(60),
  nacimiento: z.string().trim().max(10),
  cargo: z.string().trim().max(60),
  rotaryId: z.string().trim().max(40),
});

const Quien = z.object({
  rama: z.string().trim().max(20).nullable(),
  vinculo: z.string().trim().max(20).nullable(),
  club: z.string().trim().max(120).nullable(),
});

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);

  // ------------------------------------------------- decir quien soy
  if (cuerpo?.op === "pertenencia") {
    const sesion = await sesionUsableDePedido(request);
    if (!sesion?.usuarioId) {
      return malo("Entrá con tu cuenta para poder guardar esto.", 401);
    }
    const leido = Quien.safeParse(cuerpo);
    if (!leido.success) return malo("Esos datos no se entienden.");

    const rama = leido.data.rama;
    if (rama !== null && !esRama(rama)) return malo("Esa rama no existe.");
    const vinculo = leido.data.vinculo;
    if (vinculo !== null && !esVinculo(vinculo)) return malo("Eso no se entiende.");

    // Con rama hay que decir club y si es socio o aspirante: sin eso no
    // hay a quien preguntarle si es cierto, y queda una cola imposible
    // de revisar.
    if (rama && (!vinculo || !leido.data.club)) {
      return malo("Decí también tu club y si sos socio o aspirante.");
    }

    const pertenencia = await declarar(
      sesion.usuarioId,
      { rama, vinculo, club: rama ? leido.data.club : null },
      sesion.actor
    );
    const respuesta = NextResponse.json({ ok: true, pertenencia });
    // Declarar no cambia el color —solo lo verificado pinta—, pero si lo
    // puede cambiar si el cruce con el padron confirmo en el acto.
    const apariencia = await aparienciaDeCuenta(sesion.usuarioId);
    if (apariencia) respuesta.cookies.set(COOKIE_APARIENCIA, apariencia, OPCIONES_APARIENCIA);
    return respuesta;
  }

  // --------------------------------------------------- mis datos
  if (cuerpo?.op === "perfil" || cuerpo?.op === "foto") {
    const sesion = await sesionUsableDePedido(request);
    if (!sesion?.usuarioId) {
      return malo("Entrá con tu cuenta para poder guardar esto.", 401);
    }

    if (cuerpo.op === "foto") {
      const url = typeof cuerpo.url === "string" ? cuerpo.url : null;
      // Solo una URL de nuestro propio almacenamiento: si se aceptara
      // cualquiera, el perfil de alguien seria una forma de hacer que
      // todo el que abre el panel le pegue a un servidor de afuera.
      if (url !== null && !/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//.test(url)) {
        return malo("Esa foto no se puede usar.");
      }
      await guardarFoto(sesion.usuarioId, url, sesion.actor);
      return NextResponse.json({ ok: true });
    }

    const leido = Datos.safeParse(cuerpo);
    if (!leido.success) return malo("Esos datos no se entienden.");

    const { confirmado } = await guardarPerfil(
      sesion.usuarioId,
      leido.data,
      sesion.actor
    );

    const respuesta = NextResponse.json({ ok: true, confirmado });
    // Cargar el id de My Rotary puede confirmar la pertenencia en el
    // acto, y eso si cambia el color. El nombre tambien va en la cookie.
    const apariencia = await aparienciaDeCuenta(sesion.usuarioId);
    if (apariencia) respuesta.cookies.set(COOKIE_APARIENCIA, apariencia, OPCIONES_APARIENCIA);
    return respuesta;
  }

  // ---------------------------------------------- crear una cuenta
  const leido = Nueva.safeParse(cuerpo);
  if (!leido.success) {
    return malo(leido.error.issues[0]?.message ?? "Faltan datos.");
  }

  const creada = await registrarse(leido.data);
  if (!creada.ok) return malo(creada.motivo, 409);

  const token = await crearSesion(creada.usuarioId, agenteDePedido(request));
  await registrar({
    actor: { usuarioId: creada.usuarioId, nombre: leido.data.nombre },
    accion: ACCION.cuentaCreada,
    objeto: "usuario",
    objetoId: creada.usuarioId,
    detalle: { con: "correo" },
    ip: ipDePedido(request),
  });

  const respuesta = NextResponse.json({ ok: true });
  respuesta.cookies.set(COOKIE_SESION, token, OPCIONES_COOKIE);
  const apariencia = await aparienciaDeCuenta(creada.usuarioId);
  if (apariencia) respuesta.cookies.set(COOKIE_APARIENCIA, apariencia, OPCIONES_APARIENCIA);
  respuesta.cookies.set(ADMIN_COOKIE_NAME, "", { path: "/", maxAge: 0 });
  return respuesta;
}

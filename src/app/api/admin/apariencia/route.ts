import { NextResponse } from "next/server";
import { z } from "zod";
import { puedeSinAcotar, sesionUsableDePedido } from "@/lib/admin-auth";
import { ipDePedido } from "@/lib/auditoria";
import { esCara, guardarMarca, leerMarca } from "@/lib/marca";

const malo = (error: string, estado = 400) => NextResponse.json({ error }, { status: estado });

/*
 * La cara de cada rama.
 *
 * El permiso va **sin acotar** (`apariencia.editar`): la cara de
 * Rotaract la ven los rotaractianos de los 119 clubes, asi que no es
 * algo que decida un club. Es la misma razon por la que
 * `tienda.vendedores` tampoco se acota.
 */

const Pedido = z.object({
  cara: z.string().trim().min(1).max(40),
  // Vacio es valido y quiere decir "lo mismo que el distrito": asi se
  // deshace lo cargado sin tener que copiar a mano el texto original.
  logo: z.string().trim().max(500).nullable(),
  logoAncho: z.number().int().positive().max(20000),
  logoAlto: z.number().int().positive().max(20000),
  logoAlt: z.string().trim().max(200),
  volanta: z.string().trim().max(200),
  titulo: z.string().trim().max(200),
  bajada: z.string().trim().max(1200),
});

export async function POST(request: Request) {
  let crudo: unknown;
  try {
    crudo = await request.json();
  } catch {
    return malo("No llegó nada que se pueda leer.");
  }

  const leido = Pedido.safeParse(crudo);
  if (!leido.success) {
    return malo(leido.error.issues[0]?.message ?? "Faltan datos.");
  }
  const d = leido.data;

  const sesion = await sesionUsableDePedido(request);
  if (!sesion || !puedeSinAcotar(sesion, "apariencia.editar")) {
    return malo("No tenés permiso para esto.", 401);
  }
  if (!esCara(d.cara)) return malo("Esa rama no existe.", 404);

  /*
   * El logo solo puede ser una URL de nuestro propio Blob, igual que la
   * foto de perfil. Si se aceptara cualquiera, el encabezado del sitio
   * seria la forma de hacer que todo el que entra le pegue a un
   * servidor de afuera.
   */
  if (d.logo && !/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//.test(d.logo)) {
    return malo("El logo tiene que subirse acá, no pegarse de otra página.");
  }

  // Pasa por el mismo lector que usa el sitio: lo que queda vacio se
  // completa con lo del distrito, en un solo lugar y no dos.
  const marca = leerMarca({ ...d, logo: d.logo ?? null });
  await guardarMarca(d.cara, marca, sesion.actor, ipDePedido(request));

  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { sesionUsableDePedido } from "@/lib/admin-auth";
import { subirFoto } from "@/lib/subir-foto";

/**
 * La foto de perfil. La subida en si vive en lib/subir-foto.ts.
 *
 * No pide permiso de panel, solo cuenta: es la foto de la propia
 * persona. Va a su propia carpeta en Blob y no a la del Informativo
 * para que se puedan mirar por separado el dia que haya que limpiar.
 */
export async function POST(request: Request) {
  const sesion = await sesionUsableDePedido(request);
  if (!sesion?.usuarioId) {
    return NextResponse.json({ error: "Entrá con tu cuenta." }, { status: 401 });
  }

  const subida = await subirFoto(request, "perfiles");
  if (!subida.ok) return subida.respuesta;

  // No se guarda en la cuenta todavia: la guarda el formulario cuando
  // la persona aprieta "Guardar", igual que el resto de sus datos.
  return NextResponse.json({ ok: true, url: subida.url });
}

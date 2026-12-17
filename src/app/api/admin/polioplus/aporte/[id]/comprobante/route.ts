import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { puedeSobreTitular, sesionUsableDePedido } from "@/lib/admin-auth";
import { TITULAR_DISTRITO } from "@/lib/titular";

/*
 * La captura de una transferencia al Fondo PolioPlus, para quien la
 * tiene que mirar.
 *
 * Igual que la de un pedido: el permiso se chequea sobre el titular del
 * socio leido de la base y, si no alcanza, contesta "no encontrado" y no
 * "no autorizado", asi probar numeros no sirve para averiguar quien
 * aporta en otro club.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const sesion = await sesionUsableDePedido(request);
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const { id } = await params;
  const aporteId = Number(id);
  if (!Number.isInteger(aporteId)) {
    return NextResponse.json({ error: "Aporte inválido." }, { status: 400 });
  }

  const aporte = await prisma.aportePolioPlus.findUnique({
    where: { id: aporteId },
    select: {
      comprobanteImagen: true,
      comprobanteMime: true,
      socio: { select: { titular: true } },
    },
  });
  if (
    !aporte ||
    !puedeSobreTitular(
      sesion,
      "polioplus.socios",
      aporte.socio.titular ?? TITULAR_DISTRITO
    )
  ) {
    return NextResponse.json({ error: "Aporte no encontrado." }, { status: 404 });
  }
  if (!aporte.comprobanteImagen || !aporte.comprobanteMime) {
    return NextResponse.json(
      { error: "Ese aporte se cargó sin captura." },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(aporte.comprobanteImagen), {
    headers: {
      "Content-Type": aporte.comprobanteMime,
      // No cambia nunca, y sin esto el panel vuelve a bajar la foto entera
      // en cada recarga.
      "Cache-Control": "private, max-age=86400, immutable",
    },
  });
}

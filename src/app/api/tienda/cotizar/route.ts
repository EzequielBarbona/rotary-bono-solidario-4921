import { NextResponse } from "next/server";
import { leerCarrito } from "@/lib/carrito";
import { veoLaSeccion } from "@/lib/secciones";
import { cotizarGrupo, resolverCarrito } from "@/lib/tienda-publica";
import type { Cotizacion } from "@/lib/envio";

/*
 * Cuanto sale mandar este pedido a este destino.
 *
 * La pantalla la llama cada vez que el comprador cambia el codigo postal
 * y la ruta que crea el pedido vuelve a cotizar antes de cobrar: las dos
 * corren `cotizarGrupo`, que es la misma cuenta. Si cada una hiciera la
 * suya, el comprador pagaria un numero y el club cobraria otro.
 */
export async function POST(request: Request) {
  if (!(await veoLaSeccion("tienda"))) {
    return NextResponse.json({ error: "No disponible." }, { status: 404 });
  }

  const cuerpo = await request.json().catch(() => null);
  const titular = String(cuerpo?.titular ?? "");
  const provincia = String(cuerpo?.provincia ?? "");
  const codigoPostal = String(cuerpo?.codigoPostal ?? "");
  const lineas = leerCarrito(JSON.stringify(cuerpo?.lineas ?? []));

  const grupo = (await resolverCarrito(lineas)).find((g) => g.titular === titular);
  if (!grupo) {
    return NextResponse.json(
      { sePuede: false, motivo: "Ese pedido ya no está en tu carrito." } satisfies Cotizacion
    );
  }

  return NextResponse.json(await cotizarGrupo(grupo, { provincia, codigoPostal }));
}

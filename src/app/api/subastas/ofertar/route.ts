import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ipDePedido } from "@/lib/auditoria";
import { avisarPorTitular } from "@/lib/push";
import { pesos } from "@/lib/pesos";
import {
  CAMPOS,
  montoMinimo,
  ofertasSinDatos,
  porQueNoEntra,
  reglasDe,
} from "@/lib/subastas";

const malo = (error: string, estado = 400) =>
  NextResponse.json({ error }, { status: estado });

/*
 * El unico lugar por donde entra una oferta.
 *
 * Es publico: no hay cuentas para el que oferta, y pedirle que se
 * registre para poner un monto en una subasta a beneficio es la forma
 * mas segura de que no oferte. Lo que se le pide son los datos con los
 * que el club lo va a llamar, y el DNI, que no evita una oferta falsa
 * pero deja con que reclamar.
 */
const Oferta = z.object({
  subasta: z.string().trim().min(1).max(80),
  montoArs: z.number().int().positive().max(1_000_000_000),
  nombre: z.string().trim().min(3, "Falta tu nombre y apellido.").max(120),
  email: z.string().trim().email("Ese correo no se entiende.").max(160),
  telefono: z.string().trim().min(8, "Falta el teléfono.").max(40),
  documento: z.string().trim().min(6, "Falta el DNI.").max(20),
  mensaje: z.string().trim().max(500).optional(),
  acepta: z.literal(true, { message: "Hay que aceptar las condiciones." }),
});

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const leido = Oferta.safeParse(cuerpo);
  if (!leido.success) return malo(leido.error.issues[0]?.message ?? "Datos inválidos.");
  const d = leido.data;

  const documento = d.documento.replace(/\D/g, "");
  if (documento.length < 6) return malo("Ese DNI no se entiende.");

  const subasta = await prisma.subasta.findUnique({
    where: { slug: d.subasta },
    select: CAMPOS,
  });
  if (!subasta) return malo("Esa subasta no existe.", 404);

  const ahora = new Date();
  const ofertas = await ofertasSinDatos(subasta.id);
  const reglas = reglasDe(subasta);

  /*
   * La misma funcion que uso la pantalla para decirle cuanto poner. Se
   * vuelve a correr aca porque entre que se dibujo la pagina y el envio
   * alguien pudo ofertar mas, y porque el formulario se puede saltear.
   */
  const noEntra = porQueNoEntra(reglas, ofertas, d.montoArs, ahora);
  if (noEntra) return malo(noEntra, 409);

  /*
   * Dos envios seguidos del mismo DNI son el mismo dedo apretando dos
   * veces, no dos ofertas. Se corta por tiempo y no por "misma persona,
   * mismo monto": en una abierta alguien puede ofertar de nuevo un
   * minuto despues, y eso si vale.
   */
  const reciente = await prisma.ofertaSubasta.findFirst({
    where: {
      subastaId: subasta.id,
      documento,
      creadaAt: { gt: new Date(ahora.getTime() - 30_000) },
    },
    select: { id: true },
  });
  if (reciente) return malo("Esa oferta ya entró.", 409);

  /*
   * Dos personas pueden mandar el mismo monto en el mismo segundo y las
   * dos pasar el control de arriba. No se bloquea la tabla por eso: en
   * una subasta un empate no rompe nada —gana la que llego primero, que
   * es la regla que ya aplica `adjudicar()`— y una transaccion
   * serializable por cada oferta es mucho candado para un evento donde
   * ofertan treinta personas en una semana.
   */
  const oferta = await prisma.ofertaSubasta.create({
    data: {
      subastaId: subasta.id,
      montoArs: d.montoArs,
      nombre: d.nombre,
      email: d.email.toLowerCase(),
      telefono: d.telefono,
      documento,
      mensaje: d.mensaje?.trim() || null,
      ip: ipDePedido(request),
    },
    select: { id: true, montoArs: true },
  });

  /*
   * Lo que cierra la subasta en el acto: el "lo compro ya", y cualquier
   * oferta en la holandesa, donde el primero que toma el precio se lo
   * lleva. Dejarla abierta despues de eso seria recibir ofertas por algo
   * que ya tiene dueño.
   */
  const cierraYa =
    subasta.modalidad === "HOLANDESA" ||
    (subasta.compraYaArs !== null && d.montoArs >= subasta.compraYaArs);

  if (cierraYa) {
    await prisma.subasta.update({
      where: { id: subasta.id },
      data: { estado: "CERRADA", cerradaAt: ahora },
    });
  }

  revalidatePath("/subastas");
  revalidatePath(`/subastas/${subasta.slug}`);

  /*
   * El aviso al club. Lleva el monto y no los datos del que oferto: el
   * aviso se ve en la pantalla bloqueada del telefono, y ahi no van el
   * nombre ni el DNI de nadie. Para eso esta el panel, con sesion.
   *
   * La etiqueta es la subasta y no la oferta: en una puja movida quedan
   * veinte avisos apilados y el que importa es el ultimo.
   */
  await avisarPorTitular("tienda.subastas", subasta.titular, {
    titulo: cierraYa ? "Se cerró una subasta" : "Oferta nueva",
    cuerpo: cierraYa
      ? `“${subasta.titulo}” se cerró con una oferta de ${pesos(d.montoArs)}. Hay que adjudicar.`
      : `Entró una oferta de ${pesos(d.montoArs)} en “${subasta.titulo}”.`,
    url: "/admin/tienda/subastas",
    etiqueta: `subasta-${subasta.id}`,
  });

  const conLaNueva = [
    ...ofertas,
    { id: oferta.id, montoArs: oferta.montoArs, creadaAt: ahora, anulada: false },
  ];

  return NextResponse.json({
    ok: true,
    cerrada: cierraYa,
    // Para que la pantalla diga enseguida cuanto hay que poner ahora. En
    // las de sobre cerrado esto sigue siendo la base: no cuenta nada.
    proximoMinimo: montoMinimo(reglas, conLaNueva, ahora),
  });
}

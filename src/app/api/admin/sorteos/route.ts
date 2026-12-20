import { NextResponse } from "next/server";
import { z } from "zod";
import { puede, sesionUsableDePedido } from "@/lib/admin-auth";
import { ipDePedido } from "@/lib/auditoria";
import { campaniaDe } from "@/lib/campanias-base";
import {
  despublicarGanador,
  guardarSorteo,
  numeroPropuesto,
  proponerGanador,
  publicarGanador,
  sorteoDe,
} from "@/lib/sorteos";
import { faltaParaSortear } from "@/lib/sorteos-tipos";

const malo = (error: string, estado = 400) => NextResponse.json({ error }, { status: estado });

/*
 * El sorteo de una campaña.
 *
 * Cuatro operaciones y dos permisos: configurar por donde se sortea
 * (`sorteo.configurar`) y publicar el ganador (`sorteo.publicar`), los dos
 * acotados **a una campaña** y no a un club, porque el PolioPlus y la
 * camiseta tambien se sortean y no tienen club.
 *
 * Publicar vuelve a chequear lo que chequeo la pantalla: el formulario se
 * puede saltear, y entre que se dibujo la propuesta y el click la
 * configuracion pudo cambiar.
 */

const Guardar = z.object({
  op: z.literal("guardar"),
  campania: z.string().trim().min(1).max(80),
  loteria: z.string().trim().min(1).max(40),
  modalidad: z.string().trim().min(1).max(40),
  fecha: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha del sorteo no se entiende."),
  cifras: z.number().int().min(1).max(4),
});

const Buscar = z.object({
  op: z.literal("buscar"),
  campania: z.string().trim().min(1).max(80),
});

const Publicar = z.object({
  op: z.literal("publicar"),
  campania: z.string().trim().min(1).max(80),
  numero: z.string().trim().regex(/^\d{1,4}$/, "El número ganador va solo con dígitos."),
});

const Despublicar = z.object({
  op: z.literal("despublicar"),
  campania: z.string().trim().min(1).max(80),
});

const Pedido = z.discriminatedUnion("op", [Guardar, Buscar, Publicar, Despublicar]);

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

  const permiso = d.op === "guardar" ? "sorteo.configurar" : "sorteo.publicar";
  const sesion = await sesionUsableDePedido(request);
  if (!sesion || !puede(sesion, permiso, d.campania)) {
    return malo("No tenés permiso sobre esa campaña.", 401);
  }

  // Que la campaña exista se chequea contra las dos fuentes juntas: las
  // dos del codigo y las de la base. Sin esto, el slug llega del pedido y
  // se podria configurar el sorteo de una campaña que no existe.
  const campania = await campaniaDe(d.campania);
  if (!campania) return malo("Esa campaña no existe.", 404);

  const ip = ipDePedido(request);

  if (d.op === "guardar") {
    const config = {
      loteria: d.loteria,
      modalidad: d.modalidad,
      fecha: d.fecha,
      cifras: d.cifras,
    };
    const falta = faltaParaSortear(config, campania.digitos);
    if (falta.length > 0) return malo(`Falta ${falta.join(", ")}.`);

    await guardarSorteo(d.campania, config, sesion.actor, ip);
    return NextResponse.json({ ok: true });
  }

  const fila = await sorteoDe(d.campania);
  if (!fila) return malo("Esa campaña todavía no tiene sorteo configurado.");

  if (d.op === "buscar") {
    const buscada = await proponerGanador(fila, true);
    return NextResponse.json({
      ok: true,
      sorteoNumero: buscada.sorteoNumero,
      cabeza: buscada.cabeza,
      numero: numeroPropuesto(buscada),
    });
  }

  if (d.op === "despublicar") {
    await despublicarGanador(d.campania, sesion.actor, ip);
    return NextResponse.json({ ok: true });
  }

  // Publicar. El numero que llega es el que la persona dio por bueno,
  // pero tiene que ser uno de los de la rifa: publicar el 1500 en una
  // rifa de mil numeros es un error de tipeo que nadie corrige despues,
  // porque la pagina queda diciendolo.
  const n = Number(d.numero);
  const ultimo = campania.primerNumero + campania.totalNumeros - 1;
  if (n < campania.primerNumero || n > ultimo) {
    return malo(
      `El ${d.numero} no es un número de esta rifa, que va del ${campania.primerNumero} al ${ultimo}.`
    );
  }

  const publicado = await publicarGanador(d.campania, d.numero, campania.digitos, sesion.actor, ip);
  return NextResponse.json({ ok: true, ...publicado });
}

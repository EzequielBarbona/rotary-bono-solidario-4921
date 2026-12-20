import { campanias } from "@/lib/campanias-base";
import { estadoDe } from "@/lib/campanias";
import { eventosPublicados } from "@/lib/calendario";
import { ultimaEdicion } from "@/lib/informativo-datos";
import { productosPublicados } from "@/lib/tienda-publica";
import { subastasPublicas } from "@/lib/subastas";
import { formatArtDiaLargo } from "@/lib/dates";
import { RUTA_DISTRITO } from "@/lib/clubs";
import type { PiezaDifusion } from "@/lib/piezas-difusion";

/**
 * Lo que hoy hay para mandar por WhatsApp.
 *
 * Sale de lo que esta publicado, no de una lista cargada a mano: una
 * rifa que cerro, un evento que ya paso o una edicion sin publicar no
 * tienen que poder mandarse, y mantener la lista al dia seria un trabajo
 * mas que nadie hace. Si no hay nada publicado, la pantalla lo dice.
 */

const PROXIMOS = 4;

export async function piezasParaDifundir(): Promise<PiezaDifusion[]> {
  const ahora = new Date();
  const [rifas, eventos, edicion, productos, subastas] = await Promise.all([
    campanias(),
    eventosPublicados(),
    ultimaEdicion(),
    productosPublicados(),
    subastasPublicas(),
  ]);

  const piezas: PiezaDifusion[] = [];

  for (const c of rifas) {
    if (estadoDe(c, ahora.getTime()) !== "abierta") continue;
    piezas.push({
      id: `bono:${c.slug}`,
      tipo: "bono",
      nombre: c.nombreCorto,
      detalle: c.cierreAt
        ? `Rifa · cierra el ${formatArtDiaLargo(new Date(c.cierreAt), ahora.getUTCFullYear())}`
        : "Rifa",
      presenta: `por la rifa ${c.nombreCorto}`,
      // El cuerpo de los bonos lo arma el mensaje segun como venga
      // vendiendo el club: este texto es el respaldo.
      cuerpo: `Te pasamos el material de ${c.nombreCorto}.`,
      comoEsElLink:
        "Este es el link del club: quien compre un bono entrando por acá le suma a ustedes en la copa entre clubes, aunque no sea rotario.",
      enlace: RUTA_DISTRITO,
      volante: null,
      porClub: true,
    });
  }

  if (productos.length + subastas.length > 0) {
    const que = [
      productos.length > 0 &&
        `${productos.length} producto${productos.length === 1 ? "" : "s"}`,
      subastas.length > 0 && `${subastas.length} subasta${subastas.length === 1 ? "" : "s"}`,
    ].filter(Boolean);
    piezas.push({
      id: "rotashop",
      tipo: "rotashop",
      nombre: "Rotashop",
      detalle: `La tienda del distrito · ${que.join(" y ")}`,
      presenta: "por el Rotashop",
      cuerpo: `Es la tienda del distrito: lo que vende cada club, y las subastas a beneficio. Hoy hay ${que.join(" y ")}. Lo que se recauda queda en el club que vende.`,
      comoEsElLink: "Acá está todo lo que hay a la venta:",
      enlace: "/rotashop",
      volante: null,
      porClub: false,
    });
  }

  for (const e of eventos.filter((e) => e.inicioAt >= ahora).slice(0, PROXIMOS)) {
    const cuando = formatArtDiaLargo(e.inicioAt, ahora.getUTCFullYear());
    piezas.push({
      id: `evento:${e.slug}`,
      tipo: "evento",
      nombre: e.titulo,
      detalle: `Calendario · ${cuando}`,
      // El titulo no siempre lleva articulo ("Conferencia de Distrito",
      // "Cierre de postulaciones"), asi que va despues de dos puntos y no
      // pegado a la frase: "por el evento Conferencia" se lee mal.
      presenta: `por una fecha del calendario: ${e.titulo}`,
      cuerpo: [
        `Es el ${cuando}${e.lugar ? `, en ${e.lugar}` : ""}.`,
        e.descripcion?.split("\n")[0],
        e.inscripcion !== "NINGUNA" ? "Hay que anotarse antes." : null,
      ]
        .filter(Boolean)
        .join(" "),
      comoEsElLink:
        e.inscripcion !== "NINGUNA"
          ? "Acá están todos los datos y el botón para anotarse:"
          : "Acá están todos los datos:",
      enlace: `/calendario/${e.slug}`,
      volante: null,
      porClub: false,
    });
  }

  if (edicion) {
    piezas.push({
      id: "informativo",
      tipo: "informativo",
      nombre: `Informativo ${edicion.periodo}`,
      detalle: `Número ${edicion.numero} · ${edicion.titulo}`,
      presenta: "por el Informativo del comité de La Fundación Rotaria",
      cuerpo: `Salió el número ${edicion.numero}, de ${edicion.periodo.toLowerCase()}: cómo viene el distrito con La Fundación Rotaria, el podio de clubes y los proyectos del período.`,
      comoEsElLink: "Se lee acá, desde el celular:",
      enlace: `/informativo/${edicion.slug}`,
      volante: null,
      porClub: false,
    });
  }

  return piezas;
}

/*
 * Guardar una edicion del Informativo.
 *
 * El formulario edita la edicion entera como si fuera un documento: se
 * abre, se toca lo que sea y se guarda todo junto. Por eso guardar
 * **reemplaza** notas, firmas, proyectos, fotos, subvenciones y placas en
 * vez de ir fila por fila averiguando cual cambio.
 *
 * Es la forma correcta para esta pantalla y no para cualquiera: funciona
 * porque todo lo que se reemplaza llega en el mismo pedido. Las filas del
 * informe —los numeros— no se tocan aca: esas vienen de la planilla y se
 * cargan aparte, justamente para que guardar un texto no pueda borrarlas.
 *
 * Todo va en una transaccion. A mitad de camino la edicion quedaria con
 * las notas nuevas y los proyectos viejos, que es peor que no haber
 * guardado.
 */

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

/** Lo que manda el formulario. Todo texto: el servidor lo limpia y lo valida. */
export type EdicionDelFormulario = {
  numero: number;
  periodo: string;
  lapso: string;
  titulo: string;
  bajada: string;
  anioRotario: number;
  /** ISO corto, "2027-01-31". */
  corte: string;
  fotoTapa?: string | null;
  fotoTapaPie?: string | null;
  enEstaEdicion?: string | null;
  notas: {
    titulo: string;
    bajada?: string | null;
    cuerpo: string;
    firmas: { nombre: string; cargo?: string | null }[];
  }[];
  proyectos: {
    titulo: string;
    bajada?: string | null;
    subvencion?: string | null;
    montoUsd?: number | null;
    tipo?: string | null;
    club: string;
    localidad?: string | null;
    socios?: string | null;
    donante?: string | null;
    comision?: string | null;
    cuerpo: string;
    contacto?: string | null;
    fotos: { url: string; pie?: string | null }[];
  }[];
  subvenciones: { numero: string; club: string; montoUsd?: number | null }[];
  placas: { imagen: string; texto: string; enlace?: string | null }[];
};

const limpiar = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t : null;
};

/** Titulo convertido en ancla: "El proyecto del mes" -> "el-proyecto-del-mes". */
export function aSlug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/**
 * Hace unico un slug dentro de la edicion.
 *
 * Dos proyectos con el mismo titulo darian el mismo ancla y el indice de
 * arriba llevaria siempre al primero. Tambien chocarian con el unico de
 * la base, y el guardado entero fallaria por un titulo repetido.
 */
function slugsUnicos(titulos: string[], prefijo: string): string[] {
  const usados = new Set<string>();
  return titulos.map((titulo, i) => {
    const base = aSlug(titulo) || `${prefijo}-${i + 1}`;
    let slug = base;
    let n = 2;
    while (usados.has(slug)) slug = `${base}-${n++}`;
    usados.add(slug);
    return slug;
  });
}

/** Los motivos por los que una edicion no se puede guardar, en castellano. */
export function motivoEdicionInvalida(e: EdicionDelFormulario): string | null {
  if (!limpiar(e.titulo)) return "Falta el título de la edición.";
  if (!limpiar(e.bajada)) return "Falta la bajada: es lo que se lee abajo del título.";
  if (!limpiar(e.periodo)) return "Falta el período que cubre, como «Enero de 2027».";
  if (!limpiar(e.lapso)) return "Falta decir si cubre un mes o un semestre.";
  if (!Number.isInteger(e.numero) || e.numero < 1) return "El número de edición no sirve.";
  if (!Number.isInteger(e.anioRotario)) return "El año rotario no sirve.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.corte)) return "La fecha de corte no sirve.";

  for (const n of e.notas) {
    if (!limpiar(n.titulo)) return "Hay una nota sin título.";
    if (!limpiar(n.cuerpo)) return `La nota «${n.titulo}» no tiene texto.`;
    for (const f of n.firmas) {
      if (!limpiar(f.nombre)) return `Hay una firma sin nombre en «${n.titulo}».`;
    }
  }
  for (const p of e.proyectos) {
    if (!limpiar(p.titulo)) return "Hay un proyecto sin título.";
    if (!limpiar(p.club)) return `El proyecto «${p.titulo}» no dice qué club lo patrocina.`;
    if (!limpiar(p.cuerpo)) return `El proyecto «${p.titulo}» no tiene texto.`;
    for (const f of p.fotos) {
      if (!limpiar(f.url)) return `Hay una foto sin archivo en «${p.titulo}».`;
    }
  }
  for (const s of e.subvenciones) {
    if (!limpiar(s.numero)) return "Hay una subvención sin número.";
    if (!limpiar(s.club)) return `La subvención ${s.numero} no dice de qué club es.`;
  }
  for (const p of e.placas) {
    if (!limpiar(p.imagen)) return "Hay una placa sin imagen.";
    // Obligatorio y no opcional: una placa es una imagen con el texto
    // adentro, y sin esto no existe para quien usa un lector de pantalla.
    if (!limpiar(p.texto)) return "Falta decir qué dice una de las placas.";
  }
  return null;
}

/**
 * Guarda la edicion entera. Devuelve el id, o el motivo por el que no.
 *
 * `quien` queda anotado en la fila: es el nombre de la persona en el
 * momento, no una clave foranea, para que la edicion siga diciendo quien
 * la escribio aunque esa cuenta se de de baja.
 */
export async function guardarEdicion(
  slug: string,
  datos: EdicionDelFormulario,
  quien: string
): Promise<{ ok: true; id: number } | { ok: false; motivo: string }> {
  const malo = motivoEdicionInvalida(datos);
  if (malo) return { ok: false, motivo: malo };

  const existente = await prisma.informativoEdicion.findUnique({
    where: { slug },
    select: { id: true, estado: true },
  });
  if (!existente) return { ok: false, motivo: "Esa edición no existe." };

  const slugsNotas = slugsUnicos(datos.notas.map((n) => n.titulo), "nota");
  const slugsProyectos = slugsUnicos(datos.proyectos.map((p) => p.titulo), "proyecto");

  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    // Las firmas y las fotos se van solas: cuelgan de la nota y del
    // proyecto con borrado en cascada.
    await tx.informativoNota.deleteMany({ where: { edicionId: existente.id } });
    await tx.informativoProyecto.deleteMany({ where: { edicionId: existente.id } });
    await tx.informativoSubvencion.deleteMany({ where: { edicionId: existente.id } });
    await tx.informativoPlaca.deleteMany({ where: { edicionId: existente.id } });

    await tx.informativoEdicion.update({
      where: { id: existente.id },
      data: {
        numero: datos.numero,
        periodo: datos.periodo.trim(),
        lapso: datos.lapso.trim(),
        titulo: datos.titulo.trim(),
        bajada: datos.bajada.trim(),
        anioRotario: datos.anioRotario,
        corte: new Date(`${datos.corte}T12:00:00-03:00`),
        fotoTapa: limpiar(datos.fotoTapa),
        fotoTapaPie: limpiar(datos.fotoTapaPie),
        enEstaEdicion: limpiar(datos.enEstaEdicion),
        editadoPor: quien,
      },
    });

    for (const [i, nota] of datos.notas.entries()) {
      await tx.informativoNota.create({
        data: {
          edicionId: existente.id,
          slug: slugsNotas[i],
          orden: i,
          titulo: nota.titulo.trim(),
          bajada: limpiar(nota.bajada),
          cuerpo: nota.cuerpo.trim(),
          firmas: {
            create: nota.firmas
              .filter((f) => limpiar(f.nombre))
              .map((f, j) => ({
                orden: j,
                nombre: f.nombre.trim(),
                cargo: limpiar(f.cargo),
              })),
          },
        },
      });
    }

    for (const [i, p] of datos.proyectos.entries()) {
      await tx.informativoProyecto.create({
        data: {
          edicionId: existente.id,
          slug: slugsProyectos[i],
          orden: i,
          titulo: p.titulo.trim(),
          bajada: limpiar(p.bajada),
          subvencion: limpiar(p.subvencion),
          montoUsd: p.montoUsd ?? null,
          tipo: limpiar(p.tipo),
          club: p.club.trim(),
          localidad: limpiar(p.localidad),
          socios: limpiar(p.socios),
          donante: limpiar(p.donante),
          comision: limpiar(p.comision),
          cuerpo: p.cuerpo.trim(),
          contacto: limpiar(p.contacto),
          fotos: {
            create: p.fotos
              .filter((f) => limpiar(f.url))
              .map((f, j) => ({ orden: j, url: f.url.trim(), pie: limpiar(f.pie) })),
          },
        },
      });
    }

    for (const [i, s] of datos.subvenciones.entries()) {
      await tx.informativoSubvencion.create({
        data: {
          edicionId: existente.id,
          orden: i,
          numero: s.numero.trim(),
          club: s.club.trim(),
          montoUsd: s.montoUsd ?? null,
        },
      });
    }

    for (const [i, p] of datos.placas.entries()) {
      await tx.informativoPlaca.create({
        data: {
          edicionId: existente.id,
          orden: i,
          imagen: p.imagen.trim(),
          texto: p.texto.trim(),
          enlace: limpiar(p.enlace),
        },
      });
    }
  });

  return { ok: true, id: existente.id };
}

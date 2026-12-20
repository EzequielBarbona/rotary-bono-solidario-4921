/*
 * El puente entre lo que se escribe en el panel y la revista que se ve.
 *
 * El formulario del Informativo ahora dibuja la revista al lado, mientras
 * alguien escribe. Para eso hace falta armar el tipo `Edicion` —el que
 * miran las paginas— con lo que hay en los campos **todavia sin
 * guardar**. Eso es lo que hace `vistaPrevia()`.
 *
 * **Sin Prisma a proposito**: lo llama un componente de cliente, y un
 * archivo de cliente que importe algo que toque la base rompe el build
 * con "Can't resolve 'dns'" (ver "Trampas que ya costaron caro" en
 * CLAUDE.md).
 *
 * Las funciones de texto —partir en parrafos, en renglones, armar el
 * ancla— viven aca y no duplicadas en el lector y en el guardado: si el
 * panel partiera los parrafos distinto que la base, la vista previa
 * mostraria una revista que no es la que se va a publicar, que es
 * exactamente lo que la vista previa viene a evitar.
 */

import type { Edicion, Integrante, Nota, Placa, Proyecto, Subvencion } from "@/lib/informativo";

/**
 * Parte el texto de un cuadro de texto en parrafos.
 *
 * Un renglon en blanco separa parrafos, que es lo que la persona hace sin
 * que nadie se lo explique. Se guarda tal como lo escribio para que lo
 * que ve mientras escribe sea lo que sale publicado.
 */
export const parrafos = (texto: string): string[] =>
  texto
    .split(/\n\s*\n/)
    .map((p) => p.trim().replace(/\s*\n\s*/g, " "))
    .filter(Boolean);

/** Un renglon por item: clubes que acompañaron, líneas de "En esta edición". */
export const renglones = (texto: string | null | undefined): string[] | undefined => {
  const lista = (texto ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  return lista.length > 0 ? lista : undefined;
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
 * la tapa llevaria siempre al primero. Tambien chocarian con el unico de
 * la base, y el guardado entero fallaria por un titulo repetido.
 */
export function slugsUnicos(titulos: string[], prefijo: string): string[] {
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

// ------------------------------------------------- lo que tiene el formulario

export type NotaForm = {
  titulo: string;
  bajada: string;
  cuerpo: string;
  firmas: { nombre: string; cargo: string }[];
};

export type ProyectoForm = {
  titulo: string;
  bajada: string;
  subvencion: string;
  montoUsd: string;
  tipo: string;
  club: string;
  localidad: string;
  socios: string;
  donante: string;
  comision: string;
  cuerpo: string;
  contacto: string;
  fotos: { url: string; pie: string }[];
};

export type SubvencionForm = { numero: string; club: string; montoUsd: string };
export type PlacaForm = { imagen: string; texto: string; enlace: string };
export type IntegranteForm = {
  nombre: string;
  cargo: string;
  subcomite: string;
  club: string;
  foto: string;
  detalle: string;
};

export type DatosEdicion = {
  slug: string;
  numero: number;
  periodo: string;
  lapso: string;
  titulo: string;
  bajada: string;
  anioRotario: number;
  corte: string;
  fotoTapa: string | null;
  fotoTapaPie: string | null;
  enEstaEdicion: string;
  /** Que paginas lleva, como lo escribe `informativo-secciones`. */
  secciones: string;
  estado: "borrador" | "publicada";
  clubesCargados: number;
  archivo: string | null;
  notas: NotaForm[];
  proyectos: ProyectoForm[];
  subvenciones: SubvencionForm[];
  placas: PlacaForm[];
};

// ------------------------------------------------------------ vista previa

/** Vacio no es cero: un monto sin escribir no tiene que publicar "US$ 0". */
const aMonto = (v: string): number | undefined => {
  const t = v.trim();
  if (!t) return undefined;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
};

const noVacio = (v: string): string | undefined => (v.trim() ? v.trim() : undefined);

/**
 * La edicion como se veria si se publicara ahora mismo.
 *
 * `guardada` aporta lo que el formulario no edita: las filas del informe
 * —los numeros de la planilla—, el corte anterior con el que se compara y
 * el padron de socios. Todo lo demas se pisa con lo que hay en los
 * campos, para que la revista de al lado cambie mientras se escribe.
 */
export function vistaPrevia(
  guardada: Edicion,
  d: DatosEdicion,
  equipo: Integrante[]
): Edicion {
  const slugsNotas = slugsUnicos(d.notas.map((n) => n.titulo), "nota");
  const slugsProyectos = slugsUnicos(d.proyectos.map((p) => p.titulo), "proyecto");

  const notas: Nota[] = d.notas.map((n, i) => ({
    slug: slugsNotas[i],
    titulo: n.titulo.trim() || "Nota sin título",
    bajada: noVacio(n.bajada),
    firmas: n.firmas
      .filter((f) => f.nombre.trim())
      .map((f) => ({ nombre: f.nombre.trim(), cargo: noVacio(f.cargo) })),
    cuerpo: parrafos(n.cuerpo),
  }));

  const proyectos: Proyecto[] = d.proyectos.map((p, i) => ({
    slug: slugsProyectos[i],
    titulo: p.titulo.trim() || "Proyecto sin título",
    bajada: noVacio(p.bajada),
    subvencion: noVacio(p.subvencion),
    montoUsd: aMonto(p.montoUsd),
    tipo: noVacio(p.tipo),
    club: p.club.trim(),
    localidad: noVacio(p.localidad),
    socios: renglones(p.socios),
    donante: noVacio(p.donante),
    comision: renglones(p.comision),
    cuerpo: parrafos(p.cuerpo),
    fotos: p.fotos
      .filter((f) => f.url)
      .map((f) => ({ url: f.url, pie: noVacio(f.pie) })),
    contacto: noVacio(p.contacto),
  }));

  const subvenciones: Subvencion[] = d.subvenciones
    .filter((s) => s.numero.trim())
    .map((s) => ({
      numero: s.numero.trim(),
      club: s.club.trim(),
      montoUsd: aMonto(s.montoUsd),
    }));

  const placas: Placa[] = d.placas
    .filter((p) => p.imagen)
    .map((p) => ({ imagen: p.imagen, texto: p.texto.trim(), enlace: noVacio(p.enlace) }));

  return {
    ...guardada,
    numero: d.numero,
    periodo: d.periodo.trim(),
    lapso: d.lapso.trim() || "mes",
    titulo: d.titulo.trim(),
    bajada: d.bajada.trim(),
    fotoTapa: d.fotoTapa ?? undefined,
    fotoTapaPie: d.fotoTapaPie ?? undefined,
    enEstaEdicion: renglones(d.enEstaEdicion),
    secciones: d.secciones,
    estado: d.estado,
    equipo,
    notas,
    proyectos,
    subvenciones,
    placas,
  };
}

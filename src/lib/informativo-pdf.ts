import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import { conLimite } from "@/lib/con-limite";
import {
  FONDO,
  FONDOS,
  anioRotario,
  comparaConAnterior,
  conSigno,
  fechaLarga,
  podios,
  sinAportar,
  tablaDe,
  tieneContenido,
  totalesDe,
  usd,
  variacion,
  type Edicion,
  type Integrante,
  type Nota,
  type Proyecto,
} from "@/lib/informativo";
import { leerEleccion, paginasDeLaRevista } from "@/lib/informativo-secciones";

/*
 * El Informativo en A4, para imprimir y para mandar por WhatsApp.
 *
 * La revista de la pantalla **no copia el A4 a proposito** (ver "El
 * Informativo, que se ve como una revista" en CLAUDE.md): las paginas son
 * del alto que necesitan porque casi todos la abren desde el celular.
 * Este archivo es el otro lado de esa decision: el que se manda por
 * WhatsApp tiene que ser una hoja vertical, una seccion por hoja, como el
 * Informativo de la Coordinacion que los clubes ya reciben.
 *
 * Por eso son dos dibujos y no uno con un `@media print`. Lo que **no**
 * esta duplicado es que paginas lleva la edicion: eso sale de
 * `paginasDeLaRevista()` y de `tieneContenido()`, las mismas dos
 * funciones que usa la pantalla. Si se agrega una seccion, aparece en los
 * dos lados o en ninguno.
 *
 * Se dibuja en vectores con pdf-lib y no como una imagen por hoja (que es
 * lo que hace el volante en `lib/volante.tsx`): una revista son diez o
 * quince hojas, y quince PNG de A4 dan un archivo de varios megas que
 * WhatsApp no quiere mandar. En vectores el texto pesa nada, se puede
 * buscar y se imprime nitido a cualquier tamaño; lo unico que pesa son
 * las fotos, que son las mismas que ya estan cargadas.
 */

// A4 en puntos PDF (72 ppp), igual que el volante.
const A4 = { ancho: 595.28, alto: 841.89 };
const MARGEN = 44;
const ANCHO = A4.ancho - MARGEN * 2;
const TOPE = A4.alto - 52;
const PIE = 52;

/*
 * La paleta del distrito, escrita.
 *
 * En la pantalla los colores salen de las variables CSS y cambian con la
 * rama de quien mira. Un PDF no tiene a quien mirar: es un archivo que se
 * reenvia, y el mismo archivo lo abre un rotaractiano y el tesorero de un
 * club. Va siempre la cara del distrito.
 */
const AZUL = rgb(0, 0.404, 0.784);
const AZUL_OSCURO = rgb(0.09, 0.271, 0.561);
const ORO = rgb(0.969, 0.659, 0.106);
const ORO_OSCURO = rgb(0.827, 0.561, 0.059);
const TINTA = rgb(0.224, 0.227, 0.29);
const BLANCO = rgb(1, 1, 1);
const TEAL = rgb(0, 0.678, 0.733);
const CARDINAL = rgb(0.878, 0.161, 0.153);

type Color = ReturnType<typeof rgb>;

/** El color de cada fondo, que en la pantalla es una variable CSS. */
const COLOR_DE_FONDO: Record<string, Color> = {
  "var(--color-rotary-azure)": AZUL,
  "var(--color-rotary-cardinal)": CARDINAL,
  "var(--color-rotary-teal)": TEAL,
  "var(--color-rotary-gold-dark)": ORO_OSCURO,
};

type Tono = "azul" | "blanca" | "oro" | "tinta";

const FONDO_DE: Record<Tono, Color> = {
  azul: AZUL_OSCURO,
  blanca: BLANCO,
  oro: ORO,
  tinta: TINTA,
};
const TEXTO_DE: Record<Tono, Color> = {
  azul: BLANCO,
  blanca: TINTA,
  oro: TINTA,
  tinta: BLANCO,
};

type Lapiz = {
  doc: PDFDocument;
  hoja: PDFPage;
  tono: Tono;
  y: number;
  regular: PDFFont;
  negrita: PDFFont;
  hojas: PDFPage[];
  /** Lo que va abajo de todas las hojas, a la izquierda. */
  marca: string;
};

// Las fuentes se leen una sola vez por proceso, como en el volante.
const [openSansRegular, openSansExtraBold] = await Promise.all([
  readFile(join(process.cwd(), "assets/opensans-400.ttf")),
  readFile(join(process.cwd(), "assets/opensans-800.ttf")),
]);

// ------------------------------------------------------------- el lapiz

/**
 * Las hojas pintadas de un color oscuro.
 *
 * Se anota al crearlas: pdf-lib no deja preguntarle a una pagina de que
 * color quedo, y el pie necesita saberlo para no escribir gris sobre
 * azul.
 */
const OSCURAS = new WeakSet<PDFPage>();
/** Las hojas que no llevan pie: la placa es un arte a sangre. */
const SIN_PIE = new WeakSet<PDFPage>();

function nuevaHoja(l: Lapiz, tono: Tono = l.tono) {
  l.tono = tono;
  l.hoja = l.doc.addPage([A4.ancho, A4.alto]);
  l.hojas.push(l.hoja);
  // El fondo se pinta de lado a lado: son las bandas de color de la
  // revista, no un recuadro adentro de una hoja blanca.
  if (tono !== "blanca") {
    l.hoja.drawRectangle({
      x: 0,
      y: 0,
      width: A4.ancho,
      height: A4.alto,
      color: FONDO_DE[tono],
    });
  }
  if (tono === "azul" || tono === "tinta") OSCURAS.add(l.hoja);
  l.y = TOPE;
}

/** Abre hoja nueva si lo que viene no entra entero abajo. */
function asegurar(l: Lapiz, alto: number) {
  if (l.y - alto < PIE) nuevaHoja(l);
}

/** Parte un texto en renglones que entran en `ancho`. */
function envolver(texto: string, font: PDFFont, tam: number, ancho: number): string[] {
  const renglones: string[] = [];
  for (const crudo of texto.split("\n")) {
    let actual = "";
    for (const palabra of crudo.split(/\s+/).filter(Boolean)) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (font.widthOfTextAtSize(prueba, tam) <= ancho) {
        actual = prueba;
        continue;
      }
      if (actual) renglones.push(actual);
      // Una palabra sola mas ancha que la columna (una URL) se parte a lo
      // bruto: sin esto se sale de la hoja y no se ve que la perdimos.
      let resto = palabra;
      while (font.widthOfTextAtSize(resto, tam) > ancho && resto.length > 1) {
        let corte = resto.length;
        while (corte > 1 && font.widthOfTextAtSize(resto.slice(0, corte), tam) > ancho) {
          corte--;
        }
        renglones.push(resto.slice(0, corte));
        resto = resto.slice(corte);
      }
      actual = resto;
    }
    renglones.push(actual);
  }
  return renglones;
}

/** Recorta con puntos suspensivos lo que no entra en una celda. */
function recortar(texto: string, font: PDFFont, tam: number, ancho: number) {
  if (font.widthOfTextAtSize(texto, tam) <= ancho) return texto;
  let corte = texto;
  while (corte.length > 1 && font.widthOfTextAtSize(`${corte}…`, tam) > ancho) {
    corte = corte.slice(0, -1);
  }
  return `${corte}…`;
}

type Pluma = {
  tam?: number;
  negrita?: boolean;
  color?: Color;
  x?: number;
  ancho?: number;
  /** Multiplo del tamaño de letra. */
  interlineado?: number;
  /** Lo que se deja libre abajo del ultimo renglon. */
  abajo?: number;
  centrado?: boolean;
};

/** Escribe un parrafo, abriendo hoja nueva si no entra, y baja `l.y`. */
function escribir(l: Lapiz, texto: string, p: Pluma = {}): void {
  const tam = p.tam ?? 10;
  const font = p.negrita ? l.negrita : l.regular;
  const ancho = p.ancho ?? ANCHO;
  const x = p.x ?? MARGEN;
  const alto = tam * (p.interlineado ?? 1.4);
  const color = p.color ?? TEXTO_DE[l.tono];

  for (const renglon of envolver(texto, font, tam, ancho)) {
    asegurar(l, alto);
    const corrido = p.centrado
      ? x + (ancho - font.widthOfTextAtSize(renglon, tam)) / 2
      : x;
    l.hoja.drawText(renglon, { x: corrido, y: l.y - tam, size: tam, font, color });
    l.y -= alto;
  }
  l.y -= p.abajo ?? 0;
}

/**
 * El encabezado de una hoja: la volanta chica, el titulo grande y la
 * barra dorada abajo.
 *
 * La barra no es adorno: es lo que separa dos hojas azules seguidas y
 * hace que se lean como dos paginas y no como una que sigue.
 */
function encabezado(l: Lapiz, titulo: string, volanta?: string) {
  const sobreAzul = l.tono === "azul" || l.tono === "tinta";
  if (volanta) {
    escribir(l, volanta.toUpperCase(), {
      tam: 8,
      negrita: true,
      color: sobreAzul ? rgb(0.8, 0.85, 0.95) : AZUL,
      abajo: 2,
    });
  }
  escribir(l, titulo, {
    tam: 22,
    negrita: true,
    interlineado: 1.2,
    color: sobreAzul ? ORO : AZUL_OSCURO,
    abajo: 8,
  });
  l.hoja.drawRectangle({
    x: MARGEN,
    y: l.y,
    width: 92,
    height: 4,
    color: sobreAzul ? ORO : ORO,
  });
  l.y -= 20;
}

/** Una tarjeta blanca, como las de la revista. Devuelve donde empieza. */
function tarjeta(l: Lapiz, alto: number, fondo: Color = BLANCO, x = MARGEN, ancho = ANCHO) {
  asegurar(l, alto);
  l.hoja.drawRectangle({
    x,
    y: l.y - alto,
    width: ancho,
    height: alto,
    color: fondo,
  });
  return l.y - alto;
}

// -------------------------------------------------------------- fotos

/**
 * Baja una foto y la mete en el documento.
 *
 * Nunca tira: una foto que no contesta no puede voltear el PDF entero.
 * Es la misma regla que los avisos al celular — la revista sin una foto
 * sigue siendo la revista, y una descarga que falla no se entiende.
 */
async function bajarFoto(doc: PDFDocument, url: string): Promise<PDFImage | null> {
  try {
    const r = await conLimite<Response | null>(fetch(url), null, 6000);
    if (!r || !r.ok) return null;
    const bytes = new Uint8Array(await r.arrayBuffer());
    // El tipo se mira en los bytes y no en la cabecera: el Blob a veces
    // contesta octet-stream y pdf-lib necesita saber cual de los dos es.
    const esPng =
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    return esPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  } catch {
    return null;
  }
}

/** Baja todas las fotos de la edicion de una, y las deja listas por URL. */
async function fotosDeLaEdicion(doc: PDFDocument, e: Edicion) {
  const urls = new Set<string>();
  if (e.fotoTapa) urls.add(e.fotoTapa);
  for (const i of e.equipo ?? []) if (i.foto) urls.add(i.foto);
  for (const p of e.proyectos) for (const f of p.fotos) urls.add(f.url);
  for (const p of e.placas) urls.add(p.imagen);

  const pares = await Promise.all(
    [...urls].map(async (u) => [u, await bajarFoto(doc, u)] as const)
  );
  return new Map(pares.filter(([, img]) => img !== null) as [string, PDFImage][]);
}

/** Dibuja una foto recortada para llenar el recuadro, como `object-cover`. */
function recorteQueLlena(img: PDFImage, ancho: number, alto: number) {
  const escala = Math.max(ancho / img.width, alto / img.height);
  return {
    width: img.width * escala,
    height: img.height * escala,
    dx: (ancho - img.width * escala) / 2,
    dy: (alto - img.height * escala) / 2,
  };
}

// ------------------------------------------------------------- paginas

function hojaTapa(l: Lapiz, e: Edicion, fotos: Map<string, PDFImage>) {
  nuevaHoja(l, "azul");
  const tapa = e.fotoTapa ? fotos.get(e.fotoTapa) : undefined;
  if (tapa) {
    const alto = A4.alto * 0.62;
    const r = recorteQueLlena(tapa, A4.ancho, alto);
    l.hoja.drawImage(tapa, {
      x: r.dx,
      y: A4.alto - alto + r.dy,
      width: r.width,
      height: r.height,
    });
    // El velo oscuro: sin el, el titulo blanco desaparece sobre una foto
    // clara, y las fotos las sube cualquiera.
    l.hoja.drawRectangle({
      x: 0,
      y: A4.alto - alto,
      width: A4.ancho,
      height: alto,
      color: TINTA,
      opacity: 0.45,
    });
  }

  l.y = A4.alto - 70;
  escribir(l, "ROTARY INTERNATIONAL · DISTRITO 4921", {
    tam: 9,
    negrita: true,
    color: BLANCO,
    centrado: true,
  });

  // El recuadro blanco de abajo, el que la revista llama "En esta edición".
  const lineas = e.enEstaEdicion ?? [];
  const cuerpo = envolver(e.bajada, l.regular, 9.5, ANCHO - 44);
  const titulo = envolver(e.titulo, l.negrita, 13, ANCHO - 44);
  const alto = 92 + titulo.length * 17 + lineas.length * 14 + cuerpo.length * 13;

  // El titulo va centrado entre la volanta y el recuadro, no colgado abajo de
  // la volanta: una edicion sin foto de tapa dejaba media hoja azul vacia en
  // el medio, que se lee como que la foto no cargo.
  const hueco = A4.alto - 120 - (PIE + alto);
  l.y = PIE + alto + hueco / 2 + 39;
  escribir(l, "INFORMATIVO", {
    tam: 20,
    color: BLANCO,
    centrado: true,
    abajo: 2,
  });
  escribir(l, (e.lapso === "mes" ? "MENSUAL" : e.lapso).toUpperCase(), {
    tam: 46,
    negrita: true,
    interlineado: 1.1,
    color: BLANCO,
    centrado: true,
  });

  l.y = PIE + alto;
  tarjeta(l, alto);
  l.y -= 22;

  const guardar = l.tono;
  l.tono = "blanca";
  escribir(l, "En esta edición", {
    tam: 20,
    negrita: true,
    color: ORO_OSCURO,
    x: MARGEN + 22,
    ancho: ANCHO - 44,
    abajo: 4,
  });
  escribir(l, e.titulo, {
    tam: 13,
    negrita: true,
    x: MARGEN + 22,
    ancho: ANCHO - 44,
    abajo: 6,
  });
  for (const linea of lineas) {
    escribir(l, linea, {
      tam: 9.5,
      negrita: true,
      x: MARGEN + 22,
      ancho: ANCHO - 44,
      interlineado: 1.45,
    });
  }
  if (lineas.length) l.y -= 4;
  escribir(l, e.bajada, {
    tam: 9.5,
    color: rgb(0.42, 0.43, 0.49),
    x: MARGEN + 22,
    ancho: ANCHO - 44,
    interlineado: 1.35,
    abajo: 6,
  });
  escribir(l, `N.º ${e.numero} · ${e.periodo} · datos al ${fechaLarga(e.informe.corte)}.`, {
    tam: 8,
    color: rgb(0.55, 0.56, 0.6),
    x: MARGEN + 22,
    ancho: ANCHO - 44,
  });
  l.tono = guardar;
}

function hojaNota(l: Lapiz, nota: Nota) {
  nuevaHoja(l, "blanca");
  encabezado(l, nota.titulo);
  if (nota.bajada) {
    escribir(l, nota.bajada, {
      tam: 12.5,
      color: rgb(0.42, 0.43, 0.49),
      interlineado: 1.45,
      abajo: 8,
    });
  }
  for (const parrafo of nota.cuerpo) {
    escribir(l, parrafo, { tam: 10.5, interlineado: 1.55, abajo: 8 });
  }
  if (nota.firmas.length > 0) {
    asegurar(l, 20 + nota.firmas.length * 15);
    l.y -= 6;
    l.hoja.drawRectangle({ x: MARGEN, y: l.y, width: 150, height: 2.5, color: ORO });
    l.y -= 14;
    for (const f of nota.firmas) {
      escribir(l, f.cargo ? `${f.nombre}  |  ${f.cargo}` : f.nombre, {
        tam: 10,
        negrita: true,
        color: AZUL_OSCURO,
        interlineado: 1.5,
      });
    }
  }
}

/** Junta al comite por subcomite, igual que la pantalla. */
function porSubcomite(gente: Integrante[]) {
  const grupos: { titulo: string; gente: Integrante[] }[] = [];
  for (const i of gente) {
    const titulo = i.subcomite?.trim() ?? "";
    const ya = grupos.find((g) => g.titulo === titulo);
    if (ya) ya.gente.push(i);
    else grupos.push({ titulo, gente: [i] });
  }
  return grupos.sort((a, b) => (a.titulo === "" ? -1 : b.titulo === "" ? 1 : 0));
}

function hojaEquipo(l: Lapiz, e: Edicion, fotos: Map<string, PDFImage>) {
  nuevaHoja(l, "azul");
  encabezado(
    l,
    "El comité de La Fundación Rotaria",
    `Año rotario ${anioRotario(e.informe.anioRotario)}`
  );

  const LADO = 44;

  // El subcomite que se esta dibujando, para volver a escribirlo arriba si el
  // comite no entra en una hoja: sin eso la segunda hoja arranca con un nombre
  // suelto y no se sabe de que subcomite es.
  let subcomite = "";
  const titular = (texto: string, raya: boolean) => {
    l.y -= 6;
    escribir(l, texto.toUpperCase(), {
      tam: 8.5,
      negrita: true,
      color: ORO,
      abajo: 2,
    });
    if (raya) {
      l.hoja.drawRectangle({
        x: MARGEN,
        y: l.y + 4,
        width: ANCHO,
        height: 0.6,
        color: rgb(1, 1, 1),
        opacity: 0.3,
      });
    }
    l.y -= 6;
  };
  const seguir = (alto: number) => {
    const antes = l.hoja;
    asegurar(l, alto);
    if (l.hoja === antes) return;
    escribir(l, "El comité (sigue)", {
      tam: 12,
      negrita: true,
      color: ORO,
      abajo: 2,
    });
    if (subcomite) titular(subcomite, true);
  };

  for (const grupo of porSubcomite(e.equipo ?? [])) {
    // Se vacia antes de pedir lugar: si la hoja se corta justo aca, el que
    // viene abajo es el encabezado del subcomite nuevo, no el del anterior.
    subcomite = "";
    if (grupo.titulo) {
      seguir(34);
      titular(grupo.titulo, true);
    }
    subcomite = grupo.titulo ?? "";
    for (const i of grupo.gente) {
      const renglones =
        1 + (i.cargo ? 1 : 0) + (i.club ? 1 : 0) + (i.detalle ? 1 : 0);
      seguir(Math.max(LADO, renglones * 13) + 10);
      const arriba = l.y;
      const foto = i.foto ? fotos.get(i.foto) : undefined;
      if (foto) {
        const r = recorteQueLlena(foto, LADO, LADO);
        /*
         * Cuadradas y no redondas: recortar un circulo en pdf-lib es
         * escribir operadores crudos, y en una hoja impresa una foto
         * cuadrada no se lee peor. El circulo queda para la pantalla.
         */
        l.hoja.drawRectangle({
          x: MARGEN,
          y: arriba - LADO,
          width: LADO,
          height: LADO,
          color: rgb(1, 1, 1),
          opacity: 0.15,
        });
        l.hoja.drawImage(foto, {
          x: MARGEN + Math.max(r.dx, -LADO),
          y: arriba - LADO + Math.max(r.dy, -LADO),
          width: Math.min(r.width, LADO * 2),
          height: Math.min(r.height, LADO * 2),
        });
      } else {
        const iniciales = i.nombre
          .split(/\s+/)
          .slice(0, 2)
          .map((p) => p[0]?.toUpperCase() ?? "")
          .join("");
        l.hoja.drawRectangle({
          x: MARGEN,
          y: arriba - LADO,
          width: LADO,
          height: LADO,
          color: rgb(1, 1, 1),
          opacity: 0.15,
        });
        l.hoja.drawText(iniciales, {
          x: MARGEN + (LADO - l.negrita.widthOfTextAtSize(iniciales, 16)) / 2,
          y: arriba - LADO / 2 - 6,
          size: 16,
          font: l.negrita,
          color: BLANCO,
        });
      }

      const x = MARGEN + LADO + 12;
      const ancho = ANCHO - LADO - 12;
      l.y = arriba;
      escribir(l, i.nombre, { tam: 11.5, negrita: true, x, ancho, interlineado: 1.25 });
      if (i.cargo) {
        escribir(l, i.cargo, { tam: 9.5, negrita: true, color: ORO, x, ancho, interlineado: 1.3 });
      }
      if (i.club) escribir(l, i.club, { tam: 9, x, ancho, interlineado: 1.3 });
      if (i.detalle) {
        escribir(l, i.detalle, {
          tam: 8.5,
          color: rgb(0.85, 0.88, 0.95),
          x,
          ancho,
          interlineado: 1.3,
        });
      }
      l.y = Math.min(l.y, arriba - LADO) - 12;
    }
  }
}

function hojaNumeros(l: Lapiz, e: Edicion) {
  nuevaHoja(l, "azul");
  const total = totalesDe(e.informe);
  const delPeriodo = variacion(e);
  const tabla = tablaDe(e);
  const conAporte = tabla.filter((c) => c.acumulado.total > 0).length;

  encabezado(
    l,
    `Lo aportado hasta ${fechaLarga(e.informe.corte)}`,
    `Acumulado del año rotario ${anioRotario(e.informe.anioRotario)}`
  );

  escribir(l, usd(total.total), { tam: 42, negrita: true, interlineado: 1.15, abajo: 4 });
  const resumen = [
    ...(delPeriodo ? [`En el ${e.lapso}: ${conSigno(delPeriodo.total)}`] : []),
    `Clubes que aportaron: ${conAporte} de ${tabla.length}`,
  ];
  escribir(l, resumen.join("     ·     "), {
    tam: 10,
    negrita: true,
    color: rgb(0.85, 0.88, 0.95),
    abajo: 16,
  });

  // Las cuatro tarjetas de fondo, dos por renglon, como en la pantalla.
  const ancho = (ANCHO - 12) / 2;
  for (let i = 0; i < FONDOS.length; i += 2) {
    const dupla = FONDOS.slice(i, i + 2);
    const alto =
      28 +
      Math.max(
        ...dupla.map(
          (k) => envolver(FONDO[k].detalle, l.regular, 8, ancho - 24).length * 11
        )
      ) +
      62;
    asegurar(l, alto + 12);
    const base = l.y - alto;
    dupla.forEach((k, columna) => {
      const x = MARGEN + columna * (ancho + 12);
      l.hoja.drawRectangle({ x, y: base, width: ancho, height: alto, color: BLANCO });
      l.hoja.drawRectangle({
        x: x + 16,
        y: base + alto - 18,
        width: 34,
        height: 4,
        color: COLOR_DE_FONDO[FONDO[k].color] ?? AZUL,
      });
      let cursor = base + alto - 34;
      l.hoja.drawText(FONDO[k].nombre, {
        x: x + 16,
        y: cursor,
        size: 10,
        font: l.negrita,
        color: AZUL_OSCURO,
      });
      cursor -= 24;
      l.hoja.drawText(usd(total[k]), {
        x: x + 16,
        y: cursor,
        size: 19,
        font: l.negrita,
        color: TINTA,
      });
      if (delPeriodo) {
        cursor -= 14;
        l.hoja.drawText(
          delPeriodo[k] > 0
            ? `${conSigno(delPeriodo[k])} en el ${e.lapso}`
            : `sin movimiento en el ${e.lapso}`,
          { x: x + 16, y: cursor, size: 8.5, font: l.negrita, color: rgb(0.02, 0.41, 0.26) }
        );
      }
      cursor -= 16;
      for (const renglon of envolver(FONDO[k].detalle, l.regular, 8, ancho - 32)) {
        l.hoja.drawText(renglon, {
          x: x + 16,
          y: cursor,
          size: 8,
          font: l.regular,
          color: rgb(0.45, 0.46, 0.52),
        });
        cursor -= 11;
      }
    });
    l.y = base - 12;
  }
}

/** Un podio de tres, con el circulo y la pastilla blanca de la revista. */
function podio(
  l: Lapiz,
  titulo: string,
  filas: { club: string }[],
  valor: (i: number) => string
) {
  asegurar(l, 30);
  // Sin titulo no va renglon en blanco: el podio del mes es el unico que lleva
  // encabezado y el de arriba queda pegado a la explicacion.
  if (titulo) {
    escribir(l, titulo.toUpperCase(), { tam: 9, negrita: true, color: ORO, abajo: 4 });
  }
  if (filas.length === 0) {
    escribir(l, "Todavía no hay datos para este podio.", {
      tam: 9,
      color: rgb(0.85, 0.88, 0.95),
      abajo: 8,
    });
    return;
  }
  const ALTO = 42;
  const RADIO = 19;
  filas.forEach((f, i) => {
    asegurar(l, ALTO + 8);
    const base = l.y - ALTO;
    // La pastilla arranca corrida: el circulo se le monta encima, que es
    // lo que hace que se lea como un podio y no como una lista.
    l.hoja.drawRectangle({
      x: MARGEN + RADIO,
      y: base,
      width: ANCHO - RADIO,
      height: ALTO,
      color: BLANCO,
    });
    l.hoja.drawCircle({
      x: MARGEN + RADIO,
      y: base + ALTO / 2,
      size: RADIO,
      color: BLANCO,
      borderColor: AZUL_OSCURO,
      borderWidth: 3,
    });
    const puesto = `${i + 1}°`;
    l.hoja.drawText(puesto, {
      x: MARGEN + RADIO - l.negrita.widthOfTextAtSize(puesto, 14) / 2,
      y: base + ALTO / 2 - 5,
      size: 14,
      font: l.negrita,
      color: ORO_OSCURO,
    });
    const x = MARGEN + RADIO * 2 + 12;
    const ancho = ANCHO - (RADIO * 2 + 12) - 14;
    l.hoja.drawText(recortar(f.club, l.negrita, 10, ancho), {
      x,
      y: base + ALTO - 17,
      size: 10,
      font: l.negrita,
      color: TINTA,
    });
    l.hoja.drawText(valor(i), {
      x,
      y: base + 10,
      size: 13,
      font: l.negrita,
      color: TINTA,
    });
    l.y = base - 8;
  });
  l.y -= 6;
}

function hojaPodio(l: Lapiz, e: Edicion) {
  nuevaHoja(l, "azul");
  // La banda dorada del titulo, de lado a lado, igual que en la revista.
  const BANDA = 72;
  l.hoja.drawRectangle({
    x: 0,
    y: A4.alto - BANDA,
    width: A4.ancho,
    height: BANDA,
    color: ORO,
  });
  l.hoja.drawRectangle({
    x: MARGEN,
    y: A4.alto - BANDA + 12,
    width: 232,
    height: BANDA - 24,
    color: BLANCO,
  });
  l.hoja.drawText("MAYORES DONANTES DEL", {
    x: MARGEN + 16,
    y: A4.alto - BANDA + 32,
    size: 8.5,
    font: l.negrita,
    color: rgb(0.45, 0.46, 0.52),
  });
  l.hoja.drawText("FONDO ANUAL", {
    x: MARGEN + 16,
    y: A4.alto - BANDA + 16,
    size: 15,
    font: l.negrita,
    color: TINTA,
  });
  const derecha = e.periodo.toUpperCase();
  l.hoja.drawText("DISTRITO 4921", {
    x: A4.ancho - MARGEN - l.negrita.widthOfTextAtSize("DISTRITO 4921", 13),
    y: A4.alto - BANDA + 32,
    size: 13,
    font: l.negrita,
    color: BLANCO,
  });
  l.hoja.drawText(derecha, {
    x: A4.ancho - MARGEN - l.negrita.widthOfTextAtSize(derecha, 13),
    y: A4.alto - BANDA + 14,
    size: 13,
    font: l.negrita,
    color: BLANCO,
  });

  l.y = A4.alto - BANDA - 24;
  const p = podios(e);
  if (comparaConAnterior(e)) {
    podio(l, `Lo aportado en el ${e.lapso}`, p.delPeriodo, (i) =>
      usd(p.delPeriodo[i].delPeriodo ?? 0)
    );
  }
  podio(l, "Acumulado del año", p.acumulado, (i) => usd(p.acumulado[i].acumulado.total));
  escribir(l, "Por socio", { tam: 9, negrita: true, color: ORO, abajo: 2 });
  escribir(
    l,
    "El acumulado dividido por el padrón del club, para que el esfuerzo de un club chico no quede tapado por el tamaño de uno grande.",
    { tam: 8.5, color: rgb(0.85, 0.88, 0.95), interlineado: 1.35, abajo: 6 }
  );
  podio(l, "", p.perCapita, (i) => `${usd(p.perCapita[i].perCapita ?? 0)}/socio`);
}

function hojaTabla(l: Lapiz, e: Edicion) {
  nuevaHoja(l, "azul");
  encabezado(l, "Club por club", "Informe de contribuciones");

  const filas = tablaDe(e);
  const compara = comparaConAnterior(e);
  // Las columnas, en puntos desde el margen. El club se lleva lo que
  // sobra: es lo unico que no se puede recortar sin volverlo inutil.
  const COL = {
    club: { x: 10, ancho: compara ? 196 : 236 },
    socios: { x: compara ? 212 : 252, ancho: 40 },
    anual: { x: compara ? 258 : 298, ancho: 58 },
    polio: { x: compara ? 322 : 362, ancho: 58 },
    total: { x: compara ? 386 : 426, ancho: 58 },
    periodo: { x: 450, ancho: 48 },
  };
  const ALTO_FILA = 14;

  let primera = true;
  let i = 0;
  while (i < filas.length) {
    if (!primera) {
      nuevaHoja(l, "azul");
      escribir(l, "Club por club (sigue)", {
        tam: 12,
        negrita: true,
        color: ORO,
        abajo: 8,
      });
    }
    primera = false;

    // El marco dorado es lo que hace que la tabla se lea como la hoja
    // amarilla de la revista y no como una tabla pegada sobre el azul.
    const caben = Math.max(1, Math.floor((l.y - PIE - 34) / ALTO_FILA));
    const tanda = filas.slice(i, i + caben);
    const alto = 30 + tanda.length * ALTO_FILA;
    const base = l.y - alto;
    l.hoja.drawRectangle({ x: MARGEN, y: base, width: ANCHO, height: alto, color: ORO });
    l.hoja.drawRectangle({
      x: MARGEN + 5,
      y: base + 5,
      width: ANCHO - 10,
      height: alto - 10,
      color: BLANCO,
    });

    let y = base + alto - 20;
    const titulos: [string, { x: number; ancho: number }, boolean][] = [
      ["Club", COL.club, false],
      ["Socios", COL.socios, true],
      ["Anual", COL.anual, true],
      ["PolioPlus", COL.polio, true],
      ["Total", COL.total, true],
      ...(compara
        ? ([[`En el ${e.lapso}`, COL.periodo, true]] as [
            string,
            { x: number; ancho: number },
            boolean,
          ][])
        : []),
    ];
    for (const [texto, col, derecha] of titulos) {
      const t = recortar(texto, l.negrita, 7, col.ancho);
      l.hoja.drawText(t, {
        x:
          MARGEN + col.x + (derecha ? col.ancho - l.negrita.widthOfTextAtSize(t, 7) : 0),
        y,
        size: 7,
        font: l.negrita,
        color: rgb(0.45, 0.46, 0.52),
      });
    }
    y -= 4;
    l.hoja.drawRectangle({
      x: MARGEN + 10,
      y,
      width: ANCHO - 20,
      height: 0.7,
      color: rgb(0.85, 0.86, 0.88),
    });
    y -= ALTO_FILA;

    for (const f of tanda) {
      const celdas: [string, { x: number; ancho: number }, boolean, boolean][] = [
        [f.club, COL.club, false, true],
        [f.socios ? String(f.socios) : "—", COL.socios, true, false],
        [usd(f.acumulado.anual), COL.anual, true, false],
        [usd(f.acumulado.polioPlus), COL.polio, true, false],
        [usd(f.acumulado.total), COL.total, true, true],
        ...(compara
          ? ([
              [
                f.delPeriodo ? usd(f.delPeriodo) : "—",
                COL.periodo,
                true,
                false,
              ],
            ] as [string, { x: number; ancho: number }, boolean, boolean][])
          : []),
      ];
      for (const [texto, col, derecha, negrita] of celdas) {
        const font = negrita ? l.negrita : l.regular;
        const t = recortar(texto, font, 7.5, col.ancho);
        l.hoja.drawText(t, {
          x: MARGEN + col.x + (derecha ? col.ancho - font.widthOfTextAtSize(t, 7.5) : 0),
          y,
          size: 7.5,
          font,
          color: TINTA,
        });
      }
      y -= ALTO_FILA;
    }

    l.y = base - 14;
    i += caben;
  }
}

function hojaEnCero(l: Lapiz, e: Edicion) {
  nuevaHoja(l, "blanca");
  const faltan = sinAportar(e);
  encabezado(
    l,
    `Todavía en cero: ${faltan.length} ${faltan.length === 1 ? "club" : "clubes"}`,
    "Este año rotario"
  );
  escribir(
    l,
    "No es un reproche: es el recordatorio de que faltan, y de que cualquier monto los saca de esta lista.",
    { tam: 10, color: rgb(0.45, 0.46, 0.52), interlineado: 1.45, abajo: 12 }
  );
  // En dos columnas: ciento y pico de nombres en una sola tira dejan media
  // hoja en blanco y obligan a una hoja mas.
  const columna = (ANCHO - 16) / 2;
  for (let i = 0; i < faltan.length; i += 2) {
    asegurar(l, 15);
    const dupla = faltan.slice(i, i + 2);
    dupla.forEach((club, c) => {
      l.hoja.drawText(`·  ${recortar(club, l.regular, 9.5, columna - 14)}`, {
        x: MARGEN + c * (columna + 16),
        y: l.y - 10,
        size: 9.5,
        font: l.regular,
        color: TINTA,
      });
    });
    l.y -= 15;
  }
}

function hojaProyecto(l: Lapiz, p: Proyecto, fotos: Map<string, PDFImage>) {
  nuevaHoja(l, "tinta");
  escribir(l, p.subvencion ? "SUBVENCIÓN EN DETALLE" : "PROYECTO EN DETALLE", {
    tam: 8,
    negrita: true,
    color: ORO,
    abajo: 3,
  });
  escribir(l, p.titulo, { tam: 22, negrita: true, interlineado: 1.2, abajo: 4 });
  if (p.bajada) {
    escribir(l, p.bajada, {
      tam: 11.5,
      color: rgb(0.85, 0.86, 0.9),
      interlineado: 1.4,
      abajo: 6,
    });
  }
  const cabecera = [p.subvencion, p.montoUsd !== undefined ? usd(p.montoUsd) : undefined]
    .filter(Boolean)
    .join("     ·     ");
  if (cabecera) {
    escribir(l, cabecera, { tam: 17, negrita: true, color: ORO, abajo: 12 });
  }

  // El cuerpo va en una tarjeta blanca, como la pantalla: media carilla
  // de letra blanca sobre fondo oscuro no se lee.
  const renglones = p.cuerpo.flatMap((t) => [
    ...envolver(t, l.regular, 10, ANCHO - 36),
    "",
  ]);
  const alto = 26 + renglones.length * 15;
  asegurar(l, Math.min(alto, 260));
  const base = tarjeta(l, Math.min(alto, l.y - PIE));
  let y = base + Math.min(alto, l.y - base) - 24;
  for (const r of renglones) {
    if (y < base + 8) break;
    if (r) {
      l.hoja.drawText(r, { x: MARGEN + 18, y, size: 10, font: l.regular, color: TINTA });
    }
    y -= 15;
  }
  l.y = base - 14;

  const datos: [string, string | undefined][] = [
    ["Tipo de proyecto", p.tipo],
    ["Club patrocinador", p.club],
    ["Dónde", p.localidad],
    ["Donante", p.donante],
    ["Con", p.socios?.join(" · ")],
    ["Comisión de la subvención", p.comision?.join(" · ")],
  ];
  for (const [clave, valor] of datos.filter(([, v]) => v)) {
    asegurar(l, 26);
    escribir(l, clave.toUpperCase(), { tam: 7.5, negrita: true, color: ORO, abajo: 1 });
    escribir(l, valor!, { tam: 9.5, negrita: true, interlineado: 1.3, abajo: 4 });
  }

  const conImagen = p.fotos.map((f) => ({ f, img: fotos.get(f.url) })).filter((x) => x.img);
  if (conImagen.length > 0) {
    const primera = conImagen[0];
    const alto = (ANCHO * 9) / 16;
    asegurar(l, alto + 18);
    const base = l.y - alto;
    const r = recorteQueLlena(primera.img!, ANCHO, alto);
    l.hoja.drawRectangle({ x: MARGEN, y: base, width: ANCHO, height: alto, color: AZUL_OSCURO });
    l.hoja.drawImage(primera.img!, {
      x: MARGEN + r.dx,
      y: base + r.dy,
      width: r.width,
      height: r.height,
    });
    l.y = base - 10;
    if (primera.f.pie) {
      escribir(l, primera.f.pie, {
        tam: 8,
        color: rgb(0.78, 0.79, 0.84),
        interlineado: 1.3,
        abajo: 4,
      });
    }
    const resto = conImagen.slice(1, 5);
    if (resto.length > 0) {
      const lado = (ANCHO - 8 * (resto.length - 1)) / resto.length;
      asegurar(l, lado + 10);
      const base = l.y - lado;
      resto.forEach((x, i) => {
        const izq = MARGEN + i * (lado + 8);
        const r = recorteQueLlena(x.img!, lado, lado);
        l.hoja.drawRectangle({ x: izq, y: base, width: lado, height: lado, color: AZUL_OSCURO });
        l.hoja.drawImage(x.img!, {
          x: izq + r.dx,
          y: base + r.dy,
          width: r.width,
          height: r.height,
        });
      });
      l.y = base - 12;
    }
  }

  if (p.contacto) {
    asegurar(l, 30);
    const base = tarjeta(l, 26, ORO);
    const texto = `Para saber más, hablá con ${p.contacto}`;
    l.hoja.drawText(recortar(texto, l.negrita, 10, ANCHO - 24), {
      x: MARGEN + (ANCHO - l.negrita.widthOfTextAtSize(texto, 10)) / 2,
      y: base + 9,
      size: 10,
      font: l.negrita,
      color: TINTA,
    });
    l.y = base - 12;
  }
}

function hojaSubvenciones(l: Lapiz, e: Edicion) {
  nuevaHoja(l, "azul");
  encabezado(l, "Subvenciones aprobadas", `Aprobadas este ${e.lapso}`);
  escribir(l, "Cada una se cuenta en detalle cuando esté terminada.", {
    tam: 10,
    color: rgb(0.85, 0.88, 0.95),
    abajo: 10,
  });
  for (const s of e.subvenciones) {
    asegurar(l, 20);
    l.hoja.drawText(s.numero, {
      x: MARGEN,
      y: l.y - 12,
      size: 11,
      font: l.negrita,
      color: ORO,
    });
    const x = MARGEN + Math.max(72, l.negrita.widthOfTextAtSize(s.numero, 11) + 14);
    const monto = s.montoUsd !== undefined ? usd(s.montoUsd) : "";
    const anchoMonto = monto ? l.negrita.widthOfTextAtSize(monto, 11) + 14 : 0;
    l.hoja.drawText(recortar(s.club, l.negrita, 11, ANCHO - (x - MARGEN) - anchoMonto), {
      x,
      y: l.y - 12,
      size: 11,
      font: l.negrita,
      color: BLANCO,
    });
    if (monto) {
      l.hoja.drawText(monto, {
        x: MARGEN + ANCHO - l.negrita.widthOfTextAtSize(monto, 11),
        y: l.y - 12,
        size: 11,
        font: l.negrita,
        color: BLANCO,
      });
    }
    l.y -= 20;
  }
}

function hojaPlaca(l: Lapiz, url: string, fotos: Map<string, PDFImage>) {
  const img = fotos.get(url);
  if (!img) return;
  nuevaHoja(l, "tinta");
  // A hoja completa y sin marco: es una pieza terminada, y meterla en una
  // tarjeta la convierte en la ilustracion de otra cosa.
  const escala = Math.min(A4.ancho / img.width, A4.alto / img.height);
  l.hoja.drawImage(img, {
    x: (A4.ancho - img.width * escala) / 2,
    y: (A4.alto - img.height * escala) / 2,
    width: img.width * escala,
    height: img.height * escala,
  });
  SIN_PIE.add(l.hoja);
  l.y = PIE;
}

// ----------------------------------------------------------- el armado

/**
 * Como se llama el archivo que baja.
 *
 * Con el numero y el periodo adentro: en la galeria de un telefono,
 * veinte archivos llamados "revista.pdf" son veinte archivos perdidos.
 */
export function nombreDelArchivo(e: Edicion) {
  const periodo = e.periodo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `Informativo-4921-${e.numero}-${periodo}.pdf`;
}

/**
 * La edicion entera en un PDF A4.
 *
 * Devuelve los bytes: quien lo pide decide si los manda como descarga o
 * los guarda. Las paginas y su orden salen de lo elegido en el panel, con
 * las mismas funciones que la pantalla.
 */
export async function pdfDelInformativo(e: Edicion): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`Informativo N.º ${e.numero} · ${e.periodo} · Distrito 4921`);
  doc.setSubject(e.titulo);
  doc.setCreator("Distrito Rotary 4921");

  const [regular, negrita] = await Promise.all([
    doc.embedFont(openSansRegular, { subset: true }),
    doc.embedFont(openSansExtraBold, { subset: true }),
  ]);
  const fotos = await fotosDeLaEdicion(doc, e);

  const l: Lapiz = {
    doc,
    hoja: null as unknown as PDFPage,
    tono: "blanca",
    y: TOPE,
    regular,
    negrita,
    hojas: [],
    marca: `Informativo N.º ${e.numero} · Distrito Rotary 4921`,
  };

  // "anteriores" no va: una lista de links a otras ediciones no sirve de
  // nada en una hoja impresa ni en un archivo que se reenvia.
  const paginas = paginasDeLaRevista(leerEleccion(e.secciones), (id) =>
    id === "anteriores" ? false : tieneContenido(e, id)
  );

  for (const id of paginas) {
    switch (id) {
      case "tapa":
        hojaTapa(l, e, fotos);
        break;
      case "carta":
        for (const nota of e.notas) hojaNota(l, nota);
        break;
      case "equipo":
        hojaEquipo(l, e, fotos);
        break;
      case "fondos":
        hojaNumeros(l, e);
        break;
      case "podio":
        hojaPodio(l, e);
        break;
      case "tabla":
        hojaTabla(l, e);
        break;
      case "cero":
        hojaEnCero(l, e);
        break;
      case "proyectos":
        for (const p of e.proyectos) hojaProyecto(l, p, fotos);
        break;
      case "subvenciones":
        hojaSubvenciones(l, e);
        break;
      case "placas":
        for (const placa of e.placas) hojaPlaca(l, placa.imagen, fotos);
        break;
      case "anteriores":
        break;
    }
  }

  /*
   * El pie se escribe al final, cuando ya se sabe cuantas hojas son.
   * Va en todas menos la tapa y las placas: encima de una foto a sangre
   * queda un renglon de texto flotando sobre la imagen de otro.
   */
  l.hojas.forEach((hoja, i) => {
    if (i === 0 || SIN_PIE.has(hoja)) return;
    const numero = `${i + 1} / ${l.hojas.length}`;
    const color = OSCURAS.has(hoja) ? rgb(1, 1, 1) : rgb(0.55, 0.56, 0.6);
    hoja.drawText(l.marca, {
      x: MARGEN,
      y: 26,
      size: 7.5,
      font: regular,
      color,
      opacity: 0.75,
    });
    hoja.drawText(numero, {
      x: A4.ancho - MARGEN - regular.widthOfTextAtSize(numero, 7.5),
      y: 26,
      size: 7.5,
      font: regular,
      color,
      opacity: 0.75,
    });
  });

  return doc.save();
}

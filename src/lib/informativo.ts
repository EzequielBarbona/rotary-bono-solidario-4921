/*
 * El Informativo del Comité de la Fundación Rotaria del Distrito 4921.
 *
 * La regla de la que cuelga todo lo demas: **una edicion se genera a
 * partir de un archivo**. Todos los meses La Fundacion Rotaria le manda
 * al distrito el informe de contribuciones; alguien lo sube al panel y
 * de ahi salen las tablas, los rankings, las comparaciones y la lista de
 * clubes que todavia no aportaron. Lo unico que se escribe a mano es la
 * carta del mes y el proyecto destacado: dos textos, no ocho. Una
 * revista que necesita ocho textos por mes no llega a la tercera edicion.
 *
 * De ahi la forma de los datos de este archivo:
 *
 * - `Informe` es *el archivo leido*, sin interpretar: una fila por club
 *   con los acumulados del año rotario a la fecha de corte. Es lo que la
 *   importacion va a escribir, mes a mes, y no se toca despues.
 * - `Edicion` es la revista: dos informes (el de este mes y el del mes
 *   pasado) mas los textos. Todo lo demas —totales, variaciones,
 *   rankings, per capita, quien esta en cero— se calcula aca abajo a
 *   partir de esos dos informes. No se guarda nada calculado: si manana
 *   corregimos una cuenta, las ediciones viejas se corrigen solas.
 *
 * Un detalle que define varias funciones: el informe de Rotary trae
 * **acumulados del año rotario**, no lo del mes. "Lo de octubre" es
 * siempre la resta contra el informe de septiembre. Por eso una edicion
 * sin `anterior` puede mostrar totales pero no variaciones.
 */

import { DISTRICT_CLUBS, esDelInforme, slugDeClub } from "@/lib/clubs";
import type { SeccionId } from "@/lib/informativo-secciones";

// ---------------------------------------------------------------- fondos

/**
 * Los cuatro destinos que distingue el informe de La Fundacion Rotaria.
 * El orden es el de la planilla y el de todas las tablas del sitio.
 */
export const FONDOS = ["anual", "polioPlus", "dotacion", "otros"] as const;
export type Fondo = (typeof FONDOS)[number];

export const FONDO: Record<Fondo, { nombre: string; corto: string; detalle: string; color: string }> = {
  anual: {
    nombre: "Fondo Anual",
    corto: "Anual",
    detalle:
      "Lo que sostiene los programas de todos los días. La mitad vuelve al distrito a los tres años como Fondo Distrital Designado.",
    color: "var(--color-rotary-azure)",
  },
  polioPlus: {
    nombre: "Fondo PolioPlus",
    corto: "PolioPlus",
    detalle:
      "Va a terminar con la polio. Cada dólar lo multiplica por dos la Fundación Gates.",
    color: "var(--color-rotary-cardinal)",
  },
  dotacion: {
    nombre: "Fondo de Dotación",
    corto: "Dotación",
    detalle:
      "El capital no se gasta: se invierte y Rotary usa solo la renta. Es lo que financia los programas del siglo que viene.",
    color: "var(--color-rotary-teal)",
  },
  otros: {
    nombre: "Otros fondos",
    corto: "Otros",
    detalle:
      "Subvenciones globales con donación directa, Centros de Paz y aportes con destino específico.",
    color: "var(--color-rotary-gold-dark)",
  },
};

// ---------------------------------------------------------------- el archivo

/**
 * Una fila del informe mensual: lo que un club lleva aportado en el año
 * rotario, en dolares, a la fecha de corte.
 */
export type FilaClub = {
  /** El nombre tal cual figura en `DISTRICT_CLUBS`. La importacion traduce. */
  club: string;
  /** Numero de club de Rotary, si el informe lo trae. */
  numeroRotary?: string;
  /**
   * Socios que declara el informe. Puede faltar: cuando falta, el per
   * capita se calcula con el padron de My Rotary, que ya tenemos.
   */
  socios?: number;
} & Record<Fondo, number>;

export type Informe = {
  /** 2027 es el año rotario 2026-27. */
  anioRotario: number;
  /** Fecha de corte que declara el propio informe, en ISO. */
  corte: string;
  /** Nombre del archivo del que salio, para poder rastrearlo. */
  archivo?: string;
  filas: FilaClub[];
};

// ---------------------------------------------------------------- la revista

/** Quien firma una nota. La carta del comite la firma mas de uno. */
export type Firma = { nombre: string; cargo?: string };

export type Nota = {
  slug: string;
  titulo: string;
  bajada?: string;
  firmas: Firma[];
  /** Texto en parrafos. Sin HTML: cada string es un parrafo. */
  cuerpo: string[];
};

/** Una foto de un proyecto. `pie` es el epigrafe y el texto alternativo. */
export type Foto = { url: string; pie?: string };

/** Una subvencion aprobada en el mes: el aviso, no el proyecto contado. */
export type Subvencion = { numero: string; club: string; montoUsd?: number };

/** Arte de campania que llega hecho y se intercala. */
export type Placa = { imagen: string; texto: string; enlace?: string };

/** Quien integra el comite. Cambia una vez por anio rotario. */
export type Integrante = {
  nombre: string;
  /** Como se lee en la revista. Vacio si ya lo dice el subcomite. */
  cargo?: string;
  /** En que subcomite esta. Vacio es la conduccion, que va arriba. */
  subcomite?: string;
  club?: string;
  foto?: string;
  detalle?: string;
};

export type Proyecto = {
  slug: string;
  titulo: string;
  bajada?: string;
  /** Numero de subvencion (GG, DG, CS) si lo tiene. */
  subvencion?: string;
  montoUsd?: number;
  /** Como lo clasifica Rotary: "Subvención Global", y similares. */
  tipo?: string;
  club: string;
  localidad?: string;
  /** Clubes y distritos que acompañaron. */
  socios?: string[];
  /** Empresa o donante corporativo que lo acompañó. */
  donante?: string;
  /** Quienes integran la comision de la subvencion. */
  comision?: string[];
  cuerpo: string[];
  fotos: Foto[];
  contacto?: string;
};

export type Edicion = {
  /** "2026-12": el corte del que habla la edicion. */
  slug: string;
  numero: number;
  /**
   * El lapso que cubre, como se lee en la tapa: "Julio a diciembre de
   * 2026" la primera, "Enero de 2027" las que siguen.
   */
  periodo: string;
  /**
   * El sustantivo con que se lo nombra en el texto: "semestre", "mes".
   *
   * De aca salen todos los rotulos de la edicion —"El semestre en
   * numeros", "Del mes", "sin movimiento en el semestre"— en vez de
   * tener la palabra "mes" escrita a mano en diez lugares, que es lo que
   * obliga a tocar diez archivos cuando una edicion cubre medio año.
   */
  lapso: string;
  titulo: string;
  bajada: string;
  /** La foto grande de la tapa. */
  fotoTapa?: string;
  fotoTapaPie?: string;
  /** Las lineas del recuadro "En esta edición". */
  enEstaEdicion?: string[];
  /**
   * Que páginas lleva y en qué orden, tal como se guardó en el panel.
   * Vacío quiere decir la revista entera: lo lee `informativo-secciones`.
   */
  secciones?: string;
  /**
   * Quiénes integran el comité este año rotario.
   *
   * No cuelga de la edición en la base —cambia una vez por año— pero sí
   * del tipo: la página del equipo se dibuja adentro de la revista, y un
   * componente que recibe la edición por un lado y el equipo por otro es
   * un componente al que la vista previa del panel le puede pasar uno de
   * los dos y no el otro.
   */
  equipo?: Integrante[];
  estado: "borrador" | "publicada";
  publicadaAt?: string;
  /**
   * Mientras no llegue el primer archivo de verdad, las ediciones de
   * muestra se dibujan con numeros inventados. La pagina lo avisa arriba
   * de todo: un numero inventado sin cartel es un numero falso.
   */
  esMuestra?: boolean;
  informe: Informe;
  /**
   * El corte con el que se compara: el del mes anterior.
   *
   * La primera edicion de un año rotario no tiene con que comparar, y no
   * le hace falta: el informe es acumulado desde julio, asi que lo del
   * periodo y el acumulado son el mismo numero. Cuando falta, la edicion
   * no muestra variaciones en vez de mostrar el total dos veces.
   */
  anterior?: Informe;
  /**
   * Las notas firmadas, en el orden en que van: la carta del comite y
   * cualquier otra que la edicion lleve.
   */
  notas: Nota[];
  /** Las subvenciones aprobadas en el mes. */
  subvenciones: Subvencion[];
  /** El arte de campania que se intercala. */
  placas: Placa[];
  /**
   * Los proyectos que la edicion publicita.
   *
   * Son varios. Antes era uno solo y eso obligaba a elegir cual de los
   * proyectos del mes se contaba, que es justo la decision que no quiere
   * tomar quien escribe la revista.
   */
  proyectos: Proyecto[];
  /** Cuantos socios tiene cada club, del padron, para el per capita. */
  padron?: Record<string, number>;
};

// ---------------------------------------------------------------- cuentas

export const totalDeFila = (f: FilaClub) => FONDOS.reduce((a, k) => a + f[k], 0);


export type Totales = Record<Fondo, number> & { total: number };

export function totalesDe(informe: Informe | undefined): Totales {
  const base = { anual: 0, polioPlus: 0, dotacion: 0, otros: 0, total: 0 };
  if (!informe) return base;
  for (const f of informe.filas) {
    for (const k of FONDOS) base[k] += f[k];
    base.total += totalDeFila(f);
  }
  return base;
}

/** Lo aportado en el mes: el acumulado de hoy menos el del corte anterior. */
/**
 * Si esta edicion puede decir "cuanto entro en el periodo".
 *
 * La primera de cada año rotario no puede, y tampoco lo necesita: como
 * el informe viene acumulado desde julio, el periodo *es* el acumulado.
 * Donde esto da false, la edicion esconde la columna y el podio del
 * periodo en vez de llenarlos de guiones o de repetir el total.
 */
export const comparaConAnterior = (e: Edicion) => Boolean(e.anterior);

export function variacion(edicion: Edicion): Totales | null {
  if (!edicion.anterior) return null;
  const hoy = totalesDe(edicion.informe);
  const antes = totalesDe(edicion.anterior);
  return {
    anual: hoy.anual - antes.anual,
    polioPlus: hoy.polioPlus - antes.polioPlus,
    dotacion: hoy.dotacion - antes.dotacion,
    otros: hoy.otros - antes.otros,
    total: hoy.total - antes.total,
  };
}

export type ClubEnLaTabla = {
  club: string;
  slug: string;
  numeroRotary?: string;
  socios?: number;
  acumulado: Totales;
  /** Lo aportado en el periodo: null cuando no hay corte anterior con que comparar. */
  delPeriodo: number | null;
  /** Dolares por socio en el año. null si no sabemos cuantos socios tiene. */
  perCapita: number | null;
};

export function tablaDe(edicion: Edicion): ClubEnLaTabla[] {
  const antes = new Map(
    (edicion.anterior?.filas ?? []).map((f) => [f.club, totalDeFila(f)])
  );
  return edicion.informe.filas
    .map((f) => {
      const total = totalDeFila(f);
      const previo = antes.get(f.club);
      const socios = f.socios ?? edicion.padron?.[f.club];
      return {
        club: f.club,
        slug: slugDeClub(f.club),
        numeroRotary: f.numeroRotary,
        socios,
        acumulado: {
          anual: f.anual,
          polioPlus: f.polioPlus,
          dotacion: f.dotacion,
          otros: f.otros,
          total,
        },
        delPeriodo: previo === undefined ? null : total - previo,
        perCapita: socios && socios > 0 ? total / socios : null,
      };
    })
    .sort((a, b) => b.acumulado.total - a.acumulado.total || a.club.localeCompare(b.club, "es"));
}

/**
 * Los que mas aportaron, por monto y por socio.
 *
 * El per capita no es decoracion: por monto gana siempre el club grande,
 * y un club de ocho socios que pone mil dolares no aparece nunca. La
 * revista de la que salio esta idea solo publica montos absolutos y por
 * eso el podio le repite los mismos clubes todos los meses.
 */
export function podios(edicion: Edicion, cuantos = 3) {
  const tabla = tablaDe(edicion);
  const conPeriodo = tabla.filter((c) => c.delPeriodo !== null && c.delPeriodo > 0);
  return {
    delPeriodo: [...conPeriodo].sort((a, b) => b.delPeriodo! - a.delPeriodo!).slice(0, cuantos),
    acumulado: tabla.filter((c) => c.acumulado.total > 0).slice(0, cuantos),
    perCapita: tabla
      .filter((c) => c.perCapita !== null && c.acumulado.total > 0)
      .sort((a, b) => b.perCapita! - a.perCapita!)
      .slice(0, cuantos),
  };
}

/**
 * Clubes del distrito que todavia no aportaron un dolar este año.
 *
 * Incluye a los que ni siquiera figuran en el informe: un club que no
 * aparece en la planilla es un club en cero, no un club sin datos. La
 * lista con nombre y apellido es a proposito — el informe del que
 * copiamos la idea publica solo la cantidad, y una cantidad no mueve a
 * nadie.
 */
export function sinAportar(edicion: Edicion): string[] {
  const conAporte = new Set(
    edicion.informe.filas.filter((f) => totalDeFila(f) > 0).map((f) => f.club)
  );
  return DISTRICT_CLUBS.filter((c) => esDelInforme(c) && !conAporte.has(c)).sort((a, b) =>
    a.localeCompare(b, "es")
  );
}

// ---------------------------------------------------------------- formato

const USD = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const USD_CENT = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const usd = (n: number) => USD.format(n);
/** Para montos chicos, donde redondear a cero seria mentir. */
export const usdExacto = (n: number) => USD_CENT.format(n);
export const conSigno = (n: number) => (n > 0 ? `+${usd(n)}` : usd(n));

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** "31 de octubre de 2026" a partir del ISO del corte. */
export function fechaLarga(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  if (!a || !m || !d) return iso;
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

/** "2026-27", como se nombra el año rotario. */
export const anioRotario = (n: number) => `${n - 1}-${String(n).slice(2)}`;

// ---------------------------------------------------------------- el indice

/*
 * Las ediciones se leen de la base, en `informativo-datos.ts`. Este
 * modulo se queda con los tipos, las cuentas y los formatos: no importa
 * Prisma, asi que lo puede usar tambien un componente de cliente.
 */

export const rutaDeEdicion = (e: Pick<Edicion, "slug">) => `/informativo/${e.slug}`;

/** El PDF A4 de una edicion, el que se manda por WhatsApp. */
export const pdfDeEdicion = (e: Pick<Edicion, "slug">) =>
  `/informativo/${e.slug}/revista.pdf`;

/**
 * Si una seccion elegida tiene algo que mostrar.
 *
 * Una pagina elegida pero vacia no se dibuja: un titulo con nada abajo se
 * lee como que algo se rompio. La tabla y el podio dependen de que la
 * planilla este cargada, no de que alguien escriba.
 *
 * Vive aca y no adentro de la revista porque la revista de la pantalla y
 * el PDF tienen que llevar exactamente las mismas paginas: dos copias de
 * esta funcion son dos revistas distintas en cuanto una se corrija.
 */
export function tieneContenido(e: Edicion, id: SeccionId): boolean {
  const hayPlanilla = e.informe.filas.length > 0;
  switch (id) {
    case "tapa":
      return true;
    case "carta":
      return e.notas.length > 0;
    case "equipo":
      return (e.equipo?.length ?? 0) > 0;
    case "fondos":
      return hayPlanilla;
    case "podio":
      return hayPlanilla;
    case "tabla":
      return hayPlanilla && tablaDe(e).length > 0;
    case "cero":
      return hayPlanilla && sinAportar(e).length > 0;
    case "proyectos":
      return e.proyectos.length > 0;
    case "subvenciones":
      return e.subvenciones.length > 0;
    case "placas":
      return e.placas.length > 0;
    case "anteriores":
      // Lo decide quien dibuja: en la pantalla depende de cuantas otras
      // ediciones haya, y en el PDF no va nunca.
      return false;
  }
}

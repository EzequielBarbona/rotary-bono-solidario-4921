/*
 * Las campañas de bonos que vivieron o viven en este sitio.
 *
 * Hasta ahora el sitio era una sola campaña: el Bono Solidario PolioPlus
 * del Distrito 4921, con sus datos en variables de entorno. Al aparecer
 * la segunda —la camiseta de Rotary Neuquen con Moiru— la raiz pasa a ser
 * una portada que las lista, y cada campaña tiene su propia pagina.
 *
 * Esto es nada mas el indice: lo que la portada necesita para dibujar las
 * tarjetas. Los numeros vendidos salen de la base, y el flujo de compra
 * de cada campaña sigue siendo el mismo de siempre.
 *
 * Lo decidido para la campaña de la camiseta (9/11/2026):
 *
 * - Venta directa: no se le acredita a ningun club ni vendedor, asi que
 *   su formulario de compra no lleva el campo del club.
 * - Panel aparte: cada campaña tiene su propia clave y quien entra ve
 *   solo sus compradores. Los datos del PolioPlus no quedan al alcance
 *   de quien administra la camiseta, ni al reves.
 * - Sorteo por las 3 ultimas cifras de la Loteria de la Ciudad de
 *   Buenos Aires, de ahi que los numeros vayan del 000 al 999.
 */

import { raffleConfig } from "@/lib/config";

export type EstadoCampania = "abierta" | "proxima" | "cerrada";

/**
 * Que documento se le pide a quien compra.
 *
 * El dato existe para cruzar la transferencia con la compra cuando hay
 * varios pagos parecidos el mismo dia. El PolioPlus pidio CUIT/CUIL
 * porque es lo que muestra el comprobante del banco; para la camiseta se
 * pide el DNI, que todo el mundo sabe de memoria y es un campo menos
 * donde trabarse antes de pagar.
 */
export type TipoDocumento = "cuit" | "dni";

export type Documento = {
  /** Como se lo nombra en el panel y en la planilla. */
  etiqueta: string;
  /** Lo que dice el campo del formulario. */
  pedido: string;
  /** Cuantas cifras tiene, sin puntos ni guiones. */
  minimo: number;
  maximo: number;
  /** Que se le contesta a quien escribe cualquier cosa. */
  error: string;
  /** Por que se lo pedimos, para la ayuda del formulario. */
  porQue: string;
};

/**
 * Si un texto cualquiera es uno de los dos documentos que se piden.
 *
 * Lo necesita la campaña que se lee de la base: la columna es texto —para
 * que la migracion no tenga que crear un tipo nuevo de Postgres sobre una
 * base con una venta en curso— asi que el que valida es el codigo.
 */
export const esTipoDocumento = (texto: string): texto is TipoDocumento =>
  texto === "cuit" || texto === "dni";

export const DOCUMENTOS: Record<TipoDocumento, Documento> = {
  cuit: {
    etiqueta: "CUIT/CUIL",
    pedido: "CUIT / CUIL con el que transferís",
    minimo: 11,
    maximo: 11,
    error: "El CUIT/CUIL debe tener 11 números.",
    porQue:
      "las transferencias bancarias muestran el CUIT de quien las hace, así que lo usamos para cruzar tu pago con tu compra más rápido y con más seguridad, sobre todo si hay varias compras con montos parecidos el mismo día.",
  },
  dni: {
    etiqueta: "DNI",
    pedido: "DNI de quien transfiere",
    // Sin puntos: 7 cifras los documentos viejos, 8 los de ahora.
    minimo: 7,
    maximo: 8,
    error: "El DNI tiene que tener 7 u 8 números, sin puntos.",
    porQue:
      "lo usamos para cruzar tu pago con tu compra más rápido y con más seguridad, sobre todo si hay varias compras con montos parecidos el mismo día.",
  },
};

export type Institucion = {
  nombre: string;
  logo: string;
  /** Proporciones del archivo, para que Next no tenga que adivinarlas. */
  ancho: number;
  alto: number;
  /**
   * Cuanto se dibuja respecto del alto comun. 1 es el alto comun.
   *
   * Dos logos a la misma altura no se ven del mismo tamaño: depende de
   * cuanto aire tenga cada uno alrededor de su marca y de que tan robusta
   * sea la tipografia. Esto es el ajuste a ojo que los empareja.
   */
  escala?: number;
};

export type Contacto = {
  /** Quien contesta de ese lado: "Rotary Club de Neuquen". */
  quien: string;
  /** Solo digitos, como lo quiere wa.me. */
  wa: string;
  /** El mismo numero como se lee en pantalla. */
  texto: string;
};

export type Foto = {
  src: string;
  alt: string;
  /** Proporciones del archivo, para que Next no tenga que adivinarlas. */
  ancho: number;
  alto: number;
};

export type Cuenta = {
  titular: string;
  cbu: string;
  alias: string;
  cuit?: string;
  /** El numero de cuenta tal cual lo imprime el banco. */
  numero?: string;
};

export type Ganador = {
  /** El numero ganador, ya escrito como lo numera la campaña: "512". */
  numero: string;
  /** Como se lo anuncia. Nombre de pila, no el nombre completo. */
  nombre: string;
  /**
   * Por que gano ese numero y no el que canto la loteria, cuando no son
   * el mismo. Null cuando el primero que salio estaba vendido y no hay
   * nada que explicar.
   *
   * Existe porque un numero suelto, sin explicacion, al lado de un
   * extracto publico que dice otra cosa, se lee como un error o algo
   * peor. Cada rifa tiene su regla para el numero que no se vendio y esa
   * regla la decide el club, no el codigo.
   */
  porque: string | null;
};

export type Campania = {
  slug: string;
  /** La ruta de su pagina. */
  ruta: string;
  titulo: string;
  /** Dos o tres palabras, para las pestañas del panel y los avisos. */
  nombreCorto: string;
  /** Una linea, la que se lee en la tarjeta debajo del titulo. */
  bajada: string;
  instituciones: Institucion[];
  premio: string;
  /**
   * La letra chica del premio: talle, fechas, condiciones.
   *
   * Va aparte y no pegada al premio porque el premio se dibuja en cuerpo
   * grande en la tarjeta de WhatsApp, y ahi una sola linea de mas lo tira
   * todo abajo. Esto se muestra chico, al lado o debajo.
   */
  premioDetalle?: string;
  precioArs: number;
  /** Que documento se le pide al comprador: ver DOCUMENTOS. */
  documento: TipoDocumento;
  /**
   * Si el formulario pregunta que club invito al comprador.
   *
   * El PolioPlus lo pregunta porque lo vendian los 119 clubes del
   * distrito y el ranking reparte el merito. La camiseta es venta
   * directa: no hay a quien acreditarle nada y el campo solo seria una
   * pregunta mas antes de pagar.
   */
  pideClub: boolean;
  totalNumeros: number;
  /**
   * Como se escribe un numero: "0000" a "0999" o "0001" a "1000". El
   * PolioPlus numero del 1 al 1000; la camiseta va del 000 al 999.
   */
  primerNumero: number;
  digitos: number;
  /** Cuando cierra la venta, en ISO con huso argentino. Null: a confirmar. */
  cierreAt: string | null;
  /** Texto del sorteo tal cual se anuncia. Null mientras no este definido. */
  sorteo: string | null;
  /**
   * Quien gano, una vez sorteada. Null mientras no este definido.
   *
   * Va aparte de `sorteo` y no pegado a ese texto porque `sorteo` se
   * escribe tambien en el correo de confirmacion, en la tarjeta de
   * WhatsApp y en el panel (ver lib/email.ts y lib/compartir.ts): el
   * comprobante de alguien que compro en noviembre no tiene que
   * anunciarle el ganador de diciembre.
   *
   * El nombre va como se lo anuncia, sin apellido completo: esta pagina
   * la indexa Google y alcanza con que el ganador se reconozca.
   */
  ganador: Ganador | null;
  /**
   * A quien le escribe el comprador que se traba.
   *
   * Es por campaña y no del sitio: al que compra la camiseta lo atienden
   * Rotary Neuquen y Moiru, no el subcomite del PolioPlus. Un numero
   * equivocado en el pie es peor que ninguno, porque el comprador escribe
   * y nadie contesta.
   *
   * Son varios porque una campaña de dos instituciones la atienden las
   * dos: el que compra elige a quien escribirle.
   */
  soporte: Contacto[];
  /**
   * Fotos del premio.
   *
   * Un bono se vende mostrando lo que se sortea. Van en la campaña y no
   * sueltas en la pagina para que una campaña nueva las traiga con el
   * resto de sus datos.
   */
  fotos?: Foto[];
  /**
   * La cuenta donde se transfiere.
   *
   * No es un secreto y por eso vive aca y no en una variable de entorno:
   * es justo lo contrario, el dato que el comprador tiene que poder
   * copiar de la pantalla. Cada campaña cobra en la suya.
   */
  cuenta: Cuenta;
  /**
   * Si la campaña ya se puede visitar. Una campaña sin publicar aparece en
   * la portada como "proximamente" y no lleva a ningun lado: sirve para
   * anunciarla mientras se terminan de definir fecha y premio.
   */
  publicada: boolean;
  /** Los colores con los que se dibuja su tarjeta. */
  paleta: {
    /** Fondo de la tarjeta, en CSS: admite degradados. */
    fondo: string;
    /** Color del texto sobre ese fondo. */
    texto: string;
    /** El acento que usan el precio y el boton. */
    acento: string;
    /** Texto sobre el acento. */
    acentoTexto: string;
  };
};

const ROTARY: Institucion = {
  nombre: "Rotary Club de Neuquén",
  // El archivo lleva un nombre nuevo a proposito: el optimizador de
  // imagenes cachea por URL, asi que un logo distinto con el mismo nombre
  // se sigue sirviendo viejo por un rato.
  logo: "/brand/rotary-neuquen-lockup.png",
  ancho: 790,
  alto: 256,
};

const MOIRU: Institucion = {
  nombre: "Asociación Moiru",
  logo: "/brand/moiru.png",
  ancho: 640,
  alto: 181,
  // El logotipo de Moiru es todo texto grueso y sin margen: a la misma
  // altura que el de Rotary se come la pieza.
  escala: 0.8,
};

const DISTRITO: Institucion = {
  nombre: "Distrito Rotary 4921",
  logo: "/brand/rotary-endpolio-lockup-color.png",
  ancho: 640,
  alto: 286,
};

export const CAMPANIAS: Campania[] = [
  {
    slug: "camiseta-solidaria",
    ruta: "/camiseta-solidaria",
    titulo: "Dos instituciones. Una comunidad. Un mismo compromiso: ayudar.",
    nombreCorto: "Camiseta solidaria",
    bajada: "Una camiseta, muchas causas, un mismo compromiso.",
    instituciones: [ROTARY, MOIRU],
    cuenta: {
      titular: "ROTARY CLUB DE NEUQUEN AC",
      cuit: "30-70984647-3",
      numero: "CC$ 191-093-065718/1",
      cbu: "19100933-55009306571814",
      alias: "rotarydeneuquen",
    },
    premio: "Camiseta del Club Cipolletti firmada por los jugadores",
    premioDetalle: "Talle S",
    precioArs: 2500,
    documento: "dni",
    pideClub: false,
    totalNumeros: 1000,
    primerNumero: 0,
    digitos: 3,
    /*
     * La venta cierra el mismo dia del sorteo, a las 18:00: la nocturna
     * sale cerca de las 21, y entre medio hay que terminar de confirmar
     * las transferencias que entraron. Es el mismo criterio con el que
     * cerro el PolioPlus.
     */
    cierreAt: "2026-12-19T18:00:00-03:00",
    // Los 1.000 numeros van del 000 al 999 porque el sorteo son las tres
    // ultimas cifras.
    sorteo:
      "Por las 3 últimas cifras de la Lotería de la Ciudad de Buenos Aires · nocturna del sábado 19 de diciembre",
    /*
     * La nocturna del 19/12/2026 (sorteo 53316 de la Loteria de la
     * Ciudad) canto 2265 de cabeza, o sea el 265, y ese numero no se
     * habia vendido: de los 1.000 se vendieron 271. Se bajo por el
     * extracto hasta el primer numero vendido, y los seis de arriba
     * —265, 398, 279, 956, 819 y 197— estaban todos libres. El septimo,
     * el 512, si estaba vendido. Quien decidio la regla fue el Rotary
     * Club de Neuquen, que es el que organiza esta rifa.
     */
    ganador: {
      numero: "512",
      nombre: "Enrique",
      porque:
        "El primer número que salió no se había vendido, ni los cinco que siguieron en el extracto. El 512 es el primero de la lista que sí tenía dueño.",
    },
    soporte: [
      { quien: "Rotary Club de Neuquén", wa: "5492994567773", texto: "+54 9 299 456-7773" },
      { quien: "Asociación Moiru", wa: "5492995036928", texto: "+54 9 299 503-6928" },
    ],
    fotos: [
      {
        src: "/camiseta/frente.jpg",
        alt: "Frente de la camiseta del Club Cipolletti con las firmas de los jugadores",
        ancho: 891,
        alto: 832,
      },
      {
        src: "/camiseta/espalda.jpg",
        alt: "Espalda de la camiseta del Club Cipolletti",
        ancho: 813,
        alto: 761,
      },
    ],
    publicada: true,
    paleta: {
      // El azul de Rotary abre y el rosa de Moiru cierra: las dos marcas
      // en una sola pieza, sin que ninguna quede de adorno.
      fondo: "linear-gradient(135deg, #17458F 0%, #7268AC 55%, #EC2E80 100%)",
      texto: "#FFFFFF",
      acento: "#FBB03B",
      acentoTexto: "#17458F",
    },
  },
  {
    slug: "polioplus",
    ruta: "/polioplus",
    titulo: "Bono Solidario PolioPlus",
    nombreCorto: "PolioPlus",
    bajada:
      "Mantengamos la esperanza de un mundo libre de polio. Campaña del Distrito 4921.",
    instituciones: [DISTRITO],
    // La cuenta del PolioPlus sigue en las variables de entorno de
    // siempre: la campaña ya cerro y no tiene sentido mudarla.
    cuenta: {
      titular: raffleConfig.bankAccountHolder,
      cbu: raffleConfig.bankCbu,
      alias: raffleConfig.bankAlias,
    },
    premio: "5 noches para 2 personas en Bariloche o Las Grutas",
    precioArs: 10000,
    documento: "cuit",
    pideClub: true,
    totalNumeros: 1000,
    primerNumero: 1,
    digitos: 4,
    cierreAt: "2026-10-24T18:00:00-03:00",
    sorteo: "Sorteada el 24 de octubre de 2026 por la Lotería Nacional",
    // Se sorteo y el ganador no se publico acá: queda en null y la
    // pagina no dibuja nada, que es lo que viene haciendo hasta hoy.
    ganador: null,
    soporte: [
      { quien: "Subcomité PolioPlus", wa: "5492994736968", texto: "+54 9 299 4736968" },
    ],
    publicada: true,
    paleta: {
      fondo: "linear-gradient(135deg, #0067C8 0%, #17458F 100%)",
      texto: "#FFFFFF",
      acento: "#F7A81B",
      acentoTexto: "#17458F",
    },
  },
];

export function estadoDe(campania: Campania, ahora = Date.now()): EstadoCampania {
  if (!campania.publicada) return "proxima";
  if (!campania.cierreAt) return "abierta";
  const cierre = new Date(campania.cierreAt).getTime();
  if (Number.isNaN(cierre)) return "abierta";
  return ahora >= cierre ? "cerrada" : "abierta";
}

/** "0999", "0001". El relleno con ceros lo fija cada campaña. */
export const formatNumero = (campania: Campania, numero: number) =>
  String(numero).padStart(campania.digitos, "0");

/** El primero y el ultimo, para anunciar el rango: "000 al 999". */
export function rangoDe(campania: Campania) {
  const ultimo = campania.primerNumero + campania.totalNumeros - 1;
  return `${formatNumero(campania, campania.primerNumero)} al ${formatNumero(campania, ultimo)}`;
}

/**
 * La campaña escrita en este archivo, buscada por su slug.
 *
 * **Solo las dos del codigo.** Las que se dan de alta desde el panel
 * viven en la base, y para esas esta `campaniaDe()` en
 * `lib/campanias-base.ts`, que es asincronica porque consulta. Cualquier
 * pantalla que tenga que atender una campaña cargada desde el panel —la
 * compra, la orden, el panel de ventas— usa esa y no esta.
 */
export const campaniaDeSlug = (slug: string) =>
  CAMPANIAS.find((c) => c.slug === slug) ?? null;

export const ETIQUETA_ESTADO: Record<EstadoCampania, string> = {
  abierta: "Venta abierta",
  proxima: "Próximamente",
  cerrada: "Venta cerrada",
};

/**
 * Los slugs de las dos campañas del codigo.
 *
 * Es lo que valida `ADMIN_SECRET_<SLUG>`, la clave suelta de una campaña:
 * esas claves son las viejas y son de estas dos. Una campaña dada de alta
 * desde el panel no tiene clave suelta —se entra con cuenta y permisos—,
 * asi que no va en esta lista.
 */
export const SLUGS = CAMPANIAS.map((c) => c.slug);

/**
 * La campaña del PolioPlus, la primera.
 *
 * Varias piezas son suyas y de nadie mas —el volante impreso, la tarjeta
 * de WhatsApp, el ranking de clubes— y necesitan nombrarla sin buscarla.
 */
export const POLIOPLUS = campaniaDeSlugOExplota("polioplus");

function campaniaDeSlugOExplota(slug: string): Campania {
  const c = CAMPANIAS.find((x) => x.slug === slug);
  // Si alguien renombra un slug, que falle al arrancar y no en silencio
  // adentro de una consulta.
  if (!c) throw new Error(`No hay campaña con slug "${slug}".`);
  return c;
}

/** El ultimo numero de la campaña: 1000 en el PolioPlus, 999 en la camiseta. */
export const ultimoNumero = (campania: Campania) =>
  campania.primerNumero + campania.totalNumeros - 1;

/** Si un numero cae dentro del rango de la campaña. */
export const numeroValido = (campania: Campania, numero: number) =>
  Number.isInteger(numero) &&
  numero >= campania.primerNumero &&
  numero <= ultimoNumero(campania);

/** El primer paso de la compra de esta campaña. */
export const rutaDeCompra = (campania: Campania) => `/comprar/${campania.slug}/cantidad`;

/**
 * Lo que el encabezado y el pie necesitan saber de una campaña.
 *
 * Los dos son componentes de cliente —miran `usePathname()`— asi que no
 * pueden consultar la base para enterarse de las campañas que se cargaron
 * desde el panel. El layout, que es del servidor, se las pasa ya
 * reducidas a esto: la marca que encabeza su compra, los telefonos de su
 * soporte y si esta vendiendo. Mandar la campaña entera seria mandar al
 * navegador la cuenta bancaria y las fotos de todas, en cada pantalla.
 */
export type CampaniaLiviana = {
  slug: string;
  ruta: string;
  instituciones: Institucion[];
  soporte: Contacto[];
  abierta: boolean;
};

export const aLiviana = (c: Campania): CampaniaLiviana => ({
  slug: c.slug,
  ruta: c.ruta,
  instituciones: c.instituciones,
  soporte: c.soporte,
  abierta: estadoDe(c) === "abierta",
});

/** Las dos del codigo mas las que llegaron de la base, en un solo lugar. */
const todasLivianas = (extra?: CampaniaLiviana[]) => [
  ...CAMPANIAS.map(aLiviana),
  ...(extra ?? []),
];

/**
 * De que campaña es una ruta del sitio: su home o cualquier paso de su
 * compra. Null en la portada y en el panel, que no son de ninguna.
 */
export function campaniaDeRuta(
  pathname: string | null | undefined,
  extra?: CampaniaLiviana[]
): CampaniaLiviana | null {
  if (!pathname) return null;
  return (
    todasLivianas(extra).find(
      (c) => pathname === c.ruta || pathname.startsWith(`/comprar/${c.slug}`)
    ) ?? null
  );
}

/** Las rutas que traen su propia marca adentro y no llevan la barra de arriba. */
export const rutasConMarcaPropia = (extra?: CampaniaLiviana[]) =>
  new Set(["/", ...todasLivianas(extra).map((c) => c.ruta)]);

/**
 * A quien escribe el que necesita ayuda en esta pantalla.
 *
 * En la pantalla de una campaña, a esa campaña. En la portada y en la
 * pantalla de una orden, donde no se sabe de cual se trata, a la que
 * tenga la venta abierta: es de donde van a venir los problemas de hoy.
 */
export function soporteDeRuta(
  pathname: string | null | undefined,
  extra?: CampaniaLiviana[]
): Contacto[] {
  const propia = campaniaDeRuta(pathname, extra);
  if (propia) return propia.soporte;
  const abierta = todasLivianas(extra).find((c) => c.abierta);
  return abierta ? abierta.soporte : POLIOPLUS.soporte;
}

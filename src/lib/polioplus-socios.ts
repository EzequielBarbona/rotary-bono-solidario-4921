import { prisma } from "@/lib/prisma";
import { anioRotarioDe } from "@/lib/distintivos-tipos";

/*
 * Los socios PolioPlus: la suscripcion de cada uno y la cuenta de los
 * aportes.
 *
 * El compromiso son 100 dolares por año rotario hasta que la polio este
 * erradicada. Casi nadie los manda de una vez: transfiere algo todos los
 * meses, alguien junta los comprobantes y, cuando llegan a los 100, se
 * los pasa al encargado de zona, que devuelve el pin y el certificado.
 * Todo esto se llevaba en un cuaderno; estas funciones son ese cuaderno,
 * y la pantalla del panel solo lo dibuja.
 */

/**
 * La carta compromiso, tal cual la firma la persona.
 *
 * Esta escrita en el codigo y no en el panel a proposito: es el texto de
 * un compromiso, no una configuracion, y cada vez que alguien lo acepta
 * se guarda una copia en su fila (`cartaTexto`). Asi corregirle una coma
 * manaña no cambia a que se comprometio el que firmo hoy.
 */
export const CARTA_COMPROMISO = `Me comprometo a aportar cien dólares estadounidenses (US$ 100) por año rotario al Fondo PolioPlus de La Fundación Rotaria, y a sostener ese aporte cada año hasta que la poliomielitis esté erradicada del mundo.

Entiendo que el aporte puede hacerse de una vez o en cuotas a lo largo del año rotario, que el Distrito 4921 reúne los comprobantes y los remite al coordinador de la zona, y que el pin y el certificado de Socio PolioPlus se entregan una vez completado el aporte del año.

Entiendo también que este compromiso es voluntario y que puedo darlo de baja avisando al distrito.`;

/** El año rotario corriente, escrito "2026-2027". */
export function anioRotarioHoy(): string {
  return anioRotarioDe(new Date());
}

const CAMPOS_SOCIO = {
  id: true,
  usuarioId: true,
  nombre: true,
  email: true,
  telefono: true,
  documento: true,
  club: true,
  estado: true,
  compromisoUsd: true,
  cartaAceptadaAt: true,
  creadoAt: true,
  decididoPor: true,
  decididoAt: true,
  titular: true,
  notas: true,
  aportes: {
    select: {
      id: true,
      fecha: true,
      montoArs: true,
      montoUsd: true,
      aceptado: true,
      aceptadoAt: true,
      cargadoPor: true,
      nota: true,
      comprobanteMime: true,
    },
    orderBy: { fecha: "desc" },
  },
  envios: {
    select: {
      id: true,
      anioRotario: true,
      montoUsd: true,
      enviadoAt: true,
      enviadoPor: true,
      recibidoAt: true,
      entregadoAt: true,
      nota: true,
    },
    orderBy: { anioRotario: "desc" },
  },
} as const;

export type SocioConAportes = Awaited<ReturnType<typeof socioPorId>>;

export async function socioPorId(id: number) {
  return prisma.socioPolioPlus.findUnique({
    where: { id },
    select: CAMPOS_SOCIO,
  });
}

/** La suscripcion de una cuenta, si la tiene. */
export async function socioDeUsuario(usuarioId: number) {
  return prisma.socioPolioPlus.findFirst({
    where: { usuarioId },
    select: CAMPOS_SOCIO,
    orderBy: { creadoAt: "desc" },
  });
}

/**
 * Los socios que puede gestionar quien mira.
 *
 * `clubes` es null cuando el permiso esta sin acotar (el distrito), y si
 * no son los clubes que le tocan. Un socio sin titular lo ve solo el
 * distrito: nadie lo reclamo todavia.
 */
export async function sociosDelPanel(clubes: string[] | null) {
  return prisma.socioPolioPlus.findMany({
    where: clubes === null ? {} : { titular: { in: clubes } },
    select: CAMPOS_SOCIO,
    orderBy: [{ estado: "asc" }, { creadoAt: "desc" }],
    take: 500,
  });
}

export type AporteContado = {
  anioRotario: string;
  aceptadoUsd: number;
  pendienteUsd: number;
  /** Lo transferido en pesos, que es lo que figura en los comprobantes. */
  aceptadoArs: number;
  /** Cuanto falta para los 100 (o lo que se haya comprometido). */
  faltaUsd: number;
  /** Ya se mando al coordinador de zona. */
  enviado: boolean;
};

/**
 * Los aportes agrupados por año rotario.
 *
 * Solo suman los **aceptados**: hasta que el gestor no mira la captura,
 * no hay plata. El socio puede haber subido la equivocada, y una barra
 * que llega a 100 con un comprobante que nadie miro es la forma de
 * mandarle al coordinador de zona una tanda que no existe.
 *
 * Un aporte sin dolares anotados cuenta como cero y se muestra aparte:
 * el dolar que vale es el que le reconoce Rotary ese mes, no el del dia,
 * y eso lo escribe una persona.
 */
export function porAnioRotario(
  socio: NonNullable<SocioConAportes>
): AporteContado[] {
  const porAnio = new Map<string, AporteContado>();
  const traer = (anio: string) => {
    let fila = porAnio.get(anio);
    if (!fila) {
      fila = {
        anioRotario: anio,
        aceptadoUsd: 0,
        pendienteUsd: 0,
        aceptadoArs: 0,
        faltaUsd: socio.compromisoUsd,
        enviado: false,
      };
      porAnio.set(anio, fila);
    }
    return fila;
  };

  for (const a of socio.aportes) {
    const fila = traer(anioRotarioDe(a.fecha));
    if (a.aceptado) {
      fila.aceptadoUsd += a.montoUsd ?? 0;
      fila.aceptadoArs += a.montoArs;
    } else {
      fila.pendienteUsd += a.montoUsd ?? 0;
    }
  }
  for (const e of socio.envios) traer(e.anioRotario).enviado = true;

  // El año corriente siempre esta, aunque todavia no haya aportado nada:
  // si no, el socio nuevo abre la pantalla y no ve nada que lo oriente.
  traer(anioRotarioHoy());

  for (const fila of porAnio.values()) {
    fila.faltaUsd = Math.max(0, socio.compromisoUsd - fila.aceptadoUsd);
  }

  return [...porAnio.values()].sort((a, b) =>
    b.anioRotario.localeCompare(a.anioRotario)
  );
}

/**
 * Que esta esperando este socio de quien gestiona. Null: nada.
 *
 * Es la misma idea que `queEspera()` en los pedidos: con cincuenta
 * socios cargados, lo unico que importa es cual tiene algo sin hacer.
 */
export function queEsperaElSocio(
  socio: NonNullable<SocioConAportes>
): string | null {
  if (socio.estado === "PENDIENTE") return "hay que aprobarlo";
  if (socio.estado !== "ACTIVO") return null;
  if (socio.aportes.some((a) => !a.aceptado)) return "comprobante para revisar";

  const aniosCompletos = porAnioRotario(socio).filter(
    (a) => a.faltaUsd === 0 && !a.enviado
  );
  if (aniosCompletos.length > 0) return "completó: hay que mandarlo";

  const esperandoPin = socio.envios.some((e) => !e.recibidoAt);
  if (esperandoPin) return "se espera el pin";
  const sinEntregar = socio.envios.some((e) => e.recibidoAt && !e.entregadoAt);
  if (sinEntregar) return "hay que entregarle el pin";
  return null;
}

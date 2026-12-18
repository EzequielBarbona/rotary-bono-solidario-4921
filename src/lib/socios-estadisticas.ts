import { prisma } from "@/lib/prisma";
import { DISTRICT_CLUBS } from "@/lib/clubs";
import { mismoClub } from "@/lib/pertenencia";
import { SOCIO_ACTUAL } from "@/lib/socios-actuales";

/**
 * Los numeros del padron, que es lo que el distrito mira una vez por mes
 * y no una vez por dia.
 *
 * Todo lo de aca se calcula al leer y no se guarda en ninguna parte,
 * igual que las cuentas del Informativo: un total guardado es un total
 * que queda viejo y nadie se entera. La unica excepcion son las altas y
 * las bajas, que no se pueden calcular hacia atras y por eso tienen tabla
 * propia (ver `PadronCarga` en el esquema).
 */

export type FilaDeClub = {
  club: string;
  socios: number;
  conContacto: number;
  conCuenta: number;
  verificados: number;
  autoridades: number;
};

export type MovimientoDeClub = {
  club: string;
  altas: number;
  bajas: number;
  socios: number;
  cargadoAt: string;
};

export type Cumple = { nombre: string; club: string | null; dia: number };

export type EstadisticasDeSocios = {
  clubes: FilaDeClub[];
  cuentas: {
    total: number;
    verificados: number;
    declarados: number;
    sinDeclarar: number;
    rechazados: number;
    /** Cuentas por rama declarada, con cuantas estan verificadas. */
    ramas: { rama: string; cuentas: number; verificadas: number }[];
    /** Las que no declararon ninguna rama: el que entro solo a comprar. */
    sinRama: number;
  };
  /** La ultima carga del padron de cada club, la mas nueva primero. */
  movimiento: MovimientoDeClub[];
  /** Si todavia no se importo ningun padron desde que se guarda la foto. */
  sinCargas: boolean;
  cumples: Cumple[];
};

export async function estadisticasDeSocios(
  clubesDelAlcance: string[] | null
): Promise<EstadisticasDeSocios> {
  const lista = clubesDelAlcance ?? DISTRICT_CLUBS;
  const soloEstos = clubesDelAlcance ? { club: { in: clubesDelAlcance } } : {};

  const [socios, conContacto, autoridades, cuentas, cargas] = await Promise.all([
    prisma.clubSocio.groupBy({
      by: ["club"],
      where: { ...SOCIO_ACTUAL, ...soloEstos },
      _count: { _all: true },
    }),
    prisma.clubSocio.groupBy({
      by: ["club"],
      where: {
        ...SOCIO_ACTUAL,
        ...soloEstos,
        OR: [{ email: { not: null } }, { telefono: { not: null } }],
      },
      _count: { _all: true },
    }),
    /*
     * Las autoridades con telefono util, que es lo que hace falta para
     * poder escribirle a un club: una fila con el nombre del presidente
     * y ningun contacto no sirve para mandarle nada.
     */
    prisma.clubContacto.groupBy({
      by: ["club"],
      where: { ...soloEstos, OR: [{ telefono: { not: null } }, { email: { not: null } }] },
      _count: { _all: true },
    }),
    /*
     * Las cuentas se leen enteras y se agrupan aca, no en la consulta:
     * el club que declara la persona se escribe distinto del padron y
     * hay que cruzarlo con mismoClub(). Son unas pocas miles de filas y
     * cuatro campos.
     */
    prisma.usuario.findMany({
      where: { activo: true },
      select: {
        nombre: true,
        club: true,
        rama: true,
        vinculoEstado: true,
        nacimientoAt: true,
      },
    }),
    prisma.padronCarga.findMany({
      where: soloEstos,
      orderBy: { cargadoAt: "desc" },
      take: 400,
    }),
  ]);

  const porClub = new Map(socios.map((s) => [s.club, s._count._all]));
  const contacto = new Map(conContacto.map((s) => [s.club, s._count._all]));
  const mandos = new Map(autoridades.map((s) => [s.club, s._count._all]));

  const mias = clubesDelAlcance
    ? cuentas.filter((u) => u.club && lista.some((c) => mismoClub(u.club, c)))
    : cuentas;

  const filas: FilaDeClub[] = lista.map((club) => {
    const suyas = mias.filter((u) => mismoClub(u.club, club));
    return {
      club,
      socios: porClub.get(club) ?? 0,
      conContacto: contacto.get(club) ?? 0,
      conCuenta: suyas.length,
      verificados: suyas.filter((u) => u.vinculoEstado === "VERIFICADO").length,
      autoridades: mandos.get(club) ?? 0,
    };
  });

  const cuenta = (estado: string) => mias.filter((u) => u.vinculoEstado === estado).length;

  const ramas = ["ROTARY", "ROTARACT", "INTERACT"].map((rama) => {
    const suyas = mias.filter((u) => u.rama === rama);
    return {
      rama,
      cuentas: suyas.length,
      verificadas: suyas.filter((u) => u.vinculoEstado === "VERIFICADO").length,
    };
  });

  /*
   * El cumpleaños se guarda a mediodia UTC justamente para que el dia no
   * se corra: por eso se lee el mes en UTC y no en local.
   */
  const mes = new Date().getUTCMonth();
  const cumples: Cumple[] = mias
    .filter((u) => u.nacimientoAt && new Date(u.nacimientoAt).getUTCMonth() === mes)
    .map((u) => ({
      nombre: u.nombre,
      club: u.club,
      dia: new Date(u.nacimientoAt as Date).getUTCDate(),
    }))
    .sort((a, b) => a.dia - b.dia);

  // Una sola fila por club: la carga mas nueva. Vienen ordenadas, asi que
  // la primera de cada club es la que vale.
  const vistos = new Set<string>();
  const movimiento: MovimientoDeClub[] = [];
  for (const c of cargas) {
    if (vistos.has(c.club)) continue;
    vistos.add(c.club);
    movimiento.push({
      club: c.club,
      altas: c.altas,
      bajas: c.bajas,
      socios: c.socios,
      cargadoAt: c.cargadoAt.toISOString(),
    });
  }

  return {
    clubes: filas,
    cuentas: {
      total: mias.length,
      verificados: cuenta("VERIFICADO"),
      declarados: cuenta("DECLARADO"),
      sinDeclarar: cuenta("SIN_DECLARAR"),
      rechazados: cuenta("RECHAZADO"),
      ramas,
      sinRama: mias.filter((u) => !u.rama).length,
    },
    movimiento,
    sinCargas: cargas.length === 0,
    cumples,
  };
}

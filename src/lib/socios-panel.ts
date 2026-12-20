import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DISTRICT_CLUBS } from "@/lib/clubs";
import { alcanzaElClub, mismoClub } from "@/lib/pertenencia";
import { SOCIO_ACTUAL } from "@/lib/socios-actuales";
import { anioRotarioDe } from "@/lib/distintivos-tipos";
import type { EstadoVinculo, Rama, Vinculo } from "@prisma/client";

/**
 * El padron del distrito visto de cerca: una ficha por socio.
 *
 * Hasta ahora del padron se sabia lo que trae My Rotary —nombre, club,
 * cargo, correo y telefono— y eso vivia escondido adentro de la pantalla
 * de difusion, que era una herramienta para mandar material. Lo que el
 * distrito necesita mirar es la persona: si entro al sitio, si le
 * confirmaron el club, que chapitas tiene, si aporta al PolioPlus y si
 * compro algo. Todo eso ya estaba en la base, en cinco tablas que nadie
 * cruzaba.
 *
 * **Se trabaja de a un club.** Son unos 1.800 socios: mandarlos todos en
 * cada carga es lo que la pantalla de difusion ya evitaba pidiendo la
 * lista de cada club recien al abrirla. Lo que cruza clubes es la
 * busqueda, que corta en 100 filas.
 */

export type ChapitaDeSocio = { nombre: string; color: string };

export type CuentaDeSocio = {
  id: number;
  nombre: string;
  email: string | null;
  foto: string | null;
  rama: Rama | null;
  vinculo: Vinculo | null;
  vinculoEstado: EstadoVinculo;
  /** El cargo que declaro en su club, que no es el que pone el padron. */
  cargo: string | null;
  /** ISO, o null. Se manda la fecha y el dia/mes lo arma la pantalla. */
  nacimientoAt: string | null;
  ultimoIngresoAt: string | null;
  entraConGoogle: boolean;
};

export type FichaDeSocio = {
  id: number;
  club: string;
  nombre: string;
  /** El cargo que le reconoce My Rotary, cuando tiene alguno. */
  rol: string | null;
  email: string | null;
  telefono: string | null;
  rotaryId: string | null;
  /**
   * Si sigue figurando en la ultima importacion del padron. El que se dio
   * de baja no se borra —si tenia telefono cargado, eso no se tira— pero
   * se muestra aparte y no cuenta.
   */
  enElPadron: boolean;
  cuenta: CuentaDeSocio | null;
  chapitas: ChapitaDeSocio[];
  polioplus: { estado: string; aportadoUsd: number; compromisoUsd: number } | null;
  /** Bonos comprados, pedidos del Rotashop e inscripciones a eventos. */
  bonos: number;
  pedidos: number;
  eventos: number;
};

/** Los clubes que esta persona puede mirar, o null si son todos. */
export function clubesDelAlcance(alcance: { todo: boolean; valores: string[] }) {
  if (alcance.todo) return null;
  /*
   * El alcance guarda el club como lo escribio quien dio el permiso, que
   * no es letra por letra como lo escribe el padron. Se resuelve contra
   * la lista oficial con mismoClub(), que es lo mismo que hace la cola de
   * pertenencias y por el mismo motivo.
   */
  return DISTRICT_CLUBS.filter((c) => alcance.valores.some((v) => mismoClub(v, c)));
}

export type ResumenDeClub = {
  club: string;
  socios: number;
  conCuenta: number;
  verificados: number;
  /** De los que figuran, cuantos tienen correo o telefono cargado. */
  conContacto: number;
};

/**
 * El tablero de entrada: una fila por club con sus numeros.
 *
 * Se arma con cuatro consultas agrupadas y no leyendo los socios, porque
 * lo unico que se dibuja son cuentas.
 */
export async function clubesConSusNumeros(
  clubes: string[] | null
): Promise<ResumenDeClub[]> {
  const soloEstos = clubes ? { club: { in: clubes } } : {};

  const [socios, conContacto, cuentas] = await Promise.all([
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
     * Las cuentas se cuentan por el club que declaro la persona y no por
     * el socio del padron: el rotaractiano no esta en el padron y es
     * justo el que importa saber si entro. Por eso tampoco se puede
     * filtrar por club en la consulta (ver mismoClub) y se agrupa aca.
     */
    prisma.usuario.findMany({
      where: { activo: true, club: { not: null } },
      select: { club: true, vinculoEstado: true },
    }),
  ]);

  const porClub = new Map(socios.map((s) => [s.club, s._count._all]));
  const contacto = new Map(conContacto.map((s) => [s.club, s._count._all]));

  const lista = clubes ?? DISTRICT_CLUBS;
  return lista.map((club) => {
    const suyas = cuentas.filter((u) => mismoClub(u.club, club));
    return {
      club,
      socios: porClub.get(club) ?? 0,
      conCuenta: suyas.length,
      verificados: suyas.filter((u) => u.vinculoEstado === "VERIFICADO").length,
      conContacto: contacto.get(club) ?? 0,
    };
  });
}

const CAMPOS_CUENTA = {
  id: true,
  nombre: true,
  email: true,
  foto: true,
  rama: true,
  vinculo: true,
  vinculoEstado: true,
  cargo: true,
  club: true,
  socioId: true,
  rotaryId: true,
  nacimientoAt: true,
  ultimoIngresoAt: true,
  externas: { select: { id: true } },
  distintivos: {
    where: { OR: [{ hastaAt: null }, { hastaAt: { gt: new Date() } }] },
    select: { distintivo: { select: { nombre: true, color: true } } },
  },
} satisfies Prisma.UsuarioSelect;

/**
 * Las fichas de un club, o las que coinciden con una busqueda.
 *
 * El limite de la busqueda es a proposito: se escribe "maria" y hay
 * ochenta, y una pantalla con ochenta fichas abiertas no se lee. Dice
 * cuantas quedaron afuera en vez de mostrarlas todas.
 */
export async function fichasDeSocios(opciones: {
  clubes: string[] | null;
  club?: string;
  buscar?: string;
  limite?: number;
}): Promise<{ fichas: FichaDeSocio[]; hayMas: boolean }> {
  const limite = opciones.limite ?? 100;
  const buscado = opciones.buscar?.trim();

  const donde: Record<string, unknown> = {};
  if (opciones.club) donde.club = opciones.club;
  else if (opciones.clubes) donde.club = { in: opciones.clubes };
  if (buscado) {
    donde.OR = [
      { nombre: { contains: buscado, mode: "insensitive" } },
      { email: { contains: buscado, mode: "insensitive" } },
      { telefono: { contains: buscado } },
      { rotaryId: { contains: buscado } },
    ];
  }

  const socios = await prisma.clubSocio.findMany({
    where: donde,
    orderBy: [{ club: "asc" }, { nombre: "asc" }],
    take: limite + 1,
  });
  const hayMas = socios.length > limite;
  const enPantalla = socios.slice(0, limite);

  const ids = enPantalla.map((s) => s.id);
  const correos = enPantalla.map((s) => s.email).filter((e): e is string => Boolean(e));
  const rotaryIds = enPantalla
    .map((s) => s.rotaryId)
    .filter((r): r is string => Boolean(r));

  /*
   * La cuenta se busca por tres caminos y en ese orden: la fila del
   * padron con la que ya se la reconocio, el numero de My Rotary y el
   * correo. El socioId es el unico seguro —lo escribio el cruce— pero no
   * todas las cuentas pasaron por ahi; el correo es el mas flojo, porque
   * un matrimonio comparte el del club, y por eso va ultimo.
   */
  const cuentas =
    ids.length === 0
      ? []
      : await prisma.usuario.findMany({
          where: {
            activo: true,
            OR: [
              { socioId: { in: ids } },
              ...(rotaryIds.length ? [{ rotaryId: { in: rotaryIds } }] : []),
              ...(correos.length ? [{ email: { in: correos } }] : []),
            ],
          },
          select: CAMPOS_CUENTA,
        });

  const porSocioId = new Map(cuentas.filter((c) => c.socioId).map((c) => [c.socioId, c]));
  const porRotaryId = new Map(cuentas.filter((c) => c.rotaryId).map((c) => [c.rotaryId, c]));
  const porEmail = new Map(
    cuentas.filter((c) => c.email).map((c) => [c.email!.toLowerCase(), c])
  );

  const anio = anioRotarioDe(new Date());
  const [socios4921, bonos, pedidos, eventos] = await Promise.all([
    correos.length
      ? prisma.socioPolioPlus.findMany({
          where: { email: { in: correos } },
          select: {
            email: true,
            estado: true,
            compromisoUsd: true,
            aportes: {
              where: { aceptado: true },
              select: { montoUsd: true, fecha: true },
            },
          },
        })
      : [],
    correos.length
      ? prisma.order.groupBy({
          by: ["buyerEmail"],
          where: { buyerEmail: { in: correos }, status: "PAGADO" },
          _sum: { ticketCount: true },
        })
      : [],
    correos.length
      ? prisma.pedidoTienda.groupBy({
          by: ["compradorEmail"],
          where: {
            compradorEmail: { in: correos },
            estado: { notIn: ["CANCELADO", "EXPIRADO"] },
          },
          _count: { _all: true },
        })
      : [],
    correos.length
      ? prisma.inscripcionEvento.groupBy({
          by: ["email"],
          where: { email: { in: correos }, estado: "CONFIRMADA" },
          _count: { _all: true },
        })
      : [],
  ]);

  const polio = new Map(
    socios4921
      .filter((s) => s.email)
      .map((s) => [
        s.email!.toLowerCase(),
        {
          estado: s.estado as string,
          compromisoUsd: s.compromisoUsd,
          aportadoUsd: s.aportes
            .filter((a) => anioRotarioDe(a.fecha) === anio)
            .reduce((suma, a) => suma + (a.montoUsd ?? 0), 0),
        },
      ])
  );
  const porBonos = new Map(
    bonos.map((b) => [b.buyerEmail.toLowerCase(), b._sum?.ticketCount ?? 0])
  );
  const porPedidos = new Map(
    pedidos.map((p) => [p.compradorEmail.toLowerCase(), p._count?._all ?? 0])
  );
  const porEventos = new Map(
    eventos.map((e) => [e.email.toLowerCase(), e._count?._all ?? 0])
  );

  const fichas = enPantalla.map((s): FichaDeSocio => {
    const correo = s.email?.toLowerCase() ?? null;
    const cuenta =
      porSocioId.get(s.id) ??
      (s.rotaryId ? porRotaryId.get(s.rotaryId) : undefined) ??
      (correo ? porEmail.get(correo) : undefined) ??
      null;

    return {
      id: s.id,
      club: s.club,
      nombre: s.nombre,
      rol: s.rol,
      email: s.email,
      telefono: s.telefono,
      rotaryId: s.rotaryId,
      enElPadron: s.vistoAt !== null,
      cuenta: cuenta
        ? {
            id: cuenta.id,
            nombre: cuenta.nombre,
            email: cuenta.email,
            foto: cuenta.foto,
            rama: cuenta.rama,
            vinculo: cuenta.vinculo,
            vinculoEstado: cuenta.vinculoEstado,
            cargo: cuenta.cargo,
            nacimientoAt: cuenta.nacimientoAt?.toISOString() ?? null,
            ultimoIngresoAt: cuenta.ultimoIngresoAt?.toISOString() ?? null,
            entraConGoogle: cuenta.externas.length > 0,
          }
        : null,
      chapitas: (cuenta?.distintivos ?? []).map((d) => ({
        nombre: d.distintivo.nombre,
        color: d.distintivo.color,
      })),
      polioplus: correo ? (polio.get(correo) ?? null) : null,
      bonos: correo ? (porBonos.get(correo) ?? 0) : 0,
      pedidos: correo ? (porPedidos.get(correo) ?? 0) : 0,
      eventos: correo ? (porEventos.get(correo) ?? 0) : 0,
    };
  });

  return { fichas, hayMas };
}

/** Si ese club entra en lo que la persona puede mirar. */
export const puedoMirarElClub = (clubes: string[] | null, club: string) =>
  alcanzaElClub(clubes, club);

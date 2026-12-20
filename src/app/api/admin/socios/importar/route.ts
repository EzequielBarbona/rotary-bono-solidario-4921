import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { DISTRICT_CLUBS } from "@/lib/clubs";
import { igualesEnTiempoConstante } from "@/lib/sesion-usuario";
import { actorDelToken } from "@/lib/padron-token";
import { ACCION, ipDePedido, registrar, type Actor } from "@/lib/auditoria";

/**
 * Recibe el padrón de socios de un club tal como lo devuelve My Rotary.
 *
 * Lo llama la pestaña de My Rotary abierta con la sesión del admin, club
 * por club, apenas trae cada padrón: así los datos van directo a la base
 * sin pasar a mano por ningún archivo intermedio.
 *
 * El pedido llega como texto plano y con la credencial adentro del
 * cuerpo, y no como JSON con encabezado de admin, porque viene desde otro
 * dominio: un encabezado propio haría que el navegador pida permiso antes
 * y lo corte.
 *
 * Esa credencial es **el token que se emite en `/admin/socios/importar`**,
 * no la clave del panel. Ver `lib/padron-token.ts`: lo pide una persona,
 * vence solo y deja la carga firmada con su nombre. `ADMIN_SECRET` sigue
 * aceptándose mientras dure la transición, y es lo único que todavía la
 * ata a esta ruta: el día que nadie la use, se borra de Vercel y esta
 * ruta no se toca.
 */

type SocioEntrante = {
  rotaryId?: string;
  nombre?: string;
  onlineId?: string | null;
  email?: string | null;
  telefono?: string | null;
  rol?: string | null;
};

const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const CLUB_POR_NORMA = new Map(DISTRICT_CLUBS.map((c) => [normalizar(c), c]));

/**
 * My Rotary no escribe el sufijo "(Rotaract)": lo distingue por el tipo.
 * Hay que volver a pegarlo, porque 14 localidades tienen club rotario y
 * Rotaract con el mismo nombre.
 */
function clubDelSitio(nombre: string, tipo: string) {
  if (tipo === "Rotaract Club") {
    return CLUB_POR_NORMA.get(normalizar(`${nombre} (Rotaract)`)) ?? null;
  }
  return CLUB_POR_NORMA.get(normalizar(nombre)) ?? null;
}

const limpio = (v: unknown) => {
  const t = typeof v === "string" ? v.trim() : "";
  return t ? t : null;
};

export async function POST(request: Request) {
  let cuerpo: {
    secreto?: string;
    clubMyRotary?: string;
    tipo?: string;
    socios?: SocioEntrante[];
  };
  try {
    cuerpo = JSON.parse(await request.text());
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido." }, { status: 400 });
  }

  /*
   * Dos credenciales se aceptan, y el orden importa: primero el token,
   * porque es el camino que queda, y recien despues la llave vieja.
   *
   * La comparacion de la llave es de tiempo constante. Con !== se puede ir
   * sacandola de a un caracter midiendo cuanto tarda en contestar, y esta
   * es justo la ruta que la acepta sin cookie de por medio.
   */
  const credencial = typeof cuerpo.secreto === "string" ? cuerpo.secreto : "";
  const porToken = await actorDelToken(credencial);
  const porLlave =
    !porToken &&
    !!process.env.ADMIN_SECRET &&
    !!credencial &&
    igualesEnTiempoConstante(credencial, process.env.ADMIN_SECRET);

  if (!porToken && !porLlave) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  /*
   * Quien carga el padron. Con token es una persona; con la llave vieja no
   * hay a quien atribuirselo, y se anota como lo que es.
   */
  const actor: Actor = porToken ?? { usuarioId: null, nombre: "llave de emergencia" };

  const club = clubDelSitio(cuerpo.clubMyRotary ?? "", cuerpo.tipo ?? "");
  if (!club) {
    // La respuesta no la puede leer quien llama (viene de otro dominio):
    // el aviso queda en el log del servidor para revisarlo después.
    console.log(`[socios] club sin pareja: "${cuerpo.clubMyRotary}" (${cuerpo.tipo})`);
    return NextResponse.json({ error: "Club desconocido." }, { status: 400 });
  }

  await prisma.clubDatos.upsert({ where: { club }, update: {}, create: { club } });

  // Un mismo instante para todo el club: asi la marca de "visto" se puede
  // comparar de una contra el momento en que arranco la carga.
  const visto = new Date();

  let cargados = 0;
  let altas = 0;
  for (const s of cuerpo.socios ?? []) {
    const nombre = limpio(s.nombre);
    const rotaryId = limpio(s.rotaryId);
    if (!nombre || !rotaryId) continue;

    const email = limpio(s.email);
    const telefono = limpio(s.telefono);

    // Si no estaba, esta carga lo da de alta. Se mira antes del upsert
    // porque despues ya no hay forma de saber cual de los dos caminos
    // tomo, y es el unico momento en que se puede contar.
    const yaEstaba = await prisma.clubSocio.findUnique({
      where: { rotaryId },
      select: { id: true },
    });
    if (!yaEstaba) altas++;

    await prisma.clubSocio.upsert({
      where: { rotaryId },
      create: {
        club,
        nombre,
        rotaryId,
        onlineId: limpio(s.onlineId),
        rol: limpio(s.rol),
        email,
        telefono,
        vistoAt: visto,
      },
      // Una recarga del padrón no pisa lo que ya se completó cruzando con
      // las órdenes: correo y teléfono solo se actualizan si My Rotary
      // trae un valor.
      update: {
        club,
        nombre,
        onlineId: limpio(s.onlineId),
        rol: limpio(s.rol),
        ...(email ? { email } : {}),
        ...(telefono ? { telefono } : {}),
        vistoAt: visto,
      },
    });
    cargados++;
  }

  /*
   * La foto de esta carga, que es lo unico que despues permite decir
   * cuantos entraron y cuantos se fueron: ClubSocio guarda una sola
   * fecha por persona, asi que la carga anterior no deja rastro.
   *
   * Las bajas son las filas del club que quedaron con la marca vieja:
   * la importacion agrega y actualiza, nunca borra, asi que el que ya
   * no figura es exactamente el que no se volvio a ver.
   *
   * Un club que se carga dos veces el mismo dia deja dos filas, y esta
   * bien: la segunda va a decir 0 altas y 0 bajas, que es la verdad.
   */
  const anterior = await prisma.padronCarga.findFirst({
    where: { club },
    orderBy: { cargadoAt: "desc" },
    select: { cargadoAt: true },
  });
  /*
   * Las bajas son los que estaban en la carga anterior y ahora no: las
   * filas que quedaron con la marca de esa carga. Se compara contra esa
   * fecha y no contra "cualquiera anterior a hoy", porque el que se fue
   * en marzo seguiria contandose como baja en abril, en mayo y en todas
   * las cargas siguientes.
   *
   * Sin carga anterior no hay con que comparar y son 0, aunque alguien
   * se haya ido: la pantalla lo dice en vez de inventar un numero.
   */
  const bajas = anterior
    ? await prisma.clubSocio.count({ where: { club, vistoAt: anterior.cargadoAt } })
    : 0;
  await prisma.padronCarga.create({
    data: { club, socios: cargados, altas, bajas, cargadoAt: visto },
  });

  /*
   * Queda anotado quien lo cargo, que es la otra mitad de para que existe
   * el token: hasta ahora una importacion no dejaba rastro de nadie, solo
   * una linea en el log del servidor. Una fila por club, que es como se
   * carga.
   */
  await registrar({
    actor,
    accion: ACCION.padronImportado,
    objeto: "club",
    objetoId: club,
    detalle: { socios: cargados, altas, bajas, con: porToken ? "token" : "llave" },
    ip: ipDePedido(request),
  });

  console.log(`[socios] ${club}: ${cargados} socios (${altas} altas, ${bajas} bajas)`);
  return NextResponse.json({ ok: true, club, cargados, altas, bajas });
}

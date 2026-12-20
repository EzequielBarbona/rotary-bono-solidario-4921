import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { DISTRICT_CLUBS } from "@/lib/clubs";
import { igualesEnTiempoConstante } from "@/lib/sesion-usuario";

/**
 * Recibe el padrón de socios de un club tal como lo devuelve My Rotary.
 *
 * Lo llama la pestaña de My Rotary abierta con la sesión del admin, club
 * por club, apenas trae cada padrón: así los datos van directo a la base
 * sin pasar a mano por ningún archivo intermedio.
 *
 * El pedido llega como texto plano y con la clave adentro del cuerpo, y
 * no como JSON con encabezado de admin, porque viene desde otro dominio:
 * un encabezado propio haría que el navegador pida permiso antes y lo
 * corte. La clave es la misma del panel.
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
   * Esta ruta es la unica que sigue autenticando con la clave maestra en
   * el cuerpo del pedido, y no con una cuenta: la llama una pestaña de My
   * Rotary, o sea otro dominio, y una cabecera propia dispararia un
   * preflight de CORS que el navegador corta. Es la razon principal por la
   * que ADMIN_SECRET no se puede borrar todavia.
   *
   * La comparacion es de tiempo constante. Con !== se puede ir sacando la
   * clave de a un caracter midiendo cuanto tarda en contestar, y esta es
   * justo la ruta que acepta la clave de cualquiera sin cookie de por
   * medio.
   */
  if (
    !process.env.ADMIN_SECRET ||
    typeof cuerpo.secreto !== "string" ||
    !igualesEnTiempoConstante(cuerpo.secreto, process.env.ADMIN_SECRET)
  ) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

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

  console.log(`[socios] ${club}: ${cargados} socios (${altas} altas, ${bajas} bajas)`);
  return NextResponse.json({ ok: true, club, cargados, altas, bajas });
}

import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { sesionConPermiso } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { guardarEdicion, type EdicionDelFormulario } from "@/lib/informativo-guardar";

/**
 * Lo que hace el panel del Informativo.
 *
 * Los permisos estan repartidos a proposito: escribir una edicion
 * (`informativo.editar`) y dejarla a la vista de todo el distrito
 * (`informativo.publicar`) son dos cosas distintas, y hay gente que tiene
 * que poder hacer la primera sin la segunda.
 *
 * Los numeros no se tocan desde aca: la planilla entra por
 * /api/admin/informativo/planilla, que pide `informativo.importar`. Asi
 * guardar un texto no puede borrar el informe por un error de tipeo.
 */

const malo = (motivo: string, estado = 400) =>
  NextResponse.json({ error: motivo }, { status: estado });

/**
 * Le avisa a Next que estas paginas cambiaron.
 *
 * Sin esto, una edicion recien publicada no aparece hasta que vence la
 * revalidacion de diez minutos. Diez minutos mirando una pagina que no
 * cambia es lo que hace que alguien publique dos veces.
 */
function refrescar(slug: string) {
  revalidatePath("/informativo");
  revalidatePath(`/informativo/${slug}`);
  // La portada no se revalida porque es dinamica: el link a la ultima
  // edicion lo cuida la memoria corta de `ultimaEdicion`, y se acomoda
  // solo en menos de un minuto.
}

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const op = cuerpo?.op;
  const ip = ipDePedido(request);

  // ------------------------------------------------------------- crear
  if (op === "crear") {
    const sesion = await sesionConPermiso(request, "informativo.editar");
    if (!sesion) return malo("No autorizado.", 401);

    const slug = String(cuerpo?.slug ?? "").trim();
    if (!/^\d{4}-\d{2}$/.test(slug)) {
      return malo("El corte se escribe como «2027-01»: el año y el mes del que habla la edición.");
    }
    const periodo = String(cuerpo?.periodo ?? "").trim();
    if (!periodo) return malo("Falta el período, como «Enero de 2027».");

    const tomado = await prisma.informativoEdicion.findUnique({
      where: { slug },
      select: { slug: true },
    });
    if (tomado) return malo(`Ya hay una edición para ${slug}.`);

    // El numero sigue al de la ultima: es lo que la persona iba a escribir.
    const ultima = await prisma.informativoEdicion.findFirst({
      orderBy: { numero: "desc" },
      select: { numero: true },
    });

    const [anio, mes] = slug.split("-").map(Number);
    // El año rotario arranca en julio: enero de 2027 es del año 2026-27,
    // que nombramos 2027.
    const anioRotario = mes >= 7 ? anio + 1 : anio;
    // Ultimo dia del mes: el corte del informe es el cierre del mes.
    const corte = new Date(Date.UTC(anio, mes, 0));

    const creada = await prisma.informativoEdicion.create({
      data: {
        slug,
        numero: (ultima?.numero ?? 0) + 1,
        periodo,
        lapso: String(cuerpo?.lapso ?? "mes").trim() || "mes",
        titulo: periodo,
        bajada: "",
        anioRotario,
        corte,
        estado: "borrador",
        creadoPor: sesion.actor.nombre,
        editadoPor: sesion.actor.nombre,
      },
    });

    await registrar({
      actor: sesion.actor,
      accion: ACCION.edicionCreada,
      objeto: "edicion",
      objetoId: creada.id,
      detalle: { slug, periodo },
      ip,
    });
    return NextResponse.json({ ok: true, slug });
  }

  // ----------------------------------------------------------- guardar
  if (op === "guardar") {
    const sesion = await sesionConPermiso(request, "informativo.editar");
    if (!sesion) return malo("No autorizado.", 401);

    const slug = String(cuerpo?.slug ?? "").trim();
    const datos = cuerpo?.edicion as EdicionDelFormulario | undefined;
    if (!slug || !datos) return malo("Faltan datos.");

    const r = await guardarEdicion(slug, datos, sesion.actor.nombre);
    if (!r.ok) return malo(r.motivo);

    await registrar({
      actor: sesion.actor,
      accion: ACCION.edicionEditada,
      objeto: "edicion",
      objetoId: r.id,
      detalle: {
        slug,
        notas: datos.notas.length,
        proyectos: datos.proyectos.length,
        fotos: datos.proyectos.reduce((a, p) => a + p.fotos.length, 0),
      },
      ip,
    });
    refrescar(slug);
    return NextResponse.json({ ok: true });
  }

  // ---------------------------------------------------------- publicar
  if (op === "publicar" || op === "despublicar") {
    const sesion = await sesionConPermiso(request, "informativo.publicar");
    if (!sesion) return malo("No autorizado.", 401);

    const slug = String(cuerpo?.slug ?? "").trim();
    const edicion = await prisma.informativoEdicion.findUnique({
      where: { slug },
      select: { id: true, estado: true, bajada: true, _count: { select: { filas: true } } },
    });
    if (!edicion) return malo("Esa edición no existe.", 404);

    if (op === "publicar") {
      // Una edicion sin numeros es media revista: las tablas, los podios
      // y los clubes en cero salen todos del informe. Es un error de
      // olvido, no de permiso, asi que se dice que falta.
      if (edicion._count.filas === 0) {
        return malo(
          "Todavía no subiste la planilla de contribuciones. Sin los números, la edición sale sin tablas ni podios."
        );
      }
      if (!edicion.bajada.trim()) {
        return malo("Falta la bajada de la edición: es lo que se lee abajo del título.");
      }
    }

    await prisma.informativoEdicion.update({
      where: { id: edicion.id },
      data:
        op === "publicar"
          ? {
              estado: "publicada",
              publicadaAt: new Date(),
              publicadaPor: sesion.actor.nombre,
            }
          : { estado: "borrador", publicadaAt: null, publicadaPor: null },
    });

    await registrar({
      actor: sesion.actor,
      accion: op === "publicar" ? ACCION.edicionPublicada : ACCION.edicionDespublicada,
      objeto: "edicion",
      objetoId: edicion.id,
      detalle: { slug },
      ip,
    });
    refrescar(slug);
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------------ borrar
  if (op === "borrar") {
    const sesion = await sesionConPermiso(request, "informativo.publicar");
    if (!sesion) return malo("No autorizado.", 401);

    const slug = String(cuerpo?.slug ?? "").trim();
    const edicion = await prisma.informativoEdicion.findUnique({
      where: { slug },
      select: { id: true, estado: true },
    });
    if (!edicion) return malo("Esa edición no existe.", 404);
    // Una edicion publicada ya se repartio por WhatsApp: el link tiene
    // que seguir abriendo algo. Primero se despublica, a conciencia.
    if (edicion.estado === "publicada") {
      return malo("Esa edición está publicada. Despublicala primero.");
    }

    await prisma.informativoEdicion.delete({ where: { id: edicion.id } });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.edicionBorrada,
      objeto: "edicion",
      objetoId: edicion.id,
      detalle: { slug },
      ip,
    });
    refrescar(slug);
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------------ comite
  if (op === "comite") {
    const sesion = await sesionConPermiso(request, "informativo.editar");
    if (!sesion) return malo("No autorizado.", 401);

    const anioRotario = Number(cuerpo?.anioRotario);
    if (!Number.isInteger(anioRotario)) return malo("Falta el año rotario.");

    const gente = Array.isArray(cuerpo?.integrantes) ? cuerpo.integrantes : [];
    for (const i of gente) {
      if (!String(i?.nombre ?? "").trim()) return malo("Hay alguien sin nombre.");
      // El cargo no es obligatorio si esta el subcomite: en la mayoria de
      // los subcomites todos son integrantes, y repetir "Integrante"
      // catorce veces abajo de cada nombre es ruido.
      if (!String(i?.cargo ?? "").trim() && !String(i?.subcomite ?? "").trim()) {
        return malo("Hay alguien sin cargo ni subcomité.");
      }
    }

    await prisma.$transaction([
      prisma.comiteIntegrante.deleteMany({ where: { anioRotario } }),
      prisma.comiteIntegrante.createMany({
        data: gente.map(
          (
            i: {
              nombre: string;
              cargo: string;
              subcomite?: string;
              club?: string;
              foto?: string;
              detalle?: string;
            },
            orden: number
          ) => ({
            anioRotario,
            orden,
            nombre: String(i.nombre).trim(),
            cargo: String(i.cargo).trim(),
            subcomite: String(i.subcomite ?? "").trim() || null,
            club: String(i.club ?? "").trim() || null,
            foto: String(i.foto ?? "").trim() || null,
            detalle: String(i.detalle ?? "").trim() || null,
          })
        ),
      }),
    ]);

    await registrar({
      actor: sesion.actor,
      accion: ACCION.comiteEditado,
      objeto: "comite",
      objetoId: anioRotario,
      detalle: { integrantes: gente.length },
      ip,
    });
    revalidatePath("/informativo");
    return NextResponse.json({ ok: true });
  }

  return malo("Operación desconocida.");
}

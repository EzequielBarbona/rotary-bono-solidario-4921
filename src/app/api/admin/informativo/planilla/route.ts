import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { sesionConPermiso } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import {
  leerPlanilla,
  resumenDeLectura,
  type ColumnaConocida,
} from "@/lib/informativo-importar";

/**
 * Recibe la planilla mensual de contribuciones y carga los numeros de una
 * edicion.
 *
 * Son dos pasos y no uno: primero `revisar`, que lee el archivo y
 * devuelve lo que entendio sin tocar la base, y despues `confirmar`, que
 * graba. Es plata que declara un informe de La Fundacion Rotaria sobre
 * clubes de otros: publicar un numero mal leido es peor que demorar un
 * dia, y quien carga tiene que poder ver cuantos clubes reconocio y que
 * columnas no supo interpretar antes de decir que si.
 *
 * El archivo nunca se guarda. Queda el nombre, para poder rastrear de
 * donde salio un numero, y nada mas.
 */

const MAXIMO = 8 * 1024 * 1024;

const malo = (motivo: string, estado = 400) =>
  NextResponse.json({ error: motivo }, { status: estado });

/**
 * Pasa el archivo a una matriz de celdas, que es lo unico que el lector
 * de planillas sabe recibir.
 *
 * Mantener la conversion afuera del lector es lo que lo deja sin
 * dependencias y probable a mano, y es tambien lo que permite aceptar
 * xlsx y csv con el mismo codigo de interpretacion.
 */
async function aCeldas(archivo: File): Promise<unknown[][]> {
  const nombre = archivo.name.toLowerCase();

  if (nombre.endsWith(".csv")) {
    const texto = await archivo.text();
    // Separador: la planilla puede venir con coma o con punto y coma
    // segun el Excel que la exporto. Gana el que aparece mas en la
    // primera linea con contenido.
    const primera = texto.split(/\r?\n/).find((l) => l.trim()) ?? "";
    const sep = (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ";" : ",";
    return texto
      .split(/\r?\n/)
      .map((linea) => linea.split(sep).map((c) => c.trim().replace(/^"|"$/g, "")));
  }

  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await archivo.arrayBuffer());
  const hoja = libro.worksheets[0];
  if (!hoja) return [];

  const celdas: unknown[][] = [];
  hoja.eachRow({ includeEmpty: true }, (fila) => {
    const valores: unknown[] = [];
    fila.eachCell({ includeEmpty: true }, (celda) => {
      const v = celda.value;
      // Una celda con formula trae { formula, result }: lo que importa
      // es el resultado, que es el numero que la planilla muestra.
      if (v && typeof v === "object" && "result" in v) valores.push(v.result);
      else if (v && typeof v === "object" && "richText" in v) {
        valores.push((v.richText as { text: string }[]).map((t) => t.text).join(""));
      } else valores.push(v);
    });
    celdas.push(valores);
  });
  return celdas;
}

export async function POST(request: Request) {
  const sesion = await sesionConPermiso(request, "informativo.importar");
  if (!sesion) return malo("No autorizado.", 401);

  const formulario = await request.formData().catch(() => null);
  if (!formulario) return malo("No llegó el formulario.");

  const slug = String(formulario.get("slug") ?? "").trim();
  const confirmar = formulario.get("confirmar") === "si";
  const archivo = formulario.get("archivo");

  if (!(archivo instanceof File)) return malo("No llegó ninguna planilla.");
  if (archivo.size > MAXIMO) return malo("La planilla pasa los 8 MB.");

  const edicion = await prisma.informativoEdicion.findUnique({
    where: { slug },
    select: { id: true, estado: true, anioRotario: true },
  });
  if (!edicion) return malo("Esa edición no existe.", 404);

  // Decisiones que alguien ya tomo en el panel para encabezados que el
  // lector no reconoce: con eso, el segundo mes no vuelve a preguntar.
  let mapeo: Record<string, ColumnaConocida> = {};
  const crudo = formulario.get("mapeo");
  if (typeof crudo === "string" && crudo) {
    try {
      mapeo = JSON.parse(crudo);
    } catch {
      return malo("El mapeo de columnas llegó mal.");
    }
  }

  let lectura;
  try {
    lectura = leerPlanilla(await aCeldas(archivo), mapeo);
  } catch (err) {
    console.error("[informativo/planilla] no se pudo leer", err);
    return malo("No se pudo leer esa planilla. ¿Es un .xlsx o un .csv?");
  }

  // Con que comparar, para avisar si el acumulado bajo.
  const anterior = await prisma.informativoEdicion.findFirst({
    where: { anioRotario: edicion.anioRotario, slug: { lt: slug } },
    orderBy: { slug: "desc" },
    select: { filas: { select: { anual: true, polioPlus: true, dotacion: true, otros: true } } },
  });
  const totalAnterior = anterior
    ? anterior.filas.reduce(
        (a, f) =>
          a +
          f.anual.toNumber() +
          f.polioPlus.toNumber() +
          f.dotacion.toNumber() +
          f.otros.toNumber(),
        0
      )
    : undefined;

  const resumen = resumenDeLectura(lectura, totalAnterior);

  if (!confirmar) {
    // Paso uno: se cuenta lo que se entendio y no se graba nada.
    return NextResponse.json({
      ok: true,
      guardado: false,
      resumen,
      sinMapear: lectura.sinMapear,
      filaEncabezados: lectura.filaEncabezados,
      muestra: lectura.filas.slice(0, 8),
    });
  }

  if (lectura.filas.length === 0) {
    return malo("No se reconoció ningún club en esa planilla. Revisá que sea el archivo correcto.");
  }

  /*
   * Reemplazo completo adentro de una transaccion: la planilla del mes es
   * el estado entero del informe, no un agregado. Si se grabara fila por
   * fila, una carga interrumpida dejaria la mitad de los clubes con los
   * numeros de este mes y la otra mitad con los del mes pasado, y nadie
   * se daria cuenta mirando la pagina.
   */
  await prisma.$transaction(async (tx) => {
    await tx.informativoFila.deleteMany({ where: { edicionId: edicion.id } });
    await tx.informativoFila.createMany({
      data: lectura.filas.map((f) => ({
        edicionId: edicion.id,
        club: f.club,
        numeroRotary: f.numeroRotary ?? null,
        socios: f.socios ?? null,
        anual: f.anual,
        polioPlus: f.polioPlus,
        dotacion: f.dotacion,
        otros: f.otros,
      })),
    });
    await tx.informativoEdicion.update({
      where: { id: edicion.id },
      data: { archivo: archivo.name, editadoPor: sesion.actor.nombre },
    });
  });

  await registrar({
    actor: sesion.actor,
    accion: ACCION.informeImportado,
    objeto: "edicion",
    objetoId: edicion.id,
    detalle: {
      slug,
      archivo: archivo.name,
      clubes: resumen.clubes,
      conAporte: resumen.conAporte,
      total: resumen.total,
      avisos: resumen.avisos.length,
    },
    ip: ipDePedido(request),
  });

  return NextResponse.json({ ok: true, guardado: true, resumen });
}

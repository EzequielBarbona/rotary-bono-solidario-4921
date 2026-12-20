import { NextResponse } from "next/server";
import { z } from "zod";
import {
  puedeSinAcotar,
  puedeSobreTitular,
  sesionUsableDePedido,
} from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { desdeArt } from "@/lib/dates";
import { esTipoDocumento } from "@/lib/campanias";
import {
  campaniaDelPanelPorId,
  crearCampania,
  faltaParaPublicar,
  guardarCampania,
  publicarCampania,
  slugDeCampania,
  slugLibreDeCampania,
  type DatosCampania,
} from "@/lib/campanias-base";
import { agregarPermisos } from "@/lib/usuarios";
import { comoTitular, TITULAR_DISTRITO, titularDeClub } from "@/lib/titular";
import { PLANTILLAS } from "@/lib/permisos";

const malo = (error: string, estado = 400) => NextResponse.json({ error }, { status: estado });

/*
 * El alta de una campaña de bonos.
 *
 * Lo que decide quien puede es el **titular**: "club:<nombre>" o
 * "distrito", el mismo vocabulario de la cuenta de Mercado Pago y de la
 * tienda. Un club con el permiso acotado a su club crea y edita las
 * suyas; sin acotar, es el distrito y puede con todas. Ver
 * `puedeSobreTitular()` en lib/admin-auth.ts, que ya resuelve el caso del
 * distrito, que no es un club y no tiene valor de alcance.
 */

const Contacto = z.object({
  quien: z.string().trim().max(120),
  wa: z
    .string()
    .trim()
    .regex(/^\d{8,15}$/, "El WhatsApp va solo con números, con el 54 y el 9 adelante."),
  texto: z.string().trim().max(40),
});

const Foto = z.object({
  src: z.string().trim().min(1).max(500),
  alt: z.string().trim().max(300),
  ancho: z.number().int().positive().max(20000),
  alto: z.number().int().positive().max(20000),
});

const Logo = z.object({
  nombre: z.string().trim().max(120),
  logo: z.string().trim().min(1).max(500),
  ancho: z.number().int().positive().max(20000),
  alto: z.number().int().positive().max(20000),
  escala: z.number().positive().max(3).optional(),
});

/*
 * Un color de la paleta. Se acepta un color CSS o un degradado, que es lo
 * que usa la camiseta ("linear-gradient(...)"), pero no cualquier cosa:
 * esto se escribe tal cual adentro de un atributo `style`, asi que se
 * cortan el punto y coma y las llaves. Sin eso, un club con el permiso
 * podria meter CSS en la pagina de su rifa.
 */
const Color = z
  .string()
  .trim()
  .min(3)
  .max(200)
  .regex(/^[^;{}<>()]*(\([^;{}<>]*\))?[^;{}<>()]*$/, "Ese color no se entiende.");

const Formulario = z.object({
  // Sin id: campaña nueva. Con id: se edita esa.
  id: z.number().int().positive().optional(),
  /** Solo al dar de alta: a quien se le acredita la rifa. */
  club: z.string().trim().max(160).optional(),
  titulo: z.string().trim().min(5, "El título es muy corto.").max(200),
  nombreCorto: z.string().trim().min(2, "Falta el nombre corto.").max(40),
  bajada: z.string().trim().min(5, "Falta la línea que se lee abajo del título.").max(200),
  premio: z.string().trim().min(3, "Falta qué se sortea.").max(200),
  premioDetalle: z.string().trim().max(200).optional(),
  precioArs: z.number().int().min(1, "El precio tiene que ser mayor que cero.").max(100_000_000),
  documento: z.string().trim().refine(esTipoDocumento, "Ese documento no existe."),
  pideClub: z.boolean().optional(),
  totalNumeros: z
    .number()
    .int()
    .min(1, "Una rifa de cero números no se puede vender.")
    .max(100_000, "Más de 100.000 números no entran en una pantalla ni en un sorteo."),
  primerNumero: z.number().int().min(0).max(1_000_000),
  digitos: z.number().int().min(1).max(7),
  fechaCierre: z.string().trim().optional(),
  horaCierre: z.string().trim().optional(),
  sorteo: z.string().trim().max(300).optional(),
  cuentaTitular: z.string().trim().max(160),
  cuentaCbu: z.string().trim().max(40),
  cuentaAlias: z.string().trim().max(60),
  cuentaCuit: z.string().trim().max(20).optional(),
  cuentaNumero: z.string().trim().max(40).optional(),
  soporte: z.array(Contacto).max(6),
  fotos: z.array(Foto).max(8),
  logos: z.array(Logo).max(4),
  paletaFondo: Color,
  paletaTexto: Color,
  paletaAcento: Color,
  paletaAcentoTexto: Color,
});

const vacioEsNulo = (texto?: string) => (texto && texto.length > 0 ? texto : null);

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const op = cuerpo?.op;

  const sesion = await sesionUsableDePedido(request);
  if (!sesion) return malo("No autorizado.", 401);
  const ip = ipDePedido(request);

  // ------------------------------------------------- publicar / despublicar
  if (op === "publicar" || op === "despublicar") {
    const id = Number(cuerpo?.id);
    if (!Number.isInteger(id) || id <= 0) return malo("Falta la campaña.");

    const fila = await campaniaDelPanelPorId(id);
    if (!fila) return malo("Esa campaña no existe.", 404);
    if (!puedeSobreTitular(sesion, "campanias.publicar", fila.titular)) {
      return malo("No autorizado.", 401);
    }

    if (op === "publicar") {
      const falta = faltaParaPublicar(fila);
      if (falta.length > 0) {
        return malo(`Antes de ponerla a la venta falta cargar: ${falta.join(", ")}.`);
      }
    }

    await publicarCampania(id, op === "publicar", sesion.actor, ip);
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------------- guardar
  if (op !== "guardar") return malo("Eso no se puede hacer acá.");

  const leido = Formulario.safeParse(cuerpo?.campania);
  if (!leido.success) return malo(leido.error.issues[0]?.message ?? "Datos inválidos.");
  const d = leido.data;

  /*
   * El cierre se arma del dia y la hora que dan los `<input>` del
   * navegador, con el huso argentino pegado: ver desdeArt. Sin hora,
   * medianoche —y eso cerraria la venta cuando empieza el dia, no cuando
   * termina—, asi que sin hora se toma el final del dia.
   */
  const cierreAt = d.fechaCierre
    ? desdeArt(d.fechaCierre, d.horaCierre || "23:59")
    : null;
  if (d.fechaCierre && !cierreAt) return malo("La fecha de cierre no se entiende.");

  /*
   * Los digitos tienen que alcanzar para escribir el ultimo numero. Con
   * 1.000 numeros desde el 1 y 3 digitos, el ultimo se escribiria "1000"
   * en cuatro cifras y "000" en tres: la grilla mostraria dos numeros
   * iguales y el sorteo no sabria cual salio.
   */
  const ultimo = d.primerNumero + d.totalNumeros - 1;
  if (String(ultimo).length > d.digitos) {
    return malo(
      `Con ${d.totalNumeros} números desde el ${d.primerNumero}, el último es el ${ultimo}: ` +
        `hacen falta ${String(ultimo).length} dígitos, no ${d.digitos}.`
    );
  }

  const datos: DatosCampania = {
    titulo: d.titulo,
    nombreCorto: d.nombreCorto,
    bajada: d.bajada,
    premio: d.premio,
    premioDetalle: vacioEsNulo(d.premioDetalle),
    precioArs: d.precioArs,
    documento: d.documento,
    pideClub: Boolean(d.pideClub),
    totalNumeros: d.totalNumeros,
    primerNumero: d.primerNumero,
    digitos: d.digitos,
    cierreAt,
    sorteo: vacioEsNulo(d.sorteo),
    cuentaTitular: d.cuentaTitular,
    cuentaCbu: d.cuentaCbu,
    cuentaAlias: d.cuentaAlias,
    cuentaCuit: vacioEsNulo(d.cuentaCuit),
    cuentaNumero: vacioEsNulo(d.cuentaNumero),
    soporte: d.soporte,
    fotos: d.fotos,
    logos: d.logos,
    paletaFondo: d.paletaFondo,
    paletaTexto: d.paletaTexto,
    paletaAcento: d.paletaAcento,
    paletaAcentoTexto: d.paletaAcentoTexto,
  };

  // --- editar una que ya existe ---
  if (d.id) {
    const fila = await campaniaDelPanelPorId(d.id);
    if (!fila) return malo("Esa campaña no existe.", 404);
    if (!puedeSobreTitular(sesion, "campanias.editar", fila.titular)) {
      return malo("No autorizado.", 401);
    }

    /*
     * La numeracion no se edita. Las filas de Ticket ya estan creadas y
     * alguna puede estar vendida: bajar la tirada seria borrar un numero
     * que alguien pago, y subirla no crearia las filas nuevas, asi que la
     * grilla mostraria menos de lo que dice la pantalla.
     */
    const sinNumeracion = { ...datos };
    delete (sinNumeracion as Partial<DatosCampania>).totalNumeros;
    delete (sinNumeracion as Partial<DatosCampania>).primerNumero;
    delete (sinNumeracion as Partial<DatosCampania>).digitos;
    await guardarCampania(d.id, sinNumeracion, sesion.actor, ip);
    return NextResponse.json({ ok: true, slug: fila.slug });
  }

  // --- dar de alta ---
  /*
   * A quien se le acredita. Un club manda el suyo; el distrito puede
   * mandar un club (crea la rifa de ese club) o ninguno, y entonces la
   * organiza el distrito. No se deduce de la sesion: alguien puede tener
   * el permiso sobre dos clubes.
   */
  const titular = d.club ? titularDeClub(d.club) : TITULAR_DISTRITO;
  if (!comoTitular(titular)) return malo("Ese club no se entiende.");
  if (!puedeSobreTitular(sesion, "campanias.editar", titular)) {
    return malo("No autorizado.", 401);
  }

  const slug = await slugLibreDeCampania(slugDeCampania(d.nombreCorto));
  const creada = await crearCampania(slug, titular, datos, sesion.actor, ip);

  /*
   * Al que la dio de alta se le dan los permisos de ventas de esta
   * campaña, en el acto. Sin esto, el que organiza la rifa la carga y no
   * ve una sola compra hasta que el distrito se acuerde de darle el
   * permiso: justo el tramite que esta pantalla vino a sacar del medio.
   *
   * Son los de la plantilla "Organiza una rifa", que es la lista que el
   * distrito le tildaria a mano de todas formas, acotados a esta campaña
   * y a ninguna otra. La llave de emergencia no recibe nada: no es una
   * persona, no hay cuenta a la que colgarle un permiso.
   */
  let seDioPermisos = false;
  const plantilla = PLANTILLAS.find((p) => p.id === "organiza-rifa");
  if (sesion.usuarioId && plantilla) {
    await agregarPermisos(
      sesion.usuarioId,
      plantilla.permisos.map((permiso) => ({ permiso, alcance: `campania:${slug}` })),
      sesion.actor.nombre
    );
    seDioPermisos = true;
    await registrar({
      actor: sesion.actor,
      accion: ACCION.permisosCambiados,
      objeto: "usuario",
      objetoId: sesion.usuarioId,
      detalle: { porCrearCampania: slug, permisos: plantilla.permisos },
      ip,
    });
  }

  return NextResponse.json({
    ok: true,
    slug,
    numeros: creada.numeros,
    seDioPermisos,
    /*
     * Que las sesiones abiertas no tengan todavia el permiso nuevo no es
     * un error: los permisos se leen al armar la sesion. La pantalla lo
     * dice para que la persona no crea que no se lo dieron.
     */
    hayQueVolverAEntrar: seDioPermisos && !puedeSinAcotar(sesion, "ventas.ver"),
  });
}

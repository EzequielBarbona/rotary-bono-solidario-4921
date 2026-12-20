import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/*
 * Quien hizo que.
 *
 * El motivo por el que esto existe es concreto: hasta ahora, cuando una
 * orden pasaba a pagada, la base guardaba *cuando* se la confirmo y nunca
 * *quien*. Con una clave compartida entre todo el subcomite no habia
 * forma de saberlo, ni siquiera con la mejor intencion. Preguntar "quien
 * confirmo este pago" no tenia respuesta.
 *
 * Dos formas de anotar, y la diferencia importa:
 *
 * - `registrar()` no interrumpe nada y no lanza nunca. Es para lo que, si
 *   se pierde el registro, igual queremos que la accion ocurra: marcar un
 *   club como avisado, entrar al panel. Perder esa anotacion es una
 *   molestia.
 * - `registrarEn()` va **adentro de la transaccion** de la accion. Es
 *   para lo que mueve plata o numeros: confirmar un pago, cancelar una
 *   orden. Ahi el registro no es un adorno, es parte de la operacion: si
 *   no se puede anotar quien confirmo, la confirmacion no pasa. Prefiero
 *   que alguien tenga que apretar el boton otra vez antes que un pago
 *   confirmado por nadie.
 */

/**
 * Quien esta haciendo la accion.
 *
 * `usuarioId` es null cuando se entro con la llave de emergencia
 * (ADMIN_SECRET), que no es una persona sino una variable de entorno. En
 * ese caso el nombre lo deja dicho, para que el registro no mienta
 * atribuyendole la accion a alguien.
 */
export type Actor = {
  usuarioId: number | null;
  nombre: string;
};

type Anotacion = {
  actor: Actor;
  /** Que se hizo. Usar las constantes de ACCION. */
  accion: string;
  /** Sobre que tipo de cosa: "orden", "usuario", "club", "edicion". */
  objeto?: string;
  objetoId?: string | number;
  /** Lo que haga falta para entenderlo despues sin ir a adivinar. */
  detalle?: Prisma.InputJsonValue;
  ip?: string | null;
};

/*
 * Los nombres de las acciones, en un solo lugar.
 *
 * Escritos a mano en cada ruta, a los dos meses hay "confirmar",
 * "orden.confirmar" y "confirmo" conviviendo, y la pantalla que filtra
 * por accion no encuentra la mitad. El formato es "objeto.verbo" en
 * infinitivo.
 */
export const ACCION = {
  sesionIniciada: "sesion.iniciar",
  sesionRechazada: "sesion.rechazar",
  sesionCerrada: "sesion.cerrar",
  sesionesCerradas: "sesion.cerrar-todas",
  claveCambiada: "clave.cambiar",
  claveReseteada: "clave.resetear",
  /** Quien pidio un link de recuperacion, y a que cuenta. */
  claveRecuperacionPedida: "clave.recuperar-pedir",
  /** Quien uso el link y eligio una clave nueva. */
  claveRecuperada: "clave.recuperar",

  ordenConfirmada: "orden.confirmar",
  ordenCancelada: "orden.cancelar",
  ordenAvisada: "orden.avisar",
  comprobanteVisto: "orden.ver-comprobante",
  ventasExportadas: "ventas.exportar",

  usuarioCreado: "usuario.crear",
  usuarioEditado: "usuario.editar",
  usuarioDesactivado: "usuario.desactivar",
  usuarioReactivado: "usuario.reactivar",
  permisosCambiados: "usuario.permisos",

  cuentaCreada: "cuenta.crear",
  cuentaVinculada: "cuenta.vincular",
  pertenenciaDeclarada: "pertenencia.declarar",
  pertenenciaVerificada: "pertenencia.verificar",
  pertenenciaRechazada: "pertenencia.rechazar",
  /*
   * Lo que alguien cargo de si mismo. En el detalle van los nombres de
   * los campos, nunca sus valores: el registro lo lee cualquiera que
   * administre el panel, y es la ficha personal de una persona.
   */
  perfilGuardado: "perfil.guardar",
  /** Quien cambio para quien es una seccion del sitio. */
  seccionConfigurada: "seccion.configurar",

  padronImportado: "padron.importar",
  /** Quien habilito una carga del padron desde My Rotary. */
  padronTokenEmitido: "padron.token",
  padronCruzado: "padron.cruzar",
  contactoEditado: "contacto.editar",
  clubAvisado: "club.avisar",
  rankingPublicado: "ranking.publicar",

  informeImportado: "informe.importar",
  edicionCreada: "edicion.crear",
  edicionEditada: "edicion.editar",
  edicionPublicada: "edicion.publicar",
  edicionDespublicada: "edicion.despublicar",
  edicionBorrada: "edicion.borrar",
  informativoFotoSubida: "informativo.foto",
  comiteEditado: "comite.editar",

  eventoCreado: "evento.crear",
  eventoEditado: "evento.editar",
  eventoPublicado: "evento.publicar",
  eventoDespublicado: "evento.despublicar",
  eventoBorrado: "evento.borrar",
  inscripcionCreada: "inscripcion.crear",
  inscripcionConfirmada: "inscripcion.confirmar",
  inscripcionCancelada: "inscripcion.cancelar",
  inscripcionVencida: "inscripcion.vencer",
  inscripcionAcreditada: "inscripcion.acreditar",
  comprobanteDeInscripcionVisto: "inscripcion.ver-comprobante",

  campaniaCreada: "campania.crear",
  campaniaEditada: "campania.editar",
  campaniaPublicada: "campania.publicar",
  campaniaDespublicada: "campania.despublicar",
  campaniaFotoSubida: "campania.foto",

  sorteoConfigurado: "sorteo.configurar",
  sorteoPublicado: "sorteo.publicar",
  sorteoDespublicado: "sorteo.despublicar",

  aparienciaEditada: "apariencia.editar",
  aparienciaLogoSubido: "apariencia.logo",

  bannerCreado: "banner.crear",
  bannerEditado: "banner.editar",
  bannerPublicado: "banner.publicar",
  bannerDespublicado: "banner.despublicar",
  bannerBorrado: "banner.borrar",
  bannerFotoSubida: "banner.foto",

  productoCreado: "producto.crear",
  productoEditado: "producto.editar",
  productoPublicado: "producto.publicar",
  productoPausado: "producto.pausar",
  productoBorrado: "producto.borrar",
  productoFotoSubida: "producto.foto",

  envioTarifaEditada: "tienda.envio",
  pedidoCreado: "pedido.crear",
  pedidoConfirmado: "pedido.confirmar",
  pedidoCancelado: "pedido.cancelar",
  pedidoVencido: "pedido.vencer",
  comprobanteDePedidoVisto: "pedido.ver-comprobante",
  pedidoEnCamino: "pedido.estado",
  arrepentimientoPedido: "arrepentimiento.pedir",
  arrepentimientoAtendido: "arrepentimiento.atender",
  subastaCreada: "subasta.crear",
  subastaEditada: "subasta.editar",
  subastaPublicada: "subasta.publicar",
  subastaCancelada: "subasta.cancelar",
  subastaCerrada: "subasta.cerrar",
  subastaAdjudicada: "subasta.adjudicar",
  subastaBorrada: "subasta.borrar",
  ofertaAnulada: "oferta.anular",
  vendedorCreado: "vendedor.crear",
  vendedorEditado: "vendedor.editar",
  vendedorActivado: "vendedor.activar",
  vendedorDesactivado: "vendedor.desactivar",

  distintivoCreado: "distintivo.crear",
  distintivoEditado: "distintivo.editar",
  distintivoOtorgado: "distintivo.otorgar",
  distintivoSacado: "distintivo.sacar",

  polioInscripcion: "polioplus.inscribir",
  polioDecidida: "polioplus.decidir",
  polioAporteCargado: "polioplus.aporte",
  polioAporteDecidido: "polioplus.aporte-decidir",
  polioComprobanteVisto: "polioplus.ver-comprobante",
  polioEnviado: "polioplus.enviar",
  polioPinRecibido: "polioplus.pin",

  cuentaMpConectada: "pagos.conectar",
  cuentaMpDesconectada: "pagos.desconectar",
  recargoEditado: "pagos.recargo",
  pagoAcreditado: "pago.acreditar",
  ordenVencida: "orden.vencer",
} as const;

/** Los datos de la fila, armados igual para las dos formas de anotar. */
function fila(anotacion: Anotacion) {
  const { actor, accion, objeto, objetoId, detalle, ip } = anotacion;
  return {
    usuarioId: actor.usuarioId,
    // Copia del nombre en este momento: si la cuenta se renombra o se
    // borra, el registro sigue diciendo quien fue. Por eso la tabla no
    // tiene relacion con Usuario.
    usuarioNombre: actor.nombre,
    accion,
    objeto: objeto ?? null,
    objetoId: objetoId === undefined ? null : String(objetoId),
    detalle: detalle ?? undefined,
    ip: ip ?? null,
  };
}

/**
 * Anota sin interrumpir. No lanza nunca.
 *
 * Se puede llamar sin `await` cuando no importa esperarla, pero conviene
 * esperarla en una ruta de API: en un entorno sin servidor la funcion
 * puede terminar antes de que la escritura salga, y la anotacion se
 * pierde sin que nadie se entere.
 */
export async function registrar(anotacion: Anotacion): Promise<void> {
  try {
    await prisma.registroAuditoria.create({ data: fila(anotacion) });
  } catch (err) {
    // Al log del servidor, que es donde alguien lo va a ver si falta algo.
    console.error("[auditoria] no se pudo anotar", anotacion.accion, err);
  }
}

/**
 * Anota adentro de una transaccion que ya esta abierta.
 *
 * Lanza si no puede escribir, a proposito: la idea es que la accion se
 * caiga con ella. Se usa para confirmar y cancelar ordenes.
 */
export function registrarEn(
  tx: Prisma.TransactionClient,
  anotacion: Anotacion
) {
  return tx.registroAuditoria.create({ data: fila(anotacion) });
}

/**
 * La IP de quien pide, mirando las cabeceras que pone Vercel.
 *
 * `x-forwarded-for` trae la cadena de proxies separada por comas y el
 * primero es el cliente. Se recorta por si viene una cadena larga, y se
 * devuelve null antes que un texto raro: una IP inventada en el registro
 * es peor que ninguna.
 */
export function ipDePedido(request: Request): string | null {
  const cadena =
    request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip");
  if (!cadena) return null;
  const primera = cadena.split(",")[0]?.trim();
  if (!primera || primera.length > 45) return null;
  return primera;
}

/** El navegador de quien pide, para reconocer una sesion en la lista. */
export function agenteDePedido(request: Request): string | null {
  return request.headers.get("user-agent")?.slice(0, 120) ?? null;
}

/**
 * Las ultimas anotaciones, para la pantalla del registro.
 *
 * Se puede filtrar por persona o por cosa: "todo lo que hizo Marcela" y
 * "todo lo que le paso a la orden 418" son las dos preguntas que se
 * hacen de verdad.
 */
export async function ultimasAnotaciones(filtros?: {
  usuarioId?: number;
  objeto?: string;
  objetoId?: string;
  accion?: string;
  limite?: number;
}) {
  return prisma.registroAuditoria.findMany({
    where: {
      ...(filtros?.usuarioId ? { usuarioId: filtros.usuarioId } : {}),
      ...(filtros?.objeto ? { objeto: filtros.objeto } : {}),
      ...(filtros?.objetoId ? { objetoId: filtros.objetoId } : {}),
      ...(filtros?.accion ? { accion: filtros.accion } : {}),
    },
    orderBy: { creadoAt: "desc" },
    take: Math.min(filtros?.limite ?? 100, 500),
  });
}

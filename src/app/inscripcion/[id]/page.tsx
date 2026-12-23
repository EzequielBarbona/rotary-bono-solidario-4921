import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { pesos } from "@/lib/pesos";
import { formatArtDiaLargo, paraInputHora } from "@/lib/dates";
import { conGuiones } from "@/lib/inscripciones-tipos";
import { EsperandoPago } from "@/components/tienda/EsperandoPago";
import { SubirComprobanteDeEntrada } from "@/components/calendario/SubirComprobanteDeEntrada";

/*
 * La entrada: el codigo que se muestra en la puerta y, mientras falte
 * pagar, a donde transferir y donde subir la captura.
 *
 * **No pasa por el porton de la seccion "calendario".** Es la misma razon que
 * el comprobante de un pedido: el que ya se anotó tiene que poder ver su
 * entrada aunque mañana el calendario se reserve a socios.
 *
 * Se reconoce por el correo de la cuenta y no por un `usuarioId`: lo que
 * tiene que seguir siendo cierto dentro de un año es a nombre de quien
 * se emitio la entrada, no que cuenta la saco.
 */

export const metadata = {
  title: "Mi entrada · Distrito 4921",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

export default async function InscripcionPage({ params }: PageProps<"/inscripcion/[id]">) {
  const { id } = await params;
  const inscripcionId = Number(id);
  if (!Number.isInteger(inscripcionId) || inscripcionId <= 0) notFound();

  const sesion = await sesionActiva();
  if (!sesion?.usuarioId) {
    redirect(`/entrar?volverA=${encodeURIComponent(`/inscripcion/${id}`)}`);
  }

  const persona = await prisma.usuario.findUnique({
    where: { id: sesion.usuarioId },
    select: { email: true },
  });

  const inscripcion = await prisma.inscripcionEvento.findUnique({
    where: { id: inscripcionId },
    select: {
      id: true,
      email: true,
      estado: true,
      medioPago: true,
      cantidad: true,
      precioUnitarioArs: true,
      recargoArs: true,
      totalArs: true,
      codigo: true,
      respuesta: true,
      receiptMimeType: true,
      acreditadaAt: true,
      notasInternas: true,
      evento: {
        select: {
          slug: true,
          titulo: true,
          inicioAt: true,
          todoElDia: true,
          lugar: true,
          direccion: true,
          localidad: true,
          preguntaExtra: true,
          titularCobro: true,
        },
      },
    },
  });

  // La inscripcion de otro no existe: con el numero a la vista en la
  // URL, contestar "no autorizado" diria que esa si existe.
  if (
    !inscripcion ||
    !persona?.email ||
    inscripcion.email.trim().toLowerCase() !== persona.email.trim().toLowerCase()
  ) {
    notFound();
  }

  const e = inscripcion.evento;
  const anioActual = new Date().getUTCFullYear();
  const hora = e.todoElDia ? null : paraInputHora(e.inicioAt);
  const gratis = inscripcion.totalArs <= 0;
  const confirmada = inscripcion.estado === "CONFIRMADA";

  // A donde transferir. Sale de la ficha del que cobra, la misma que usa
  // la tienda: el alias de un club se carga una vez y sirve para todo.
  const cobro = inscripcion.evento.titularCobro
    ? await prisma.tiendaVendedor.findUnique({
        where: { titular: inscripcion.evento.titularCobro },
        select: { nombre: true, cbu: true, alias: true },
      })
    : null;

  return (
    <main className="flex-1 flex flex-col">
      <header className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-2xl w-full mx-auto px-4 py-10 flex flex-col gap-2">
          <Link
            href={`/calendario/${e.slug}`}
            className="text-sm font-semibold text-rotary-gold-claro hover:underline self-start"
          >
            ← {e.titulo}
          </Link>
          <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight text-balance">
            {confirmada ? "Tenés tu lugar" : "Falta pagar tu entrada"}
          </h1>
          <p className="opacity-90 first-letter:uppercase">
            {formatArtDiaLargo(e.inicioAt, anioActual)}
            {hora && ` a las ${hora}`}
            {e.lugar && ` · ${e.lugar}`}
          </p>
        </div>
      </header>

      <div className="max-w-2xl w-full mx-auto px-4 py-10 flex flex-col gap-6">
        {/*
          El codigo se muestra siempre, tambien mientras falta pagar: es
          con lo que la persona y el organizador hablan de esta
          inscripcion por telefono.
        */}
        <section
          className={`rounded-3xl border-2 p-6 flex flex-col items-center gap-1 ${
            confirmada
              ? "border-rotary-gold bg-rotary-gold/10"
              : "border-rotary-ink/15 bg-white"
          }`}
        >
          <p className="text-xs uppercase tracking-widest font-semibold text-rotary-azure">
            {inscripcion.cantidad === 1
              ? "Tu entrada"
              : `Tus ${inscripcion.cantidad} entradas`}
          </p>
          {/*
            * El codigo no se parte en dos renglones: es lo que la persona
            * le muestra al de la puerta, y cortado a la mitad se lee mal
            * justo cuando hay cola. A 375 px entra con menos letra y
            * menos separacion, no con el mismo cuerpo achicando la caja.
            */}
          <p className="text-2xl sm:text-4xl font-extrabold tracking-[0.12em] sm:tracking-[0.2em] tabular-nums whitespace-nowrap text-rotary-ink">
            {conGuiones(inscripcion.codigo)}
          </p>
          <p className="text-sm text-foreground/75 text-center text-pretty">
            {confirmada
              ? "Mostralo en la puerta. No hace falta imprimir nada."
              : "Todavía no vale como entrada: falta que se acredite el pago."}
          </p>
          {inscripcion.acreditadaAt && (
            <p className="text-sm font-semibold text-rotary-azure-dark">
              Ya quedó registrado que llegaste.
            </p>
          )}
        </section>

        {inscripcion.estado === "CANCELADA" && (
          <p className="rounded-2xl border-2 border-red-700 bg-red-50 text-red-900 px-4 py-3 text-sm font-semibold">
            Esta inscripción está cancelada.
            {inscripcion.notasInternas && ` ${inscripcion.notasInternas}`}
          </p>
        )}

        {inscripcion.estado === "EXPIRADA" && (
          <div className="rounded-2xl border-2 border-rotary-gold bg-rotary-gold/10 px-4 py-3 text-sm flex flex-col gap-2">
            <p className="font-semibold">
              El lugar se soltó: pasaron 30 minutos sin que entrara el pago.
            </p>
            <Link
              href={`/calendario/${e.slug}/inscribirme`}
              className="self-start font-bold text-rotary-azure hover:underline"
            >
              Volver a anotarme ›
            </Link>
          </div>
        )}

        {!gratis && (
          <dl className="rounded-2xl border border-rotary-ink/10 bg-white p-5 text-sm flex flex-col gap-1">
            <div className="flex justify-between gap-4">
              <dt className="text-foreground/75">
                {inscripcion.cantidad === 1
                  ? "1 lugar"
                  : `${inscripcion.cantidad} lugares`}{" "}
                · {pesos(inscripcion.precioUnitarioArs)} cada uno
              </dt>
              <dd className="font-semibold tabular-nums whitespace-nowrap">
                {pesos(inscripcion.precioUnitarioArs * inscripcion.cantidad)}
              </dd>
            </div>
            {inscripcion.recargoArs > 0 && (
              <div className="flex justify-between gap-4">
                <dt className="text-foreground/75">Recargo de Mercado Pago</dt>
                <dd className="font-semibold tabular-nums whitespace-nowrap">{pesos(inscripcion.recargoArs)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4 border-t border-rotary-ink/10 pt-2 mt-1">
              <dt className="font-bold">Total</dt>
              <dd className="font-extrabold tabular-nums whitespace-nowrap text-rotary-azure">
                {pesos(inscripcion.totalArs)}
              </dd>
            </div>
          </dl>
        )}

        {inscripcion.estado === "PENDIENTE" && inscripcion.medioPago === "MERCADO_PAGO" && (
          <section className="rounded-2xl border border-rotary-azure/30 bg-rotary-azure/5 p-5 flex flex-col gap-2">
            <h2 className="font-bold text-rotary-azure-dark">Estamos esperando el pago</h2>
            <p className="text-sm text-foreground/80 text-pretty">
              Cuando Mercado Pago lo acredite, esta pantalla lo muestra sola. Si lo
              dejaste a medias, el lugar se suelta a la media hora.
            </p>
            <EsperandoPago />
          </section>
        )}

        {inscripcion.estado === "PENDIENTE" && inscripcion.medioPago === "TRANSFERENCIA" && (
          <section className="rounded-2xl border border-rotary-azure/30 bg-rotary-azure/5 p-5 flex flex-col gap-4">
            {inscripcion.receiptMimeType ? (
              <>
                <h2 className="font-bold text-rotary-azure-dark">
                  Estamos verificando tu pago
                </h2>
                <p className="text-sm text-foreground/80 text-pretty">
                  Ya recibimos la captura. Alguien la mira y tu lugar queda confirmado;
                  esta misma pantalla lo va a decir.
                </p>
                {inscripcion.notasInternas && (
                  <p className="rounded-xl bg-white px-4 py-3 text-sm">
                    {inscripcion.notasInternas}
                  </p>
                )}
              </>
            ) : (
              <>
                <h2 className="font-bold text-rotary-azure-dark">
                  Transferí y subí la captura
                </h2>
                {cobro && (cobro.alias || cobro.cbu) ? (
                  <dl className="text-sm flex flex-col gap-1">
                    <div className="flex gap-2">
                      <dt className="text-foreground/75">A nombre de</dt>
                      <dd className="font-semibold">{cobro.nombre}</dd>
                    </div>
                    {cobro.alias && (
                      <div className="flex gap-2">
                        <dt className="text-foreground/75">Alias</dt>
                        <dd className="font-mono">{cobro.alias}</dd>
                      </div>
                    )}
                    {cobro.cbu && (
                      <div className="flex gap-2">
                        <dt className="text-foreground/75">CBU</dt>
                        <dd className="font-mono break-all">{cobro.cbu}</dd>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <dt className="text-foreground/75">Importe</dt>
                      <dd className="font-semibold">{pesos(inscripcion.totalArs)}</dd>
                    </div>
                  </dl>
                ) : (
                  <p className="text-sm text-foreground/80">
                    Escribinos para que te pasemos los datos de la cuenta.
                  </p>
                )}
                <SubirComprobanteDeEntrada inscripcionId={inscripcion.id} />
              </>
            )}
          </section>
        )}

        {e.preguntaExtra && inscripcion.respuesta && (
          <section className="rounded-2xl border border-rotary-ink/10 bg-white p-5 text-sm flex flex-col gap-1">
            <h2 className="text-xs uppercase tracking-widest font-semibold text-rotary-azure">
              {e.preguntaExtra}
            </h2>
            <p>{inscripcion.respuesta}</p>
          </section>
        )}

        {(e.direccion || e.localidad) && (
          <section className="rounded-2xl border border-rotary-ink/10 bg-white p-5 text-sm flex flex-col gap-1">
            <h2 className="text-xs uppercase tracking-widest font-semibold text-rotary-azure">
              Dónde
            </h2>
            {e.lugar && <p className="font-bold">{e.lugar}</p>}
            {e.direccion && <p className="text-foreground/75">{e.direccion}</p>}
            {e.localidad && <p className="text-foreground/75">{e.localidad}</p>}
          </section>
        )}

        <Link
          href={`/calendario/${e.slug}`}
          className="text-sm font-semibold text-rotary-azure hover:underline"
        >
          ← Volver al evento
        </Link>
      </div>
    </main>
  );
}

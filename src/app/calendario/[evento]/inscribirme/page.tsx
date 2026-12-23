import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { perfilDe } from "@/lib/perfil";
import { porticoDeSeccion } from "@/components/SeccionCerrada";
import { eventoDeSlug } from "@/lib/calendario";
import { comoCobra } from "@/lib/mercadopago";
import { comoTitular } from "@/lib/titular";
import { pesos } from "@/lib/pesos";
import { formatArtDiaLargo, paraInputHora } from "@/lib/dates";
import {
  entradasTomadas,
  liberarInscripcionesVencidas,
  lugaresLibres,
} from "@/lib/inscripciones";
import { FormularioDeInscripcion } from "@/components/calendario/FormularioDeInscripcion";

/*
 * Anotarse a un evento del distrito.
 *
 * Es una pantalla aparte y no un bloque abajo del evento: con cupo,
 * precio, medio de pago y la pregunta del organizador, metido abajo del
 * cronograma no se ve, y el link de "me anoto" es algo que se reparte
 * solo por WhatsApp.
 */

export const metadata = {
  title: "Anotarme · Calendario del Distrito 4921",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

export default async function InscribirmePage({
  params,
}: PageProps<"/calendario/[evento]/inscribirme">) {
  // El porton: si esta seccion esta reservada y esta persona no entra,
  // en lugar de la pantalla va el cartel que dice para quien es. Ver
  // components/SeccionCerrada.tsx.
  const reservada = await porticoDeSeccion("calendario");
  if (reservada) return reservada;

  const { evento: slug } = await params;
  const evento = await eventoDeSlug(slug);
  // Un evento sin publicar no existe para nadie de afuera.
  if (!evento || !evento.publicado) notFound();
  // Un evento que no toma inscripciones acá tampoco tiene esta pantalla:
  // mandar a /calendario/<slug> es mejor que un 404, porque el evento
  // existe y es lo que la persona estaba buscando.
  if (evento.inscripcion !== "PROPIA") redirect(`/calendario/${slug}`);

  const sesion = await sesionActiva();
  if (!sesion?.usuarioId) {
    redirect(`/entrar?volverA=${encodeURIComponent(`/calendario/${slug}/inscribirme`)}`);
  }

  const persona = await prisma.usuario.findUnique({
    where: { id: sesion.usuarioId },
    select: { nombre: true, email: true },
  });
  if (!persona) redirect("/entrar");
  const perfil = await perfilDe(sesion.usuarioId);

  /*
   * El telefono y el DNI no son opcionales para anotarse, aunque el
   * perfil deje guardarlos vacios: son con que se le avisa si el evento
   * se mueve y con que se lo busca en la lista de la puerta. En vez de
   * rechazar al final, se manda a completarlos antes.
   */
  const falta: string[] = [];
  if (!persona.email?.trim()) falta.push("un correo en tu cuenta");
  if (!perfil?.telefono.trim()) falta.push("tu teléfono");
  if (!perfil?.documento.trim()) falta.push("tu DNI");

  if (falta.length > 0) {
    return (
      <main className="flex-1 flex flex-col">
        <div className="max-w-2xl w-full mx-auto px-4 py-12 flex flex-col gap-4">
          <h1 className="text-3xl font-extrabold">Falta un dato antes de anotarte</h1>
          <p className="text-pretty text-foreground/80">
            Para anotarte hace falta {falta.join(" y ")}. Es un minuto y queda cargado
            para siempre.
          </p>
          {!persona.email?.trim() && (
            <p className="text-pretty text-sm text-foreground/75">
              Tu cuenta entra con usuario y contraseña, sin correo. Se le agrega uno
              enganchándola con Google desde Mi cuenta.
            </p>
          )}
          <Link
            href="/mi-cuenta"
            className="self-start bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark"
          >
            Completar mis datos
          </Link>
          <Link
            href={`/calendario/${slug}`}
            className="text-sm font-semibold text-rotary-azure hover:underline"
          >
            ← Volver al evento
          </Link>
        </div>
      </main>
    );
  }

  // Antes de contar el cupo, soltar los lugares de los checkouts
  // abandonados: no hay cron, la limpieza se cuelga de que alguien mire.
  await liberarInscripcionesVencidas();
  const tomados = await entradasTomadas(evento.id);
  const libres = lugaresLibres(evento.cupo, tomados);

  const gratis = evento.precioArs <= 0;
  const titular = evento.titularCobro ? comoTitular(evento.titularCobro) : null;

  let aceptaMercadoPago = false;
  let recargoPorciento = 0;
  let aceptaTransferencia = false;
  if (!gratis && titular) {
    const cobro = await comoCobra(titular);
    aceptaMercadoPago = cobro.aceptaMercadoPago;
    recargoPorciento = cobro.recargoPorciento;
    const cuenta = await prisma.tiendaVendedor.findUnique({
      where: { titular },
      select: { cbu: true, alias: true },
    });
    aceptaTransferencia = Boolean(cuenta?.cbu?.trim() || cuenta?.alias?.trim());
  }

  /*
   * Un evento que cobra y no tiene con que cobrar no puede dejar anotar
   * a nadie: la persona quedaria con una entrada que no puede pagar y
   * el organizador con un lugar tomado que nunca se confirma.
   */
  const sinComoCobrar = !gratis && !aceptaMercadoPago && !aceptaTransferencia;

  const anioActual = new Date().getUTCFullYear();
  const hora = evento.todoElDia ? null : paraInputHora(evento.inicioAt);

  return (
    <main className="flex-1 flex flex-col">
      <header className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-2xl w-full mx-auto px-4 py-10 flex flex-col gap-2">
          <Link
            href={`/calendario/${slug}`}
            className="text-sm font-semibold text-rotary-gold-claro hover:underline self-start"
          >
            ← Volver al evento
          </Link>
          <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight text-balance">
            Anotarme a {evento.titulo}
          </h1>
          <p className="opacity-90 first-letter:uppercase">
            {formatArtDiaLargo(evento.inicioAt, anioActual)}
            {hora && ` a las ${hora}`}
            {evento.lugar && ` · ${evento.lugar}`}
          </p>
        </div>
      </header>

      <div className="max-w-2xl w-full mx-auto px-4 py-10 flex flex-col gap-6">
        <section className="rounded-2xl border border-rotary-ink/10 bg-white p-5 flex flex-col gap-1 text-sm">
          <p>
            <span className="font-bold">
              {gratis ? "Entrada libre" : `${pesos(evento.precioArs)} por persona`}
            </span>
          </p>
          {libres !== null && (
            <p className="text-foreground/75">
              {libres === 0
                ? "No quedan lugares."
                : libres === 1
                  ? "Queda un solo lugar."
                  : `Quedan ${libres} lugares de ${evento.cupo}.`}
            </p>
          )}
          {evento.inscripcionHastaAt && (
            <p className="text-foreground/75">
              Se puede anotar hasta el{" "}
              {formatArtDiaLargo(evento.inscripcionHastaAt, anioActual)}.
            </p>
          )}
          <p className="text-foreground/75">
            Te anotamos como <span className="font-semibold">{persona.nombre}</span>, con
            los datos de tu cuenta.
          </p>
        </section>

        {sinComoCobrar ? (
          <p className="rounded-2xl border-2 border-rotary-gold bg-rotary-gold/10 px-4 py-3 text-sm font-semibold">
            Este evento cobra entrada pero todavía no tiene cargada una cuenta para
            pagarla. Escribinos y lo resolvemos.
          </p>
        ) : (
          <FormularioDeInscripcion
            slug={slug}
            reglas={{
              inscripcion: evento.inscripcion,
              inscripcionDesdeAt: evento.inscripcionDesdeAt,
              inscripcionHastaAt: evento.inscripcionHastaAt,
              cupo: evento.cupo,
              precioArs: evento.precioArs,
              inicioAt: evento.inicioAt,
              finAt: evento.finAt,
              publicado: evento.publicado,
            }}
            tomados={tomados}
            preguntaExtra={evento.preguntaExtra}
            aceptaMercadoPago={aceptaMercadoPago}
            recargoPorciento={recargoPorciento}
            aceptaTransferencia={aceptaTransferencia}
          />
        )}
      </div>
    </main>
  );
}

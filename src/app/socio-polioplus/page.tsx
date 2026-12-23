import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { perfilDe } from "@/lib/perfil";
import {
  CARTA_COMPROMISO,
  porAnioRotario,
  socioDeUsuario,
} from "@/lib/polioplus-socios";
import { chapitaPolioPlus } from "@/lib/distintivos";
import { InscripcionPolioPlus } from "@/components/polioplus/InscripcionPolioPlus";
import { MisAportesPolioPlus } from "@/components/polioplus/MisAportesPolioPlus";

/*
 * Hacerse socio PolioPlus.
 *
 * No pasa por el porton de ninguna seccion: el compromiso es con La Fundacion
 * Rotaria y no con una seccion del sitio, y el dia que el distrito
 * reserve la tienda a socios verificados el que quiere aportar para
 * erradicar la polio no tiene por que quedar afuera.
 *
 * La misma URL es las tres pantallas —la invitacion, el formulario y el
 * seguimiento de lo aportado— porque es el link que se reparte por
 * WhatsApp y porque, una vez socio, es a donde la persona va a volver
 * todos los meses a subir su comprobante.
 */

export const dynamic = "force-dynamic";

const TITULO = "Socios PolioPlus";
const BAJADA =
  "Cien dólares por año hasta que la polio esté erradicada. El compromiso del Distrito 4921 con el último esfuerzo.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: {
    type: "website" as const,
    locale: "es_AR",
    url: "/socio-polioplus",
    siteName: TITULO,
    title: TITULO,
    description: BAJADA,
  },
  twitter: { card: "summary_large_image" as const, title: TITULO, description: BAJADA },
};

export default async function SocioPolioPlusPage() {
  const sesion = await sesionActiva();
  const chapita = await chapitaPolioPlus();
  const descuento = chapita?.activo ? chapita.descuentoPorciento : 0;

  const socio = sesion?.usuarioId ? await socioDeUsuario(sesion.usuarioId) : null;
  const perfil = sesion?.usuarioId ? await perfilDe(sesion.usuarioId) : null;
  const persona = sesion?.usuarioId
    ? await prisma.usuario.findUnique({
        where: { id: sesion.usuarioId },
        select: { nombre: true, club: true, telefono: true, documento: true },
      })
    : null;

  return (
    <main className="flex-1 flex flex-col">
      <section className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-3xl w-full mx-auto px-4 py-12 sm:py-16 flex flex-col items-center gap-4 text-center">
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold-claro">
            End Polio Now · Distrito 4921
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            Hacete Socio PolioPlus
          </h1>
          <p className="max-w-2xl text-base sm:text-lg opacity-90 text-pretty">
            Son cien dólares por año rotario, y se pueden mandar de a poco: lo
            que puedas, cuando puedas, hasta completarlos. Cada aporte lo
            triplica la Fundación Bill y Melinda Gates.
          </p>
        </div>
      </section>

      <div className="max-w-3xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-8">
        {/* ------------------------------------------- como funciona */}
        <section className="rounded-3xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-4">
          <h2 className="text-2xl font-extrabold text-rotary-azure-dark text-balance">
            Cómo funciona
          </h2>
          <ol className="flex flex-col gap-3">
            {[
              "Firmás la carta compromiso acá abajo. Es un formulario, no hay papel que imprimir.",
              "Transferís cuando puedas: todo junto o de a poco, durante el año rotario.",
              "Subís la captura de cada transferencia en esta misma pantalla. También podés mandársela a quien lo gestiona en tu club.",
              "Cuando se completan los cien dólares, el distrito los remite al coordinador de zona y vuelven tu pin y tu certificado.",
            ].map((linea, i) => (
              <li key={linea} className="flex gap-3">
                <span className="shrink-0 size-7 rounded-full bg-rotary-azure text-white font-extrabold grid place-items-center">
                  {i + 1}
                </span>
                <span className="text-foreground/80 text-pretty pt-0.5">
                  {linea}
                </span>
              </li>
            ))}
          </ol>
          {descuento > 0 && (
            <p className="rounded-2xl bg-rotary-gold/20 px-4 py-3 text-rotary-ink font-semibold text-pretty">
              Además, los socios PolioPlus tienen {descuento}% de descuento en{" "}
              <Link href="/rotashop" className="underline">
                la tienda del distrito
              </Link>
              , en todo producto que lo acepte.
            </p>
          )}
        </section>

        {/* ------------------------------------- lo que ve cada quien */}
        {!sesion?.usuarioId && (
          <section className="rounded-3xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-4 items-start">
            <h2 className="text-2xl font-extrabold text-rotary-azure-dark">
              Entrá para inscribirte
            </h2>
            <p className="text-foreground/75 text-pretty">
              Hace falta una cuenta: es donde vas a ver cuánto llevás aportado
              del año y dónde te va a quedar el distintivo. No hace falta ser
              rotario para tenerla.
            </p>
            {/* <a> y no <Link>, por lo mismo que el boton de MenuDeCuenta. */}
            <a
              href="/entrar?volverA=/socio-polioplus"
              className="rounded-full bg-rotary-azure text-white px-6 py-2.5 font-extrabold hover:bg-rotary-azure-dark"
            >
              Entrar o crear mi cuenta
            </a>
          </section>
        )}

        {sesion?.usuarioId && !socio && (
          <InscripcionPolioPlus
            carta={CARTA_COMPROMISO}
            nombre={persona?.nombre ?? ""}
            club={persona?.club ?? ""}
            telefono={perfil?.telefono ?? persona?.telefono ?? ""}
            documento={perfil?.documento ?? persona?.documento ?? ""}
          />
        )}

        {socio?.estado === "PENDIENTE" && (
          <section className="rounded-3xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-3">
            <span className="self-start rounded-full bg-rotary-gold text-rotary-ink px-3 py-1 text-sm font-extrabold">
              Estamos mirando tu inscripción
            </span>
            <p className="text-foreground/75 text-pretty">
              Firmaste la carta compromiso. Cuando la apruebe quien gestiona
              PolioPlus en tu club vas a poder cargar acá tus comprobantes, y
              el distintivo te va a quedar en tu cuenta.
            </p>
          </section>
        )}

        {socio?.estado === "ACTIVO" && (
          <MisAportesPolioPlus
            compromisoUsd={socio.compromisoUsd}
            anios={porAnioRotario(socio)}
            aportes={socio.aportes.map((a) => ({
              id: a.id,
              fecha: a.fecha.toISOString(),
              montoArs: a.montoArs,
              montoUsd: a.montoUsd,
              aceptado: a.aceptado,
              nota: a.nota,
            }))}
            envios={socio.envios.map((e) => ({
              id: e.id,
              anioRotario: e.anioRotario,
              montoUsd: e.montoUsd,
              recibido: e.recibidoAt !== null,
              entregado: e.entregadoAt !== null,
            }))}
          />
        )}

        {(socio?.estado === "RECHAZADO" || socio?.estado === "BAJA") && (
          <section className="rounded-3xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-3">
            <h2 className="text-2xl font-extrabold text-rotary-azure-dark">
              Tu inscripción no está activa
            </h2>
            <p className="text-foreground/75 text-pretty">
              {socio.estado === "BAJA"
                ? "Tu suscripción está dada de baja. Si querés volver, escribile a quien gestiona PolioPlus en tu club."
                : "Esta inscripción no se aprobó. Si creés que es un error, escribile a quien gestiona PolioPlus en tu club."}
            </p>
          </section>
        )}
      </div>
    </main>
  );
}

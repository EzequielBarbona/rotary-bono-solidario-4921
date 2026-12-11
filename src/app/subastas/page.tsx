import Link from "next/link";
import {
  estaAbierta,
  modalidad,
  montoMinimo,
  ofertasSinDatos,
  pesos,
  reglasDe,
  seVenLasOfertas,
  subastasPublicas,
} from "@/lib/subastas";
import { vendedoresDelPanel } from "@/lib/tienda";
import { formatArtDayTime } from "@/lib/dates";
import { exigirSeccion } from "@/lib/secciones";

/*
 * Las subastas a beneficio del distrito.
 *
 * Pantalla propia y no una parte del catalogo de la tienda: lo que se
 * subasta no tiene precio hasta que cierra, no tiene stock y no se paga
 * acá. Mezclarlo con los productos obligaria a que cada tarjeta del
 * catalogo explique cual de las dos cosas es.
 */

const TITULO = "Subastas solidarias del Distrito 4921";
const BAJADA =
  "Cosas que los clubes del distrito ponen en subasta para juntar fondos. Se oferta desde acá y el club se contacta con el ganador.";

export const metadata = {
  title: TITULO,
  description: BAJADA,
  openGraph: { type: "website" as const, locale: "es_AR", title: TITULO, description: BAJADA },
};

// Una oferta entra en cualquier momento y cambia lo que muestra la
// pantalla: no se puede servir una version de hace diez minutos.
export const dynamic = "force-dynamic";

export default async function SubastasPage() {
  // El porton: si esta seccion esta reservada y esta persona no
  // entra, contesta 404. Ver lib/secciones.ts.
  await exigirSeccion("subastas");

  const subastas = await subastasPublicas();
  const vendedores = await vendedoresDelPanel();
  const porTitular = new Map(vendedores.map((v) => [v.titular, v.nombre]));
  const ahora = new Date();

  const tarjetas = await Promise.all(
    subastas.map(async (s) => {
      const ofertas = await ofertasSinDatos(s.id);
      const validas = ofertas.filter((o) => !o.anulada);
      const reglas = reglasDe(s);
      return {
        subasta: s,
        abierta: estaAbierta(reglas, ahora),
        cuantas: validas.length,
        minimo: montoMinimo(reglas, ofertas, ahora),
        mejor: validas.length > 0 ? Math.max(...validas.map((o) => o.montoArs)) : null,
        club: porTitular.get(s.titular) ?? "un club del distrito",
      };
    })
  );

  const abiertas = tarjetas.filter((t) => t.abierta);
  const cerradas = tarjetas.filter((t) => !t.abierta);

  return (
    <main className="flex-1 flex flex-col">
      <header className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-4xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col items-center gap-3 text-center">
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold">
            Distrito 4921
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            Subastas solidarias
          </h1>
          <p className="max-w-2xl text-base sm:text-lg opacity-90 text-pretty">{BAJADA}</p>
        </div>
      </header>

      <div className="max-w-4xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-10">
        {tarjetas.length === 0 && (
          <p className="text-center text-foreground/70 text-pretty">
            Ahora mismo no hay ninguna subasta abierta. Cuando un club ponga algo,
            aparece acá.
          </p>
        )}

        {abiertas.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
              Abiertas ahora
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2">
              {abiertas.map((t) => (
                <Tarjeta key={t.subasta.id} {...t} />
              ))}
            </ul>
          </section>
        )}

        {cerradas.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
              Ya cerraron
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2">
              {cerradas.map((t) => (
                <Tarjeta key={t.subasta.id} {...t} />
              ))}
            </ul>
          </section>
        )}

        <p className="text-sm text-foreground/70">
          <Link href="/" className="font-semibold text-rotary-azure hover:underline">
            ← Volver a la portada
          </Link>
        </p>
      </div>
    </main>
  );
}

type Tarjeta = {
  subasta: Awaited<ReturnType<typeof subastasPublicas>>[number];
  abierta: boolean;
  cuantas: number;
  minimo: number;
  mejor: number | null;
  club: string;
};

function Tarjeta({ subasta: s, abierta, cuantas, minimo, mejor, club }: Tarjeta) {
  const foto = s.fotos[0] ?? null;
  return (
    <li className="flex flex-col overflow-hidden rounded-3xl border border-rotary-ink/10 bg-white">
      {foto && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={foto.url}
          alt={foto.alt ?? s.titulo}
          className="h-44 w-full object-cover"
        />
      )}
      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="text-lg font-extrabold text-rotary-azure-dark text-balance">
          {s.titulo}
        </h3>
        <p className="text-sm text-foreground/70">
          {modalidad(s.modalidad).nombre} · {club}
        </p>
        <p className="text-sm">
          {/*
            En las de sobre cerrado no se dice cuantas ofertas hay: con
            dos o tres, saber que hay pocas ya es informacion sobre lo que
            ofrecieron los demas, que es justo lo que la modalidad esconde.
          */}
          {abierta ? (
            seVenLasOfertas(s.modalidad) ? (
              mejor !== null ? (
                <>
                  Va <strong>{pesos(mejor)}</strong>
                  {cuantas > 1 && ` con ${cuantas} ofertas`}. Se puede ofertar
                  desde {pesos(minimo)}.
                </>
              ) : (
                <>
                  Todavía no ofertó nadie. Se abre en <strong>{pesos(minimo)}</strong>.
                </>
              )
            ) : s.modalidad === "HOLANDESA" ? (
              <>
                El precio de ahora es <strong>{pesos(minimo)}</strong> y baja solo.
              </>
            ) : (
              <>
                Se oferta desde <strong>{pesos(minimo)}</strong> y nadie ve los
                montos hasta que cierre.
              </>
            )
          ) : (
            <>Cerró el {formatArtDayTime(s.cierraAt)}.</>
          )}
        </p>
        <p className="mt-auto pt-2 text-sm text-foreground/70">
          {abierta ? `Cierra el ${formatArtDayTime(s.cierraAt)}` : "Terminada"}
        </p>
        <Link
          href={`/subastas/${s.slug}`}
          className="self-start rounded-full bg-rotary-azure px-5 py-2 font-bold text-white hover:bg-rotary-azure-dark"
        >
          {abierta ? "Ver y ofertar" : "Ver"}
        </Link>
      </div>
    </li>
  );
}

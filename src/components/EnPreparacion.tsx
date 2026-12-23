import Link from "next/link";
import { seccionesQueVeo } from "@/lib/secciones";

/*
 * El lugar de una seccion que todavia no tiene contenido.
 *
 * Existe porque el espacio se designa antes de escribirlo: el menu ya
 * lista la seccion, el link lleva a algun lado y la persona lee que
 * viene y cuando, en vez de darse con un 404 o con una pagina en
 * blanco. Lo que no se hace es prometer una fecha que no tenemos.
 *
 * Cuando una de estas secciones se escriba de verdad, se reemplaza la
 * pantalla entera: esto no es un armazon para ir rellenando, es un
 * cartel.
 */
export async function EnPreparacion({
  titulo,
  bajada,
  loQueVaAVenir,
}: {
  titulo: string;
  bajada: string;
  loQueVaAVenir: string[];
}) {
  // Las dos secciones que se ofrecen abajo pueden estar reservadas
  // justo para quien esta mirando: ofrecer un link que lleva a un 404
  // hace parecer que el sitio esta roto.
  const veo = await seccionesQueVeo();
  const mientrasTanto = [
    veo.has("informativo") ? { href: "/informativo", texto: "el Informativo" } : null,
    veo.has("calendario") ? { href: "/calendario", texto: "el calendario" } : null,
  ].filter((x) => x !== null);

  return (
    <main className="flex-1 flex flex-col">
      <section className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-5xl w-full mx-auto px-4 py-12 sm:py-16 flex flex-col items-center gap-4 text-center">
          <span className="uppercase tracking-widest text-[0.7rem] sm:text-sm font-semibold text-rotary-gold-claro">
            Distrito 4921
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            {titulo}
          </h1>
          <p className="max-w-2xl text-base sm:text-lg opacity-90 text-pretty">
            {bajada}
          </p>
        </div>
      </section>

      <div className="max-w-3xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-6">
        <div className="rounded-3xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-4">
          <span className="self-start rounded-full bg-rotary-gold text-rotary-ink px-3 py-1 text-sm font-extrabold">
            En preparación
          </span>
          <h2 className="text-2xl font-extrabold text-rotary-azure-dark text-balance">
            Esta sección todavía no está escrita
          </h2>
          <p className="text-foreground/75 text-pretty">
            El lugar ya está hecho y el link funciona. Falta el contenido, que
            lo carga el distrito.
          </p>
          <div className="flex flex-col gap-2">
            <p className="text-sm uppercase tracking-wide font-semibold text-foreground/75">
              Lo que va a estar acá
            </p>
            <ul className="flex flex-col gap-2">
              {loQueVaAVenir.map((linea) => (
                <li key={linea} className="flex gap-2 text-foreground/80">
                  <span aria-hidden className="text-rotary-azure font-extrabold">
                    ·
                  </span>
                  <span className="text-pretty">{linea}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {mientrasTanto.length > 0 && (
          <p className="text-sm text-foreground/75 text-pretty">
            Mientras tanto, lo que el distrito publica está en{" "}
            {mientrasTanto.map((d, i) => (
              <span key={d.href}>
                {i > 0 && " y en "}
                <Link
                  href={d.href}
                  className="font-semibold text-rotary-azure hover:underline"
                >
                  {d.texto}
                </Link>
              </span>
            ))}
            .
          </p>
        )}
      </div>
    </main>
  );
}

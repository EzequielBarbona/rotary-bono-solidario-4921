import Link from "next/link";
import { VolverA } from "@/components/VolverA";

/*
 * La pantalla de una seccion que adentro tiene otras.
 *
 * El menu de arriba es plano a proposito —siete items, sin
 * desplegables— porque un desplegable de dos niveles en un celular se
 * abre con el dedo encima de lo que uno queria tocar. Lo que no entra
 * en la barra entra acá: cada padre es su pagina y adentro estan sus
 * hijos, con una linea de que hay en cada uno.
 *
 * Las tarjetas las arma la pantalla que llama, ya filtradas por lo que
 * esta persona puede ver: ofrecer un link que lleva a un 404 hace
 * parecer que el sitio esta roto.
 */
export type TarjetaDeIndice = {
  href: string;
  titulo: string;
  detalle: string;
  /** Marca la tarjeta de una seccion cuyo contenido todavia no se escribio. */
  enPreparacion?: boolean;
};

export function IndiceDeSeccion({
  titulo,
  bajada,
  tarjetas,
  loQueVaAVenir,
  nota,
  vuelveA,
}: {
  titulo: string;
  bajada: string;
  tarjetas: TarjetaDeIndice[];
  /*
   * Lo que la seccion va a tener y todavia no tiene. Va abajo de las
   * tarjetas y no en lugar de ellas: una seccion puede tener ya algo
   * publicado —el comite dentro de Rotary— y al mismo tiempo deberle al
   * lector todo lo demas.
   */
  loQueVaAVenir?: string[];
  /** Un parrafo abajo de las tarjetas, para lo que no es un link. */
  nota?: React.ReactNode;
  /*
   * De que pantalla cuelga esta, cuando cuelga de otra. El comite es un
   * indice adentro de Rotary, que a su vez es un indice: sin esto, la
   * barra de arriba ilumina "Rotary" y no hay nada que lleve de vuelta
   * al nivel de arriba. Los indices de primer nivel no lo pasan.
   */
  vuelveA?: { href: string; texto: string };
}) {
  return (
    <main className="flex-1 flex flex-col">
      {vuelveA && <VolverA href={vuelveA.href} texto={vuelveA.texto} />}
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

      <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-6">
        <ul className="grid gap-4 sm:grid-cols-2">
          {tarjetas.map((t) => (
            <li key={t.href} className="flex">
              <Link
                href={t.href}
                className="group flex-1 rounded-3xl bg-white border border-rotary-ink/10 p-6 flex flex-col gap-2 hover:border-rotary-azure hover:shadow-md transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-xl font-extrabold text-rotary-azure-dark text-balance group-hover:underline">
                    {t.titulo}
                  </h2>
                  <span
                    aria-hidden
                    className="text-rotary-azure font-extrabold text-xl leading-none"
                  >
                    →
                  </span>
                </div>
                {t.enPreparacion && (
                  <span className="self-start rounded-full bg-rotary-gold/25 text-rotary-ink px-2.5 py-0.5 text-xs font-extrabold">
                    En preparación
                  </span>
                )}
                <p className="text-foreground/75 text-pretty">{t.detalle}</p>
              </Link>
            </li>
          ))}
        </ul>

        {loQueVaAVenir && loQueVaAVenir.length > 0 && (
          <div className="rounded-3xl bg-white border border-rotary-ink/10 p-6 sm:p-8 flex flex-col gap-4">
            <span className="self-start rounded-full bg-rotary-gold text-rotary-ink px-3 py-1 text-sm font-extrabold">
              En preparación
            </span>
            <p className="text-foreground/75 text-pretty">
              El resto de esta sección todavía no está escrito. El lugar ya
              está hecho; falta el contenido, que lo carga el distrito.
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
        )}

        {nota && (
          <div className="text-sm text-foreground/75 text-pretty">{nota}</div>
        )}
      </div>
    </main>
  );
}

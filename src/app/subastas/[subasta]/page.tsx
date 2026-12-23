import Link from "next/link";
import { notFound } from "next/navigation";
import {
  estaAbierta,
  modalidad,
  montoMinimo,
  ofertasSinDatos,
  ordenadas,
  pesos,
  reglasDe,
  seVenLasOfertas,
  subastaDeSlug,
} from "@/lib/subastas";
import { vendedorDeTitular } from "@/lib/tienda";
import { formatArtDayTime } from "@/lib/dates";
import { FormularioDeOferta } from "@/components/subastas/FormularioDeOferta";
import { porticoDeSeccion } from "@/components/SeccionCerrada";

/*
 * Una subasta, con su formulario.
 *
 * Pagina propia porque es el link que el club reparte por WhatsApp. Lo
 * que nunca sale de acá son los datos de quien oferto: la pantalla
 * muestra montos y nada mas, y la funcion con la que los lee no sabe
 * leer el resto (ver `ofertasSinDatos` en `lib/subastas.ts`).
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/subastas/[subasta]">) {
  const { subasta } = await params;
  const s = await subastaDeSlug(subasta);
  if (!s) return {};
  const titulo = `${s.titulo} · Subasta solidaria del Distrito 4921`;
  const bajada =
    s.descripcion?.slice(0, 160) ??
    `Se oferta desde ${pesos(s.baseArs)}. Cierra el ${formatArtDayTime(s.cierraAt)}.`;
  return {
    title: titulo,
    description: bajada,
    openGraph: { type: "article" as const, locale: "es_AR", title: titulo, description: bajada },
  };
}

export default async function SubastaPage({ params }: PageProps<"/subastas/[subasta]">) {
  /*
   * El porton va aca y no en `generateMetadata`, que no puede devolver
   * un cartel: lo unico que devuelve es el titulo de la pestaña y la
   * vista previa de WhatsApp. Es la misma leccion que
   * `generateStaticParams`, que tampoco era el lugar.
   */
  const reservada = await porticoDeSeccion("subastas");
  if (reservada) return reservada;

  const { subasta } = await params;
  const s = await subastaDeSlug(subasta);
  // Una en borrador o cancelada da 404, igual que un evento sin publicar:
  // desde afuera no hay diferencia entre "no existe" y "todavia no se
  // mostro".
  if (!s) notFound();

  const [ofertas, vendedor] = await Promise.all([
    ofertasSinDatos(s.id),
    vendedorDeTitular(s.titular),
  ]);
  const reglas = reglasDe(s);
  const ahora = new Date();
  const abierta = estaAbierta(reglas, ahora);
  const validas = ordenadas(ofertas.filter((o) => !o.anulada));
  const minimo = montoMinimo(reglas, ofertas, ahora);
  const comoFunciona = modalidad(s.modalidad);
  const club = vendedor?.nombre ?? "el club que la organiza";

  return (
    <main className="flex-1 flex flex-col">
      <header className="bg-gradient-to-br from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-3xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-3">
          <Link
            href="/rotashop"
            className="text-sm font-semibold text-rotary-gold-claro hover:underline self-start"
          >
            ← Volver a Rotashop
          </Link>
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
            {s.titulo}
          </h1>
          <p className="text-base sm:text-lg opacity-90 text-pretty">
            {abierta
              ? `Cierra el ${formatArtDayTime(s.cierraAt)}`
              : s.estado === "PUBLICADA"
                ? `Abre el ${formatArtDayTime(s.abreAt)}`
                : `Cerró el ${formatArtDayTime(s.cierraAt)}`}
            {" · "}
            {club}
          </p>
          <ul className="flex flex-wrap gap-2">
            <li className="rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
              {comoFunciona.nombre}
            </li>
            {s.modalidad === "MULTIPLE" && (
              <li className="rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
                {s.unidades} unidades
              </li>
            )}
            {!abierta && (
              <li className="rounded-full bg-rotary-gold px-3 py-1 text-sm font-bold text-rotary-ink">
                {s.estado === "PUBLICADA" ? "Todavía no abrió" : "Terminada"}
              </li>
            )}
          </ul>
        </div>
      </header>

      <div className="max-w-3xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-8">
        {s.fotos.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {s.fotos.map((f) => (
              <li
                key={f.id}
                className="overflow-hidden rounded-2xl border border-rotary-ink/10"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={f.url}
                  alt={f.alt ?? s.titulo}
                  className="w-full object-cover transition-transform duration-300 hover:scale-105"
                />
              </li>
            ))}
          </ul>
        )}

        {s.descripcion && (
          <div className="flex flex-col gap-3 text-pretty">
            {s.descripcion.split("\n\n").map((parrafo, i) => (
              <p key={i}>{parrafo}</p>
            ))}
          </div>
        )}

        {s.destino && (
          <p className="rounded-3xl border border-rotary-gold/40 bg-rotary-gold/10 p-5 text-pretty">
            <strong>Lo que se junte va a {s.destino}.</strong>
          </p>
        )}

        <section className="flex flex-col gap-2 rounded-3xl border border-rotary-ink/10 bg-white p-5 sm:p-7">
          <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
            Cómo funciona esta subasta
          </h2>
          <p className="text-pretty">{comoFunciona.comoFunciona}</p>
          <p className="text-pretty">
            {s.modalidad === "HOLANDESA" ? (
              <>
                Arrancó en {pesos(s.baseArs)} y baja {pesos(s.bajaArs ?? 0)} cada{" "}
                {s.bajaCadaMin} minutos
                {s.pisoArs !== null && <> hasta {pesos(s.pisoArs)}</>}.
              </>
            ) : (
              <>Se oferta desde {pesos(s.baseArs)}.</>
            )}
            {s.compraYaArs !== null && s.modalidad !== "HOLANDESA" && (
              <> El que ofrezca {pesos(s.compraYaArs)} se lo lleva al instante.</>
            )}
            {s.incrementoArs > 0 && seVenLasOfertas(s.modalidad) && (
              <> Cada oferta nueva tiene que superar a la mejor por {pesos(s.incrementoArs)}.</>
            )}
          </p>
          {/*
            Se dice que no se paga acá antes de que la persona oferte, no
            despues: el que cree que esto es un carrito oferta y despues se
            asusta cuando lo llaman por telefono.
          */}
          <p className="text-pretty">
            Acá no se paga nada. {club} se contacta con el ganador para coordinar
            el pago y la entrega.
          </p>
          {s.comoSeEntrega && <p className="text-pretty">{s.comoSeEntrega}</p>}
        </section>

        {abierta ? (
          <FormularioDeOferta
            slug={s.slug}
            reglas={reglas}
            ofertas={ofertas}
            vendedor={club}
          />
        ) : (
          <section className="flex flex-col gap-2 rounded-3xl border border-rotary-ink/10 bg-white p-5 sm:p-7">
            <h2 className="text-xl font-extrabold text-rotary-azure-dark">
              {s.estado === "PUBLICADA"
                ? "Todavía no se puede ofertar"
                : "Esta subasta ya cerró"}
            </h2>
            <p className="text-pretty">
              {s.estado === "PUBLICADA"
                ? `Abre el ${formatArtDayTime(s.abreAt)}.`
                : validas.length > 0
                  ? `${validas.length === 1 ? "Entró 1 oferta" : `Entraron ${validas.length} ofertas`}. ${club} se contacta con el ganador.`
                  : "No entró ninguna oferta."}
            </p>
          </section>
        )}

        {/*
          Los montos de las demas ofertas se muestran solo en las
          modalidades donde la regla es que se vean. En las de sobre
          cerrado publicarlos al cerrar tambien estaria mal: alguien que
          oferto confiando en que nadie iba a ver su monto se encontraria
          con el numero en una pagina. Nunca sale el nombre de nadie.
        */}
        {seVenLasOfertas(s.modalidad) && validas.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
              Las ofertas
            </h2>
            <ul className="flex flex-col gap-2">
              {validas.map((o, i) => (
                <li
                  key={o.id}
                  className="flex items-baseline justify-between gap-3 rounded-xl border border-rotary-ink/10 bg-white px-4 py-2"
                >
                  <strong className={i === 0 ? "text-rotary-azure-dark" : ""}>
                    {pesos(o.montoArs)}
                  </strong>
                  <span className="text-sm text-foreground/75">
                    {formatArtDayTime(o.creadaAt)}
                  </span>
                </li>
              ))}
            </ul>
            {abierta && (
              <p className="text-sm text-foreground/75">
                Para entrar hay que ofertar {pesos(minimo)} o más.
              </p>
            )}
          </section>
        )}

        {vendedor && (
          <section className="flex flex-col gap-1 rounded-3xl border border-rotary-ink/10 bg-rotary-ink/5 p-5 text-sm text-pretty">
            <h2 className="font-bold text-rotary-ink">Quién organiza</h2>
            <p>{vendedor.razonSocial ?? vendedor.nombre}</p>
            {vendedor.cuit && <p>CUIT {vendedor.cuit}</p>}
            {vendedor.domicilio && (
              <p>
                {[vendedor.domicilio, vendedor.localidad, vendedor.provincia]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            )}
            {vendedor.contactoEmail && <p>{vendedor.contactoEmail}</p>}
            {vendedor.contactoTelefono && <p>{vendedor.contactoTelefono}</p>}
          </section>
        )}

        <p className="text-sm text-foreground/75">
          <Link href="/rotashop" className="font-semibold text-rotary-azure hover:underline">
            ← Volver a Rotashop
          </Link>
        </p>
      </div>
    </main>
  );
}

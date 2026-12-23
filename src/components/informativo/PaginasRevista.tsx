/*
 * Las paginas de la revista, una por una.
 *
 * El Informativo deja de verse como una pantalla de sitio y pasa a verse
 * como la revista que es: bandas de color de lado a lado, una pagina por
 * tema, el titulo arriba en una franja blanca y el contenido abajo sobre
 * el azul. Es el formato del Informativo de la Coordinacion de la
 * Fundacion Rotaria, que es el que los clubes ya reciben por WhatsApp.
 *
 * **Lo que no se copia es el A4.** El PDF es una hoja vertical y la
 * mayoria lo va a abrir desde el celular: dibujar la hoja a escala deja
 * la tabla de 119 clubes en letra de 4 px y obliga a agrandar con los
 * dedos. Las paginas son del alto que necesitan y las columnas se apilan.
 * Lo que se conserva es el lenguaje visual —las bandas, los circulos del
 * podio, la tabla amarilla, la ficha de proyecto sobre azul— no la
 * geometria del papel.
 *
 * Los colores salen de las variables de la paleta y no estan escritos:
 * asi la revista se pinta sola con el color de la rama de quien la mira,
 * igual que el resto del sitio (ver "El color de la pagina segun la
 * rama" en CLAUDE.md).
 *
 * Nada de esto importa Prisma, a proposito: el panel dibuja la vista
 * previa con estos mismos componentes desde un componente de cliente.
 */

import Link from "next/link";
import { TablaClubes } from "@/components/TablaClubes";
import {
  FONDO,
  FONDOS,
  anioRotario,
  comparaConAnterior,
  conSigno,
  fechaLarga,
  podios,
  rutaDeEdicion,
  sinAportar,
  tablaDe,
  totalesDe,
  usd,
  variacion,
  type Edicion,
  type Integrante,
  type Nota,
  type Placa,
  type Proyecto,
} from "@/lib/informativo";

// ------------------------------------------------------------- armazon

/**
 * Una pagina de la revista: una banda de lado a lado con su contenido
 * centrado adentro.
 *
 * `tono` es lo unico que cambia entre una pagina y otra, como en la
 * revista: azul para los numeros, blanco para los textos largos —media
 * carilla de letra blanca sobre azul no se lee— y oro para lo que la
 * revista destaca.
 */
export function Pagina({
  id,
  tono = "blanca",
  children,
  className = "",
}: {
  id?: string;
  tono?: "azul" | "blanca" | "oro" | "tinta";
  children: React.ReactNode;
  className?: string;
}) {
  const fondo = {
    azul: "bg-gradient-to-b from-rotary-azure to-rotary-azure-dark text-white",
    blanca: "bg-white text-foreground",
    oro: "bg-rotary-gold text-rotary-ink",
    tinta: "bg-rotary-ink text-white",
  }[tono];
  return (
    <section id={id} className={`scroll-mt-4 w-full ${fondo} ${className}`}>
      <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-6">
        {children}
      </div>
    </section>
  );
}

/**
 * El encabezado de una pagina, como en la revista: el titulo sobre
 * blanco y debajo la barra dorada que lo separa del cuerpo.
 *
 * La barra no es adorno: es lo que hace que dos paginas azules seguidas
 * se lean como dos paginas y no como una sola que sigue.
 */
export function TituloDePagina({
  titulo,
  volanta,
  sobre = "azul",
}: {
  titulo: string;
  volanta?: string;
  sobre?: "azul" | "blanco";
}) {
  return (
    <header className="flex flex-col gap-3">
      {volanta && (
        <p
          className={`uppercase tracking-[0.2em] text-xs font-bold ${
            sobre === "azul" ? "text-white/90" : "text-rotary-azure"
          }`}
        >
          {volanta}
        </p>
      )}
      <h2
        className={`text-3xl sm:text-4xl font-extrabold leading-tight text-balance ${
          sobre === "azul" ? "text-rotary-gold" : "text-rotary-azure-dark"
        }`}
      >
        {titulo}
      </h2>
      <span aria-hidden className="h-2 w-28 rounded-full bg-rotary-gold" />
    </header>
  );
}

// ---------------------------------------------------------------- tapa

/**
 * La tapa: la foto a sangre, el nombre de la revista encima y el recuadro
 * blanco de abajo con lo que trae la edicion.
 *
 * El degradado sobre la foto no es decoracion. La sube una persona desde
 * el panel y puede ser cualquier foto: sin el, una foto clara deja el
 * titulo blanco sobre blanco.
 */
export function Tapa({
  e,
  indice,
  pdf,
}: {
  e: Edicion;
  indice: [string, string][];
  pdf?: string;
}) {
  return (
    <section className="relative w-full bg-rotary-azure-dark text-white overflow-hidden">
      {e.fotoTapa ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={e.fotoTapa}
            alt={e.fotoTapaPie ?? ""}
            aria-hidden={!e.fotoTapaPie}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden
            className="absolute inset-0 bg-gradient-to-b from-rotary-ink/70 via-rotary-ink/35 to-rotary-azure-dark/90"
          />
        </>
      ) : (
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-br from-rotary-azure to-rotary-azure-dark"
        />
      )}

      <div className="relative max-w-5xl w-full mx-auto px-4 pt-10 pb-6 sm:pt-16 sm:pb-10 flex flex-col gap-8 min-h-[70vh] sm:min-h-[80vh]">
        <p className="self-center sm:self-end uppercase tracking-[0.25em] text-xs sm:text-sm font-semibold text-white/85 text-center sm:text-right">
          Rotary International
          <span className="block sm:inline sm:before:content-['_·_']">Distrito 4921</span>
        </p>

        <div className="flex-1 grid place-items-center text-center">
          <div>
            <p className="uppercase tracking-[0.3em] text-lg sm:text-2xl font-light drop-shadow">
              Informativo
            </p>
            <p className="uppercase text-5xl sm:text-7xl font-extrabold leading-none drop-shadow">
              {e.lapso === "mes" ? "Mensual" : e.lapso}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <p className="text-base sm:text-lg font-bold">
            {e.numero.toString().padStart(2, "0")}
            <span className="font-normal">ª edición</span>
          </p>
          <p className="text-base sm:text-lg font-bold uppercase">
            {e.periodo}
          </p>
        </div>

        {/* El recuadro blanco de abajo: lo que la revista llama "En esta edición". */}
        <div className="rounded-3xl bg-white text-rotary-ink px-6 py-5 sm:px-8 sm:py-6 flex flex-col gap-4 shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-rotary-gold-texto text-2xl sm:text-3xl font-extrabold leading-none">
                En esta edición
              </p>
              <h1 className="mt-2 text-lg sm:text-xl font-bold leading-snug text-balance">
                {e.titulo}
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-rotary-ink/75 text-right max-w-[22ch]">
              Datos del informe de La Fundación Rotaria al {fechaLarga(e.informe.corte)}.
            </p>
          </div>

          {e.enEstaEdicion && e.enEstaEdicion.length > 0 && (
            <ul className="flex flex-col gap-0.5 font-semibold">
              {e.enEstaEdicion.map((linea) => (
                <li key={linea}>{linea}</li>
              ))}
            </ul>
          )}

          <p className="text-sm text-rotary-ink/75 text-pretty">{e.bajada}</p>

          {indice.length > 0 && (
            <nav aria-label="Páginas de esta edición" className="flex flex-wrap gap-2 pt-1">
              {indice.map(([href, texto]) => (
                <a
                  key={href}
                  href={href}
                  className="rounded-full bg-rotary-azure/10 hover:bg-rotary-azure/20 text-rotary-azure-dark px-3.5 py-1.5 text-sm font-semibold transition"
                >
                  {texto}
                </a>
              ))}
            </nav>
          )}

          {/*
           * El PDF va en la tapa y no al final: la revista se reparte por
           * WhatsApp, y el que entra a buscarla para mandarla no va a
           * bajar quince pantallas hasta el pie para encontrar el boton.
           */}
          {pdf && (
            <a
              href={pdf}
              className="self-start rounded-full bg-rotary-gold hover:bg-rotary-gold-dark text-rotary-ink px-5 py-2.5 font-bold transition"
            >
              Descargar el PDF
              <span className="block text-xs font-semibold text-rotary-ink/75">
                Para imprimir o mandar por WhatsApp
              </span>
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------- nota firmada

/**
 * Una nota firmada, como la carta de los coordinadores en la revista:
 * titulo en versalitas, bajada en bastardilla y el texto en una columna
 * angosta.
 *
 * La columna se corta en ~68 caracteres porque es lo que se lee de un
 * saque; una carta a todo el ancho de una pantalla de escritorio se
 * abandona en el segundo renglon.
 */
export function PaginaNota({ nota }: { nota: Nota }) {
  return (
    <Pagina id={nota.slug} tono="blanca">
      <div className="max-w-[68ch] mx-auto w-full flex flex-col gap-5">
        <h2 className="text-2xl sm:text-3xl font-extrabold uppercase leading-tight text-rotary-azure-dark text-balance">
          {nota.titulo}
        </h2>
        {nota.bajada && (
          <p className="text-lg sm:text-xl italic text-rotary-ink/80 text-pretty">{nota.bajada}</p>
        )}
        {nota.cuerpo.map((p, i) => (
          <p key={i} className="text-pretty leading-relaxed">
            {p}
          </p>
        ))}
        {nota.firmas.length > 0 && (
          <footer className="pt-4 mt-2 border-t-2 border-rotary-gold flex flex-col gap-1.5">
            {nota.firmas.map((f) => (
              <p key={f.nombre} className="text-pretty">
                <span className="font-bold text-rotary-azure-dark">{f.nombre}</span>
                {f.cargo && <span className="text-rotary-ink/75"> | {f.cargo}</span>}
              </p>
            ))}
          </footer>
        )}
      </div>
    </Pagina>
  );
}

// ------------------------------------------------------------- equipo

/**
 * El equipo del comite: las fotos redondas a un lado y los cargos al
 * otro, que es como lo publica la revista.
 *
 * El que no tiene foto cargada va con sus iniciales y no con un hueco:
 * el comite se renueva cada año rotario y las fotos llegan tarde.
 */
/**
 * Junta a la gente por subcomite, en el orden en que aparece el primero
 * de cada uno.
 *
 * No se agrupa por tramos seguidos: el que se agrega despues a un
 * subcomite que ya estaba queda al final de la lista, y con tramos
 * saldria un segundo encabezado con el mismo titulo.
 */
function porSubcomite(gente: Integrante[]): { titulo: string; gente: Integrante[] }[] {
  const grupos: { titulo: string; gente: Integrante[] }[] = [];
  for (const i of gente) {
    const titulo = i.subcomite?.trim() ?? "";
    const ya = grupos.find((g) => g.titulo === titulo);
    if (ya) ya.gente.push(i);
    else grupos.push({ titulo, gente: [i] });
  }
  // Los que no tienen subcomite son la conduccion del comite: van arriba
  // y sin encabezado, aunque se hayan cargado despues.
  return grupos.sort((a, b) => (a.titulo === "" ? -1 : b.titulo === "" ? 1 : 0));
}

function FichaIntegrante({ i }: { i: Integrante }) {
  const iniciales = i.nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <li className="flex items-start gap-4">
      {i.foto ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={i.foto}
          alt={i.nombre}
          className="size-20 sm:size-24 rounded-full object-cover bg-white/15 shrink-0"
          loading="lazy"
        />
      ) : (
        <span
          aria-hidden
          className="size-20 sm:size-24 rounded-full bg-white/15 grid place-items-center text-2xl font-extrabold shrink-0"
        >
          {iniciales}
        </span>
      )}
      <div className="pt-1">
        <p className="text-lg font-extrabold leading-tight">{i.nombre}</p>
        {i.cargo && <p className="text-rotary-gold font-semibold leading-snug">{i.cargo}</p>}
        {i.club && <p className="text-sm text-white/80 leading-snug">{i.club}</p>}
        {i.detalle && (
          <p className="text-sm text-white/90 leading-snug mt-1 text-pretty">{i.detalle}</p>
        )}
      </div>
    </li>
  );
}

export function PaginaEquipo({ gente, anio }: { gente: Integrante[]; anio: number }) {
  const grupos = porSubcomite(gente);

  return (
    <Pagina id="equipo" tono="azul">
      <TituloDePagina
        volanta={`Año rotario ${anioRotario(anio)}`}
        titulo="El comité de La Fundación Rotaria"
      />
      <div className="space-y-10">
        {grupos.map((g) => (
          <section key={g.titulo || "conduccion"}>
            {g.titulo && (
              <h3 className="text-rotary-gold font-extrabold uppercase tracking-wide text-sm mb-4 pb-2 border-b border-white/25">
                {g.titulo}
              </h3>
            )}
            <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2">
              {g.gente.map((i) => (
                <FichaIntegrante key={`${i.nombre}-${i.cargo}`} i={i} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Pagina>
  );
}

// ------------------------------------------------------------- numeros

/** El total del distrito y los cuatro fondos. */
export function PaginaNumeros({ e }: { e: Edicion }) {
  const total = totalesDe(e.informe);
  const delPeriodo = variacion(e);
  const tabla = tablaDe(e);
  const conAporte = tabla.filter((c) => c.acumulado.total > 0).length;

  return (
    <Pagina id="numeros" tono="azul">
      <TituloDePagina
        volanta={`Acumulado del año rotario ${anioRotario(e.informe.anioRotario)}`}
        titulo={`Lo aportado hasta ${fechaLarga(e.informe.corte)}`}
      />

      <div className="flex flex-wrap items-end justify-between gap-6">
        <p className="text-5xl sm:text-7xl font-extrabold tabular-nums leading-none">
          {usd(total.total)}
        </p>
        <dl className="flex gap-6 sm:gap-10">
          {/* Sin corte anterior, "en el mes" seria el total otra vez. */}
          {delPeriodo && (
            <div>
              <dt className="text-xs uppercase tracking-wide text-white/90">En el {e.lapso}</dt>
              <dd className="text-2xl font-bold tabular-nums">{conSigno(delPeriodo.total)}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs uppercase tracking-wide text-white/90">Clubes que aportaron</dt>
            <dd className="text-2xl font-bold tabular-nums">
              {conAporte} de {tabla.length}
            </dd>
          </div>
        </dl>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {FONDOS.map((k) => (
          <li
            key={k}
            className="rounded-2xl bg-white text-rotary-ink p-5 flex flex-col gap-1.5"
          >
            <span
              aria-hidden
              className="h-1.5 w-12 rounded-full"
              style={{ background: FONDO[k].color }}
            />
            <h3 className="font-bold text-rotary-azure-dark">{FONDO[k].nombre}</h3>
            <p className="text-3xl font-extrabold tabular-nums leading-none">{usd(total[k])}</p>
            {delPeriodo && (
              <p className="text-sm font-semibold text-emerald-700 tabular-nums">
                {delPeriodo[k] > 0
                  ? `${conSigno(delPeriodo[k])} en el ${e.lapso}`
                  : `sin movimiento en el ${e.lapso}`}
              </p>
            )}
            <p className="text-sm text-rotary-ink/75 text-pretty mt-auto pt-1">
              {FONDO[k].detalle}
            </p>
          </li>
        ))}
      </ul>
    </Pagina>
  );
}

// --------------------------------------------------------------- podio

/** Los tres primeros, con el circulo y la pastilla blanca de la revista. */
function Podio({ filas, valor }: { filas: { club: string }[]; valor: (i: number) => string }) {
  if (filas.length === 0) {
    return <p className="text-white/90 text-sm">Todavía no hay datos para este podio.</p>;
  }
  return (
    <ol className="flex flex-col gap-3">
      {filas.map((f, i) => (
        <li key={f.club} className="flex items-stretch">
          <span
            aria-hidden
            className="shrink-0 z-10 size-16 sm:size-20 rounded-full bg-white border-4 border-rotary-azure-dark grid place-items-center text-2xl sm:text-3xl font-extrabold text-rotary-gold-texto shadow-lg"
          >
            {i + 1}°
          </span>
          <div className="-ml-6 sm:-ml-8 flex-1 rounded-r-3xl rounded-l-xl bg-white text-rotary-ink pl-9 sm:pl-12 pr-5 py-3 flex flex-col justify-center shadow-lg">
            <p className="font-bold leading-tight">{f.club}</p>
            <p className="text-lg sm:text-xl font-extrabold tabular-nums leading-tight">
              {valor(i)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function PaginaPodio({ e }: { e: Edicion }) {
  const p = podios(e);
  const compara = comparaConAnterior(e);

  return (
    <section id="podio" className="scroll-mt-4 w-full">
      {/* La banda dorada del titulo, igual que en la revista. */}
      <div className="w-full bg-rotary-gold">
        <div className="max-w-5xl w-full mx-auto px-4 py-6 flex flex-wrap items-center justify-between gap-4">
          <div className="rounded-2xl bg-white px-6 py-3">
            <p className="uppercase tracking-wide text-xs sm:text-sm font-bold text-rotary-ink/75">
              Mayores donantes del
            </p>
            <p className="uppercase text-2xl sm:text-4xl font-extrabold leading-none text-rotary-ink">
              Fondo Anual
            </p>
          </div>
          <p className="uppercase text-xl sm:text-2xl font-extrabold text-white leading-tight text-right">
            Distrito 4921
            <span className="block">{e.periodo}</span>
          </p>
        </div>
      </div>

      <div className="w-full bg-gradient-to-b from-rotary-azure to-rotary-azure-dark text-white">
        <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-10">
          {compara && (
            <div className="flex flex-col gap-4">
              <h3 className="font-bold uppercase tracking-wide text-rotary-gold">
                Lo aportado en el {e.lapso}
              </h3>
              <Podio filas={p.delPeriodo} valor={(i) => usd(p.delPeriodo[i].delPeriodo ?? 0)} />
            </div>
          )}

          <div className="flex flex-col gap-4">
            <h3 className="font-bold uppercase tracking-wide text-rotary-gold">
              Acumulado del año
            </h3>
            <Podio filas={p.acumulado} valor={(i) => usd(p.acumulado[i].acumulado.total)} />
          </div>

          <div className="flex flex-col gap-4">
            <h3 className="font-bold uppercase tracking-wide text-rotary-gold">Por socio</h3>
            {/*
             * El podio por socio existe para que no ganen siempre los
             * clubes grandes: un club de ocho socios que pone mil dolares
             * hizo un esfuerzo mayor que uno de cincuenta que pone dos mil.
             */}
            <p className="text-sm text-white/90 -mt-2 max-w-prose text-pretty">
              El acumulado dividido por el padrón del club, para que el esfuerzo de un club chico
              no quede tapado por el tamaño de uno grande.
            </p>
            <Podio filas={p.perCapita} valor={(i) => `${usd(p.perCapita[i].perCapita ?? 0)}/socio`} />
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------- club por club

/** La tabla completa, sobre el azul y con el marco amarillo de la revista. */
export function PaginaTabla({ e }: { e: Edicion }) {
  return (
    <Pagina id="clubes" tono="azul">
      <TituloDePagina volanta="Informe de contribuciones" titulo="Club por club" />
      <p className="text-white/80 -mt-2 text-pretty">
        Buscá tu club o tocá cualquier columna para reordenar la tabla.
      </p>
      {/*
       * El marco dorado es lo que hace que la tabla se lea como la hoja
       * amarilla de la revista y no como una tabla pegada sobre el azul.
       */}
      <div className="rounded-2xl bg-rotary-gold p-1.5 sm:p-2">
        <div className="rounded-xl bg-white overflow-hidden text-foreground">
          <TablaClubes filas={tablaDe(e)} lapso={e.lapso} comparaConAnterior={comparaConAnterior(e)} />
        </div>
      </div>
    </Pagina>
  );
}

/** Los clubes que todavia no aportaron. */
export function PaginaEnCero({ e }: { e: Edicion }) {
  const faltan = sinAportar(e);
  return (
    <Pagina id="faltan" tono="blanca">
      <TituloDePagina
        sobre="blanco"
        volanta="Este año rotario"
        titulo={`Todavía en cero: ${faltan.length} ${faltan.length === 1 ? "club" : "clubes"}`}
      />
      <p className="text-foreground/75 -mt-2 max-w-prose text-pretty">
        No es un reproche: es el recordatorio de que faltan, y de que cualquier monto los saca de
        esta lista.
      </p>
      {faltan.length === 0 ? (
        <p className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 font-semibold text-emerald-800">
          Ningún club del distrito está en cero. No había pasado nunca.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {faltan.map((c) => (
            <li
              key={c}
              className="rounded-full bg-white border border-rotary-ink/15 px-4 py-1.5 text-sm font-medium"
            >
              {c}
            </li>
          ))}
        </ul>
      )}
    </Pagina>
  );
}

// ------------------------------------------------------------ proyecto

/**
 * La ficha de un proyecto, que es la pagina mas reconocible de la
 * revista: la banda oscura con el numero de subvencion y el monto, el
 * texto a la izquierda, los datos a la derecha, y las fotos abajo.
 *
 * La primera foto va grande y las demas en una tira. Las sube una
 * persona desde el formulario, asi que no se sabe que tamanio tienen:
 * con `object-cover` la apaisada y la vertical se recortan en vez de
 * desarmar la pagina.
 */
export function PaginaProyecto({ p }: { p: Proyecto }) {
  const datos: [string, string | undefined][] = [
    ["Tipo de proyecto", p.tipo],
    ["Club patrocinador", p.club],
    ["Dónde", p.localidad],
    ["Donante", p.donante],
    ["Con", p.socios?.join(" · ")],
    ["Comisión de la subvención", p.comision?.join(" · ")],
  ];

  return (
    <section id={p.slug} className="scroll-mt-4 w-full bg-rotary-ink text-white">
      <div className="max-w-5xl w-full mx-auto px-4 py-10 sm:py-14 flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <p className="uppercase tracking-[0.2em] text-xs font-bold text-rotary-gold">
            {p.subvencion ? "Subvención en detalle" : "Proyecto en detalle"}
          </p>
          <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight text-balance">
            {p.titulo}
          </h2>
          {p.bajada && <p className="text-white/80 text-lg text-pretty">{p.bajada}</p>}
        </header>

        <div className="flex flex-wrap items-center gap-3">
          {p.subvencion && (
            <span className="rounded-full bg-white/10 border border-white/25 px-5 py-2 text-lg font-bold">
              {p.subvencion}
            </span>
          )}
          {p.montoUsd !== undefined && (
            <span className="text-3xl sm:text-4xl font-extrabold tabular-nums text-rotary-gold">
              {usd(p.montoUsd)}
            </span>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] items-start">
          <div className="rounded-2xl bg-white text-foreground p-6 sm:p-7 flex flex-col gap-4">
            {p.cuerpo.map((parrafo, i) => (
              <p key={i} className="text-pretty leading-relaxed">
                {parrafo}
              </p>
            ))}
          </div>

          {datos.some(([, v]) => v) && (
            <dl className="rounded-2xl bg-white/10 border border-white/15 p-6 flex flex-col gap-4">
              {datos
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs uppercase tracking-wide font-bold text-rotary-gold border-b border-white/20 pb-1 mb-1">
                      {k}
                    </dt>
                    <dd className="font-semibold leading-snug text-pretty">{v}</dd>
                  </div>
                ))}
            </dl>
          )}
        </div>

        {p.fotos.length > 0 && (
          <div className="flex flex-col gap-2">
            <figure className="flex flex-col">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.fotos[0].url}
                alt={p.fotos[0].pie ?? `Proyecto: ${p.titulo}`}
                className="w-full aspect-video object-cover rounded-2xl bg-white/10"
                loading="lazy"
              />
              {p.fotos[0].pie && (
                <figcaption className="pt-2 text-sm text-white/90">{p.fotos[0].pie}</figcaption>
              )}
            </figure>
            {p.fotos.length > 1 && (
              <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {p.fotos.slice(1).map((f) => (
                  <li key={f.url}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={f.url}
                      alt={f.pie ?? `Proyecto: ${p.titulo}`}
                      title={f.pie}
                      className="w-full aspect-square object-cover rounded-xl bg-white/10"
                      loading="lazy"
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {p.contacto && (
          <p className="rounded-2xl bg-rotary-gold text-rotary-ink px-5 py-3 font-bold text-center text-pretty">
            Para saber más, hablá con {p.contacto}
          </p>
        )}
      </div>
    </section>
  );
}

// -------------------------------------------------------- subvenciones

/** La lista corta de las subvenciones aprobadas en el periodo. */
export function PaginaSubvenciones({ e }: { e: Edicion }) {
  return (
    <Pagina id="subvenciones" tono="azul">
      <TituloDePagina
        volanta={`Aprobadas este ${e.lapso}`}
        titulo="Subvenciones aprobadas"
      />
      <p className="text-white/80 -mt-2 text-pretty">
        Cada una se cuenta en detalle cuando esté terminada.
      </p>
      <ul className="flex flex-col gap-2">
        {e.subvenciones.map((s) => (
          <li
            key={s.numero}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-lg font-bold"
          >
            <span className="text-rotary-gold">{s.numero}</span>
            <span aria-hidden className="text-white/40">—</span>
            <span className="font-semibold">{s.club}</span>
            {s.montoUsd !== undefined && (
              <>
                <span aria-hidden className="text-white/40">—</span>
                <span className="tabular-nums">{usd(s.montoUsd)}</span>
              </>
            )}
          </li>
        ))}
      </ul>
    </Pagina>
  );
}

// -------------------------------------------------------------- placas

/**
 * El arte de campania que llega hecho. Va a pagina completa y sin marco:
 * es una pieza terminada, y meterla en una tarjeta la convierte en la
 * ilustracion de otra cosa.
 */
export function PaginaPlaca({ placa }: { placa: Placa }) {
  const imagen = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={placa.imagen} alt={placa.texto} className="w-full" loading="lazy" />
  );
  return (
    <section className="w-full bg-rotary-ink">
      <div className="max-w-3xl mx-auto">
        {placa.enlace ? (
          <a
            href={placa.enlace}
            target="_blank"
            rel="noopener noreferrer"
            className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rotary-gold"
          >
            {imagen}
          </a>
        ) : (
          imagen
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------- contratapa

/** Los links a las otras ediciones, al final de todo. */
export function PaginaOtrasEdiciones({ otras }: { otras: Edicion[] }) {
  return (
    <Pagina id="anteriores" tono="blanca">
      <TituloDePagina sobre="blanco" titulo="Otras ediciones" />
      <ul className="grid gap-3 sm:grid-cols-2">
        {otras.map((x) => (
          <li key={x.slug}>
            <Link
              href={rutaDeEdicion(x)}
              className="block rounded-2xl bg-white border border-rotary-ink/10 p-5 hover:border-rotary-azure transition"
            >
              <span className="text-xs uppercase tracking-widest font-semibold text-rotary-azure">
                N.º {x.numero} · {x.periodo}
              </span>
              <span className="block font-bold text-lg leading-tight mt-1">{x.titulo}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Pagina>
  );
}

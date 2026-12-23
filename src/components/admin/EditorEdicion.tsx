"use client";

import { cloneElement, isValidElement, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useIrAlAviso } from "@/components/admin/AvisoAca";
import { SubirFoto } from "@/components/admin/SubirFoto";
import { RevistaEdicion } from "@/components/informativo/RevistaEdicion";
import type { Edicion } from "@/lib/informativo";
import {
  vistaPrevia,
  type DatosEdicion,
  type IntegranteForm,
  type ProyectoForm,
} from "@/lib/informativo-formulario";
import {
  SECCIONES_REVISTA,
  alternarSeccion,
  escribirEleccion,
  leerEleccion,
  moverSeccion,
  ordenCompleto,
  seccionRevista,
  type SeccionId,
} from "@/lib/informativo-secciones";

/*
 * El formulario que arma una edicion del Informativo.
 *
 * Esta pensado para que lo llene alguien del comite desde el celular, no
 * un editor. Tres decisiones vienen de ahi:
 *
 * 1. **Todo en una pantalla, de arriba abajo, en el orden en que sale
 *    publicado.** Nada de pestañas ni de pasos: el que carga la revista
 *    la esta leyendo mientras la escribe, y con pestañas hay que
 *    acordarse de que hay atras de cada una.
 * 2. **Las fotos suben solas al elegirlas**, y no junto con el guardado.
 *    Mandar el formulario entero con cinco fotos adentro es lo que hace
 *    que el guardado se caiga a los dos minutos y se pierda el texto.
 * 3. **Los numeros no se escriben.** Se sube la planilla de La Fundacion
 *    y la revista los calcula. Si se pudieran escribir a mano, el dia que
 *    alguien tipee un cero de mas no hay con que darse cuenta.
 */

/*
 * Los tipos del formulario viven en lib/informativo-formulario.ts y no
 * aca: la vista previa arma la revista con ellos, y el guardado los
 * vuelve a leer. Tenerlos en el componente obligaba a que la libreria
 * importara la pantalla.
 */
export type { DatosEdicion };

const campo =
  "border border-rotary-ink/15 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rotary-azure w-full";

/**
 * Un campo con su etiqueta y, abajo, la linea que explica para que es.
 *
 * La ayuda va enganchada con `aria-describedby` y **no adentro del
 * label**. Metida adentro pasa a ser parte del nombre del campo, y un
 * lector de pantalla termina anunciando "Titulo, va grande arriba de
 * todo" cada vez que se entra al casillero.
 */
function Campo({
  etiqueta,
  ayuda,
  children,
}: {
  etiqueta: string;
  ayuda?: string;
  children: React.ReactElement<{ id?: string; "aria-describedby"?: string }>;
}) {
  const id = useId();
  const idAyuda = ayuda ? `${id}-ayuda` : undefined;
  const control = isValidElement(children)
    ? cloneElement(children, { id, "aria-describedby": idAyuda })
    : children;

  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={id} className="font-semibold text-rotary-ink/80">
        {etiqueta}
      </label>
      {control}
      {ayuda && (
        <span id={idAyuda} className="text-xs text-rotary-ink/75">
          {ayuda}
        </span>
      )}
    </div>
  );
}

function Bloque({
  titulo,
  explicacion,
  children,
}: {
  titulo: string;
  explicacion?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border border-rotary-ink/15 rounded-xl p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <h2 className="font-extrabold text-rotary-ink">{titulo}</h2>
        {explicacion && <p className="text-sm text-rotary-ink/75">{explicacion}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * La caja de un elemento repetido, con los botones de orden y de baja.
 *
 * Las flechas existen porque el orden de los proyectos es el orden en que
 * salen en la revista, y arrastrar con el dedo en un celular es la clase
 * de gesto que termina borrando lo que se queria mover.
 */
function Item({
  titulo,
  indice,
  total,
  onMover,
  onSacar,
  children,
}: {
  titulo: string;
  indice: number;
  total: number;
  onMover: (desde: number, hacia: number) => void;
  onSacar: (i: number) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-rotary-ink/15 rounded-lg p-3 sm:p-4 flex flex-col gap-3 bg-rotary-ink/[0.02]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-sm text-rotary-ink/75">
          {titulo} {indice + 1}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Subir"
            disabled={indice === 0}
            onClick={() => onMover(indice, indice - 1)}
            className="px-2.5 py-1 rounded border border-rotary-ink/20 text-sm disabled:opacity-30"
          >
            ↑
          </button>
          <button
            type="button"
            aria-label="Bajar"
            disabled={indice === total - 1}
            onClick={() => onMover(indice, indice + 1)}
            className="px-2.5 py-1 rounded border border-rotary-ink/20 text-sm disabled:opacity-30"
          >
            ↓
          </button>
          <button
            type="button"
            onClick={() => onSacar(indice)}
            className="px-3 py-1 rounded border border-red-300 text-red-700 text-xs font-bold hover:bg-red-50"
          >
            Sacar
          </button>
        </div>
      </div>
      {children}
    </div>
  );
}

function Agregar({ texto, onClick }: { texto: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="self-start border-2 border-rotary-azure text-rotary-azure-dark font-bold px-4 py-2 rounded-full text-sm hover:bg-rotary-azure/10"
    >
      {texto}
    </button>
  );
}

export function EditorEdicion({
  inicial,
  guardada,
  equipoInicial,
  puedeImportar,
  puedePublicar,
}: {
  inicial: DatosEdicion;
  /**
   * La edicion como esta en la base. De aca sale lo que el formulario no
   * edita —las filas de la planilla, el corte anterior, el padron— para
   * poder dibujar la revista de al lado con numeros de verdad.
   */
  guardada: Edicion;
  equipoInicial: IntegranteForm[];
  puedeImportar: boolean;
  puedePublicar: boolean;
}) {
  const router = useRouter();
  const [e, setE] = useState<DatosEdicion>(inicial);
  /*
   * El equipo del comite se guarda aparte y con su propio boton: no
   * cuelga de la edicion sino del anio rotario, y guardarlo junto con la
   * revista haria que corregirle una coma a la carta de marzo reescriba
   * las ocho personas del comite.
   */
  const [equipo, setEquipo] = useState<IntegranteForm[]>(equipoInicial);
  /** Cuanto se achica la revista de al lado para que entre en la columna. */
  const [achique, setAchique] = useState(0.55);
  const [verRevista, setVerRevista] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const cajaDelAviso = useIrAlAviso(aviso);
  const [trabajando, setTrabajando] = useState(false);
  /** Lo que el servidor entendio de la planilla, antes de confirmarla. */
  const [revision, setRevision] = useState<null | {
    resumen: {
      clubes: number;
      conAporte: number;
      total: number;
      diferencia: number | null;
      sospechoso: boolean;
      avisos: { tipo: string; detalle: string; fila?: number }[];
    };
    sinMapear: string[];
    archivo: File;
  }>(null);

  const cambiar = (parche: Partial<DatosEdicion>) => setE((v) => ({ ...v, ...parche }));

  /** Mueve un elemento de una lista, para los botones de orden. */
  function mover<T>(lista: T[], desde: number, hacia: number): T[] {
    if (hacia < 0 || hacia >= lista.length) return lista;
    const copia = [...lista];
    const [sacado] = copia.splice(desde, 1);
    copia.splice(hacia, 0, sacado);
    return copia;
  }

  async function pedir(cuerpo: Record<string, unknown>) {
    setError(null);
    setAviso(null);
    setTrabajando(true);
    try {
      const r = await fetch("/api/admin/informativo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setError(datos?.error ?? "No se pudo guardar.");
        return null;
      }
      return datos;
    } catch {
      setError("No se pudo conectar. Fijate la conexión y probá de nuevo.");
      return null;
    } finally {
      setTrabajando(false);
    }
  }

  /** El cuerpo que espera la API, con los textos sueltos ya convertidos. */
  const paraGuardar = () => ({
    numero: e.numero,
    periodo: e.periodo,
    lapso: e.lapso,
    titulo: e.titulo,
    bajada: e.bajada,
    anioRotario: e.anioRotario,
    corte: e.corte,
    fotoTapa: e.fotoTapa,
    fotoTapaPie: e.fotoTapaPie,
    enEstaEdicion: e.enEstaEdicion,
    secciones: e.secciones,
    notas: e.notas,
    proyectos: e.proyectos.map((p) => ({
      ...p,
      // Vacio es "no lo sé", no cero: un proyecto sin monto declarado no
      // es un proyecto de cero dolares.
      montoUsd: p.montoUsd.trim() ? Number(p.montoUsd.replace(",", ".")) : null,
    })),
    subvenciones: e.subvenciones.map((s) => ({
      ...s,
      montoUsd: s.montoUsd.trim() ? Number(s.montoUsd.replace(",", ".")) : null,
    })),
    placas: e.placas,
  });

  async function guardar() {
    const r = await pedir({ op: "guardar", slug: e.slug, edicion: paraGuardar() });
    if (r) {
      setAviso("Guardado.");
      router.refresh();
    }
    return !!r;
  }

  async function publicar(op: "publicar" | "despublicar") {
    // Se guarda primero: publicar lo que esta en la base y no lo que la
    // persona ve en pantalla es la forma de publicar una version vieja
    // sin enterarse.
    if (!(await guardar())) return;
    const r = await pedir({ op, slug: e.slug });
    if (r) {
      cambiar({ estado: op === "publicar" ? "publicada" : "borrador" });
      setAviso(op === "publicar" ? "Publicada. Ya se puede repartir el link." : "Despublicada.");
      router.refresh();
    }
  }

  async function mandarPlanilla(archivo: File, confirmar: boolean) {
    setError(null);
    setAviso(null);
    setTrabajando(true);
    try {
      const cuerpo = new FormData();
      cuerpo.append("archivo", archivo);
      cuerpo.append("slug", e.slug);
      if (confirmar) cuerpo.append("confirmar", "si");
      const r = await fetch("/api/admin/informativo/planilla", { method: "POST", body: cuerpo });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setError(datos?.error ?? "No se pudo leer la planilla.");
        return;
      }
      if (datos.guardado) {
        setRevision(null);
        cambiar({ clubesCargados: datos.resumen.clubes, archivo: archivo.name });
        setAviso(`Listo: ${datos.resumen.clubes} clubes cargados.`);
        router.refresh();
      } else {
        setRevision({ resumen: datos.resumen, sinMapear: datos.sinMapear, archivo });
      }
    } catch {
      setError("No se pudo subir la planilla.");
    } finally {
      setTrabajando(false);
    }
  }

  async function guardarEquipo() {
    const r = await pedir({
      op: "comite",
      anioRotario: e.anioRotario,
      integrantes: equipo.filter((i) => i.nombre.trim()),
    });
    if (r) {
      setAviso("Equipo guardado. Sale en todas las ediciones de este año rotario.");
      router.refresh();
    }
  }

  const usd = (n: number) =>
    n.toLocaleString("es-AR", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

  /** La revista como quedaria si se publicara ahora, con lo que hay escrito. */
  const comoVaQuedando = vistaPrevia(
    guardada,
    e,
    equipo
      .filter((i) => i.nombre.trim())
      .map((i) => ({
        nombre: i.nombre.trim(),
        cargo: i.cargo.trim(),
        subcomite: i.subcomite.trim() || undefined,
        club: i.club.trim() || undefined,
        foto: i.foto.trim() || undefined,
        detalle: i.detalle.trim() || undefined,
      }))
  );

  const eleccion = leerEleccion(e.secciones);
  // El panel lista todas, tambien las sacadas: para volver a poner una
  // hay que poder verla.
  const enOrden = ordenCompleto(eleccion);
  const cambiarSecciones = (x: typeof eleccion) =>
    cambiar({ secciones: escribirEleccion(x) });

  /** Si una sección ya tiene con qué dibujarse. Vacía, no se publica. */
  function tieneAlgo(id: SeccionId): boolean {
    switch (id) {
      case "tapa":
        return true;
      case "carta":
        return e.notas.length > 0;
      case "equipo":
        return equipo.some((i) => i.nombre.trim());
      case "fondos":
      case "podio":
      case "tabla":
      case "cero":
        return e.clubesCargados > 0;
      case "proyectos":
        return e.proyectos.length > 0;
      case "subvenciones":
        return e.subvenciones.length > 0;
      case "placas":
        return e.placas.length > 0;
      case "anteriores":
        return true;
    }
  }

  const laRevista = (
    <RevistaEdicion e={comoVaQuedando} otras={[]} />
  );

  return (
    /*
     * Dos columnas: los campos a la izquierda y la revista armandose a la
     * derecha. La revista se dibuja con el mismo componente que se
     * publica, achicada con `zoom` y no con `scale`: `zoom` achica
     * tambien el lugar que ocupa, asi que el panel no queda con media
     * pantalla en blanco abajo.
     *
     * Se dibuja al ancho de una pantalla grande y despues se achica. Los
     * cortes de Tailwind miran el ancho de la ventana y no el de la
     * columna, asi que una revista metida en una columna angosta se
     * dibujaria apilada como en un celular, que no es lo que se esta
     * por publicar.
     *
     * Debajo de xl no hay lugar para las dos: la revista pasa a abrirse
     * con un boton, arriba de los campos.
     */
    <div className="grid gap-6 xl:grid-cols-2 items-start">
      <div className="flex flex-col gap-5 min-w-0">
      {error && (
        <p
          role="alert"
          className="border-2 border-red-600 bg-red-50 text-red-800 rounded-lg px-4 py-3 text-sm font-semibold"
        >
          {error}
        </p>
      )}
      {aviso && (
        <p ref={cajaDelAviso} className="border-2 border-green-700 bg-green-50 text-green-900 rounded-lg px-4 py-3 text-sm font-semibold">
          {aviso}
        </p>
      )}


      {/* --------------------------------------- las paginas que lleva */}
      <Bloque
        titulo="Las páginas de esta edición"
        explicacion="Qué lleva la revista este mes y en qué orden. Lo que destildás no sale publicado; lo que está vacío tampoco, aunque esté tildado."
      >
        <ul className="flex flex-col gap-1.5">
          {enOrden.map((id, i) => {
            const s = seccionRevista(id);
            const adentro = !eleccion.fuera.includes(id);
            const vacia = !tieneAlgo(id);
            // Una fija no se corre ni empujandola desde al lado, asi que
            // la flecha del vecino se apaga: un boton que no hace nada se
            // lee como que la pantalla se colgo.
            const arribaFija = i > 0 && seccionRevista(enOrden[i - 1]).fija;
            const abajoFija = i < enOrden.length - 1 && seccionRevista(enOrden[i + 1]).fija;
            return (
              <li
                key={id}
                className={`flex items-start gap-3 rounded-lg border px-3 py-2 ${
                  adentro ? "border-rotary-ink/15 bg-white" : "border-rotary-ink/10 bg-rotary-ink/[0.03]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={adentro}
                  disabled={s.fija}
                  onChange={() => cambiarSecciones(alternarSeccion(eleccion, id))}
                  aria-label={`Incluir ${s.nombre}`}
                  className="mt-1 size-4 accent-rotary-azure disabled:opacity-40"
                />
                <div className="flex-1 min-w-0">
                  <p className={`font-bold text-sm ${adentro ? "" : "text-rotary-ink/75"}`}>
                    {s.nombre}
                    {s.fija && (
                      <span className="font-normal text-rotary-ink/75"> · siempre va</span>
                    )}
                    {adentro && vacia && (
                      <span className="font-normal text-amber-700"> · vacía, no se va a ver</span>
                    )}
                  </p>
                  <p className="text-xs text-rotary-ink/75 text-pretty">{s.que}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Subir ${s.nombre}`}
                    disabled={s.fija || i <= 1 || arribaFija}
                    onClick={() => cambiarSecciones(moverSeccion(eleccion, id, -1))}
                    className="px-2.5 py-1 rounded border border-rotary-ink/20 text-sm disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Bajar ${s.nombre}`}
                    disabled={s.fija || i === enOrden.length - 1 || abajoFija}
                    onClick={() => cambiarSecciones(moverSeccion(eleccion, id, 1))}
                    className="px-2.5 py-1 rounded border border-rotary-ink/20 text-sm disabled:opacity-30"
                  >
                    ↓
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        {eleccion.fuera.length > 0 && (
          <button
            type="button"
            onClick={() => cambiar({ secciones: "" })}
            className="self-start text-sm font-semibold text-rotary-azure-dark underline"
          >
            Volver a poner todas
          </button>
        )}
      </Bloque>

      {/* ----------------------------------------------------- la tapa */}
      <Bloque
        titulo="La tapa"
        explicacion="Lo primero que se ve al abrir el link, y lo que aparece cuando se comparte por WhatsApp."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Título" ayuda="Va grande arriba de todo.">
            <input
              value={e.titulo}
              onChange={(x) => cambiar({ titulo: x.target.value })}
              placeholder="Enero: lo que se movió en el primer mes"
              className={campo}
            />
          </Campo>
          <Campo etiqueta="Período" ayuda="Como se lee en la tapa.">
            <input
              value={e.periodo}
              onChange={(x) => cambiar({ periodo: x.target.value })}
              placeholder="Enero de 2027"
              className={campo}
            />
          </Campo>
        </div>

        <Campo etiqueta="Bajada" ayuda="Una o dos líneas que cuentan de qué va esta edición.">
          <textarea
            value={e.bajada}
            onChange={(x) => cambiar({ bajada: x.target.value })}
            rows={2}
            placeholder="Qué aportó cada club en enero y cómo quedó el acumulado del año."
            className={campo}
          />
        </Campo>

        <div className="grid gap-3 sm:grid-cols-3">
          <Campo etiqueta="Número de edición">
            <input
              type="number"
              min={1}
              value={e.numero}
              onChange={(x) => cambiar({ numero: Number(x.target.value) })}
              className={campo}
            />
          </Campo>
          <Campo etiqueta="¿Cubre un mes o un semestre?" ayuda="De acá salen todos los rótulos.">
            <select
              value={e.lapso}
              onChange={(x) => cambiar({ lapso: x.target.value })}
              className={campo}
            >
              <option value="mes">Un mes</option>
              <option value="semestre">Un semestre</option>
              <option value="trimestre">Un trimestre</option>
              <option value="año">Un año</option>
            </select>
          </Campo>
          <Campo etiqueta="Fecha de corte" ayuda="La que declara el informe.">
            <input
              type="date"
              value={e.corte}
              onChange={(x) => cambiar({ corte: x.target.value })}
              className={campo}
            />
          </Campo>
        </div>

        <Campo
          etiqueta="«En esta edición»"
          ayuda="Una línea por renglón. Es el recuadro chico de la tapa."
        >
          <textarea
            value={e.enEstaEdicion}
            onChange={(x) => cambiar({ enEstaEdicion: x.target.value })}
            rows={3}
            placeholder={"Cómo viene la recaudación\nLa escuela de panificación"}
            className={campo}
          />
        </Campo>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-rotary-ink/80">Foto de tapa</span>
            <SubirFoto
              url={e.fotoTapa}
              onCambio={(url) => cambiar({ fotoTapa: url })}
              etiqueta="Subir la foto de tapa"
            />
          </div>
          <Campo
            etiqueta="¿Qué se ve en la foto?"
            ayuda="Para quien usa un lector de pantalla. Sin esto, la foto no existe."
          >
            <input
              value={e.fotoTapaPie ?? ""}
              onChange={(x) => cambiar({ fotoTapaPie: x.target.value })}
              placeholder="Socias del club pintando la escuela"
              className={campo}
            />
          </Campo>
        </div>
      </Bloque>

      {/* -------------------------------------------------- los numeros */}
      <Bloque
        titulo="Los números"
        explicacion="Se suben una vez y la revista arma sola las tablas, los podios, el acumulado y los clubes que todavía no aportaron."
      >
        <p className="text-sm">
          {e.clubesCargados > 0 ? (
            <>
              <strong>{e.clubesCargados} clubes cargados</strong>
              {e.archivo && <span className="text-rotary-ink/75"> · desde {e.archivo}</span>}
            </>
          ) : (
            <span className="text-amber-800 font-semibold">
              Todavía no subiste la planilla. Sin ella la edición no se puede publicar.
            </span>
          )}
        </p>

        {puedeImportar ? (
          <>
            <input
              type="file"
              accept=".xlsx,.csv"
              disabled={trabajando}
              onChange={(x) => {
                const archivo = x.target.files?.[0];
                if (archivo) mandarPlanilla(archivo, false);
                x.target.value = "";
              }}
              className="text-sm"
            />

            {revision && (
              <div className="border-2 border-rotary-azure/40 rounded-lg p-4 flex flex-col gap-3">
                <h3 className="font-extrabold text-rotary-ink">Antes de cargarla, mirá esto</h3>
                <ul className="text-sm flex flex-col gap-1">
                  <li>
                    Reconoció <strong>{revision.resumen.clubes} clubes</strong>, de los cuales{" "}
                    <strong>{revision.resumen.conAporte}</strong> aportaron algo.
                  </li>
                  <li>
                    Suma <strong>{usd(revision.resumen.total)}</strong>
                    {revision.resumen.diferencia !== null && (
                      <> · {usd(revision.resumen.diferencia)} más que el corte anterior</>
                    )}
                  </li>
                </ul>

                {revision.resumen.sospechoso && (
                  <p className="border-2 border-amber-600 bg-amber-50 text-amber-900 rounded px-3 py-2 text-sm font-semibold">
                    El acumulado del año bajó respecto del corte anterior, y eso no debería pasar:
                    el informe suma desde julio. Revisá que sea la planilla del mes correcto antes
                    de confirmar.
                  </p>
                )}

                {revision.sinMapear.length > 0 && (
                  <p className="text-sm">
                    No entendió estas columnas y las ignoró:{" "}
                    <strong>{revision.sinMapear.join(", ")}</strong>.
                  </p>
                )}

                {revision.resumen.avisos.length > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer font-semibold">
                      {revision.resumen.avisos.length} avisos
                    </summary>
                    <ul className="mt-2 flex flex-col gap-1 text-rotary-ink/75">
                      {revision.resumen.avisos.slice(0, 20).map((a, i) => (
                        <li key={i}>
                          {a.fila ? `Fila ${a.fila}: ` : ""}
                          {a.detalle}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={trabajando}
                    onClick={() => mandarPlanilla(revision.archivo, true)}
                    className="bg-rotary-azure text-white font-bold px-5 py-2 rounded-full disabled:opacity-50"
                  >
                    {trabajando ? "Cargando..." : "Cargar estos números"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRevision(null)}
                    className="border border-rotary-ink/25 px-5 py-2 rounded-full font-semibold"
                  >
                    Dejarlo así
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="text-sm text-rotary-ink/75">
            No tenés permiso para subir la planilla. Pedíselo a quien administra el panel.
          </p>
        )}
      </Bloque>

      {/* ---------------------------------------------------- las notas */}
      <Bloque
        titulo="El mensaje del mes"
        explicacion="El texto que escribe el comité. Un renglón en blanco separa párrafos."
      >
        {e.notas.map((nota, i) => (
          <Item
            key={i}
            titulo="Nota"
            indice={i}
            total={e.notas.length}
            onMover={(d, h) => cambiar({ notas: mover(e.notas, d, h) })}
            onSacar={(x) => cambiar({ notas: e.notas.filter((_, j) => j !== x) })}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Título">
                <input
                  value={nota.titulo}
                  onChange={(x) => {
                    const n = [...e.notas];
                    n[i] = { ...nota, titulo: x.target.value };
                    cambiar({ notas: n });
                  }}
                  placeholder="Noviembre: doná esperanza"
                  className={campo}
                />
              </Campo>
              <Campo etiqueta="Bajada">
                <input
                  value={nota.bajada}
                  onChange={(x) => {
                    const n = [...e.notas];
                    n[i] = { ...nota, bajada: x.target.value };
                    cambiar({ notas: n });
                  }}
                  className={campo}
                />
              </Campo>
            </div>
            <Campo etiqueta="El texto">
              <textarea
                value={nota.cuerpo}
                onChange={(x) => {
                  const n = [...e.notas];
                  n[i] = { ...nota, cuerpo: x.target.value };
                  cambiar({ notas: n });
                }}
                rows={10}
                className={campo}
              />
            </Campo>

            <div className="flex flex-col gap-2">
              <span className="font-semibold text-rotary-ink/80 text-sm">Quién la firma</span>
              {nota.firmas.map((f, j) => (
                <div key={j} className="flex flex-wrap gap-2 items-end">
                  <input
                    value={f.nombre}
                    onChange={(x) => {
                      const n = [...e.notas];
                      const firmas = [...nota.firmas];
                      firmas[j] = { ...f, nombre: x.target.value };
                      n[i] = { ...nota, firmas };
                      cambiar({ notas: n });
                    }}
                    placeholder="Nombre y apellido"
                    className={`${campo} flex-1 min-w-[12rem]`}
                  />
                  <input
                    value={f.cargo}
                    onChange={(x) => {
                      const n = [...e.notas];
                      const firmas = [...nota.firmas];
                      firmas[j] = { ...f, cargo: x.target.value };
                      n[i] = { ...nota, firmas };
                      cambiar({ notas: n });
                    }}
                    placeholder="Presidente del Comité"
                    className={`${campo} flex-1 min-w-[12rem]`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const n = [...e.notas];
                      n[i] = { ...nota, firmas: nota.firmas.filter((_, k) => k !== j) };
                      cambiar({ notas: n });
                    }}
                    className="px-3 py-2 rounded border border-red-300 text-red-700 text-xs font-bold"
                  >
                    Sacar
                  </button>
                </div>
              ))}
              <Agregar
                texto="Agregar una firma"
                onClick={() => {
                  const n = [...e.notas];
                  n[i] = { ...nota, firmas: [...nota.firmas, { nombre: "", cargo: "" }] };
                  cambiar({ notas: n });
                }}
              />
            </div>
          </Item>
        ))}
        <Agregar
          texto="Agregar una nota"
          onClick={() =>
            cambiar({
              notas: [...e.notas, { titulo: "", bajada: "", cuerpo: "", firmas: [] }],
            })
          }
        />
      </Bloque>

      {/* ------------------------------------------------ los proyectos */}
      <Bloque
        titulo="Los proyectos"
        explicacion="Lo que el distrito está haciendo con esa plata. Van en el orden en que los pongas."
      >
        {e.proyectos.map((p, i) => {
          const tocar = (parche: Partial<ProyectoForm>) => {
            const lista = [...e.proyectos];
            lista[i] = { ...p, ...parche };
            cambiar({ proyectos: lista });
          };
          return (
            <Item
              key={i}
              titulo="Proyecto"
              indice={i}
              total={e.proyectos.length}
              onMover={(d, h) => cambiar({ proyectos: mover(e.proyectos, d, h) })}
              onSacar={(x) => cambiar({ proyectos: e.proyectos.filter((_, j) => j !== x) })}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Título">
                  <input
                    value={p.titulo}
                    onChange={(x) => tocar({ titulo: x.target.value })}
                    placeholder="Escuela de panificación"
                    className={campo}
                  />
                </Campo>
                <Campo etiqueta="Bajada">
                  <input
                    value={p.bajada}
                    onChange={(x) => tocar({ bajada: x.target.value })}
                    className={campo}
                  />
                </Campo>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Campo etiqueta="N.º de subvención" ayuda="GG, DG o CS, si tiene.">
                  <input
                    value={p.subvencion}
                    onChange={(x) => tocar({ subvencion: x.target.value })}
                    placeholder="GG2456304"
                    className={campo}
                  />
                </Campo>
                <Campo etiqueta="Monto en dólares">
                  <input
                    inputMode="decimal"
                    value={p.montoUsd}
                    onChange={(x) => tocar({ montoUsd: x.target.value })}
                    placeholder="65047"
                    className={campo}
                  />
                </Campo>
                <Campo etiqueta="Tipo de proyecto">
                  <input
                    value={p.tipo}
                    onChange={(x) => tocar({ tipo: x.target.value })}
                    placeholder="Subvención Global"
                    className={campo}
                  />
                </Campo>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Club patrocinador">
                  <input
                    value={p.club}
                    onChange={(x) => tocar({ club: x.target.value })}
                    placeholder="Rotary Club de Neuquén"
                    className={campo}
                  />
                </Campo>
                <Campo etiqueta="Dónde">
                  <input
                    value={p.localidad}
                    onChange={(x) => tocar({ localidad: x.target.value })}
                    placeholder="Neuquén, Neuquén"
                    className={campo}
                  />
                </Campo>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Clubes y distritos que acompañaron" ayuda="Uno por renglón.">
                  <textarea
                    value={p.socios}
                    onChange={(x) => tocar({ socios: x.target.value })}
                    rows={3}
                    className={campo}
                  />
                </Campo>
                <Campo etiqueta="Quiénes integran la comisión" ayuda="Uno por renglón.">
                  <textarea
                    value={p.comision}
                    onChange={(x) => tocar({ comision: x.target.value })}
                    rows={3}
                    className={campo}
                  />
                </Campo>
              </div>

              <Campo etiqueta="Donante corporativo" ayuda="Si una empresa lo acompañó.">
                <input
                  value={p.donante}
                  onChange={(x) => tocar({ donante: x.target.value })}
                  className={campo}
                />
              </Campo>

              <Campo etiqueta="El texto" ayuda="Qué se hizo, a cuánta gente alcanza, qué cambió.">
                <textarea
                  value={p.cuerpo}
                  onChange={(x) => tocar({ cuerpo: x.target.value })}
                  rows={8}
                  className={campo}
                />
              </Campo>

              <Campo
                etiqueta="Para saber más"
                ayuda="Esto se publica en una página abierta a todo el mundo: pensalo antes de poner un teléfono."
              >
                <input
                  value={p.contacto}
                  onChange={(x) => tocar({ contacto: x.target.value })}
                  placeholder="Nombre y apellido · Rotary Club de Neuquén"
                  className={campo}
                />
              </Campo>

              <div className="flex flex-col gap-3">
                <span className="font-semibold text-rotary-ink/80 text-sm">
                  Fotos {p.fotos.length > 0 && <>({p.fotos.length})</>}
                </span>
                <p className="text-xs text-rotary-ink/75 -mt-2">
                  La primera va grande; las demás, en una tira abajo.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {p.fotos.map((f, j) => (
                    <div
                      key={j}
                      className="border border-rotary-ink/15 rounded-lg p-3 flex flex-col gap-2"
                    >
                      <SubirFoto
                        url={f.url || null}
                        alto="h-32"
                        onCambio={(url) => {
                          const fotos = [...p.fotos];
                          if (url === null) tocar({ fotos: fotos.filter((_, k) => k !== j) });
                          else {
                            fotos[j] = { ...f, url };
                            tocar({ fotos });
                          }
                        }}
                      />
                      <input
                        value={f.pie}
                        onChange={(x) => {
                          const fotos = [...p.fotos];
                          fotos[j] = { ...f, pie: x.target.value };
                          tocar({ fotos });
                        }}
                        placeholder="Qué se ve en la foto"
                        className={campo}
                      />
                    </div>
                  ))}
                </div>
                <Agregar
                  texto="Agregar una foto"
                  onClick={() => tocar({ fotos: [...p.fotos, { url: "", pie: "" }] })}
                />
              </div>
            </Item>
          );
        })}
        <Agregar
          texto="Agregar un proyecto"
          onClick={() =>
            cambiar({
              proyectos: [
                ...e.proyectos,
                {
                  titulo: "",
                  bajada: "",
                  subvencion: "",
                  montoUsd: "",
                  tipo: "",
                  club: "",
                  localidad: "",
                  socios: "",
                  donante: "",
                  comision: "",
                  cuerpo: "",
                  contacto: "",
                  fotos: [],
                },
              ],
            })
          }
        />
      </Bloque>

      {/* --------------------------------------------- las subvenciones */}
      <Bloque
        titulo="Subvenciones aprobadas"
        explicacion="La lista corta de lo que Rotary aprobó este período. El detalle de cada una viene cuando esté terminada."
      >
        {e.subvenciones.map((s, i) => (
          <div key={i} className="flex flex-wrap gap-2 items-end">
            <input
              value={s.numero}
              onChange={(x) => {
                const l = [...e.subvenciones];
                l[i] = { ...s, numero: x.target.value };
                cambiar({ subvenciones: l });
              }}
              placeholder="GG2580215"
              className={`${campo} flex-1 min-w-[9rem]`}
            />
            <input
              value={s.club}
              onChange={(x) => {
                const l = [...e.subvenciones];
                l[i] = { ...s, club: x.target.value };
                cambiar({ subvenciones: l });
              }}
              placeholder="Rotary Club de..."
              className={`${campo} flex-1 min-w-[12rem]`}
            />
            <input
              inputMode="decimal"
              value={s.montoUsd}
              onChange={(x) => {
                const l = [...e.subvenciones];
                l[i] = { ...s, montoUsd: x.target.value };
                cambiar({ subvenciones: l });
              }}
              placeholder="30685"
              className={`${campo} w-32`}
            />
            <button
              type="button"
              onClick={() => cambiar({ subvenciones: e.subvenciones.filter((_, j) => j !== i) })}
              className="px-3 py-2 rounded border border-red-300 text-red-700 text-xs font-bold"
            >
              Sacar
            </button>
          </div>
        ))}
        <Agregar
          texto="Agregar una subvención"
          onClick={() =>
            cambiar({ subvenciones: [...e.subvenciones, { numero: "", club: "", montoUsd: "" }] })
          }
        />
      </Bloque>

      {/* --------------------------------------------------- las placas */}
      <Bloque
        titulo="Placas de campaña"
        explicacion="El arte que manda Rotary o la Fundación y se publica tal cual."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {e.placas.map((p, i) => (
            <div key={i} className="border border-rotary-ink/15 rounded-lg p-3 flex flex-col gap-2">
              <SubirFoto
                url={p.imagen || null}
                alto="h-48"
                etiqueta="Subir la placa"
                onCambio={(url) => {
                  if (url === null) cambiar({ placas: e.placas.filter((_, j) => j !== i) });
                  else {
                    const l = [...e.placas];
                    l[i] = { ...p, imagen: url };
                    cambiar({ placas: l });
                  }
                }}
              />
              <input
                value={p.texto}
                onChange={(x) => {
                  const l = [...e.placas];
                  l[i] = { ...p, texto: x.target.value };
                  cambiar({ placas: l });
                }}
                placeholder="Qué dice la placa"
                className={campo}
              />
              <input
                value={p.enlace}
                onChange={(x) => {
                  const l = [...e.placas];
                  l[i] = { ...p, enlace: x.target.value };
                  cambiar({ placas: l });
                }}
                placeholder="A dónde lleva (opcional)"
                className={campo}
              />
            </div>
          ))}
        </div>
        <Agregar
          texto="Agregar una placa"
          onClick={() => cambiar({ placas: [...e.placas, { imagen: "", texto: "", enlace: "" }] })}
        />
      </Bloque>


      {/* --------------------------------------------- el equipo del comite */}
      <Bloque
        titulo="El equipo del comité"
        explicacion="Quiénes lo integran este año rotario. No cuelga de esta edición: sale en todas las del año, así no hay que cargar las mismas personas cada mes. Por eso tiene su propio botón de guardar."
      >
        {equipo.map((i, indice) => {
          const tocar = (parche: Partial<IntegranteForm>) =>
            setEquipo((v) => v.map((x, j) => (j === indice ? { ...x, ...parche } : x)));
          return (
            <Item
              key={indice}
              titulo="Integrante"
              indice={indice}
              total={equipo.length}
              onMover={(desde, hacia) => setEquipo((v) => mover(v, desde, hacia))}
              onSacar={(x) => setEquipo((v) => v.filter((_, j) => j !== x))}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Nombre y apellido">
                  <input
                    value={i.nombre}
                    onChange={(x) => tocar({ nombre: x.target.value })}
                    className={campo}
                  />
                </Campo>
                <Campo
                  etiqueta="Cargo"
                  ayuda="Como se lee en la revista. Se puede dejar vacío si ya lo dice el subcomité."
                >
                  <input
                    value={i.cargo}
                    onChange={(x) => tocar({ cargo: x.target.value })}
                    placeholder="Presidente del comité"
                    className={campo}
                  />
                </Campo>
                <Campo
                  etiqueta="Subcomité"
                  ayuda="Los que comparten subcomité salen juntos, bajo ese título. Vacío es la conducción del comité, que va arriba."
                >
                  <input
                    value={i.subcomite}
                    onChange={(x) => tocar({ subcomite: x.target.value })}
                    placeholder="Subcomité de Subvenciones"
                    className={campo}
                  />
                </Campo>
                <Campo etiqueta="Club">
                  <input
                    value={i.club}
                    onChange={(x) => tocar({ club: x.target.value })}
                    placeholder="Rotary Club de Neuquén"
                    className={campo}
                  />
                </Campo>
                <Campo etiqueta="Una línea más" ayuda="A qué clubes acompaña, o de qué se ocupa.">
                  <input
                    value={i.detalle}
                    onChange={(x) => tocar({ detalle: x.target.value })}
                    className={campo}
                  />
                </Campo>
              </div>
              <Campo etiqueta="Foto" ayuda="Se recorta redonda. Sin foto van las iniciales.">
                <SubirFoto
                  url={i.foto || null}
                  onCambio={(url) => tocar({ foto: url ?? "" })}
                  alto="h-28"
                />
              </Campo>
            </Item>
          );
        })}
        <div className="flex flex-wrap items-center gap-2">
          <Agregar
            texto="Agregar a alguien"
            onClick={() =>
              setEquipo((v) => [
                ...v,
                { nombre: "", cargo: "", subcomite: "", club: "", foto: "", detalle: "" },
              ])
            }
          />
          <button
            type="button"
            disabled={trabajando}
            onClick={guardarEquipo}
            className="bg-rotary-azure text-white font-bold px-5 py-2 rounded-full text-sm hover:bg-rotary-azure-dark disabled:opacity-50"
          >
            Guardar el equipo
          </button>
        </div>
      </Bloque>

      {/* --------------------------------------------------- los botones */}
      <div className="sticky bottom-0 bg-white/95 backdrop-blur border-t border-rotary-ink/15 py-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={trabajando}
          onClick={guardar}
          className="bg-rotary-azure text-white font-bold px-6 py-2.5 rounded-full hover:bg-rotary-azure-dark disabled:opacity-50"
        >
          {trabajando ? "Guardando..." : "Guardar"}
        </button>

        {/*
         * La vista previa abre en otra pestaña y pasa por la misma pagina
         * que ve el distrito, no por una pantalla parecida: una vista
         * previa que se dibuja distinto de lo que se publica no sirve
         * para decidir si publicar.
         */}
        <a
          href={`/admin/informativo/${e.slug}/vista`}
          target="_blank"
          rel="noopener noreferrer"
          className="border-2 border-rotary-azure text-rotary-azure-dark font-bold px-6 py-2.5 rounded-full hover:bg-rotary-azure/10"
        >
          Ver cómo queda
        </a>

        {puedePublicar &&
          (e.estado === "publicada" ? (
            <button
              type="button"
              disabled={trabajando}
              onClick={() => publicar("despublicar")}
              className="border-2 border-amber-600 text-amber-800 font-bold px-6 py-2.5 rounded-full hover:bg-amber-50 disabled:opacity-50"
            >
              Despublicar
            </button>
          ) : (
            <button
              type="button"
              disabled={trabajando}
              onClick={() => publicar("publicar")}
              className="bg-rotary-gold text-rotary-ink font-bold px-6 py-2.5 rounded-full hover:brightness-95 disabled:opacity-50"
            >
              Publicar
            </button>
          ))}

        <span className="text-sm text-rotary-ink/75 ml-auto">
          {e.estado === "publicada" ? "Publicada" : "Borrador"}
        </span>
      </div>
      </div>

      {/* ------------------------------------- la revista, al lado */}
      <aside className="hidden xl:flex flex-col gap-2 sticky top-4 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="font-bold text-sm text-rotary-ink/75">
            Cómo va quedando
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Achicar la vista previa"
              disabled={achique <= 0.4}
              onClick={() => setAchique((z) => Math.round((z - 0.15) * 100) / 100)}
              className="px-2.5 py-1 rounded border border-rotary-ink/20 text-sm disabled:opacity-30"
            >
              −
            </button>
            <span className="text-xs text-rotary-ink/75 tabular-nums w-10 text-center">
              {Math.round(achique * 100)}%
            </span>
            <button
              type="button"
              aria-label="Agrandar la vista previa"
              disabled={achique >= 1}
              onClick={() => setAchique((z) => Math.round((z + 0.15) * 100) / 100)}
              className="px-2.5 py-1 rounded border border-rotary-ink/20 text-sm disabled:opacity-30"
            >
              +
            </button>
          </div>
        </div>
        <div className="h-[calc(100vh-8rem)] overflow-y-auto overflow-x-hidden rounded-xl border border-rotary-ink/15 bg-white">
          <div className="w-[1180px]" style={{ zoom: achique }}>
            {laRevista}
          </div>
        </div>
        <p className="text-xs text-rotary-ink/75 text-pretty">
          Es la misma pantalla que ve el distrito, con lo que hay escrito acá y todavía sin
          guardar. Los números salen de la planilla cargada.
        </p>
      </aside>

      {/* En pantalla chica no entran las dos: se abre y se cierra. */}
      <div className="xl:hidden flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setVerRevista((v) => !v)}
          className="self-start border-2 border-rotary-azure text-rotary-azure-dark font-bold px-5 py-2 rounded-full text-sm hover:bg-rotary-azure/10"
        >
          {verRevista ? "Cerrar la revista" : "Ver cómo va quedando"}
        </button>
        {verRevista && (
          <div className="rounded-xl border border-rotary-ink/15 overflow-hidden bg-white">
            {laRevista}
          </div>
        )}
      </div>
    </div>
  );
}

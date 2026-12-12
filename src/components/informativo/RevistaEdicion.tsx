/*
 * Una edicion del Informativo, dibujada como revista.
 *
 * Vive aca y no adentro de la pagina porque lo usan tres rutas: la
 * publica —/informativo/<corte>—, la vista previa del panel, que ademas
 * muestra borradores, y el formulario, que lo dibuja al lado mientras
 * alguien escribe.
 *
 * Que sea el mismo componente no es comodidad: una vista previa que se
 * dibuja distinto de lo que se publica no sirve para decidir si publicar.
 *
 * Este archivo no maqueta nada: **arma la lista de paginas y las pone en
 * orden**. El dibujo de cada una esta en PaginasRevista.tsx. Que paginas
 * van, en que orden y cuales se sacaron sale de informativo-secciones.ts,
 * que lee lo que eligio quien arma la revista en el panel.
 */

import {
  Pagina,
  PaginaEnCero,
  PaginaEquipo,
  PaginaNota,
  PaginaNumeros,
  PaginaOtrasEdiciones,
  PaginaPlaca,
  PaginaPodio,
  PaginaProyecto,
  PaginaSubvenciones,
  PaginaTabla,
  Tapa,
} from "@/components/informativo/PaginasRevista";
import { sinAportar, tablaDe, type Edicion } from "@/lib/informativo";
import {
  leerEleccion,
  paginasDeLaRevista,
  type SeccionId,
} from "@/lib/informativo-secciones";

/**
 * Si una seccion elegida tiene algo que mostrar.
 *
 * Una pagina elegida pero vacia no se dibuja: un titulo con nada abajo se
 * lee como que algo se rompio. La tabla y el podio dependen de que la
 * planilla este cargada, no de que alguien escriba.
 */
function hayContenido(e: Edicion, id: SeccionId): boolean {
  const hayPlanilla = e.informe.filas.length > 0;
  switch (id) {
    case "tapa":
      return true;
    case "carta":
      return e.notas.length > 0;
    case "equipo":
      return (e.equipo?.length ?? 0) > 0;
    case "fondos":
      return hayPlanilla;
    case "podio":
      return hayPlanilla;
    case "tabla":
      return hayPlanilla && tablaDe(e).length > 0;
    case "cero":
      return hayPlanilla && sinAportar(e).length > 0;
    case "proyectos":
      return e.proyectos.length > 0;
    case "subvenciones":
      return e.subvenciones.length > 0;
    case "placas":
      return e.placas.length > 0;
    case "anteriores":
      return false; // Lo decide la pagina: depende de cuantas otras haya.
  }
}

/** Como se llama cada pagina en el indice de la tapa. */
function enElIndice(e: Edicion, id: SeccionId): [string, string][] {
  switch (id) {
    case "carta":
      return e.notas.map((n) => [`#${n.slug}`, n.titulo]);
    case "equipo":
      return [["#equipo", "El comité"]];
    case "fondos":
      return [["#numeros", `El ${e.lapso} en números`]];
    case "podio":
      return [["#podio", "Mayores donantes"]];
    case "tabla":
      return [["#clubes", "Club por club"]];
    case "cero":
      return [["#faltan", "Todavía en cero"]];
    case "proyectos":
      return e.proyectos.map((p) => [`#${p.slug}`, p.titulo]);
    case "subvenciones":
      return [["#subvenciones", "Subvenciones aprobadas"]];
    default:
      return [];
  }
}

export function RevistaEdicion({ e, otras }: { e: Edicion; otras: Edicion[] }) {
  const eleccion = leerEleccion(e.secciones);
  const paginas = paginasDeLaRevista(eleccion, (id) =>
    id === "anteriores" ? otras.length > 0 : hayContenido(e, id)
  );
  const indice = paginas.flatMap((id) => enElIndice(e, id));

  return (
    <div className="flex-1 flex flex-col">
      {e.esMuestra && (
        <p className="bg-rotary-gold text-rotary-ink px-4 py-2.5 text-center text-sm font-semibold">
          Edición de muestra: los montos son inventados. Sirve para ver cómo queda la revista
          hasta que llegue el primer informe del distrito.
        </p>
      )}

      {paginas.map((id) => {
        switch (id) {
          case "tapa":
            return <Tapa key={id} e={e} indice={indice} />;
          case "carta":
            return e.notas.map((n) => <PaginaNota key={n.slug} nota={n} />);
          case "equipo":
            return (
              <PaginaEquipo key={id} gente={e.equipo ?? []} anio={e.informe.anioRotario} />
            );
          case "fondos":
            return <PaginaNumeros key={id} e={e} />;
          case "podio":
            return <PaginaPodio key={id} e={e} />;
          case "tabla":
            return <PaginaTabla key={id} e={e} />;
          case "cero":
            return <PaginaEnCero key={id} e={e} />;
          case "proyectos":
            return e.proyectos.map((p) => <PaginaProyecto key={p.slug} p={p} />);
          case "subvenciones":
            return <PaginaSubvenciones key={id} e={e} />;
          case "placas":
            return e.placas.map((placa) => <PaginaPlaca key={placa.imagen} placa={placa} />);
          case "anteriores":
            return <PaginaOtrasEdiciones key={id} otras={otras} />;
        }
      })}

      {/*
       * Una edicion sin una sola pagina cargada no puede quedar en
       * blanco: la vista previa del panel se abre asi el primer dia, y
       * una pantalla vacia se lee como que el formulario no guardo.
       */}
      {paginas.length <= 1 && (
        <Pagina tono="blanca">
          <p className="text-foreground/60 text-center text-pretty">
            Esta edición todavía no tiene páginas cargadas. Cargá la planilla de La Fundación o
            escribí la carta del comité y van a aparecer acá.
          </p>
        </Pagina>
      )}
    </div>
  );
}

"use client";

import { PERMISOS, PLANTILLAS, SECCIONES, type Permiso } from "@/lib/permisos";
import { CopyButton } from "@/components/CopyButton";

/*
 * El formulario de permisos: las casillas y a que quedan acotadas.
 *
 * La parte que cuesta entender de un sistema de permisos no es la lista
 * de casillas, es el alcance. Por eso se dibuja por seccion y no por
 * permiso: todos los permisos de ventas comparten "¿de que campaña?" y
 * todos los de socios comparten "¿de que club?". Preguntarlo una vez por
 * seccion es una pregunta; preguntarlo una vez por casilla son seis
 * preguntas iguales y la garantia de que dos queden distintas sin que
 * nadie se de cuenta.
 *
 * Las plantillas de arriba solo tildan casillas. Lo que se guarda es
 * siempre la lista resultante, asi que se puede elegir una y despues
 * corregirla.
 */

/** Lo que el formulario maneja: por seccion, que permisos y sobre que. */
export type EstadoPermisos = {
  /** Los permisos tildados. */
  marcados: Set<Permiso>;
  /**
   * Por tipo de alcance, los valores elegidos. Vacio quiere decir "todo":
   * es el caso normal y el que no hay que explicar.
   */
  alcances: { campania: string[]; club: string[] };
};

export const estadoVacio = (): EstadoPermisos => ({
  marcados: new Set(),
  alcances: { campania: [], club: [] },
});

/**
 * Pasa el estado del formulario a lo que entiende la API.
 *
 * Un permiso sin alcance elegido va con "*"; con alcances elegidos va una
 * concesion por valor, porque es asi como se guarda: una fila por permiso
 * y alcance. Un permiso que no admite alcance va siempre con "*", aunque
 * la seccion tenga valores elegidos: "importar el padron" acotado a un
 * club no querria decir nada.
 */
export function aConcesiones(
  estado: EstadoPermisos
): { permiso: Permiso; alcance: string }[] {
  const salida: { permiso: Permiso; alcance: string }[] = [];

  for (const permiso of estado.marcados) {
    const tipo = PERMISOS[permiso].alcance;
    const valores = tipo ? estado.alcances[tipo] : [];

    if (!tipo || valores.length === 0) {
      salida.push({ permiso, alcance: "*" });
      continue;
    }
    for (const valor of valores) {
      salida.push({ permiso, alcance: `${tipo}:${valor}` });
    }
  }
  return salida;
}

/** Lee lo guardado y lo vuelve al estado del formulario. */
export function desdeConcesiones(
  concesiones: { permiso: string; alcance: string }[]
): EstadoPermisos {
  const estado = estadoVacio();

  for (const c of concesiones) {
    if (!(c.permiso in PERMISOS)) continue;
    estado.marcados.add(c.permiso as Permiso);
    if (c.alcance === "*") continue;

    const [tipo, valor] = c.alcance.split(":");
    if ((tipo === "campania" || tipo === "club") && valor) {
      if (!estado.alcances[tipo].includes(valor)) estado.alcances[tipo].push(valor);
    }
  }
  return estado;
}

/** Un resumen en una linea, para la tarjeta de cada persona. */
export function resumirPermisos(
  concesiones: { permiso: string; alcance: string }[]
): string {
  if (concesiones.length === 0) return "Sin permisos: entra y no ve nada.";
  if (concesiones.length === Object.keys(PERMISOS).length) {
    return "Todos los permisos del distrito.";
  }

  const porSeccion = new Map<string, number>();
  for (const c of concesiones) {
    const seccion = SECCIONES.find((s) => s.permisos.includes(c.permiso as Permiso));
    if (!seccion) continue;
    porSeccion.set(seccion.titulo, (porSeccion.get(seccion.titulo) ?? 0) + 1);
  }
  return [...porSeccion.keys()].join(" · ");
}

export function EditorPermisos({
  estado,
  onCambio,
  campanias,
  clubes,
}: {
  estado: EstadoPermisos;
  onCambio: (nuevo: EstadoPermisos) => void;
  campanias: { slug: string; nombre: string }[];
  clubes: string[];
}) {
  // El estado trae un Set, que React no ve cambiar si se lo muta: cada
  // cambio arma uno nuevo.
  const conMarcados = (marcados: Set<Permiso>): EstadoPermisos => ({
    marcados,
    alcances: estado.alcances,
  });

  function alternar(permiso: Permiso) {
    const marcados = new Set(estado.marcados);
    if (marcados.has(permiso)) marcados.delete(permiso);
    else marcados.add(permiso);
    onCambio(conMarcados(marcados));
  }

  function aplicarPlantilla(id: string) {
    const plantilla = PLANTILLAS.find((p) => p.id === id);
    if (!plantilla) return;
    onCambio({
      marcados: new Set(plantilla.permisos),
      // La plantilla no elige la campaña ni el club: eso se tilda abajo,
      // porque depende de a quien se la estan dando.
      alcances: estado.alcances,
    });
  }

  function alternarAlcance(tipo: "campania" | "club", valor: string) {
    const actuales = estado.alcances[tipo];
    const nuevos = actuales.includes(valor)
      ? actuales.filter((v) => v !== valor)
      : [...actuales, valor];
    onCambio({
      marcados: estado.marcados,
      alcances: { ...estado.alcances, [tipo]: nuevos },
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {/* --------------------------------------------------- plantillas */}
      <div className="flex flex-col gap-2">
        <span className="text-sm font-bold text-rotary-ink">
          Empezar desde una plantilla
        </span>
        <div className="flex flex-wrap gap-2">
          {PLANTILLAS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => aplicarPlantilla(p.id)}
              title={p.detalle}
              className="text-xs font-semibold border border-rotary-azure/40 text-rotary-azure rounded-full px-3 py-1.5 hover:bg-rotary-azure/10 transition-colors"
            >
              {p.nombre}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onCambio(conMarcados(new Set()))}
            className="text-xs font-semibold border border-rotary-ink/20 text-rotary-ink/60 rounded-full px-3 py-1.5 hover:bg-rotary-ink/5 transition-colors"
          >
            Destildar todo
          </button>
        </div>
      </div>

      {/* --------------------------------------------------- secciones */}
      {SECCIONES.map((seccion) => {
        // El tipo de alcance de la seccion: el de sus permisos que lo
        // admiten. Si ninguno lo admite, no se pregunta.
        const tipo = seccion.permisos
          .map((p) => PERMISOS[p].alcance)
          .find((a): a is "campania" | "club" => a !== null);

        const hayAlgoTildado = seccion.permisos.some((p) => estado.marcados.has(p));

        return (
          <fieldset
            key={seccion.id}
            className="border border-rotary-ink/10 rounded-lg p-4 flex flex-col gap-3"
          >
            <legend className="text-sm font-bold text-rotary-ink px-1">
              {seccion.titulo}
            </legend>

            <div className="flex flex-col gap-2">
              {seccion.permisos.map((permiso) => {
                const d = PERMISOS[permiso];
                return (
                  <label key={permiso} className="flex items-start gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={estado.marcados.has(permiso)}
                      onChange={() => alternar(permiso)}
                      className="mt-1 size-4 accent-rotary-azure shrink-0"
                    />
                    <span className="flex flex-col">
                      <span className="font-semibold text-rotary-ink flex items-center gap-2 flex-wrap">
                        {d.etiqueta}
                        {"delicado" in d && d.delicado && (
                          <span className="text-[10px] uppercase tracking-wide font-bold bg-amber-100 text-amber-800 rounded-full px-2 py-0.5">
                            delicado
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-rotary-ink/60">{d.detalle}</span>
                    </span>
                  </label>
                );
              })}
            </div>

            {/* ------------------------------------------- el alcance */}
            {tipo && hayAlgoTildado && (
              <div className="border-t border-rotary-ink/10 pt-3 flex flex-col gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-rotary-ink/60">
                  {tipo === "campania" ? "¿De qué campañas?" : "¿De qué clubes?"}
                </span>

                {estado.alcances[tipo].length === 0 ? (
                  <p className="text-xs text-rotary-ink/60">
                    Sin tildar ninguno:{" "}
                    <strong className="text-rotary-ink">
                      {tipo === "campania"
                        ? "todas las campañas, las que vengan incluidas."
                        : "todos los clubes del distrito."}
                    </strong>
                  </p>
                ) : (
                  <p className="text-xs text-rotary-ink/60">
                    Solo {estado.alcances[tipo].length}{" "}
                    {tipo === "campania" ? "campaña(s)" : "club(es)"}. Destildá todo
                    para dar acceso a {tipo === "campania" ? "todas" : "todos"}.
                  </p>
                )}

                <div
                  className={`flex flex-wrap gap-1.5 ${
                    tipo === "club" ? "max-h-44 overflow-y-auto" : ""
                  }`}
                >
                  {(tipo === "campania"
                    ? campanias.map((c) => ({ valor: c.slug, texto: c.nombre }))
                    : clubes.map((c) => ({ valor: c, texto: c }))
                  ).map(({ valor, texto }) => {
                    const elegido = estado.alcances[tipo].includes(valor);
                    return (
                      <button
                        key={valor}
                        type="button"
                        onClick={() => alternarAlcance(tipo, valor)}
                        aria-pressed={elegido}
                        className={`text-xs rounded-full px-2.5 py-1 border transition-colors ${
                          elegido
                            ? "bg-rotary-azure text-white border-rotary-azure font-bold"
                            : "border-rotary-ink/20 text-rotary-ink/70 hover:bg-rotary-ink/5"
                        }`}
                      >
                        {texto}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}

/**
 * La clave provisoria, para mostrarla una sola vez.
 *
 * Se muestra grande y con un boton de copiar porque es el unico momento
 * en que existe: no se guarda en ningun lado y no se puede volver a ver.
 * Si alguien cierra esta pantalla sin copiarla, hay que resetearla otra
 * vez, y eso esta bien: es lo que evita que una clave quede dando vueltas
 * en una base de datos.
 */
export function ClaveProvisoriaCartel({
  clave,
  nombre,
  onCerrar,
}: {
  clave: string;
  nombre: string;
  onCerrar: () => void;
}) {
  return (
    <div
      role="alert"
      className="border-2 border-green-600 bg-green-50 rounded-xl p-4 flex flex-col gap-2"
    >
      <span className="font-bold text-green-900">
        Contraseña provisoria de {nombre}
      </span>
      <div className="flex items-center flex-wrap gap-1">
        <code className="text-xl font-mono font-bold tracking-wider text-rotary-ink bg-white border border-green-600/30 rounded-lg px-3 py-1.5">
          {clave}
        </code>
        <CopyButton value={clave} label="Copiar la contraseña provisoria" />
      </div>
      <p className="text-sm text-green-900/80">
        Pasásela por un medio que no sea público. Al entrar va a tener que
        elegir una propia, y hasta que lo haga no puede usar el panel.{" "}
        <strong>Esta pantalla es la única vez que se ve:</strong> si se pierde,
        hay que resetearla de nuevo.
      </p>
      <button
        type="button"
        onClick={onCerrar}
        className="self-start text-sm font-bold text-green-900 underline"
      >
        Ya la copié
      </button>
    </div>
  );
}

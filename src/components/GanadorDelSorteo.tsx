import type { GanadorPublicado } from "@/lib/sorteos";

/*
 * El ganador, en la pagina de la campaña.
 *
 * Un solo componente para las tres paginas de campaña —el PolioPlus, la
 * camiseta y el molde de /bono/<slug>— porque lo que se publica es lo
 * mismo en las tres y lo que no puede pasar es que una diga el numero y
 * otra, ademas, el apellido completo.
 *
 * **Va el numero y el nombre de pila**, nada mas: "Ganó el 347 · María
 * G.". Alcanza para que el ganador se reconozca y para que el que compro
 * en el mismo club sepa de quien se habla, y no deja el nombre completo
 * de una persona en una pagina que indexa Google. Al ganador se le avisa
 * por WhatsApp desde el panel, que es como se avisa de verdad.
 */
export function GanadorDelSorteo({
  ganador,
  fondo,
  texto,
  acento,
}: {
  ganador: GanadorPublicado;
  /** Los colores de la campaña, para que no parezca pegado de otro sitio. */
  fondo: string;
  texto: string;
  acento: string;
}) {
  return (
    <section
      aria-labelledby="ganador"
      className="w-full"
      style={{ background: fondo, color: texto }}
    >
      <div className="max-w-3xl w-full mx-auto px-4 py-8 sm:py-10 flex flex-col items-center gap-3 text-center">
        <h2
          id="ganador"
          className="text-sm font-bold uppercase tracking-wide opacity-80"
        >
          Ya se sorteó
        </h2>

        <p className="text-3xl sm:text-5xl font-extrabold leading-tight">
          Ganó el{" "}
          <span style={{ color: acento }}>{ganador.numero}</span>
        </p>

        {ganador.ganador ? (
          <p className="text-xl sm:text-2xl font-extrabold">{ganador.ganador}</p>
        ) : (
          /*
           * Pasa, y hay que decirlo: en una rifa que no vendio todo, el
           * numero que sale puede no tener dueño. Callarlo deja la pagina
           * diciendo un numero sin explicar por que no hay nombre, y el
           * que compro cerca de ese numero se queda preguntando.
           */
          <p className="text-base sm:text-lg opacity-85">
            Ese número no se había vendido.
          </p>
        )}

        <p className="text-sm opacity-70">
          Sorteado el {ganador.fecha} por {ganador.comoSeSorteo}.
        </p>
      </div>
    </section>
  );
}

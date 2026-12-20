import Link from "next/link";

/*
 * La linea de "subir un nivel", arriba de una pantalla que cuelga de
 * otra.
 *
 * La barra de arriba es plana: siete secciones y ningun desplegable, asi
 * que lo que cuelga de una seccion —el comite adentro de Rotary, una
 * edicion adentro del Informativo— no tiene en la barra de donde
 * colgarse. Estando adentro, la barra ilumina "Rotary" y nada mas: no
 * dice que hay un nivel intermedio ni como volver a el.
 *
 * El boton de atras del navegador no reemplaza esto: casi todo el que
 * entra llega por un link de WhatsApp directo a la pantalla de adentro,
 * asi que esa es la primera de su historial y atras no hay nada.
 *
 * Va pegada arriba de la pantalla y no adentro del contenido, por lo
 * mismo que la segunda linea de Rotashop: asi queda siempre en el mismo
 * lugar y no hay que buscarla abajo de todo. Es un solo link y no una
 * miga completa ("Inicio › Rotary › Comite"): con siete secciones planas
 * el camino tiene dos escalones, y el que falta —la portada— ya esta en
 * la barra como "Inicio".
 */
export function VolverA({ href, texto }: { href: string; texto: string }) {
  return (
    <nav aria-label="Volver" className="bg-white border-b border-rotary-ink/10">
      <div className="max-w-5xl mx-auto px-4 py-2.5">
        <Link
          href={href}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-rotary-azure hover:underline"
        >
          <span aria-hidden>←</span>
          {texto}
        </Link>
      </div>
    </nav>
  );
}

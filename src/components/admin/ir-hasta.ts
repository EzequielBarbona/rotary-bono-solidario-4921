/**
 * Lleva la pantalla hasta un elemento del panel.
 *
 * Existe aparte porque lo necesitan dos cosas distintas por el mismo
 * motivo: abrir el formulario de edicion (`useIrAlFormulario`) y avisar
 * de un error (`AvisoAca`). Lo que no es obvio y hay que hacer en los
 * dos lados es **descontar la barra del panel**, que es `sticky`: sin
 * eso el destino queda tapado abajo de las solapas, y a 375 px esa
 * barra son dos renglones, asi que el numero no se puede escribir a
 * mano. Se lee del DOM (`[data-barra-panel]` en NavAdmin).
 */
export function irHasta(destino: HTMLElement, aire = 12) {
  const barra = document.querySelector<HTMLElement>("[data-barra-panel]");
  const tapa = barra ? barra.offsetHeight : 0;
  const arriba = destino.getBoundingClientRect().top + window.scrollY - tapa - aire;

  window.scrollTo({
    top: Math.max(0, arriba),
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
}

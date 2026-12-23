/*
 * Un campo de formulario con el nombre arriba.
 *
 * El nombre no va como `placeholder`: desaparece apenas se escribe, y el
 * que se distrae a la mitad ya no sabe que le estaban pidiendo.
 */
export const CLASE_CAMPO =
  "w-full min-w-0 bg-white border border-rotary-ink/20 rounded-xl px-3 py-3 text-base font-normal focus:outline-none focus:ring-2 focus:ring-rotary-azure";

export function Campo({
  titulo,
  ayuda,
  children,
}: {
  titulo: string;
  ayuda?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold text-rotary-ink">
      {titulo}
      {children}
      {ayuda && <span className="font-normal text-rotary-ink/75">{ayuda}</span>}
    </label>
  );
}

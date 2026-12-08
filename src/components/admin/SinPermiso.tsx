import Link from "next/link";

/*
 * El cartel de una seccion para la que la persona no tiene permiso.
 *
 * Reemplaza al de "esta seccion es del distrito", que decia una sola cosa
 * porque antes habia una sola razon posible: haber entrado con la clave
 * de una campaña. Con permisos por seccion las razones son varias —no
 * tiene el padron, no tiene la difusion, no tiene el Informativo— y el
 * cartel tiene que poder decir cual.
 *
 * La barra de arriba ya no ofrece el link de una seccion que no se puede
 * abrir, pero la URL se escribe a mano y un link viejo queda en el
 * historial: entonces hay que encontrar esto, y no los datos.
 *
 * Dice **que** falta y no **a quien pedirselo**, porque eso cambia segun
 * el club y el año, y un cartel que nombra a alguien que ya no esta es
 * peor que uno que no nombra a nadie.
 */
export function SinPermiso({
  seccion,
  detalle,
}: {
  /** Como se llama la seccion en la barra de arriba. */
  seccion: string;
  /** Una linea sobre que hace falta, si ayuda. */
  detalle?: string;
}) {
  return (
    <main className="flex-1 max-w-lg w-full mx-auto px-4 py-16 flex flex-col items-center gap-4 text-center">
      <h1 className="text-2xl font-extrabold text-rotary-ink">
        No tenés acceso a {seccion}
      </h1>
      <p className="text-base text-rotary-ink/70">
        {detalle ??
          "Tu cuenta no tiene el permiso para esta sección. Si lo necesitás, pedíselo a quien administra los usuarios del panel."}
      </p>
      <Link
        href="/admin"
        className="mt-2 bg-rotary-azure text-white font-bold px-8 py-3 rounded-full hover:bg-rotary-azure-dark transition-colors"
      >
        Volver al panel
      </Link>
    </main>
  );
}

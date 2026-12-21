import { EntrarASeccion } from "@/components/EntrarASeccion";
import {
  MOTIVOS,
  paraQuienEs,
  estadoDeSeccion,
  seccion,
  type Acceso,
  type MotivoCerrada,
  type SeccionId,
} from "@/lib/secciones";

/*
 * El cartel de una seccion reservada.
 *
 * Antes estas pantallas contestaban 404: el que no entraba no se
 * enteraba de que la seccion existia. Se cambio a pedido del distrito,
 * y el cambio tiene un costo que se asumio: el cartel le avisa a
 * cualquiera que el Informativo existe. Lo que sigue sin salir es lo
 * que hay adentro, que es lo que se reservo.
 *
 * Dice dos cosas y las dos hacen falta: **para quien es** la seccion
 * (`paraQuienEs`, los mismos tres datos que configura el panel) y
 * **que le falta a quien esta mirando** (`MOTIVOS`). Con la primera
 * sola, el socio que espera que le confirmen el club lee "es para
 * socios de Rotary" siendo socio de Rotary y cree que el sitio se
 * equivoca.
 */
export function SeccionCerrada({
  id,
  acceso,
  motivo,
}: {
  id: SeccionId;
  acceso: Acceso;
  motivo: MotivoCerrada;
}) {
  const s = seccion(id);
  const { detalle, entrar, cuenta } = MOTIVOS[motivo];
  return (
    <main className="max-w-2xl mx-auto px-4 py-16">
      <div className="rounded-3xl border border-rotary-ink/10 bg-white p-6 sm:p-10 shadow-sm">
        <p aria-hidden className="text-4xl">
          🔒
        </p>
        <h1 className="mt-3 text-2xl sm:text-3xl font-bold text-rotary-azure-dark">
          {s.nombre} es una sección reservada
        </h1>
        <p className="mt-4 text-lg text-rotary-ink">
          Esta sección es solo visible para{" "}
          <strong>{paraQuienEs(acceso)}</strong>.
        </p>
        <p className="mt-3 text-rotary-ink/80">{detalle}</p>

        <div className="mt-7">
          {entrar ? (
            <EntrarASeccion />
          ) : cuenta ? (
            <a
              href="/mi-cuenta"
              className="inline-block rounded-full bg-rotary-azure px-6 py-2.5 font-bold text-white hover:bg-rotary-azure-dark"
            >
              Ir a mi cuenta
            </a>
          ) : null}
        </div>
      </div>
    </main>
  );
}

/**
 * El porton de una pantalla publica, una linea arriba de todo:
 *
 * ```ts
 * const reservada = await porticoDeSeccion("informativo");
 * if (cerrada) return cerrada;
 * ```
 *
 * Devuelve el cartel o `null`, y no llama a `notFound()`: la URL se
 * conserva, asi que el que entro por un link de WhatsApp puede
 * recargarla despues de iniciar sesion y ya esta adentro.
 *
 * Vive aca y no en `lib/secciones.ts` porque devuelve JSX. Las rutas de
 * la API siguen usando `veoLaSeccion`: un cartel adentro de un JSON no
 * lo lee nadie.
 */
export async function porticoDeSeccion(id: SeccionId) {
  const estado = await estadoDeSeccion(id);
  if (estado.entra) return null;
  return <SeccionCerrada id={id} acceso={estado.acceso} motivo={estado.motivo} />;
}

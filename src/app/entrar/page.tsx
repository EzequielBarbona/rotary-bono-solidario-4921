import { redirect } from "next/navigation";
import { sesionDeCuenta } from "@/lib/admin-auth";
import { hayGoogle, destinoSeguro } from "@/lib/google";
import { FormularioDeCuenta } from "@/components/cuenta/FormularioDeCuenta";

export const metadata = { title: "Entrar · Distrito Rotary 4921" };

/*
 * La puerta de entrada de cualquiera, no solo del panel.
 *
 * /admin sigue teniendo su propio formulario, con la clave de
 * emergencia: es la puerta de servicio y no tiene que estar a la vista
 * del que entra a ver sus compras.
 */
export const dynamic = "force-dynamic";

export default async function Entrar({ searchParams }: PageProps<"/entrar">) {
  const { error, volverA } = await searchParams;
  const sesion = await sesionDeCuenta();
  const destino = destinoSeguro(typeof volverA === "string" ? volverA : null);

  // Ya entro: no tiene sentido mostrarle la puerta. Se pregunta por la
  // cuenta y no por `sesionActiva()`: con la llave del panel esto lo
  // devolvia a la pantalla de la que venia, que es "aprieto entrar y no me
  // lleva a ningun lado". Ver sesionDeCuenta().
  if (sesion) redirect(destino);

  return (
    <main className="flex-1 flex items-center justify-center px-4 py-12">
      <FormularioDeCuenta
        modo="entrar"
        hayGoogle={hayGoogle()}
        volverA={destino}
        errorInicial={typeof error === "string" ? error : undefined}
      />
    </main>
  );
}

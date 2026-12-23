import { redirect } from "next/navigation";
import { sesionDeCuenta } from "@/lib/admin-auth";
import { hayGoogle } from "@/lib/google";
import { FormularioDeCuenta } from "@/components/cuenta/FormularioDeCuenta";

export const metadata = { title: "Crear mi cuenta · Distrito Rotary 4921" };

export const dynamic = "force-dynamic";

export default async function CrearCuenta() {
  // Por la cuenta y no por `sesionActiva()`: con la llave del panel, esto
  // mandaba a /mi-cuenta, que no la acepta y devolvia a /entrar. Ver
  // sesionDeCuenta().
  if (await sesionDeCuenta()) redirect("/mi-cuenta");

  return (
    <main className="flex-1 flex items-center justify-center px-4 py-12">
      <FormularioDeCuenta modo="crear" hayGoogle={hayGoogle()} volverA="/mi-cuenta" />
    </main>
  );
}

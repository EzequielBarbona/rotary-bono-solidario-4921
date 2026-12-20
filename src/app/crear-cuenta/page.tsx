import { redirect } from "next/navigation";
import { sesionActiva } from "@/lib/admin-auth";
import { hayGoogle } from "@/lib/google";
import { FormularioDeCuenta } from "@/components/cuenta/FormularioDeCuenta";

export const dynamic = "force-dynamic";

export default async function CrearCuenta() {
  if (await sesionActiva()) redirect("/mi-cuenta");

  return (
    <main className="flex-1 flex items-center justify-center px-4 py-12">
      <FormularioDeCuenta modo="crear" hayGoogle={hayGoogle()} volverA="/mi-cuenta" />
    </main>
  );
}

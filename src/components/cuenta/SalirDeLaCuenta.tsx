"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** El boton de salir, que ademas borra la sesion de la base. */
export function SalirDeLaCuenta() {
  const router = useRouter();
  const [saliendo, setSaliendo] = useState(false);

  return (
    <button
      type="button"
      disabled={saliendo}
      onClick={async () => {
        setSaliendo(true);
        await fetch("/api/admin/logout", { method: "POST" }).catch(() => null);
        router.refresh();
        router.push("/");
      }}
      className="text-sm text-rotary-azure hover:underline disabled:opacity-50"
    >
      {saliendo ? "Saliendo..." : "Salir"}
    </button>
  );
}

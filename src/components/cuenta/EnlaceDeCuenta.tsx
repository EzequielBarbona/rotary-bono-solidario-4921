"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { COOKIE_APARIENCIA } from "@/lib/tema";

/*
 * "Entrar" o el nombre de la persona, en el pie.
 *
 * Sale de la cookie de apariencia y no de la sesion a proposito: si lo
 * leyera del servidor, el pie —que esta en el layout raiz— volveria
 * dinamica toda la pagina, incluida la portada. Ver lib/tema.ts.
 *
 * El costo es que por un instante dice "Entrar" aunque la persona este
 * dentro, hasta que el navegador lee la cookie. Es un link en el pie, no
 * el boton de comprar: se paga ese parpadeo y no que el sitio entero
 * deje de poder cachearse.
 *
 * Son <a> pelados y no <Link>, por lo mismo que los de MenuDeCuenta: un
 * link que se cuelga sin avisar deja a la persona afuera de su cuenta.
 */
export function EnlaceDeCuenta() {
  const pathname = usePathname();
  const [nombre, setNombre] = useState<string | null>(null);

  useEffect(() => {
    const reloj = setTimeout(() => {
      try {
        const cruda = document.cookie
          .split("; ")
          .find((c) => c.startsWith(`${COOKIE_APARIENCIA}=`))
          ?.slice(COOKIE_APARIENCIA.length + 1);
        if (!cruda) return;
        const leida = JSON.parse(decodeURIComponent(cruda));
        if (leida?.nombre) setNombre(String(leida.nombre));
      } catch {
        // Una cookie rota no puede romper el pie de la pagina.
      }
    }, 0);
    return () => clearTimeout(reloj);
  }, [pathname]);

  if (nombre) {
    return (
      <a
        href="/mi-cuenta"
        className="py-2 text-sm text-rotary-ink/75 hover:text-rotary-azure hover:underline"
      >
        Mi cuenta · {nombre}
      </a>
    );
  }

  return (
    <a
      href="/entrar"
      className="py-2 text-sm text-rotary-ink/75 hover:text-rotary-azure hover:underline"
    >
      Entrar o crear mi cuenta
    </a>
  );
}

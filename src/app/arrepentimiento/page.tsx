import Link from "next/link";
import { sesionActiva } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { FormularioArrepentimiento } from "@/components/tienda/FormularioArrepentimiento";

/*
 * El boton de arrepentimiento.
 *
 * **No pasa por `exigirSeccion("tienda")`**, y no es un olvido: la
 * Resolucion 424/2020 obliga a que este accesible desde la pagina
 * principal, y si la tienda se reservara a socios el que ya compro
 * cuando estaba abierta se quedaria sin poder arrepentirse. El porton
 * decide quien puede comprar, no quien puede reclamar.
 */

export const metadata = {
  title: "Botón de arrepentimiento · Distrito Rotary 4921",
  description:
    "Arrepentite de una compra dentro de los 10 días corridos de recibirla, sin costo y sin dar explicaciones.",
};

export const dynamic = "force-dynamic";

export default async function ArrepentimientoPage() {
  const sesion = await sesionActiva();
  const persona = sesion?.usuarioId
    ? await prisma.usuario.findUnique({
        where: { id: sesion.usuarioId },
        select: { email: true },
      })
    : null;

  return (
    <main className="flex-1 flex flex-col">
      <div className="max-w-2xl w-full mx-auto px-4 py-8 sm:py-12 flex flex-col gap-6">
        <header className="flex flex-col gap-3">
          <h1 className="text-3xl sm:text-4xl font-extrabold">Botón de arrepentimiento</h1>
          <p className="text-foreground/80 text-pretty leading-relaxed">
            Si compraste en la tienda del distrito y te arrepentiste, tenés{" "}
            <strong>10 días corridos</strong> desde que recibiste el producto para devolverlo
            y que te devuelvan lo que pagaste. No hace falta dar explicaciones y no te cuesta
            nada: el envío de la devolución lo paga el club que te vendió (artículo 34 de la
            Ley 24.240 y Resolución 424/2020).
          </p>
          <p className="text-foreground/70 text-pretty">
            Completá el formulario y el club que te vendió se contacta con vos para coordinar
            la devolución. Queda registrado el día y la hora en que lo pediste.
          </p>
        </header>

        <FormularioArrepentimiento emailDeLaCuenta={persona?.email ?? null} />

        <aside className="rounded-3xl border border-rotary-ink/10 bg-rotary-ink/[0.02] p-5 text-sm flex flex-col gap-2">
          <h2 className="font-extrabold">Si lo que compraste fue un bono o una rifa</h2>
          <p className="text-foreground/80 text-pretty">
            Esto no es para eso. Un bono solidario es una donación con derecho a participar de
            un sorteo: escribinos por los teléfonos que figuran en la página de la campaña y
            lo resolvemos ahí.
          </p>
          <Link href="/" className="font-semibold text-rotary-azure hover:underline">
            Ir a la portada
          </Link>
        </aside>

        <p className="text-sm text-foreground/60">
          Las{" "}
          <Link href="/terminos" className="text-rotary-azure hover:underline">
            condiciones de compra
          </Link>{" "}
          explican el resto: precios, entrega, cambios y garantía.
        </p>
      </div>
    </main>
  );
}

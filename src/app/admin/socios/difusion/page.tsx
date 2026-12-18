import { puedeSinAcotar, sesionActiva } from "@/lib/admin-auth";
import { raffleConfig } from "@/lib/config";
import { RUTA_DISTRITO } from "@/lib/clubs";
import { clubesParaDifusion } from "@/lib/difusion";
import { piezasParaDifundir } from "@/lib/piezas";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { PanelDifusion } from "@/components/admin/PanelDifusion";

// Las ventas y las marcas de avisado se mueven todo el tiempo.
export const dynamic = "force-dynamic";

export default async function DifusionPage() {
  const sesion = await sesionActiva();
  if (!sesion) {
    return <AdminLogin />;
  }
  if (!puedeSinAcotar(sesion, "difusion.ver")) {
    return (
      <SinPermiso
        seccion="la difusión"
        detalle="Esta sección lleva el seguimiento de a qué clubes del distrito se les mandó el material, y tu cuenta no tiene ese permiso."
      />
    );
  }

  const [clubes, piezas] = await Promise.all([
    clubesParaDifusion(),
    piezasParaDifundir(),
  ]);

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-10 flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-extrabold text-rotary-ink">Difusión por club</h1>
        {/* Links comunes y no fetch: la descarga la maneja el navegador y
            viaja con la cookie de admin. */}
        <div className="flex items-center gap-2 flex-wrap">
          <a
            href="/api/admin/difusion/reporte"
            className="inline-flex items-center gap-2 border border-rotary-azure text-rotary-azure text-sm font-bold px-4 py-2 rounded-full hover:bg-rotary-azure/10 transition-colors"
          >
            Reporte por club en Excel
          </a>
          <a
            href="/api/admin/autoridades"
            className="inline-flex items-center gap-2 bg-rotary-azure text-white text-sm font-bold px-4 py-2 rounded-full hover:bg-rotary-azure-dark transition-colors"
          >
            Descargar autoridades en PDF
          </a>
        </div>
      </div>

      <p className="text-sm text-rotary-ink/70">
        Elegí arriba qué mandar —la rifa, el Rotashop, un evento o el
        Informativo— y abajo a quién: cada club con sus autoridades, su link y
        su volante imprimible. Quien compre un bono entrando por el link de un
        club le suma a ese club en la copa, aunque no sea rotario. Las ventas
        están al lado de los contactos a propósito: el mensaje a un club que
        va segundo no es el mismo que el que le mandás a uno que todavía no
        arrancó.
      </p>

      <PanelDifusion
        clubes={clubes}
        siteUrl={raffleConfig.siteUrl}
        rutaDistrito={RUTA_DISTRITO}
        piezas={piezas}
      />

      <p className="text-xs text-rotary-ink/50">
        Las autoridades salen del padrón 2026-2027 que pasó el distrito, que
        cubre solo los clubes rotarios: los Rotaract y los satélites aparecen
        con su link y su volante, pero sin contactos.
      </p>
    </main>
  );
}

import { puede, sesionActiva, TODO } from "@/lib/admin-auth";
import { campanias } from "@/lib/campanias-base";
import { DISTRICT_CLUBS } from "@/lib/clubs";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { PanelUsuarios } from "@/components/admin/PanelUsuarios";
import { CambiarClave } from "@/components/admin/CambiarClave";
import { listarUsuarios } from "@/lib/usuarios";
import { prisma } from "@/lib/prisma";

// Las cuentas y sus permisos se leen en cada visita: si alguien acaba de
// darte un permiso, tenes que verlo al recargar y no al rato.
export const dynamic = "force-dynamic";

export default async function UsuariosPage() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  if (!puede(sesion, "usuarios.ver")) {
    return (
      <SinPermiso
        seccion="los usuarios"
        detalle="Esta sección muestra quiénes tienen cuenta en el panel y qué puede hacer cada uno."
      />
    );
  }

  const puedeAdministrar = puede(sesion, "usuarios.administrar");
  const cuentas = await listarUsuarios();

  // Las sesiones abiertas por persona, para poder mostrar quien esta
  // trabajando ahora y ofrecer cerrarle la sesion.
  const abiertas = await prisma.sesionUsuario.groupBy({
    by: ["usuarioId"],
    where: { revocadaAt: null, expiraAt: { gt: new Date() } },
    _count: { _all: true },
    _max: { ultimoUsoAt: true },
  });

  const sesionesPor = new Map(
    abiertas.map((f) => [
      f.usuarioId,
      { abiertas: f._count._all, ultimoUso: f._max.ultimoUsoAt?.toISOString() ?? null },
    ])
  );

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-10 flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold text-rotary-ink">
          Usuarios del panel
        </h1>
        <p className="text-sm text-rotary-ink/60">
          Cada persona entra con su cuenta, y lo que puede hacer lo decide su
          lista de permisos. Lo que hace queda registrado con su nombre.
        </p>
      </div>

      <PanelUsuarios
        puedeAdministrar={puedeAdministrar}
        usuarioPropio={sesion.usuarioId ?? null}
        campanias={(await campanias()).map((c) => ({ slug: c.slug, nombre: c.nombreCorto }))}
        clubes={DISTRICT_CLUBS}
        usuarios={cuentas.map((u) => ({
          id: u.id,
          usuario: u.usuario,
          nombre: u.nombre,
          email: u.email,
          activo: u.activo,
          debeCambiarClave: u.debeCambiarClave,
          bloqueadoHasta: u.bloqueadoHasta?.toISOString() ?? null,
          ultimoIngresoAt: u.ultimoIngresoAt?.toISOString() ?? null,
          creadoAt: u.creadoAt.toISOString(),
          creadoPor: u.creadoPor,
          permisos: u.permisos.map((p) => ({
            permiso: p.permiso,
            alcance: p.alcance ?? TODO,
          })),
          sesiones: sesionesPor.get(u.id) ?? { abiertas: 0, ultimoUso: null },
        }))}
      />

      {/*
        El cambio de clave propio vive aca y no en una pantalla aparte: es
        una pantalla por persona y por año, no justifica su propia pestaña,
        y este es el unico lugar del panel que habla de cuentas. Con una
        clave suelta no aparece, porque no hay cuenta que cambiar.
      */}
      {sesion.origen === "cuenta" && (
        <div className="border-t border-rotary-ink/10 pt-6">
          <CambiarClave nombre={sesion.actor.nombre} />
        </div>
      )}
    </main>
  );
}

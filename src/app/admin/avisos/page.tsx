import { puede, sesionActiva } from "@/lib/admin-auth";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { AvisosEnEsteTelefono } from "@/components/admin/AvisosEnEsteTelefono";

/*
 * Los avisos no tienen permiso propio: cualquiera que tenga cuenta puede
 * prenderlos. Lo que cambia es **que** le llega, y eso sale de los
 * permisos que ya tiene. Un permiso "avisos.ver" seria un casillero mas
 * que alguien se olvida de tildar, y el resultado de olvidarlo es que la
 * persona no se entera de un comprobante que si puede confirmar.
 */
export const dynamic = "force-dynamic";

export default async function AvisosPanel() {
  const sesion = await sesionActiva();
  if (!sesion) return <AdminLogin />;

  const deVentas = puede(sesion, "ventas.confirmar");
  const deSubastas = puede(sesion, "tienda.subastas");

  const queLlega = [
    deVentas && "Un comprobante de transferencia esperando que alguien lo mire.",
    deVentas && "Un pago de Mercado Pago que se acreditó solo.",
    deSubastas && "Una oferta nueva en una subasta que manejás.",
    deSubastas && "Una subasta que cerró y hay que adjudicar.",
  ].filter((t): t is string => Boolean(t));

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 sm:py-10">
      <h1 className="text-2xl font-semibold text-slate-900">Avisos</h1>
      <p className="mt-2 text-slate-600">
        Para enterarte en el momento de lo que hay que ir a hacer, sin tener
        que entrar al panel a mirar.
      </p>

      {/*
        * Con la llave de emergencia no hay a quien colgarle la suscripcion:
        * esa llave la puede estar usando cualquiera y no es una persona.
        */}
      {sesion.origen !== "cuenta" || !sesion.usuarioId ? (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          Entraste con una clave suelta y no con tu cuenta. Los avisos van a una
          cuenta, así que primero hay que entrar con usuario y contraseña.
        </div>
      ) : (
        <div className="mt-6">
          <AvisosEnEsteTelefono />
        </div>
      )}

      <h2 className="mt-8 text-lg font-semibold text-slate-900">
        Qué te va a llegar
      </h2>
      {queLlega.length === 0 ? (
        <p className="mt-2 text-slate-600">
          Con los permisos que tenés hoy no hay avisos para mandarte. Los avisos
          son de lo que vos podés resolver: confirmar un pago o manejar una
          subasta.
        </p>
      ) : (
        <ul className="mt-2 space-y-1 text-slate-600">
          {queLlega.map((texto) => (
            <li key={texto} className="flex gap-2">
              <span aria-hidden className="text-[#0067c8]">
                •
              </span>
              <span>{texto}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm text-slate-500">
        Solo de las campañas y los clubes que te tocan, los mismos que ves en el
        panel. Al que compra o oferta no le llega nada por acá: con esa persona
        se habla por teléfono, como siempre.
      </p>

      <p className="mt-6 text-sm text-slate-500">
        En el celular conviene instalar el sitio antes (en Android, el cartel de
        “Instalar app”; en iPhone, Compartir → “Agregar a inicio”): en iPhone los
        avisos solo funcionan abriéndolo desde ese ícono.
      </p>
    </main>
  );
}

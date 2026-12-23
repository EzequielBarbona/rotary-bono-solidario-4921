import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { DISTRICT_CLUBS } from "@/lib/clubs";
import {
  ESTADOS,
  aparienciaDeCuenta,
  comoSePresenta,
  pertenenciaDe,
} from "@/lib/pertenencia";
import { perfilDe } from "@/lib/perfil";
import { chapitasDe } from "@/lib/distintivos";
import { Chapita } from "@/components/admin/PanelDeDistintivos";
import { loTuyoDe, hayAlgo } from "@/lib/mi-cuenta";
import { MisDatos } from "@/components/cuenta/MisDatos";
import { LoTuyo } from "@/components/cuenta/LoTuyo";
import { ActualizarApariencia } from "@/components/cuenta/ActualizarApariencia";
import { QuienSos } from "@/components/cuenta/QuienSos";
import { SalirDeLaCuenta } from "@/components/cuenta/SalirDeLaCuenta";

export const metadata = { title: "Mi cuenta · Distrito Rotary 4921", robots: { index: false } };

/*
 * La pantalla de la persona: quien es, y lo suyo.
 *
 * Lo suyo se busca **por correo y no por `usuarioId`**, igual que lo
 * abren los comprobantes: es como estan guardadas las compras. Una cuenta
 * del panel sin correo no tiene nada que mostrar ahi, y es correcto: no
 * compro nada.
 */
export const dynamic = "force-dynamic";

export default async function MiCuenta({ searchParams }: PageProps<"/mi-cuenta">) {
  const { bienvenida } = await searchParams;
  const sesion = await sesionActiva();

  // Con la llave de emergencia no hay cuenta que mostrar: no es una
  // persona.
  if (!sesion?.usuarioId) redirect("/entrar?volverA=/mi-cuenta");

  const persona = await prisma.usuario.findUnique({
    where: { id: sesion.usuarioId },
    select: {
      nombre: true,
      email: true,
      usuario: true,
      claveHash: true,
      rama: true,
      vinculo: true,
      club: true,
      vinculoEstado: true,
      foto: true,
      externas: { select: { proveedor: true, email: true } },
    },
  });
  if (!persona) redirect("/entrar");

  const pertenencia = pertenenciaDe(persona);
  const perfil = await perfilDe(sesion.usuarioId);
  const apariencia = (await aparienciaDeCuenta(sesion.usuarioId)) ?? "";
  const conGoogle = persona.externas.some((e) => e.proveedor === "google");
  const chapitas = await chapitasDe(sesion.usuarioId);
  const loTuyo = persona.email ? await loTuyoDe(persona.email) : null;

  return (
    <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-8 sm:py-10 flex flex-col gap-8">
      <ActualizarApariencia valor={apariencia} />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-rotary-ink">
            Hola, {persona.nombre.split(" ")[0]}
          </h1>
          <p className="text-rotary-ink/75">{comoSePresenta(pertenencia)}</p>
        </div>
        <SalirDeLaCuenta />
      </header>

      {bienvenida && (
        <p className="bg-rotary-azure/5 border border-rotary-azure/20 rounded-xl p-4 text-rotary-ink">
          Tu cuenta quedó creada. Si pertenecés a un club, decínoslo acá abajo:
          es lo que después te va a dar acceso a lo que es solo para socios.
        </p>
      )}

      {/*
        * Las chapitas van arriba de todo y no al final: son lo unico de
        * esta pantalla que la persona no cargo ella, y lo que le
        * confirma que lo que hizo quedo reconocido.
        */}
      {chapitas.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-bold text-rotary-ink">Tus distintivos</h2>
          <ul className="flex flex-wrap gap-2">
            {chapitas.map((c) => (
              <li key={c.slug} className="flex">
                <Chapita nombre={c.nombre} color={c.color} icono={c.icono} />
              </li>
            ))}
          </ul>
          {chapitas.some((c) => c.descuentoPorciento > 0) && (
            <p className="text-sm text-rotary-ink/75 text-pretty">
              Con{" "}
              {chapitas.find((c) => c.descuentoPorciento > 0)!.nombre} tenés{" "}
              {
                chapitas.reduce(
                  (max, c) => Math.max(max, c.descuentoPorciento),
                  0
                )
              }
              % de descuento en la tienda, en todo lo que lo acepte.
            </p>
          )}
        </section>
      )}

      {/*
        * Lo suyo va arriba de los datos: el que vuelve a esta pantalla
        * casi siempre vuelve a buscar un comprobante, no a corregirse el
        * telefono. Si no compro nada todavia, la seccion no se dibuja:
        * un titulo con nada abajo se lee como que algo se rompio.
        */}
      {loTuyo && hayAlgo(loTuyo) && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-rotary-ink">Lo tuyo</h2>
          <LoTuyo lo={loTuyo} />
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-rotary-ink">Tus datos</h2>
        {perfil && (
          <MisDatos
            inicial={perfil}
            foto={persona.foto}
            deLaCasa={pertenencia.rama !== null}
            esperando={pertenencia.estado === "DECLARADO"}
          />
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-rotary-ink">Quién sos</h2>
        <p className="text-sm text-rotary-ink/75">
          {ESTADOS[pertenencia.estado].detalle}
        </p>
        <QuienSos
          inicial={{
            rama: pertenencia.rama,
            vinculo: pertenencia.vinculo,
            club: pertenencia.club,
            estado: pertenencia.estado,
          }}
          clubes={DISTRICT_CLUBS}
        />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-rotary-ink">Cómo entrás</h2>
        <ul className="text-rotary-ink/80 flex flex-col gap-1">
          <li>Correo: {persona.email ?? "—"}</li>
          {persona.usuario && <li>Usuario: {persona.usuario}</li>}
          <li>
            Con Google: {conGoogle ? "sí" : "no"}
            {!conGoogle && (
              <>
                {" · "}
                <a
                  href="/api/entrar/google?volverA=/mi-cuenta"
                  className="text-rotary-azure font-semibold hover:underline"
                >
                  enganchar mi cuenta de Google
                </a>
              </>
            )}
          </li>
          <li>Con contraseña: {persona.claveHash ? "sí" : "todavía no"}</li>
        </ul>
      </section>

      <Link href="/" className="text-sm text-rotary-azure hover:underline">
        ‹ Volver a la página principal
      </Link>
    </main>
  );
}

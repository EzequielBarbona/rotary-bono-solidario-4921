import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActiva } from "@/lib/admin-auth";
import { porticoDeSeccion } from "@/components/SeccionCerrada";
import { perfilDe } from "@/lib/perfil";
import { comoTitular } from "@/lib/titular";
import { comoCobra } from "@/lib/mercadopago";
import { puedeVender } from "@/lib/tienda";
import { Checkout } from "@/components/tienda/Checkout";

/*
 * Terminar la compra de lo que hay en el carrito de **un** club.
 *
 * Pide cuenta. Un pedido hay que despacharlo: hace falta saber a nombre
 * de quien, a donde y a que telefono llamar cuando el correo no
 * encuentra la direccion. Con cuenta eso ya esta cargado y no se vuelve
 * a preguntar en cada compra; sin cuenta, cada pedido seria un formulario
 * en blanco y un pedido sin forma de avisarle a nadie. No hace falta ser
 * de la familia rotaria: alcanza con tener cuenta.
 */

export const metadata = {
  title: "Terminar la compra · Tienda del Distrito 4921",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

export default async function ComprarPage({ params }: PageProps<"/tienda/comprar/[titular]">) {
  // El porton: si esta seccion esta reservada y esta persona no entra,
  // en lugar de la pantalla va el cartel que dice para quien es. Ver
  // components/SeccionCerrada.tsx.
  const reservada = await porticoDeSeccion("tienda");
  if (reservada) return reservada;

  const { titular: crudo } = await params;
  const titular = comoTitular(decodeURIComponent(crudo));
  if (!titular) notFound();

  const sesion = await sesionActiva();
  if (!sesion?.usuarioId) {
    redirect(`/entrar?volverA=${encodeURIComponent(`/tienda/comprar/${crudo}`)}`);
  }

  const ficha = await prisma.tiendaVendedor.findUnique({
    where: { titular },
    select: {
      titular: true,
      nombre: true,
      razonSocial: true,
      cuit: true,
      domicilio: true,
      localidad: true,
      provincia: true,
      codigoPostal: true,
      contactoEmail: true,
      contactoTelefono: true,
      politicaCambios: true,
      cbu: true,
      alias: true,
      activo: true,
    },
  });
  if (!ficha || !puedeVender(ficha)) notFound();

  /*
   * El CBU y el alias quedan afuera de lo que se le pasa al componente de
   * cliente: lo unico que el checkout necesita saber es **si** el club
   * cobra por transferencia. A donde transferir se le muestra al
   * comprador en el comprobante, cuando el pedido ya existe, y no en una
   * pantalla que cualquiera puede abrir.
   */
  const { cbu, alias, ...vendedor } = ficha;
  const aceptaTransferencia = Boolean(cbu?.trim() || alias?.trim());

  const persona = await prisma.usuario.findUnique({
    where: { id: sesion.usuarioId },
    select: { nombre: true, email: true },
  });
  if (!persona) redirect("/entrar");

  const perfil = await perfilDe(sesion.usuarioId);
  const { aceptaMercadoPago, recargoPorciento } = await comoCobra(titular);

  /*
   * El telefono y el DNI no son opcionales para comprar, aunque el perfil
   * deje guardarlos vacios: son con que el club avisa que el pedido
   * salio y con que el correo entrega. En vez de rechazar al final, se
   * manda a completarlos antes de llenar la direccion.
   */
  const falta: string[] = [];
  /*
   * El correo tambien, y no es obvio: una cuenta creada desde el panel
   * puede no tener ninguno —entra con usuario y contraseña— y el pedido
   * lo necesita para mandarle el comprobante y para el checkout de
   * Mercado Pago. Antes esto era un `redirect` a /mi-cuenta sin decir
   * nada, que se lee como que el boton de comprar esta roto.
   */
  if (!persona.email?.trim()) falta.push("un correo en tu cuenta");
  if (!perfil?.telefono.trim()) falta.push("tu teléfono");
  if (!perfil?.documento.trim()) falta.push("tu DNI");

  if (falta.length > 0) {
    return (
      <main className="flex-1 flex flex-col">
        <div className="max-w-2xl w-full mx-auto px-4 py-12 flex flex-col gap-4">
          <h1 className="text-3xl font-extrabold">Falta un dato antes de comprar</h1>
          <p className="text-pretty text-foreground/80">
            Para despachar un pedido hace falta {falta.join(" y ")}. Es un minuto y queda
            cargado para siempre.
          </p>
          {!persona.email?.trim() && (
            <p className="text-pretty text-sm text-foreground/75">
              Tu cuenta entra con usuario y contraseña, sin correo. Se le agrega uno
              enganchándola con Google desde Mi cuenta.
            </p>
          )}
          <Link
            href="/mi-cuenta"
            className="self-start bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark"
          >
            Completar mis datos
          </Link>
          <Link href="/carrito" className="text-sm font-semibold text-rotary-azure hover:underline">
            ← Volver al carrito
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 flex flex-col">
      <div className="max-w-3xl w-full mx-auto px-4 py-8 sm:py-12 flex flex-col gap-6">
        <h1 className="text-3xl sm:text-4xl font-extrabold">Terminar la compra</h1>
        <Checkout
          titular={titular}
          vendedor={vendedor}
          comprador={{
            nombre: persona.nombre,
            email: persona.email!,
            telefono: perfil!.telefono,
            documento: perfil!.documento,
          }}
          domicilioDelPerfil={{
            calle: perfil!.domicilio,
            localidad: perfil!.localidad,
            provincia: perfil!.provincia,
          }}
          aceptaTransferencia={aceptaTransferencia}
          aceptaMercadoPago={aceptaMercadoPago}
          recargoPorciento={recargoPorciento}
        />
      </div>
    </main>
  );
}

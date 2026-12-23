import { prisma } from "@/lib/prisma";
import { sesionDeCuenta } from "@/lib/admin-auth";
import { perfilDe } from "@/lib/perfil";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { DOCUMENTOS } from "@/lib/campanias";
import { campaniaDe } from "@/lib/campanias-base";
import { CLUB_COOKIE, clubDeSlug } from "@/lib/clubs";
import { BuyerForm } from "@/components/BuyerForm";
import { StepHeader } from "@/components/StepHeader";
import { titularDeCampania } from "@/lib/titular";
import { comoCobra } from "@/lib/mercadopago";
import { conRecargo } from "@/lib/recargo";
import { conLimite } from "@/lib/con-limite";

// Lee la cookie del club que invito, asi que se arma por request.
export const dynamic = "force-dynamic";

export default async function DatosPage({
  params,
}: PageProps<"/comprar/[campania]/datos">) {
  const { campania: slug } = await params;
  const campania = await campaniaDe(slug);
  if (!campania) notFound();

  // El club invitante solo existe en las campañas que lo preguntan: en la
  // venta directa, una cookie vieja del PolioPlus no tiene que aparecer.
  const cookieClub = campania.pideClub
    ? (await cookies()).get(CLUB_COOKIE)?.value
    : undefined;
  const clubInvitante = cookieClub ? clubDeSlug(cookieClub) : null;

  /*
   * Si este bono acepta Mercado Pago. Con conLimite porque es el ultimo
   * paso de la compra: si la base tarda, se ofrece la transferencia —que
   * siempre funciona— antes que dejar la pantalla colgada.
   */
  const cobro = await conLimite(comoCobra(titularDeCampania(campania.slug)), {
    aceptaMercadoPago: false,
    recargoPorciento: 0,
  });

  // El que entro con su cuenta no escribe dos veces lo que ya cargo, y la
  // compra queda con su correo, que es por el que /mi-cuenta la encuentra.
  const sesion = await sesionDeCuenta();
  const [perfil, cuenta] = sesion?.usuarioId
    ? await Promise.all([
        perfilDe(sesion.usuarioId),
        prisma.usuario.findUnique({
          where: { id: sesion.usuarioId },
          select: { email: true },
        }),
      ])
    : [null, null];
  const persona = perfil && {
    nombre: perfil.nombre,
    email: cuenta?.email ?? "",
    telefono: perfil.telefono,
    // El perfil guarda el DNI: en una campaña que pide CUIT no sirve.
    documento: campania.documento === "dni" ? perfil.documento : "",
  };

  return (
    <main className="flex-1 max-w-lg w-full mx-auto px-4 py-10 flex flex-col gap-8">
      <StepHeader
        step={3}
        total={3}
        label="Tus datos y el pago"
        backHref={`/comprar/${slug}/numeros`}
      />
      <BuyerForm
        campania={slug}
        ticketPriceArs={campania.precioArs}
        digitos={campania.digitos}
        pideClub={campania.pideClub}
        documento={DOCUMENTOS[campania.documento]}
        mostrarImpactoPolio={campania.slug === "polioplus"}
        cuenta={campania.cuenta}
        soporte={campania.soporte}
        clubInvitante={clubInvitante}
        aceptaMercadoPago={cobro.aceptaMercadoPago}
        persona={persona}
        precioMercadoPago={conRecargo(campania.precioArs, cobro.recargoPorciento)}
      />
    </main>
  );
}

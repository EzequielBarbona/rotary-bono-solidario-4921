import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sesionConPermisoSinAcotar } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import { cuitValido, soloDigitos } from "@/lib/cuit";
import { titularDeTienda } from "@/lib/tienda";
import { ENVIO_FIJO, setNumero } from "@/lib/settings";

const malo = (error: string, estado = 400) =>
  NextResponse.json({ error }, { status: estado });

/*
 * El titular va solo en el alta. Editar una ficha no lo cambia nunca: los
 * productos y los pedidos apuntan al titular, asi que mover la ficha de
 * un club a otro le pasaria al segundo las ventas del primero, con la
 * plata ya cobrada en la cuenta de Mercado Pago del primero. Si una ficha
 * se cargo sobre el club equivocado, se da de alta la correcta y la otra
 * se desactiva.
 */
const Formulario = z.object({
  titular: z.string().trim().min(1).max(200),
  nombre: z.string().trim().min(3, "Falta el nombre con el que se muestra.").max(160),
  razonSocial: z.string().trim().max(200).optional(),
  cuit: z.string().trim().max(20).optional(),
  domicilio: z.string().trim().max(200).optional(),
  localidad: z.string().trim().min(1, "Falta la localidad.").max(120),
  provincia: z.string().trim().min(1, "Falta la provincia.").max(120),
  codigoPostal: z.string().trim().min(1, "Falta el código postal.").max(20),
  contactoEmail: z.string().trim().email("Ese correo no se entiende.").max(160),
  contactoTelefono: z.string().trim().min(6, "Falta el teléfono.").max(40),
  politicaCambios: z.string().trim().max(4000).optional(),
  cbu: z.string().trim().max(40).optional(),
  alias: z.string().trim().max(60).optional(),
});

const vacioEsNulo = (texto?: string) => (texto && texto.length > 0 ? texto : null);

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const op = cuerpo?.op;

  /*
   * Sin acotar, y no acotado al club: quien es el vendedor —quien
   * factura, con que CUIT y en que domicilio— lo define el distrito. Un
   * club corrige sus productos y atiende sus pedidos con los permisos
   * acotados, pero si pudiera editar su propia ficha podria cambiarse el
   * CUIT despues de haber vendido.
   */
  const sesion = await sesionConPermisoSinAcotar(request, "tienda.vendedores");
  if (!sesion) return malo("No autorizado.", 401);

  const refrescar = () => {
    revalidatePath("/rotashop");
    revalidatePath("/admin/tienda");
  };

  // ------------------------------------------------------------ guardar
  if (op === "guardar") {
    const leido = Formulario.safeParse(cuerpo?.vendedor);
    if (!leido.success) return malo(leido.error.issues[0]?.message ?? "Datos inválidos.");
    const d = leido.data;

    if (!titularDeTienda(d.titular)) {
      return malo("Eso no es un club ni el distrito.");
    }

    // El CUIT es opcional, pero si viene tiene que ser uno de verdad: su
    // ultimo digito es un verificador y un error de tipeo se ataja aca.
    const cuit = vacioEsNulo(d.cuit) ? soloDigitos(d.cuit!) : null;
    if (cuit && !cuitValido(cuit)) {
      return malo("Ese CUIT no es válido: revisá los números.");
    }

    const datos = {
      nombre: d.nombre,
      razonSocial: vacioEsNulo(d.razonSocial),
      cuit,
      domicilio: vacioEsNulo(d.domicilio),
      localidad: d.localidad,
      provincia: d.provincia,
      codigoPostal: d.codigoPostal,
      contactoEmail: d.contactoEmail,
      contactoTelefono: d.contactoTelefono,
      politicaCambios: vacioEsNulo(d.politicaCambios),
      // Sin ninguno de los dos, el checkout no ofrece transferencia: el
      // comprador no tendria a donde mandar la plata.
      cbu: vacioEsNulo(d.cbu) ? soloDigitos(d.cbu!) : null,
      alias: vacioEsNulo(d.alias),
    };

    const existe = await prisma.tiendaVendedor.findUnique({
      where: { titular: d.titular },
      select: { id: true },
    });

    if (existe) {
      await prisma.tiendaVendedor.update({
        where: { titular: d.titular },
        data: { ...datos, editadoPor: sesion.actor.nombre, editadoAt: new Date() },
      });
      await registrar({
        actor: sesion.actor,
        accion: ACCION.vendedorEditado,
        objeto: "vendedor",
        objetoId: d.titular,
        ip: ipDePedido(request),
      });
      refrescar();
      return NextResponse.json({ ok: true });
    }

    await prisma.tiendaVendedor.create({
      data: { ...datos, titular: d.titular, creadoPor: sesion.actor.nombre },
    });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.vendedorCreado,
      objeto: "vendedor",
      objetoId: d.titular,
      ip: ipDePedido(request),
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------- activar / desactivar
  if (op === "activar" || op === "desactivar") {
    const titular = z.string().trim().min(1).safeParse(cuerpo?.titular);
    if (!titular.success) return malo("Falta el vendedor.");

    const activo = op === "activar";

    /*
     * No se borra un vendedor: se desactiva. Un pedido viejo tiene que
     * seguir pudiendo decir a quien se le compro, con que CUIT y a donde
     * reclamar, durante todo el plazo en que el comprador puede reclamar.
     * Desactivado, sus productos salen de la tienda y no se puede
     * publicar nada nuevo; lo que ya se vendio queda en pie.
     */
    const vendedor = await prisma.tiendaVendedor
      .update({
        where: { titular: titular.data },
        data: { activo, editadoPor: sesion.actor.nombre, editadoAt: new Date() },
        select: { nombre: true },
      })
      .catch(() => null);
    if (!vendedor) return malo("Ese vendedor ya no está.", 404);

    await registrar({
      actor: sesion.actor,
      accion: activo ? ACCION.vendedorActivado : ACCION.vendedorDesactivado,
      objeto: "vendedor",
      objetoId: titular.data,
      ip: ipDePedido(request),
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  // --------------------------------------------- la tarifa de envio
  if (op === "envio") {
    const ars = z
      .number()
      .int()
      .min(0)
      .max(100_000_000)
      .nullable()
      .safeParse(cuerpo?.ars ?? null);
    if (!ars.success) return malo("Ese monto no se entiende.");

    /*
     * Se guarda -1 para decir "no hay tarifa", que no es lo mismo que
     * cero: cero es envio gratis y es una decision; vacio es que nadie la
     * configuro, y entonces la tienda ofrece solo retiro en vez de
     * regalar envios que el club despues tiene que pagar.
     */
    await setNumero(ENVIO_FIJO, ars.data === null ? -1 : ars.data);
    await registrar({
      actor: sesion.actor,
      accion: ACCION.envioTarifaEditada,
      objeto: "tienda",
      detalle: { ars: ars.data },
      ip: ipDePedido(request),
    });
    refrescar();
    return NextResponse.json({ ok: true });
  }

  return malo("Operación desconocida.");
}

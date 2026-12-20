import type { VendedorPublico } from "@/lib/tienda-publica";

/*
 * A quien le estas comprando.
 *
 * No es un adorno: la Ley de Defensa del Consumidor obliga a mostrar la
 * razon social, el CUIT, el domicilio y por donde reclamar **antes** de
 * pagar. Por eso es un componente y no un pedazo de pantalla copiado: va
 * en la ficha del producto y en el checkout, y los dos tienen que decir
 * lo mismo. La factura la hace cada club por fuera del sitio.
 */
export function DatosDelVendedor({ v }: { v: VendedorPublico }) {
  return (
    <section className="rounded-3xl border border-rotary-ink/10 bg-rotary-ink/[0.02] p-5 flex flex-col gap-2 text-sm">
      <h2 className="text-sm uppercase tracking-widest font-semibold text-rotary-azure">
        Quién te vende
      </h2>
      <p className="font-bold">{v.razonSocial ?? v.nombre}</p>
      <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr] text-foreground/80">
        {v.cuit && (
          <>
            <dt className="font-semibold">CUIT</dt>
            <dd>{v.cuit}</dd>
          </>
        )}
        {v.domicilio && (
          <>
            <dt className="font-semibold">Domicilio</dt>
            <dd>
              {v.domicilio}
              {v.localidad ? `, ${v.localidad}` : ""}
              {v.provincia ? `, ${v.provincia}` : ""}
            </dd>
          </>
        )}
        <dt className="font-semibold">Correo</dt>
        <dd>
          <a href={`mailto:${v.contactoEmail}`} className="text-rotary-azure hover:underline">
            {v.contactoEmail}
          </a>
        </dd>
        <dt className="font-semibold">Teléfono</dt>
        <dd>{v.contactoTelefono}</dd>
      </dl>
      {v.politicaCambios && (
        <p className="text-foreground/75 text-pretty pt-1">{v.politicaCambios}</p>
      )}
      <p className="text-xs text-foreground/60 text-pretty pt-1">
        Tenés 10 días corridos desde que lo recibís para arrepentirte de la compra, sin dar
        motivo y sin costo (Ley 24.240, art. 34). Se pide desde el pedido o escribiéndole al
        club.
      </p>
    </section>
  );
}

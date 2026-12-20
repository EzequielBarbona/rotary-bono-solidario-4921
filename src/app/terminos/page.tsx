import Link from "next/link";

/*
 * Las condiciones de compra de la tienda.
 *
 * No es un adorno legal: el casillero del checkout dice que se leyeron,
 * y queda guardado en el pedido (`aceptoTerminosAt`) el momento en que
 * se aceptaron. Si el link llevara a una pagina que no existe, lo
 * guardado seria la aceptacion de nada.
 *
 * Lo que es propio de cada club —razon social, CUIT, domicilio, por
 * donde reclamar, politica de cambios— **no va aca**: va en la ficha del
 * vendedor, que se muestra en el producto y otra vez antes de pagar.
 * Esta pagina dice lo que vale para toda la tienda.
 */

export const metadata = {
  title: "Condiciones de compra · Distrito Rotary 4921",
  description:
    "Cómo se compra en la tienda del Distrito 4921: precios, entrega, medios de pago, cambios y arrepentimiento.",
};

export default function TerminosPage() {
  return (
    <main className="flex-1 flex flex-col">
      <div className="max-w-3xl w-full mx-auto px-4 py-8 sm:py-12 flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl sm:text-4xl font-extrabold">Condiciones de compra</h1>
          <p className="text-foreground/70 text-pretty">
            Valen para todo lo que se vende en la tienda del Distrito 4921 de Rotary
            International. Los datos de quién te vende —razón social, CUIT, domicilio y por
            dónde reclamar— están en la página de cada producto y otra vez antes de pagar.
          </p>
        </header>

        <Punto titulo="Quién te vende">
          Cada producto lo vende un club de Rotary, de Rotaract o de Interact del distrito, o
          el distrito mismo. <strong>El distrito no vende en nombre de los clubes</strong>: el
          sitio es el lugar donde publican, y el pedido es entre vos y el club que figura en
          la ficha del vendedor. Ese club es el que factura, el que despacha y el que
          responde por el producto.
        </Punto>

        <Punto titulo="Los precios">
          Están en pesos argentinos e incluyen los impuestos. Antes de pagar vas a ver el
          precio final: los productos, el envío si lo pediste y el recargo del medio de pago
          si corresponde. Los precios pueden cambiar, pero{" "}
          <strong>el pedido queda congelado con los precios del momento en que lo hiciste</strong>.
        </Punto>

        <Punto titulo="El stock">
          Lo que figura disponible es lo que hay. Cuando hacés el pedido se te reserva hasta
          que se confirme el pago; si pagás con Mercado Pago y no completás el pago, la
          reserva se libera a los 30 minutos. Si algo se agotó mientras terminabas la compra,
          la pantalla te lo dice y el pedido no se toma.
        </Punto>

        <Punto titulo="Cómo lo recibís">
          Según lo que el club haya habilitado para ese producto: envío a domicilio por
          correo, retiro en un evento del distrito o retiro a coordinar con el club. El costo
          del envío se calcula con el código postal del destino y se muestra antes de pagar.
          Un pedido paga <strong>un solo envío</strong>, aunque lleve varias cosas del mismo
          club. Si en el carrito hay productos de dos clubes distintos, se pagan por
          separado: cada club cobra en su propia cuenta.
        </Punto>

        <Punto titulo="Los plazos de entrega">
          Los informa el club que vende, y empiezan a contar cuando el pago está confirmado.
          Si pagás por transferencia, eso pasa cuando alguien del club mira el comprobante. Si
          se demora más de lo dicho, escribile al contacto del vendedor: está en la ficha, en
          la página del producto y en el comprobante de tu pedido.
        </Punto>

        <Punto titulo="Cómo se paga">
          Por transferencia bancaria —subís el comprobante y una persona del club lo
          confirma— o con Mercado Pago, cuando el club lo tiene habilitado. Pagar con Mercado
          Pago puede tener un recargo, que es lo que cobra Mercado Pago por la operación y
          que se muestra en el total antes de confirmar. <strong>La plata la cobra el club</strong>:
          no pasa por una cuenta del distrito.
        </Punto>

        <Punto titulo="Cambios y devoluciones">
          Si el producto llega fallado, equivocado o distinto de lo publicado, el club lo
          cambia o te devuelve lo pagado. La política propia de cada club —si acepta cambio
          de talle, por ejemplo— está en su ficha de vendedor. Nada de esto reemplaza la
          garantía legal de los artículos 11 a 18 de la Ley 24.240.
        </Punto>

        <Punto titulo="Arrepentimiento: tenés 10 días">
          Como la compra es a distancia, podés arrepentirte dentro de los{" "}
          <strong>10 días corridos</strong> de recibir el producto, sin dar explicaciones y
          sin ningún costo, y te devolvemos lo que pagaste (artículo 34 de la Ley 24.240 y
          Resolución 424/2020). El producto tiene que estar sin usar y con su embalaje. El
          costo de devolverlo lo paga el club que vendió.
          <p className="mt-3">
            <Link
              href="/arrepentimiento"
              className="font-bold text-rotary-azure hover:underline"
            >
              Botón de arrepentimiento →
            </Link>
          </p>
        </Punto>

        <Punto titulo="Si sos menor de 18">
          Tener cuenta y usar el sitio no necesita permiso de nadie: en Interact hay socios
          menores y el sitio es de ellos también. Pero{" "}
          <strong>para comprar y para anotarse a un evento hace falta el permiso de la madre,
          el padre o quien esté a cargo</strong>. Si quien está a cargo avisa que una compra
          se hizo sin su permiso, se cancela y se devuelve lo pagado.
        </Punto>

        <Punto titulo="Tus datos">
          Para despachar un pedido hace falta saber a nombre de quién, a dónde y a qué
          teléfono llamar si el correo no encuentra la dirección: por eso hay que tener
          cuenta para terminar la compra. Esos datos se usan{" "}
          <strong>para eso y nada más</strong>, y los ve el club que te vende. No se venden
          ni se ceden a terceros. Podés verlos, corregirlos o pedir que se borren desde{" "}
          <Link href="/mi-cuenta" className="text-rotary-azure hover:underline">
            Mi cuenta
          </Link>{" "}
          (Ley 25.326).
        </Punto>

        <Punto titulo="Si algo no se resuelve">
          Primero escribile al club que te vendió, que es el que puede resolverlo. Si no
          llegan a un acuerdo, podés reclamar ante la autoridad de defensa del consumidor de
          tu provincia o en{" "}
          <a
            href="https://autogestion.produccion.gob.ar/consumidores"
            target="_blank"
            rel="noopener noreferrer"
            className="text-rotary-azure hover:underline"
          >
            Ventanilla Única Federal de Defensa del Consumidor
          </a>
          .
        </Punto>

        <p className="text-sm text-foreground/60 border-t border-rotary-ink/10 pt-6">
          Distrito 4921 de Rotary International · Comité de La Fundación Rotaria.{" "}
          <Link href="/rotashop" className="text-rotary-azure hover:underline">
            Volver a la tienda
          </Link>
        </p>
      </div>
    </main>
  );
}

function Punto({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xl font-extrabold text-rotary-azure">{titulo}</h2>
      <div className="text-foreground/80 text-pretty leading-relaxed">{children}</div>
    </section>
  );
}

import Link from "next/link";

/*
 * Que se hace con los datos de la gente.
 *
 * Existe por dos motivos, y el segundo es el que la hizo urgente:
 *
 * 1. La Ley 25.326 obliga a decir que se guarda, para que, quien lo ve y
 *    como se pide que lo borren.
 * 2. **Google Play no publica una app sin una politica de privacidad en
 *    una URL publica**, y pide que lo declarado en la ficha de Play
 *    coincida con lo que dice esta pagina. Si se agrega un dato nuevo
 *    —un campo del perfil, un permiso del telefono— hay que tocar las
 *    dos: la que no se actualiza es la de Play, y lo que llega despues
 *    es la app dada de baja.
 *
 * Describe lo que el codigo hace de verdad, no lo que estaria bien que
 * hiciera. Cada parrafo se puede chequear contra el esquema de Prisma.
 */

export const metadata = {
  title: "Privacidad · Distrito Rotary 4921",
  description:
    "Qué datos guarda el sitio del Distrito 4921, para qué, quién los ve y cómo pedir que se borren.",
};

export default function PrivacidadPage() {
  return (
    <main className="flex-1 flex flex-col">
      <div className="max-w-3xl w-full mx-auto px-4 py-8 sm:py-12 flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl sm:text-4xl font-extrabold">Privacidad</h1>
          <p className="text-foreground/75 text-pretty">
            Qué datos guarda este sitio, para qué los usa, quién más los ve y cómo pedir que
            se corrijan o se borren. Vale igual si entrás desde el navegador o desde la app
            instalada en el celular: <strong>es el mismo sitio</strong>.
          </p>
        </header>

        <Punto titulo="Quién guarda tus datos">
          El Comité de La Fundación Rotaria del Distrito 4921 de Rotary International
          (Neuquén, Río Negro, La Pampa y el sur de Buenos Aires). Para cualquier cosa que
          tenga que ver con tus datos, escribinos por los WhatsApp que están al pie de esta
          misma página, o pedíselo a tu club.
        </Punto>

        <Punto titulo="Qué se guarda y para qué">
          Nada que no haga falta para lo que viniste a hacer:
          <ul className="mt-3 flex flex-col gap-2 list-disc pl-5">
            <li>
              <strong>Si comprás un bono o algo del Rotashop</strong>: tu nombre, correo,
              teléfono y documento, y el domicilio si pediste envío. Sin eso no se sabe a
              nombre de quién está el número, a dónde se despacha ni a quién llamar si el
              correo no encuentra la dirección.
            </li>
            <li>
              <strong>Si pagás por transferencia</strong>: la captura del comprobante que
              subís. Queda guardada en la base, no en una dirección pública, y la mira
              alguien del club para confirmar el pago.
            </li>
            <li>
              <strong>Si ofertás en una subasta</strong>: nombre, correo, teléfono y
              documento. En la pantalla pública se ven los montos y la hora, nunca quién
              ofertó.
            </li>
            <li>
              <strong>Si te anotás a un evento</strong>: lo que ya está en tu perfil, más lo
              que pregunte de más el que organiza. Queda la lista para controlar en la
              puerta.
            </li>
            <li>
              <strong>Si creás una cuenta</strong>: tu correo y una contraseña, que no se
              guarda: se guarda un resumen del que no se puede volver atrás. Si entrás con
              Google, Google nos dice tu identificador y tu correo, nada más.
            </li>
            <li>
              <strong>En tu perfil, si los cargás</strong>: foto, teléfono, documento,
              cumpleaños, domicilio, y para quien es de la familia rotaria el club, la rama,
              el número de socio de My Rotary y el cargo. Salvo el nombre, todo es opcional
              y se puede dejar vacío.
            </li>
            <li>
              <strong>Si prendés los avisos al celular</strong>: la dirección que da tu
              navegador para ese aparato. Son sólo para quienes administran algo en el
              panel.
            </li>
            <li>
              <strong>De los socios del distrito</strong>: el padrón que publica My Rotary
              —nombre, club, cargo, correo y teléfono—, que se importa para saber quién es
              socio. Eso lo ven solamente quienes tienen permiso sobre ese club en el panel.
            </li>
            <li>
              <strong>De quienes administran</strong>: queda anotado quién entró y quién
              confirmó, canceló o cambió cada cosa. Es lo que permite saber después quién
              dio por pagada una venta.
            </li>
          </ul>
        </Punto>

        <Punto titulo="Qué no se hace">
          No se venden ni se alquilan tus datos. No hay publicidad de terceros ni rastreadores
          que te sigan a otros sitios: el sitio no tiene Google Analytics, ni píxel de
          Facebook, ni nada parecido. No se usan tus datos para entrenar nada. Y no se te
          manda publicidad por correo: lo que llega es lo que pediste —el comprobante de una
          compra, el aviso de algo que administrás—.
        </Punto>

        <Punto titulo="Quién más los ve">
          Sólo quienes hacen falta para que el sitio funcione, y cada uno con lo mínimo:
          <ul className="mt-3 flex flex-col gap-2 list-disc pl-5">
            <li>
              <strong>El club que te vende</strong> ve los datos de tu compra. El distrito no
              vende en nombre de los clubes.
            </li>
            <li>
              <strong>Mercado Pago</strong>, si elegís pagar por ahí. La plata va a la cuenta
              del club, y lo que pasa dentro de Mercado Pago se rige por sus propias
              condiciones.
            </li>
            <li>
              <strong>Vercel</strong> (donde corre el sitio y donde se guardan las fotos de
              producto y de perfil) y <strong>Neon</strong> (donde está la base de datos).
            </li>
            <li>
              <strong>Google</strong>, si entrás con tu cuenta de Google.
            </li>
            <li>
              <strong>El servicio de avisos de tu navegador</strong> (Google, Apple o
              Mozilla, según el teléfono), si prendiste los avisos. En el aviso no van datos
              de nadie: se lee en la pantalla bloqueada, que mira cualquiera que pase.
            </li>
          </ul>
          <p className="mt-3">
            Algunos de ellos guardan la información fuera del país. Nada se le entrega a nadie
            más, salvo que lo pida un juez.
          </p>
        </Punto>

        <Punto titulo="Cuánto tiempo quedan">
          Lo que tiene que ver con una venta —la orden, el pedido, la oferta, el comprobante—
          se conserva mientras pueda haber un reclamo y mientras lo exijan las obligaciones
          contables e impositivas del club. El resto, mientras tengas cuenta. Si pedís que se
          borre tu cuenta, se borra; lo vendido queda, porque el club tiene que poder decir a
          quién le vendió, pero deja de estar atado a una cuenta tuya.
        </Punto>

        <Punto titulo="Las cookies">
          Dos, y ninguna es de publicidad. Una es la de tu sesión, que es la que te mantiene
          adentro: el navegador no la puede leer y se borra cuando cerrás sesión. La otra
          guarda cómo se te tiene que pintar la página —el color de tu rama, tu nombre y tu
          foto para el circulito de arriba—; esa no es secreta a propósito, y lo único que
          consigue quien la edite es verse la pantalla de otro color. No abre nada. Además, tu navegador se acuerda del
          carrito, de si elegiste la letra más grande y, mientras comprás un bono, de los
          números y los datos que vas escribiendo: eso queda en tu aparato y lo de la compra
          se borra al terminarla o al cerrar la pestaña.
        </Punto>

        <Punto titulo="Si sos menor de 18">
          En Interact hay socios menores de edad, y el sitio es de ellos también:{" "}
          <strong>crear la cuenta y usar el sitio no necesita permiso de nadie</strong>. Mirar
          el Informativo, el calendario y lo que hay en el Rotashop, cargarse el perfil y
          declarar el club son cosas que un interactiano hace solo.
          <p className="mt-3">
            Lo que sí necesita el permiso de la madre, el padre o quien esté a cargo es{" "}
            <strong>comprar</strong> —un bono, algo del Rotashop— y{" "}
            <strong>anotarse a un evento</strong>. Ahí hay plata de por medio y hay que ir a
            algún lado, que son las dos cosas que no decide un chico solo.
          </p>
          <p className="mt-3">
            Si quien está a cargo nos escribe para que borremos la cuenta de un menor, o una
            compra que se hizo sin su permiso, se hace sin preguntar nada más.
          </p>
        </Punto>

        <Punto titulo="Tus derechos">
          Podés ver, corregir y borrar tus datos vos mismo desde{" "}
          <Link href="/mi-cuenta" className="text-rotary-azure underline">
            Mi cuenta
          </Link>
          , y pedir por WhatsApp lo que no esté ahí, incluida la baja de la cuenta entera. La
          Ley 25.326 te da los derechos de acceso, rectificación y supresión, y el titular de
          los datos puede ejercer el derecho de acceso en forma gratuita a intervalos no
          menores a seis meses, salvo que acredite un interés legítimo (artículo 14, inciso
          3). La{" "}
          <a
            href="https://www.argentina.gob.ar/aaip"
            target="_blank"
            rel="noopener noreferrer"
            className="text-rotary-azure underline"
          >
            Agencia de Acceso a la Información Pública
          </a>{" "}
          es el órgano de control y atiende las denuncias de quien considere que no se cumplió
          con la ley.
        </Punto>

        <Punto titulo="La app del celular">
          La app que se baja de Google Play{" "}
          <strong>es este mismo sitio y no otra cosa</strong>: no lee tus contactos, ni tus
          fotos, ni tu ubicación, ni nada del teléfono. Lo único que puede pedirte es permiso
          para mandarte avisos, y sólo si sos de los que administran algo. Lo que se guarda
          es exactamente lo que dice esta página.
          <p className="mt-3">
            <Link href="/instalar" className="font-bold text-rotary-azure hover:underline">
              Cómo instalarlo en el celular →
            </Link>
          </p>
        </Punto>

        <Punto titulo="Si esto cambia">
          Cuando cambie, cambia esta página. Si el cambio es importante —un dato nuevo, alguien
          nuevo que lo ve— se avisa en el sitio antes de que empiece a regir.
        </Punto>

        <p className="text-sm text-foreground/75 border-t border-rotary-ink/10 pt-6">
          Distrito 4921 de Rotary International · Comité de La Fundación Rotaria.{" "}
          <Link href="/terminos" className="text-rotary-azure underline">
            Condiciones de compra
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

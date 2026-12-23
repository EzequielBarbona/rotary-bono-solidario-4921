"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { usePurchase } from "@/lib/purchase-context";
import { formatArs } from "@/lib/format";
import { CopyButton } from "@/components/CopyButton";
import { DISTRICT_CLUBS, OTRO_CLUB, SIN_CLUB, hayListaDeClubes } from "@/lib/clubs";
import { childrenProtected, pictogramScale } from "@/lib/impact";
import { PersonPictogram } from "@/components/PersonPictogram";
import { Campo, CLASE_CAMPO } from "@/components/Campo";
import type { Campania, Cuenta, Documento } from "@/lib/campanias";

/*
 * Lo escrito, en `sessionStorage`, por lo mismo que los numeros (ver
 * lib/purchase-context.tsx): se pierde al volver de la app del banco. El
 * documento no se guarda: es corto y es el dato mas delicado.
 */
type Escrito = { nombre: string; email: string; telefono: string; club: string; otro: string };
const claveDe = (campania: string) => `compra:${campania}:datos`;

function loEscrito(campania: string): Partial<Escrito> {
  try {
    return JSON.parse(sessionStorage.getItem(claveDe(campania)) ?? "null") ?? {};
  } catch {
    return {};
  }
}

export function BuyerForm({
  campania,
  ticketPriceArs,
  digitos,
  pideClub,
  documento,
  mostrarImpactoPolio,
  cuenta,
  soporte,
  clubInvitante,
  aceptaMercadoPago,
  precioMercadoPago,
  persona,
}: {
  /** Slug de la campaña: va con la reserva y define a donde se vuelve. */
  campania: string;
  ticketPriceArs: number;
  /** Con cuantos ceros se escribe un numero: "0001" o "000". */
  digitos: number;
  /** Si se pregunta que club invito (solo en las campañas de los clubes). */
  pideClub: boolean;
  /** Que documento se le pide al comprador: DNI, CUIT/CUIL (ver DOCUMENTOS). */
  documento: Documento;
  /** Si se muestra la cuenta de chicos vacunados (solo el PolioPlus). */
  mostrarImpactoPolio: boolean;
  /** La cuenta a la que se transfiere, la de esta campaña. */
  cuenta: Cuenta;
  /** El WhatsApp al que escribe el que se traba subiendo el comprobante. */
  soporte: Campania["soporte"];
  /** Club por cuyo link entro el comprador, si entro por uno. */
  clubInvitante: string | null;
  /** Si el bono tiene cuenta de Mercado Pago conectada (ver /admin/pagos). */
  aceptaMercadoPago: boolean;
  /** Lo que sale un numero por Mercado Pago, con el recargo del bono. */
  precioMercadoPago: number;
  /** Lo que ya cargo en su perfil, si entro con su cuenta. */
  persona: { nombre: string; email: string; telefono: string; documento: string } | null;
}) {
  const router = useRouter();
  const { quantity, selectedNumbers, olvidar } = usePurchase();
  // Se puede leer aca porque el proveedor no dibuja los pasos hasta estar
  // en el navegador.
  const [antes] = useState(() => loEscrito(campania));
  const [buyerName, setBuyerName] = useState(antes.nombre ?? persona?.nombre ?? "");
  const [buyerEmail, setBuyerEmail] = useState(antes.email ?? persona?.email ?? "");
  const [buyerPhone, setBuyerPhone] = useState(antes.telefono ?? persona?.telefono ?? "");
  const [buyerCuit, setBuyerCuit] = useState(persona?.documento ?? "");
  // Si entro por el link de un club, ese club ya viene elegido. Igual
  // queda editable: puede pasarle el link a alguien de otro lado.
  const [buyerClub, setBuyerClub] = useState(antes.club ?? clubInvitante ?? "");
  const [otroClub, setOtroClub] = useState(antes.otro ?? "");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  /*
   * Como va a pagar. Arranca siempre en transferencia, incluso cuando hay
   * Mercado Pago: es el medio que no cobra comision, asi que es el que le
   * conviene al bono. Quien prefiera pagar con la tarjeta lo elige.
   */
  const [medioPago, setMedioPago] = useState<"transferencia" | "mercadopago">(
    "transferencia"
  );
  const porMercadoPago = aceptaMercadoPago && medioPago === "mercadopago";
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /*
   * El cartel de error vive arriba del formulario y el boton de enviar
   * abajo: en un celular quedan a una pantalla de distancia. Quien
   * escribe mal el CUIT aprieta "Enviar", no ve que paso nada, vuelve a
   * apretar y termina abandonando la compra. Por eso al fallar llevamos
   * la pantalla hasta el cartel.
   *
   * El contador sube en cada intento fallido aunque el mensaje sea el
   * mismo: si aprieta dos veces con el CUIT igual de mal, la pantalla
   * tiene que subir las dos veces.
   */
  const [intentoFallido, setIntentoFallido] = useState(0);
  const cartelError = useRef<HTMLParagraphElement>(null);

  function marcarError(mensaje: string) {
    setError(mensaje);
    setIntentoFallido((n) => n + 1);
  }

  useEffect(() => {
    if (!error) return;
    const cartel = cartelError.current;
    if (!cartel) return;
    cartel.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "center" });
    // Ademas de mover la pantalla, mueve el foco: en un lector de
    // pantalla el mensaje se lee, y el teclado queda a un tab de los
    // campos que hay que corregir.
    cartel.focus({ preventScroll: true });
  }, [error, intentoFallido]);

  useEffect(() => {
    const dato: Escrito = {
      nombre: buyerName,
      email: buyerEmail,
      telefono: buyerPhone,
      club: buyerClub,
      otro: otroClub,
    };
    try {
      sessionStorage.setItem(claveDe(campania), JSON.stringify(dato));
    } catch {}
  }, [campania, buyerName, buyerEmail, buyerPhone, buyerClub, otroClub]);

  const missingSelection = !quantity || selectedNumbers.length !== quantity;

  useEffect(() => {
    if (missingSelection) {
      router.replace(
        quantity ? `/comprar/${campania}/numeros` : `/comprar/${campania}/cantidad`
      );
    }
  }, [missingSelection, quantity, campania, router]);

  if (missingSelection) {
    return null;
  }

  const total = selectedNumbers.length * ticketPriceArs;
  // Lo que de verdad va a pagar, segun el medio que eligio.
  const totalAPagar = porMercadoPago
    ? selectedNumbers.length * precioMercadoPago
    : total;
  const kids = mostrarImpactoPolio ? childrenProtected(total) : 0;
  const pictogram = pictogramScale(kids, kids);
  const numbersText = [...selectedNumbers]
    .sort((a, b) => a - b)
    .map((n) => n.toString().padStart(digitos, "0"))
    .join(", ");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!porMercadoPago && !receiptFile) {
      marcarError("Subí una captura del comprobante de transferencia.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const formData = new FormData();
      // La campaña viaja con la reserva: el servidor saca de ahi el
      // precio, el rango de numeros y la hora de cierre.
      formData.set("campania", campania);
      formData.set("numbers", JSON.stringify(selectedNumbers));
      formData.set("buyerName", buyerName);
      formData.set("buyerEmail", buyerEmail);
      formData.set("buyerPhone", buyerPhone);
      formData.set("buyerCuit", buyerCuit);
      if (pideClub) {
        formData.set("buyerClub", buyerClub === OTRO_CLUB ? otroClub.trim() : buyerClub);
      }
      formData.set("medioPago", porMercadoPago ? "mercadopago" : "transferencia");
      if (receiptFile && !porMercadoPago) formData.set("receipt", receiptFile);

      const res = await fetch("/api/reserve", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        marcarError(data.error ?? "No se pudo completar la reserva.");
        return;
      }
      // Entro: nada de esto tiene que aparecer en la proxima compra.
      olvidar();
      try {
        sessionStorage.removeItem(claveDe(campania));
      } catch {}
      /*
       * Con Mercado Pago se sale del sitio: la pantalla de pago es de
       * ellos. Se usa replace y no push para que el boton "atras" del
       * celular no lo devuelva a un formulario que ya reservo los
       * numeros, que es la forma mas facil de reservar dos veces.
       */
      if (data.irA) {
        window.location.replace(data.irA);
        return;
      }
      router.push(`/orden/${data.orderId}`);
    } catch {
      marcarError("Error de conexión. Intentá de nuevo.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="border border-rotary-ink/10 bg-rotary-azure/5 rounded-lg p-4 flex flex-col gap-1 text-rotary-ink">
        <p>
          <span className="font-semibold">Números:</span> {numbersText}
        </p>
        <p>
          <span className="font-semibold">Total:</span>{" "}
          <span className="font-extrabold">{formatArs(totalAPagar)}</span>
          {/* Si el de arriba dijera siempre el precio de transferencia,
              el comprador veria un numero aca y otro distinto en el
              boton: la forma mas corta de que desconfie y se vaya. */}
          {porMercadoPago && totalAPagar !== total && (
            <span className="text-sm text-rotary-ink/75">
              {" "}
              (con el recargo de Mercado Pago)
            </span>
          )}
        </p>
        {kids > 0 && (
          <>
            <p className="text-base text-rotary-teal-dark">
              Estás aportando para proteger a{" "}
              <span className="font-bold">
                {kids} chico{kids !== 1 ? "s" : ""}
              </span>{" "}
              contra la polio.
            </p>
            <PersonPictogram
              total={pictogram.displayTotal}
              filled={pictogram.displayFilled}
              colorFilled="#f7a81b"
              className="mt-1"
            />
            {pictogram.unitsPerIcon > 1 && (
              <p className="text-xs text-rotary-ink/75">
                Cada figura representa {pictogram.unitsPerIcon} chicos
              </p>
            )}
          </>
        )}
      </div>

      {/* El selector solo aparece si el bono tiene Mercado Pago conectado.
          Sin eso no hay nada que elegir, y una sola opcion presentada como
          eleccion es un paso de mas en la pantalla donde mas gente
          abandona. */}
      {aceptaMercadoPago && (
        <fieldset className="flex flex-col gap-2">
          <legend className="font-bold text-rotary-ink mb-2">¿Cómo querés pagar?</legend>
          <MedioDePago
            elegido={medioPago === "transferencia"}
            onElegir={() => setMedioPago("transferencia")}
            titulo="Transferencia"
            precio={formatArs(ticketPriceArs)}
            detalle="Transferís desde tu banco y subís la captura. Lo confirma una persona del comité, puede demorar unas horas."
          />
          <MedioDePago
            elegido={medioPago === "mercadopago"}
            onElegir={() => setMedioPago("mercadopago")}
            titulo="Mercado Pago"
            precio={formatArs(precioMercadoPago)}
            detalle={
              precioMercadoPago > ticketPriceArs
                ? "Pagás en el momento y tus números quedan confirmados solos. Cuesta un poco más porque Mercado Pago cobra comisión."
                : "Pagás en el momento y tus números quedan confirmados solos."
            }
          />
        </fieldset>
      )}

      {!porMercadoPago && (
      <div className="border border-rotary-gold/40 bg-rotary-gold/10 rounded-lg p-4 flex flex-col gap-1.5 text-rotary-ink text-sm">
        <p className="font-bold">Transferí el total a esta cuenta</p>
        <p>
          <span className="font-semibold">Titular:</span> {cuenta.titular}
        </p>
        {cuenta.cuit && (
          <p>
            <span className="font-semibold">CUIT:</span> {cuenta.cuit}
          </p>
        )}
        <p>
          <span className="font-semibold">Alias:</span> {cuenta.alias}
          <CopyButton value={cuenta.alias} label="Copiar alias" />
        </p>
        <p className="break-all">
          <span className="font-semibold">CBU/CVU:</span> {cuenta.cbu}
          <CopyButton value={cuenta.cbu} label="Copiar CBU/CVU" />
        </p>
        <p>
          <span className="font-semibold">Monto:</span> {formatArs(total)}
          {/* Se copia el numero pelado: es lo que se pega en el home banking. */}
          <CopyButton value={String(total)} label="Copiar monto" />
        </p>
        <p className="text-rotary-ink/75 mt-1">
          Después subí la captura de esa transferencia en el formulario.
        </p>
      </div>
      )}

      {porMercadoPago && (
        <div className="border border-rotary-azure/30 bg-rotary-azure/5 rounded-lg p-4 text-sm text-rotary-ink flex flex-col gap-1.5">
          {/* El monto no se repite: ya esta arriba de todo. Repetirlo
              invita a compararlos y a dudar de cual vale. */}
          <p className="font-bold">Vas a pagar con Mercado Pago</p>
          <p className="text-rotary-ink/75">
            Al terminar de completar tus datos te llevamos a Mercado Pago. Desde la
            computadora te va a mostrar un QR para escanear con el celular. Cuando el pago
            entra, tus números quedan confirmados automáticamente.
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        {/* Recuadro y no una linea fina de texto: el reclamo fue que el
            error pasaba desapercibido, y media pantalla mas arriba un
            renglon rojo chico se pierde igual. */}
        {error && (
          <p
            ref={cartelError}
            role="alert"
            aria-live="assertive"
            tabIndex={-1}
            className="border border-red-300 bg-red-50 text-red-800 font-semibold rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-red-400"
          >
            {error}
          </p>
        )}
        <Campo titulo="Nombre y apellido">
          <input
          required
          autoComplete="name"
          value={buyerName}
          onChange={(e) => setBuyerName(e.target.value)}
          className={CLASE_CAMPO}
        />
        </Campo>
        <Campo titulo="Correo electrónico" ayuda="Ahí te mandamos la confirmación con tus números.">
          <input
          required
          type="email"
          autoComplete="email"
          value={buyerEmail}
          onChange={(e) => setBuyerEmail(e.target.value)}
          className={CLASE_CAMPO}
        />
        </Campo>
        <Campo titulo="Teléfono o WhatsApp">
          <input
          required
          type="tel"
          autoComplete="tel"
          value={buyerPhone}
          onChange={(e) => setBuyerPhone(e.target.value)}
          className={CLASE_CAMPO}
        />
        </Campo>
        <Campo titulo={porMercadoPago ? documento.etiqueta : documento.pedido}>
          <input
          required
          autoComplete="off"
          value={buyerCuit}
          onChange={(e) => setBuyerCuit(e.target.value)}
          // En el celular abre el teclado numerico, que es con lo que se
          // escribe un documento. Va inputMode y no type="number", que
          // ademas pone flechitas y se come los ceros de adelante.
          inputMode="numeric"
          className={CLASE_CAMPO}
        />
        </Campo>
        {/* Con el padron cargado se elige de una lista, para que el ranking
            de clubes no se fragmente ("cipo" y "cipolletti" son el mismo
            club). Sin padron todavia, se sigue pidiendo como texto libre.

            La pregunta es "quien te invito" y no "de que club sos": el
            bono lo difunden los clubes en sus ciudades y la mayoria de
            los compradores no van a ser socios de ninguno. Preguntado al
            reves, todo vecino contesta "no soy rotario" y el club que
            hizo el trabajo se queda sin el punto. */}
        {pideClub && (hayListaDeClubes() ? (
          <>
            {clubInvitante && (
              <p className="text-sm bg-rotary-azure/10 text-rotary-ink rounded-lg px-3 py-2.5">
                Tu compra suma al club{" "}
                <span className="font-bold">{clubInvitante}</span>. Si no es
                así, cambialo acá abajo.
              </p>
            )}
            <Campo titulo="¿Qué club te invitó a colaborar?">
            <select
              required
              value={buyerClub}
              onChange={(e) => setBuyerClub(e.target.value)}
              className={CLASE_CAMPO}
            >
              <option value="" disabled>
                Elegí uno
              </option>
              <option value={OTRO_CLUB}>{OTRO_CLUB} (de otro distrito)</option>
              {/* El valor guardado no cambia (lo usa el ranking), solo el
                  texto: "no soy rotario" no contesta esta pregunta. */}
              <option value={SIN_CLUB}>Ninguno, llegué por mi cuenta</option>
              <option disabled>──────────</option>
              {DISTRICT_CLUBS.map((club) => (
                <option key={club} value={club}>
                  {club}
                </option>
              ))}
            </select>
            </Campo>
            {buyerClub === OTRO_CLUB && (
              <Campo titulo="¿Cuál es tu club?">
          <input
                required
                
                value={otroClub}
                onChange={(e) => setOtroClub(e.target.value)}
                className={CLASE_CAMPO}
              />
        </Campo>
            )}
          </>
        ) : (
          <Campo titulo="¿Qué club te invitó a colaborar? (opcional)">
          <input
            
            value={buyerClub}
            onChange={(e) => setBuyerClub(e.target.value)}
            className={CLASE_CAMPO}
          />
        </Campo>
        ))}

        {!porMercadoPago && (
          <>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-rotary-ink">
            Captura del comprobante de transferencia
          </span>
          <input
            required
            type="file"
            accept="image/*"
            onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
            className="border border-rotary-ink/15 rounded-lg px-3 py-2.5 text-sm file:mr-3 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:bg-rotary-azure file:text-white file:font-medium"
          />
        </label>

        {/* Es el paso donde mas gente se traba: no saben de donde sacar el
            comprobante ni que el campo pide una imagen. La ayuda va abierta
            de par en par y no escondida en el pie, porque quien se traba acá
            abandona la compra. */}
        <details className="border border-rotary-azure/25 bg-rotary-azure/5 rounded-lg px-3 py-2 -mt-2">
          <summary className="cursor-pointer text-sm font-semibold text-rotary-azure hover:underline">
            Se me dificulta subir el comprobante
          </summary>
          <div className="mt-3 flex flex-col gap-2 text-sm text-rotary-ink/80">
            <p>
              La forma más fácil es{" "}
              <span className="font-bold">sacarle una captura de pantalla</span>{" "}
              al comprobante en tu celular.
            </p>
            <ol className="flex flex-col gap-2 list-decimal pl-5">
              <li>
                Abrí la app del banco o de Mercado Pago donde hiciste la
                transferencia y buscá el comprobante.
              </li>
              <li>
                Sacá la captura:
                <br />
                <span className="font-semibold">iPhone:</span> apretá juntos el
                botón lateral y el de subir volumen.
                <br />
                <span className="font-semibold">Android:</span> apretá juntos el
                botón de encendido y el de bajar volumen.
              </li>
              <li>
                Volvé a esta página y tocá el botón de acá arriba para elegir el
                archivo.
              </li>
              <li>
                Elegí <span className="font-semibold">Fotos</span> o{" "}
                <span className="font-semibold">Galería</span> y tocá la captura
                que acabás de sacar: es la primera de todas.
              </li>
            </ol>
            <p className="text-rotary-ink/75">
              Tiene que ser una imagen. Si el comprobante te quedó en PDF,
              abrilo y sacale una captura igual que arriba.
            </p>
            <p className="text-rotary-ink/75">
              Si aun así no podés, escribinos por WhatsApp y lo resolvemos con
              vos:{" "}
              {soporte.map((contacto, i) => (
                <span key={contacto.wa}>
                  {i > 0 && " o "}
                  <a
                    href={`https://wa.me/${contacto.wa}?text=${encodeURIComponent(
                      "Hola, no puedo subir el comprobante del bono"
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-rotary-azure hover:underline"
                  >
                    {soporte.length > 1 ? contacto.quien : "escribinos"}
                  </a>
                </span>
              ))}
              .
            </p>
          </div>
        </details>
          </>
        )}

        <details className="text-sm text-rotary-ink/75">
          <summary className="cursor-pointer hover:text-rotary-ink transition-colors">
            ¿Por qué te pedimos estos datos?
          </summary>
          <div className="mt-3 leading-relaxed bg-rotary-ink/5 rounded-lg p-4 text-rotary-ink/75 flex flex-col gap-2">
            <p>
              <span className="font-semibold text-rotary-ink">Nombre, email y teléfono:</span>{" "}
              para mandarte la confirmación con tus números una vez que verifiquemos el pago,
              y para poder contactarte si sos ganador del sorteo.
            </p>
            <p>
              <span className="font-semibold text-rotary-ink">{documento.etiqueta}:</span>{" "}
              {documento.porQue}
            </p>
            {/* La explicación del club solo donde el campo existe: en la
                venta directa seria aclarar algo que nadie pregunto. */}
            {pideClub && (
              <p>
                <span className="font-semibold text-rotary-ink">
                  Club que te invitó:
                </span>{" "}
                los clubes del distrito difunden el bono en sus ciudades y compiten
                entre ellos por cuántos chicos ayudan a vacunar. Tu compra suma a la
                cuenta del club que te invitó, sin importar si sos socio o no. Si
                llegaste por tu cuenta, elegí esa opción y tu aporte suma igual.
              </p>
            )}
            <p>
              <span className="font-semibold text-rotary-ink">Captura del comprobante:</span>{" "}
              es la prueba de que hiciste la transferencia &mdash; sin ella no podemos
              confirmar tu pago ni liberar tus números de forma definitiva.
            </p>
            <p className="text-rotary-ink/75">
              Tus datos los usamos solo para gestionar este bono solidario (confirmar el
              pago y contactarte) &mdash; no se comparten con nadie más.
            </p>
          </div>
        </details>

        <button
          type="submit"
          disabled={submitting}
          className="bg-rotary-gold text-rotary-ink text-lg font-bold rounded-full py-4 hover:bg-rotary-gold-dark disabled:opacity-50 transition-colors"
        >
          {submitting
            ? porMercadoPago
              ? "Abriendo Mercado Pago…"
              : "Procesando..."
            : porMercadoPago
              ? "Pagar con Mercado Pago"
              : "Enviar y reservar"}
        </button>
      </form>
    </div>
  );
}

/**
 * Una de las dos formas de pagar.
 *
 * Es un radio de verdad y no un div con onClick: se elige con las flechas
 * del teclado, el lector de pantalla lo anuncia como grupo, y el label
 * entero es el area de toque, que en un celular es lo que importa.
 */
function MedioDePago({
  elegido,
  onElegir,
  titulo,
  precio,
  detalle,
}: {
  elegido: boolean;
  onElegir: () => void;
  titulo: string;
  precio: string;
  detalle: string;
}) {
  return (
    <label
      className={`flex gap-3 items-start border rounded-lg p-3 cursor-pointer transition-colors ${
        elegido
          ? "border-rotary-azure bg-rotary-azure/5"
          : "border-rotary-ink/15 hover:border-rotary-ink/30"
      }`}
    >
      <input
        type="radio"
        name="medio-de-pago"
        checked={elegido}
        onChange={onElegir}
        className="mt-1 accent-rotary-azure"
      />
      <span className="flex flex-col gap-0.5">
        <span className="font-semibold text-rotary-ink">
          {titulo}{" "}
          <span className="font-normal text-rotary-ink/75">— {precio} por número</span>
        </span>
        <span className="text-xs text-rotary-ink/75 text-pretty">{detalle}</span>
      </span>
    </label>
  );
}

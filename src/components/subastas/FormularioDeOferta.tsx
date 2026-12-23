"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  montoMinimo,
  pesos,
  porQueNoEntra,
  type EstadoSubasta,
  type OfertaParaCalculo,
  type ReglasDeSubasta,
} from "@/lib/subastas-tipos";

/*
 * El formulario con el que alguien oferta.
 *
 * Las mismas reglas que usa la ruta corren aca antes de mandar, para que
 * la persona se entere de que su monto es bajo mientras lo escribe y no
 * despues de apretar. No es un control de seguridad: el de verdad esta
 * en la ruta, porque esto se puede saltear.
 */

const campo =
  "w-full rounded-xl border border-rotary-ink/20 px-3 py-2.5 text-base focus:border-rotary-azure focus:outline-none focus:ring-2 focus:ring-rotary-azure";
const etiqueta = "flex flex-col gap-1 text-sm font-semibold text-rotary-ink/80";

export function FormularioDeOferta({
  slug,
  reglas,
  ofertas,
  vendedor,
}: {
  slug: string;
  reglas: ReglasDeSubasta & { estado: EstadoSubasta };
  ofertas: OfertaParaCalculo[];
  vendedor: string;
}) {
  const router = useRouter();
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [documento, setDocumento] = useState("");
  const [monto, setMonto] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [acepta, setAcepta] = useState(false);
  const [mandando, setMandando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<{ monto: number; cerrada: boolean } | null>(null);

  /*
   * El reloj arranca en la hora en que la subasta abrio y no en la de
   * ahora: en la holandesa el precio baja con el reloj, y un reloj que
   * en el servidor y en el navegador no marcan lo mismo es exactamente
   * lo que hace que React descarte la pagina dibujada y la vuelva a
   * hacer. Se corrige apenas monta.
   */
  const [ahora, setAhora] = useState(reglas.abreAt);
  const esHolandesa = reglas.modalidad === "HOLANDESA";

  useEffect(() => {
    const alReloj = () => setAhora(new Date());
    const alMontar = setTimeout(alReloj, 0);
    // Solo la holandesa cambia sola con el tiempo. En las demas el minimo
    // cambia cuando entra una oferta, y eso ya recarga la pantalla.
    const cada = esHolandesa ? setInterval(alReloj, 15_000) : null;
    return () => {
      clearTimeout(alMontar);
      if (cada) clearInterval(cada);
    };
  }, [esHolandesa]);

  const minimo = montoMinimo(reglas, ofertas, ahora);
  const montoNumero = esHolandesa ? minimo : Number(monto.replace(/[^\d]/g, ""));
  const queja =
    monto || esHolandesa ? porQueNoEntra(reglas, ofertas, montoNumero, ahora) : null;

  async function mandar() {
    setMandando(true);
    setError(null);
    try {
      const r = await fetch("/api/subastas/ofertar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subasta: slug,
          montoArs: montoNumero,
          nombre,
          telefono,
          email,
          documento,
          mensaje,
          acepta,
        }),
      });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setError(datos?.error ?? "No se pudo registrar la oferta.");
        return;
      }
      setListo({ monto: montoNumero, cerrada: Boolean(datos?.cerrada) });
      router.refresh();
    } catch {
      setError("No se pudo conectar. Probá de nuevo en un rato.");
    } finally {
      setMandando(false);
    }
  }

  if (listo) {
    return (
      <section className="flex flex-col gap-3 rounded-3xl border border-rotary-azure/30 bg-rotary-azure/5 p-5 sm:p-7">
        <h2 className="text-xl font-extrabold text-rotary-azure-dark">
          Tu oferta quedó registrada
        </h2>
        <p className="text-pretty">
          Ofertaste <strong>{pesos(listo.monto)}</strong>.{" "}
          {listo.cerrada
            ? `La subasta cerró con tu oferta: ${vendedor} te va a llamar para coordinar el pago y la entrega.`
            : `Si ganás, ${vendedor} te llama al teléfono que dejaste para coordinar el pago y la entrega.`}
        </p>
        <p className="text-sm text-foreground/75 text-pretty">
          No hace falta pagar nada ahora, y acá no se paga: lo arregla el club
          con vos.
        </p>
      </section>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!queja) mandar();
      }}
      className="flex flex-col gap-4 rounded-3xl border border-rotary-ink/10 bg-white p-5 sm:p-7"
    >
      <h2 className="text-xl font-extrabold text-rotary-azure-dark">
        {esHolandesa ? `Tomalo a ${pesos(minimo)}` : "Ofertar"}
      </h2>

      {esHolandesa ? (
        <p className="text-pretty">
          El precio de ahora es <strong>{pesos(minimo)}</strong>. El primero que
          lo toma se lo lleva.
        </p>
      ) : (
        <label className={etiqueta}>
          Cuánto ofrecés
          <input
            required
            className={campo}
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            inputMode="numeric"
            placeholder={String(minimo)}
          />
          <span className="text-xs font-normal text-rotary-ink/75">
            {reglas.modalidad === "ABIERTA" || reglas.modalidad === "MULTIPLE"
              ? `Tiene que ser de ${pesos(minimo)} o más.`
              : `El mínimo es ${pesos(minimo)}. Nadie ve tu monto hasta que la subasta cierre.`}
          </span>
        </label>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={etiqueta}>
          Nombre y apellido
          <input
            required
            className={campo}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            autoComplete="name"
          />
        </label>
        <label className={etiqueta}>
          Teléfono
          <input
            required
            className={campo}
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            inputMode="tel"
            autoComplete="tel"
            placeholder="299 15 123 4567"
          />
        </label>
        <label className={etiqueta}>
          Correo
          <input
            required
            type="email"
            className={campo}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </label>
        <label className={etiqueta}>
          DNI
          <input
            required
            className={campo}
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
            inputMode="numeric"
            placeholder="30123456"
          />
        </label>
      </div>

      <label className={etiqueta}>
        Algo para el club <span className="font-normal text-rotary-ink/75">(opcional)</span>
        <textarea
          rows={2}
          className={campo}
          value={mensaje}
          onChange={(e) => setMensaje(e.target.value)}
        />
      </label>

      <label className="flex items-start gap-2 text-sm text-pretty">
        <input
          type="checkbox"
          required
          checked={acepta}
          onChange={(e) => setAcepta(e.target.checked)}
          className="mt-1"
        />
        <span>
          Entiendo que si gano me comprometo a pagar el monto que ofrecí, y que
          el pago y la entrega los coordino con {vendedor}.
        </span>
      </label>

      <p className="text-xs text-foreground/75 text-pretty">
        Tus datos no se publican: los ve el club que organiza la subasta para
        poder contactarte. En la pantalla solo se muestran los montos.
      </p>

      {queja && <p role="alert" className="text-sm font-semibold text-red-700">{queja}</p>}
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      <button
        type="submit"
        disabled={mandando || Boolean(queja)}
        className="rounded-full bg-rotary-azure px-6 py-3 font-bold text-white hover:bg-rotary-azure-dark disabled:opacity-50"
      >
        {mandando
          ? "Registrando…"
          : esHolandesa
            ? `Lo tomo a ${pesos(minimo)}`
            : "Ofertar"}
      </button>
    </form>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePurchase } from "@/lib/purchase-context";
import { formatArs } from "@/lib/format";
import { childrenProtected, pictogramScale, ticketsForChildren } from "@/lib/impact";
import { ElegirCantidad } from "@/components/ElegirCantidad";
import { PersonPictogram } from "@/components/PersonPictogram";

const QUICK_OPTIONS = [1, 2, 5, 10, 20];
const TARGET_KIDS_GOAL = 100;

export function QuantityPicker({
  campania,
  ticketPriceArs,
  maxPerOrder,
  mostrarImpactoPolio,
}: {
  /** Slug de la campaña: define a donde sigue el paso y que se muestra. */
  campania: string;
  ticketPriceArs: number;
  maxPerOrder: number;
  /**
   * Si se muestra la cuenta de chicos vacunados.
   *
   * Es del PolioPlus, donde la equivalencia la publica Rotary. En la
   * camiseta no hay nada parecido que convertir, y una cifra inventada
   * seria peor que no poner ninguna.
   */
  mostrarImpactoPolio: boolean;
}) {
  const router = useRouter();
  const { quantity, setQuantity } = usePurchase();
  const [value, setValue] = useState(quantity ?? 1);

  function clamp(n: number) {
    return Math.min(maxPerOrder, Math.max(1, n));
  }

  function handleNext() {
    setQuantity(value);
    router.push(`/comprar/${campania}/numeros`);
  }

  const kids = mostrarImpactoPolio ? childrenProtected(value * ticketPriceArs) : 0;
  const pictogram = pictogramScale(kids, kids);

  return (
    <div className="flex flex-col gap-8 items-center">
      <ElegirCantidad
        grande
        etiqueta="Cantidad de números"
        valor={value}
        maximo={maxPerOrder}
        onCambio={setValue}
      />

      <div className="flex gap-2 flex-wrap justify-center">
        {QUICK_OPTIONS.filter((n) => n <= maxPerOrder).map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            aria-label={`${n} ${n === 1 ? "número" : "números"}`}
            onClick={() => setValue(n)}
            className={`min-w-12 px-4 py-2 rounded-full border-2 bg-white text-base font-semibold transition-colors ${
              value === n
                ? "!bg-rotary-azure text-white border-rotary-azure"
                : "border-rotary-ink/30 text-rotary-ink hover:border-rotary-azure"
            }`}
          >
            {n}
          </button>
        ))}
      </div>

      {mostrarImpactoPolio && (
        <button
          type="button"
          onClick={() => setValue(clamp(ticketsForChildren(TARGET_KIDS_GOAL, ticketPriceArs)))}
          className="text-sm font-semibold text-white bg-rotary-azure rounded-full px-4 py-2 hover:bg-rotary-azure-dark transition-colors"
        >
          Quiero ayudar a vacunar {TARGET_KIDS_GOAL} chicos
        </button>
      )}

      <p className="text-xl text-rotary-ink" aria-live="polite">
        Total: <span className="font-extrabold">{formatArs(value * ticketPriceArs)}</span>
      </p>

      {kids > 0 && (
        <div className="flex flex-col items-center gap-2 max-w-sm">
          <p className="text-sm text-rotary-teal-dark bg-rotary-teal/10 border border-rotary-teal/30 rounded-full px-4 py-2 text-center">
            Con este aporte estás protegiendo a{" "}
            <span className="font-bold">{kids} chico{kids !== 1 ? "s" : ""}</span> contra la
            polio
          </p>
          <PersonPictogram
            total={pictogram.displayTotal}
            filled={pictogram.displayFilled}
            colorFilled="#f7a81b"
            className="w-full flex justify-center"
          />
          {pictogram.unitsPerIcon > 1 && (
            <p className="text-xs text-rotary-ink/75">
              Cada figura representa {pictogram.unitsPerIcon} chicos
            </p>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={handleNext}
        className="w-full max-w-xs bg-rotary-gold text-rotary-ink text-lg font-bold rounded-full py-3 hover:bg-rotary-gold-dark transition-colors"
      >
        Siguiente
      </button>
    </div>
  );
}

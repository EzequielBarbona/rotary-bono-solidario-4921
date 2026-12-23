"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { useHidratado } from "@/components/useHidratado";

type PurchaseContextValue = {
  quantity: number | null;
  selectedNumbers: number[];
  setQuantity: (quantity: number) => void;
  setSelectedNumbers: (numbers: number[]) => void;
  /** La compra salio: que no quede nada para la proxima. */
  olvidar: () => void;
};

const PurchaseContext = createContext<PurchaseContextValue | null>(null);

type Guardado = { quantity: number | null; selectedNumbers: number[] };
const VACIO: Guardado = { quantity: null, selectedNumbers: [] };

/*
 * Lo elegido vive tambien en `sessionStorage`.
 *
 * En el ultimo paso la persona sale a la app del banco a transferir, y un
 * celular con poca memoria cierra la pestaña de atras: al volver, la
 * pagina se carga de cero. Con el estado solo en React se perdian los
 * numeros **despues de haber transferido**, y la pantalla la mandaba a
 * elegir la cantidad de nuevo como si no hubiera pasado nada.
 *
 * Es `sessionStorage` y no `localStorage`: se borra al cerrar la pestaña,
 * asi los numeros de hoy no aparecen elegidos la semana que viene.
 */
const claveDe = (campania: string) => `compra:${campania}`;

function leer(campania: string): Guardado {
  try {
    const d = JSON.parse(sessionStorage.getItem(claveDe(campania)) ?? "null");
    if (!d || !Array.isArray(d.selectedNumbers)) return VACIO;
    return {
      quantity: Number.isInteger(d.quantity) && d.quantity > 0 ? d.quantity : null,
      selectedNumbers: d.selectedNumbers.filter(Number.isInteger),
    };
  } catch {
    return VACIO;
  }
}

function escribir(campania: string, dato: Guardado) {
  try {
    sessionStorage.setItem(claveDe(campania), JSON.stringify(dato));
  } catch {
    // Sin lugar donde guardar, la compra anda igual mientras no se recargue.
  }
}

export function PurchaseProvider({
  campania,
  children,
}: {
  campania: string;
  children: React.ReactNode;
}) {
  /*
   * Los pasos deciden con esto si mandan a la persona para atras, asi que
   * no se pueden dibujar hasta haber leido lo guardado: en el servidor no
   * hay `sessionStorage`, y arrancar vacio los haria redirigir siempre.
   */
  const hidratado = useHidratado();
  if (!hidratado) {
    return (
      <p role="status" className="flex-1 text-center py-16 text-rotary-ink/75">
        Cargando…
      </p>
    );
  }
  return (
    <Adentro key={campania} campania={campania}>
      {children}
    </Adentro>
  );
}

function Adentro({ campania, children }: { campania: string; children: React.ReactNode }) {
  const [compra, setCompra] = useState<Guardado>(() => leer(campania));

  const guardar = useCallback(
    (dato: Guardado) => {
      setCompra(dato);
      escribir(campania, dato);
    },
    [campania]
  );

  const setQuantity = useCallback(
    (q: number) => guardar({ quantity: q, selectedNumbers: [] }),
    [guardar]
  );
  const setSelectedNumbers = useCallback(
    (numeros: number[]) => guardar({ quantity: compra.quantity, selectedNumbers: numeros }),
    [guardar, compra.quantity]
  );
  // Solo lo guardado y no el estado: vaciar el estado haria que el ultimo
  // paso se crea sin numeros y mande a la persona al primero justo cuando
  // esta yendo a su comprobante.
  const olvidar = useCallback(() => {
    try {
      sessionStorage.removeItem(claveDe(campania));
    } catch {}
  }, [campania]);

  return (
    <PurchaseContext.Provider value={{ ...compra, setQuantity, setSelectedNumbers, olvidar }}>
      {children}
    </PurchaseContext.Provider>
  );
}

export function usePurchase() {
  const ctx = useContext(PurchaseContext);
  if (!ctx) {
    throw new Error("usePurchase debe usarse dentro de /comprar (PurchaseProvider).");
  }
  return ctx;
}

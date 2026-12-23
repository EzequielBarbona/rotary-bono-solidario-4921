"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { usePurchase } from "@/lib/purchase-context";

type TicketStatus = "DISPONIBLE" | "RESERVADO" | "VENDIDO";
type Ticket = { number: number; status: TicketStatus };

const POLL_INTERVAL_MS = 20_000;

/** Mezcla de verdad. Ordenar con un azar no lo es: favorece a los primeros. */
function alAzar(numeros: number[], cuantos: number): number[] {
  const n = [...numeros];
  for (let i = n.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [n[i], n[j]] = [n[j], n[i]];
  }
  return n.slice(0, cuantos);
}

export function TicketGrid({
  campania,
  totalTickets,
  primerNumero,
  digitos,
}: {
  /** Slug de la campaña: la grilla que se pide y a donde sigue el paso. */
  campania: string;
  totalTickets: number;
  /** Con que numero empieza: 1 en el PolioPlus, 0 en la camiseta. */
  primerNumero: number;
  /** Con cuantos ceros se escribe: "0001" o "000". */
  digitos: number;
}) {
  const router = useRouter();
  const { quantity, selectedNumbers: savedSelection, setSelectedNumbers } = usePurchase();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set(savedSelection));
  const [aviso, setAviso] = useState<string | null>(null);
  const [sinConexion, setSinConexion] = useState(false);
  const [buscado, setBuscado] = useState("");

  useEffect(() => {
    if (!quantity) {
      router.replace(`/comprar/${campania}/cantidad`);
    }
  }, [quantity, campania, router]);

  const loadTickets = useCallback(async () => {
    let fresh: Ticket[];
    try {
      const res = await fetch(`/api/tickets?campania=${encodeURIComponent(campania)}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(String(res.status));
      fresh = (await res.json()).tickets;
    } catch {
      // Con la grilla ya en pantalla no se dice nada: la reserva vuelve a
      // chequear cada numero. Sin grilla, hay que ofrecer reintentar: antes
      // quedaba "Cargando números..." para siempre.
      setSinConexion(true);
      return;
    }
    setSinConexion(false);
    setTickets(fresh);

    const disponibles = new Set(
      fresh.filter((t) => t.status === "DISPONIBLE").map((t) => t.number)
    );
    setSelected((prev) => {
      const next = new Set([...prev].filter((n) => disponibles.has(n)));
      if (next.size === prev.size) return prev;
      setAviso("Alguien tomó un número que habías elegido y lo sacamos. Elegí otro.");
      return next;
    });
  }, [campania]);

  useEffect(() => {
    // loadTickets is async; its setState calls happen after the awaited
    // fetch resolves, not synchronously during this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadTickets();
    // Con la pantalla tapada no se pregunta: nadie la esta mirando y cada
    // vuelta baja los mil numeros con los datos de esa persona.
    const interval = setInterval(() => {
      if (!document.hidden) loadTickets();
    }, POLL_INTERVAL_MS);
    const alVolver = () => {
      if (!document.hidden) loadTickets();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [loadTickets]);

  const statusByNumber = useMemo(() => {
    const map = new Map<number, TicketStatus>();
    tickets?.forEach((t) => map.set(t.number, t.status));
    return map;
  }, [tickets]);

  function alternar(n: number) {
    if (selected.has(n)) {
      setSelected(new Set([...selected].filter((x) => x !== n)));
      setAviso(null);
      return;
    }
    if (statusByNumber.get(n) !== "DISPONIBLE" || !quantity) return;
    if (selected.size >= quantity) {
      // Con uno solo, tocar otro es cambiar de idea. Con varios no se sabe
      // cual sacar, y no hacer nada en silencio se lee como que se colgo.
      if (quantity === 1) {
        setSelected(new Set([n]));
        setAviso(null);
      } else {
        setAviso(`Ya elegiste tus ${quantity} números. Para cambiar uno, tocá primero el que querés sacar.`);
      }
      return;
    }
    setSelected(new Set([...selected, n]));
    setAviso(null);
  }

  // La funcion que reciben los botones es siempre la misma: si cambiara
  // con cada toque se volverian a dibujar los mil, y en un celular viejo
  // se nota.
  const ultimaAlternar = useRef(alternar);
  useEffect(() => {
    ultimaAlternar.current = alternar;
  });
  const alTocar = useCallback((n: number) => ultimaAlternar.current(n), []);

  function handleContinue() {
    setSelectedNumbers([...selected]);
    router.push(`/comprar/${campania}/datos`);
  }

  function pickRandom() {
    if (!quantity || !tickets) return;
    const libres = tickets.filter((t) => t.status === "DISPONIBLE").map((t) => t.number);
    setSelected(new Set(alAzar(libres, quantity)));
    setAviso(null);
  }

  if (!quantity) {
    return null;
  }

  if (!tickets) {
    if (sinConexion) {
      return (
        <div role="alert" className="flex flex-col items-center gap-4 py-12 text-center">
          <p>No pudimos traer los números. Fijate si tenés señal.</p>
          <button
            type="button"
            onClick={loadTickets}
            className="bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark"
          >
            Probar de nuevo
          </button>
        </div>
      );
    }
    return (
      <p role="status" className="text-base text-center py-12 text-rotary-ink/75">
        Cargando números...
      </p>
    );
  }

  const canContinue = selected.size === quantity;
  const availableCount = tickets.filter((t) => t.status === "DISPONIBLE").length;
  const escribir = (n: number) => n.toString().padStart(digitos, "0");
  const elegidos = [...selected].sort((a, b) => a - b);

  // Lo buscado filtra por como se escribe el numero: "12" trae el 012, el
  // 120 y el 712, que es como la gente busca su cumpleaños o su patente.
  const todos = Array.from({ length: totalTickets }, (_, i) => i + primerNumero);
  const visibles = buscado ? todos.filter((n) => escribir(n).includes(buscado)) : todos;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Buscar un número
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={digitos}
            value={buscado}
            onChange={(e) => setBuscado(e.target.value.replace(/\D/g, ""))}
            placeholder="Tu fecha, tu suerte…"
            className="w-56 max-w-full bg-white border border-rotary-ink/20 rounded-xl px-3 py-2.5 text-base font-normal focus:outline-none focus:ring-2 focus:ring-rotary-azure"
          />
        </label>
        <button
          type="button"
          onClick={pickRandom}
          disabled={availableCount === 0}
          className="border-2 border-rotary-azure bg-white text-rotary-azure text-base font-bold rounded-full px-5 py-2.5 hover:bg-rotary-azure/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Elegir al azar
        </button>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-rotary-ink">
        <Legend colorClass="bg-white border border-rotary-ink/50" label="Disponible" />
        <Legend colorClass="bg-rotary-gold" label="Reservado" />
        <Legend colorClass="bg-rotary-ink/20" label="Vendido" />
        <Legend colorClass="bg-rotary-azure" label="Tu selección" />
      </div>

      {visibles.length === 0 && (
        <p role="status">Ningún número tiene “{buscado}”. Van del {escribir(primerNumero)} al {escribir(primerNumero + totalTickets - 1)}.</p>
      )}

      <div
        role="group"
        aria-label="Números"
        className="grid grid-cols-[repeat(auto-fill,minmax(3.2rem,1fr))] gap-1.5"
      >
        {visibles.map((n) => (
          <Numero
            key={n}
            n={n}
            texto={escribir(n)}
            // El que no vino en la respuesta no se ofrece: no hay fila que
            // reservar y la compra fallaria al final.
            estado={statusByNumber.get(n) ?? "VENDIDO"}
            elegido={selected.has(n)}
            onTocar={alTocar}
          />
        ))}
      </div>

      <div className="sticky bottom-0 bg-white border-t shadow-lg -mx-4 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:rounded-t-xl sm:mx-0 flex flex-wrap items-center justify-between gap-x-4">
        <p role="status" className="w-full text-red-700 text-sm font-semibold">
          {aviso}
        </p>
        <div className="flex-1 min-w-0" role="status">
          <p className="text-base font-bold text-rotary-ink">
            {selected.size} de {quantity} {quantity === 1 ? "elegido" : "elegidos"}
          </p>
          {elegidos.length > 0 && (
            <p className="text-sm tabular-nums truncate">{elegidos.map(escribir).join(", ")}</p>
          )}
        </div>
        <button
          type="button"
          disabled={!canContinue}
          onClick={handleContinue}
          className="shrink-0 bg-rotary-azure text-white px-6 py-3 rounded-full font-bold hover:bg-rotary-azure-dark disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

const DICHO: Record<TicketStatus, string> = {
  DISPONIBLE: "",
  RESERVADO: ", reservado",
  VENDIDO: ", vendido",
};

/** Con `memo`: al elegir uno se vuelve a dibujar ese y no los mil. */
const Numero = memo(function Numero({
  n,
  texto,
  estado,
  elegido,
  onTocar,
}: {
  n: number;
  texto: string;
  estado: TicketStatus;
  elegido: boolean;
  onTocar: (n: number) => void;
}) {
  const color = elegido
    ? "bg-rotary-azure text-white font-bold"
    : estado === "DISPONIBLE"
      ? "bg-white border border-rotary-ink/30 hover:border-rotary-azure"
      : estado === "RESERVADO"
        ? "bg-rotary-gold text-rotary-ink cursor-not-allowed"
        : // Tachado ademas de gris: el color solo no le dice nada al que no
          // los distingue.
          "bg-rotary-ink/20 text-rotary-ink line-through cursor-not-allowed";
  return (
    <button
      type="button"
      disabled={estado !== "DISPONIBLE" && !elegido}
      aria-pressed={elegido}
      aria-label={`${texto}${elegido ? "" : DICHO[estado]}`}
      onClick={() => onTocar(n)}
      className={`text-sm font-mono rounded-md py-2.5 transition-colors ${color}`}
    >
      {texto}
    </button>
  );
});

function Legend({ colorClass, label }: { colorClass: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={`w-4 h-4 rounded-sm inline-block ${colorClass}`} />
      {label}
    </span>
  );
}

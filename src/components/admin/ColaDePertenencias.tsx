"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/*
 * La cola de pertenencias por confirmar.
 *
 * Lo que decide esta pantalla es que secciones del sitio ve una persona,
 * asi que las dos cosas que importan son que se entienda a quien se esta
 * mirando y que no se apruebe de taquito: el boton de confirmar esta al
 * lado del nombre y del correo, que es con lo que el presidente del club
 * reconoce a alguien, y el de rechazar pide un motivo.
 *
 * Las que confirmo el cruce con el padron no aparecen nunca aca: no hay
 * nada que decidir. Si apareciera la mitad del padron del club, la cola
 * seria una lista que nadie abre.
 */

export type EnLaCola = {
  id: number;
  nombre: string;
  email: string | null;
  /** "Rotaractiano aspirante · Neuquén (Rotaract)", ya armado. */
  quienDice: string;
  estado: "SIN_DECLARAR" | "DECLARADO" | "VERIFICADO" | "RECHAZADO";
  /** Desde cuando tiene cuenta, en texto. */
  desde: string;
  /** Quien lo decidio, para las de abajo. */
  decidio: string | null;
  /** Cuando lo decidio, en texto. */
  cuando: string | null;
};

export function ColaDePertenencias({
  cola,
  decididas,
  clubes,
}: {
  cola: EnLaCola[];
  decididas: EnLaCola[];
  /** Los clubes que le tocan, o null si le tocan todos. */
  clubes: string[] | null;
}) {
  const router = useRouter();
  const [trabajando, setTrabajando] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** De quien se esta escribiendo el motivo del rechazo. */
  const [rechazando, setRechazando] = useState<number | null>(null);
  const [motivo, setMotivo] = useState("");

  async function decidir(id: number, op: "verificar" | "rechazar", texto?: string) {
    setTrabajando(id);
    setError(null);
    try {
      const r = await fetch("/api/admin/pertenencias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, op, motivo: texto ?? "" }),
      });
      const datos = await r.json().catch(() => null);
      if (!r.ok) {
        setError(datos?.error ?? "No se pudo guardar.");
        return;
      }
      setRechazando(null);
      setMotivo("");
      // Se vuelve a leer del servidor en vez de sacar la fila de la
      // lista a mano: la cola la miran varias personas a la vez y lo que
      // importa es ver lo que quedo, no lo que uno cree que quedo.
      router.refresh();
    } catch {
      setError("No se pudo guardar. Probá de nuevo.");
    } finally {
      setTrabajando(null);
    }
  }

  return (
    <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-8 flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold text-rotary-ink">Por confirmar</h1>
        <p className="text-rotary-ink/75">
          Quien se crea una cuenta dice a qué club pertenece. Hasta que alguien
          lo confirme, no ve nada de lo que es solo para socios.
        </p>
        {clubes !== null && (
          <p className="text-sm text-rotary-ink/75 break-words">
            Ves {clubes.length === 1 ? "el club" : "los clubes"}{" "}
            {clubes.join(", ")}.
          </p>
        )}
      </header>

      {error && (
        <p role="alert" className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3">
          {error}
        </p>
      )}

      {cola.length === 0 ? (
        <p className="bg-rotary-azure/5 border border-rotary-azure/20 rounded-xl p-4 text-rotary-ink/80">
          No hay nada esperando. Lo que confirma el cruce con el padrón de My
          Rotary no pasa por acá.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {cola.map((p) => (
            <li
              key={p.id}
              className="border border-rotary-ink/10 rounded-xl p-4 flex flex-col gap-3"
            >
              <div>
                <p className="font-bold text-rotary-ink break-words">{p.nombre}</p>
                <p className="text-sm text-rotary-ink/75">{p.quienDice}</p>
                <p className="text-sm text-rotary-ink/75 break-words">
                  {p.email ?? "sin correo"} · cuenta del {p.desde}
                </p>
              </div>

              {rechazando === p.id ? (
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor={`motivo-${p.id}`}
                    className="text-sm font-semibold text-rotary-ink"
                  >
                    ¿Por qué no?
                  </label>
                  <input
                    id={`motivo-${p.id}`}
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    maxLength={300}
                    placeholder="No es de este club / no lo conocemos"
                    className="border border-rotary-ink/20 rounded-lg px-3 py-2"
                  />
                  <p className="text-xs text-rotary-ink/75">
                    Queda anotado con tu nombre. La persona sigue teniendo
                    cuenta y puede comprar; lo que no ve es lo de socios.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={trabajando === p.id || motivo.trim().length < 3}
                      onClick={() => decidir(p.id, "rechazar", motivo)}
                      className="bg-red-700 text-white font-bold px-5 py-2 rounded-full disabled:opacity-50"
                    >
                      Rechazar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRechazando(null);
                        setMotivo("");
                      }}
                      className="px-5 py-2 rounded-full border border-rotary-ink/20 font-semibold"
                    >
                      Dejarlo así
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={trabajando === p.id}
                    onClick={() => decidir(p.id, "verificar")}
                    className="bg-rotary-azure text-white font-bold px-5 py-2 rounded-full hover:bg-rotary-azure-dark transition-colors disabled:opacity-50"
                  >
                    {trabajando === p.id ? "Guardando…" : "Es de este club"}
                  </button>
                  <button
                    type="button"
                    disabled={trabajando === p.id}
                    onClick={() => {
                      setRechazando(p.id);
                      setMotivo("");
                    }}
                    className="px-5 py-2 rounded-full border border-rotary-ink/20 font-semibold disabled:opacity-50"
                  >
                    No
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {decididas.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-bold text-rotary-ink">Últimas decididas</h2>
          <ul className="text-sm text-rotary-ink/75 flex flex-col gap-1 break-words">
            {decididas.map((p) => (
              <li key={p.id}>
                <span
                  className={
                    p.estado === "VERIFICADO" ? "text-rotary-azure" : "text-red-700"
                  }
                >
                  {p.estado === "VERIFICADO" ? "Sí" : "No"}
                </span>{" "}
                · {p.nombre} · {p.quienDice}
                {p.decidio && ` · lo decidió ${p.decidio}`}
                {p.cuando && ` el ${p.cuando}`}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

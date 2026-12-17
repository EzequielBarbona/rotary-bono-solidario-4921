"use client";

import { useState, type ReactNode } from "react";

/*
 * Los chips que eligen que se ve en Rotashop: todo, solo lo que se
 * compra o solo lo que se subasta.
 *
 * Filtra en el navegador y no en el servidor, igual que el del
 * calendario: son decenas de cosas, no miles, y asi tocar un chip es
 * instantaneo en vez de una vuelta al servidor con la pagina
 * parpadeando.
 *
 * Recibe las dos listas **ya dibujadas** por el servidor. Hacerlo al
 * reves —pasarle los datos y dibujar las tarjetas aca— obligaria a que
 * este archivo importe las reglas de las subastas y las cuentas de la
 * tienda, y esos archivos tocan la base: el build se cae con
 * "Can't resolve 'dns'". Es la trampa de siempre.
 */
export function FiltroRotashop({
  tienda,
  subastas,
  cuantosProductos,
  cuantasSubastas,
}: {
  tienda: ReactNode;
  subastas: ReactNode;
  cuantosProductos: number;
  cuantasSubastas: number;
}) {
  const [ver, setVer] = useState<"todo" | "tienda" | "subastas">("todo");

  // Con una sola de las dos cosas el chip no elige nada: es una fila de
  // botones que no hacen nada, que se lee como que la pantalla se colgo.
  const hayQueElegir = cuantosProductos > 0 && cuantasSubastas > 0;

  return (
    <div className="flex flex-col gap-8">
      {hayQueElegir && (
        <div className="flex flex-wrap gap-2">
          <Chip puesto={ver} valor="todo" alTocar={setVer}>
            Todo
          </Chip>
          <Chip puesto={ver} valor="tienda" alTocar={setVer}>
            Tienda ({cuantosProductos})
          </Chip>
          <Chip puesto={ver} valor="subastas" alTocar={setVer}>
            Subastas ({cuantasSubastas})
          </Chip>
        </div>
      )}

      {ver !== "subastas" && tienda}
      {ver !== "tienda" && subastas}
    </div>
  );
}

function Chip({
  puesto,
  valor,
  alTocar,
  children,
}: {
  puesto: string;
  valor: "todo" | "tienda" | "subastas";
  alTocar: (v: "todo" | "tienda" | "subastas") => void;
  children: ReactNode;
}) {
  const elegido = puesto === valor;
  return (
    <button
      type="button"
      aria-pressed={elegido}
      onClick={() => alTocar(valor)}
      className={`rounded-full px-4 py-1.5 text-sm font-bold border ${
        elegido
          ? "bg-rotary-azure text-white border-rotary-azure"
          : "border-rotary-ink/20 text-rotary-ink hover:bg-rotary-azure/10"
      }`}
    >
      {children}
    </button>
  );
}

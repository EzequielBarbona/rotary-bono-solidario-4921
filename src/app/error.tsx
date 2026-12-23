"use client";

import { useEffect } from "react";

/*
 * Cuando algo se rompe adentro de una pantalla. Sin esto salia el cartel
 * de Next, en ingles y sin boton: la persona no sabia si su compra habia
 * entrado o no.
 *
 * La vuelta al inicio es un `<a>` y no un `<Link>`: si lo que fallo es el
 * javascript o la señal, lo que destraba es que navegue el navegador.
 */
export default function ErrorDePantalla({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex-1 max-w-lg w-full mx-auto px-4 py-16 flex flex-col items-center gap-5 text-center">
      <h1 className="text-3xl font-extrabold text-rotary-azure-dark text-balance">
        Algo no salió bien
      </h1>
      <p className="text-base text-pretty">
        No es culpa tuya. Probá de nuevo; si estabas pagando, fijate en Mi cuenta si la
        compra quedó hecha antes de repetirla.
      </p>
      <div className="flex flex-col sm:flex-row gap-3 pt-2">
        <button
          type="button"
          onClick={() => retry()}
          className="bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark"
        >
          Probar de nuevo
        </button>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/"
          className="border-2 border-rotary-azure text-rotary-azure font-bold px-6 py-3 rounded-full hover:bg-rotary-azure/5"
        >
          Ir al inicio
        </a>
      </div>
      {error.digest && (
        <p className="text-xs text-rotary-ink/75">Si nos escribís, pasanos este código: {error.digest}</p>
      )}
    </main>
  );
}

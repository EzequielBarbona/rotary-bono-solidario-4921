import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "No encontramos esa página" };

/*
 * El 404. Sin este archivo Next muestra el suyo, que esta en ingles y no
 * tiene ningun link: el que llego por un link viejo de WhatsApp quedaba
 * en un callejon sin salida.
 */
export default function NoEncontrada() {
  return (
    <main className="flex-1 max-w-lg w-full mx-auto px-4 py-16 flex flex-col items-center gap-5 text-center">
      <h1 className="text-3xl font-extrabold text-rotary-azure-dark text-balance">
        No encontramos esa página
      </h1>
      <p className="text-base text-pretty">
        Puede que el link esté cortado o que lo que buscás ya no esté publicado.
      </p>
      <div className="flex flex-col sm:flex-row gap-3 pt-2">
        <Link
          href="/"
          className="bg-rotary-azure text-white font-bold px-6 py-3 rounded-full hover:bg-rotary-azure-dark"
        >
          Ir al inicio
        </Link>
        <Link
          href="/bonos"
          className="border-2 border-rotary-azure text-rotary-azure font-bold px-6 py-3 rounded-full hover:bg-rotary-azure/5"
        >
          Ver los bonos
        </Link>
      </div>
    </main>
  );
}

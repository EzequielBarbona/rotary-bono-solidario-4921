"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { soporteDeRuta, type CampaniaLiviana } from "@/lib/campanias";
import { TamanoDeLetra } from "@/components/TamanoDeLetra";
import { EnlaceDeCuenta } from "@/components/cuenta/EnlaceDeCuenta";

export function SiteFooter({ campanias }: { campanias?: CampaniaLiviana[] }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");
  // Cada campaña atiende sus propios WhatsApp: la camiseta la atienden
  // Rotary Neuquen y Moiru, el PolioPlus el subcomite del distrito.
  const contactos = soporteDeRuta(pathname, campanias);

  return (
    <footer className="px-4 py-8 mt-6 border-t border-rotary-ink/10 flex flex-col items-center gap-3 text-center">
      {!isAdmin && (
        <div className="flex flex-col items-center gap-1">
          <p className="text-sm text-foreground/75">
            Ante cualquier inconveniente, escribinos:
          </p>
          {/* Uno debajo del otro y con el nombre adelante: en una sola
              linea, dos numeros seguidos no se sabe de quien son. */}
          <div className="flex flex-col sm:flex-row items-center gap-x-5 gap-y-1">
            {contactos.map((contacto) => (
              <a
                key={contacto.wa}
                href={`https://wa.me/${contacto.wa}?text=${encodeURIComponent(
                  "Hola, tuve un problema al comprar el bono"
                )}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 py-1.5 text-sm font-medium text-rotary-teal-dark hover:underline"
              >
                <WhatsAppIcon />
                {contactos.length > 1 ? `${contacto.quien}: ` : ""}
                {contacto.texto}
              </a>
            ))}
          </div>
        </div>
      )}
      {/* El boton de arrepentimiento tiene que estar a la vista en la
          pagina principal (Resolucion 424/2020), y el pie es el unico
          lugar que esta en todas las pantallas. No se esconde detras del
          porton de la tienda: el que compro cuando estaba abierta tiene
          que poder arrepentirse igual. */}
      {!isAdmin && (
        <div className="flex flex-wrap items-center justify-center gap-x-5 text-sm">
          <Link
            href="/arrepentimiento"
            className="py-2 font-semibold text-rotary-ink/75 hover:text-rotary-ink hover:underline"
          >
            Botón de arrepentimiento
          </Link>
          <Link href="/terminos" className="py-2 text-rotary-ink/75 hover:text-rotary-ink hover:underline">
            Condiciones de compra
          </Link>
          {/* Google Play no publica una app sin un link publico a la
              politica de privacidad, y pide que se llegue desde adentro
              de la app. El pie es el unico lugar que esta en todas las
              pantallas. */}
          <Link href="/privacidad" className="py-2 text-rotary-ink/75 hover:text-rotary-ink hover:underline">
            Privacidad
          </Link>
          <Link href="/instalar" className="py-2 text-rotary-ink/75 hover:text-rotary-ink hover:underline">
            Instalar la app
          </Link>
        </div>
      )}
      <TamanoDeLetra clase="rounded-full border border-rotary-ink/40 bg-white px-5 py-2.5 text-sm font-semibold hover:border-rotary-azure" />
      <div className="flex flex-wrap items-center justify-center gap-x-5">
        <EnlaceDeCuenta />
        <Link href="/admin" className="py-2 text-sm text-rotary-ink/75 hover:text-rotary-ink hover:underline">
          Administradores
        </Link>
      </div>
    </footer>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { soporteDeRuta, type CampaniaLiviana } from "@/lib/campanias";
import { EnlaceDeCuenta } from "@/components/cuenta/EnlaceDeCuenta";

export function SiteFooter({ campanias }: { campanias?: CampaniaLiviana[] }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");
  // Cada campaña atiende sus propios WhatsApp: la camiseta la atienden
  // Rotary Neuquen y Moiru, el PolioPlus el subcomite del distrito.
  const contactos = soporteDeRuta(pathname, campanias);

  return (
    <footer className="py-6 flex flex-col items-center gap-2 text-center">
      {!isAdmin && (
        <div className="flex flex-col items-center gap-1">
          <p className="text-sm text-foreground/70">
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
                className="inline-flex items-center gap-1.5 text-sm font-medium text-rotary-teal-dark hover:underline"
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
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs">
          <Link
            href="/arrepentimiento"
            className="font-semibold text-rotary-ink/60 hover:text-rotary-ink"
          >
            Botón de arrepentimiento
          </Link>
          <span aria-hidden className="text-rotary-ink/20">
            ·
          </span>
          <Link href="/terminos" className="text-rotary-ink/50 hover:text-rotary-ink">
            Condiciones de compra
          </Link>
          <span aria-hidden className="text-rotary-ink/20">
            ·
          </span>
          {/* Google Play no publica una app sin un link publico a la
              politica de privacidad, y pide que se llegue desde adentro
              de la app. El pie es el unico lugar que esta en todas las
              pantallas. */}
          <Link href="/privacidad" className="text-rotary-ink/50 hover:text-rotary-ink">
            Privacidad
          </Link>
          <span aria-hidden className="text-rotary-ink/20">
            ·
          </span>
          <Link href="/instalar" className="text-rotary-ink/50 hover:text-rotary-ink">
            Instalar la app
          </Link>
        </div>
      )}
      <div className="flex items-center gap-3">
        <EnlaceDeCuenta />
        <span aria-hidden className="text-rotary-ink/20">
          ·
        </span>
        <Link href="/admin" className="text-xs text-rotary-ink/40 hover:text-rotary-ink/70">
          Administradores
        </Link>
      </div>
    </footer>
  );
}

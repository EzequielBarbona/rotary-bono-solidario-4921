import Link from "next/link";
import { BotonInstalar } from "@/components/BotonInstalar";

/*
 * Como tener el sitio con icono propio en el celular.
 *
 * Existe porque instalar una web es la funcion mejor escondida de los
 * telefonos: en Android a veces sale un cartel y a veces no, y en iPhone
 * no sale nunca. Decirle a un socio "entra a Compartir y busca Agregar a
 * inicio" por WhatsApp es mandarle una pagina, asi que mejor que la
 * pagina exista.
 *
 * Las tres instrucciones estan siempre, sin detectar el aparato: lo que
 * detecta el navegador se equivoca con los iPad, y el que lee la de
 * Android desde una computadora no se confunde, mientras que el que no
 * encuentra la suya se queda sin saber que hacer. El unico atajo real es
 * `BotonInstalar`, que aparece donde el navegador lo permite.
 *
 * Cuando la app este en Play, `PLAY_URL` hace que arriba de todo
 * aparezca el link a la tienda. Mientras no este, no se promete nada.
 */

export const metadata = {
  title: "Instalar la app · Distrito Rotary 4921",
  description:
    "Cómo dejar el sitio del Distrito 4921 con ícono propio en la pantalla de inicio, en Android y en iPhone.",
};

export default function InstalarPage() {
  const play = process.env.PLAY_URL;

  return (
    <main className="flex-1 flex flex-col">
      <div className="max-w-3xl w-full mx-auto px-4 py-8 sm:py-12 flex flex-col gap-8">
        <header className="flex flex-col gap-3">
          <h1 className="text-3xl sm:text-4xl font-extrabold">Tenelo en el celular</h1>
          <p className="text-foreground/70 text-pretty">
            El sitio se puede dejar en la pantalla de inicio, con su ícono y sin la barra del
            navegador, como cualquier otra app. Ocupa casi nada y{" "}
            <strong>se actualiza solo</strong>: es el mismo sitio.
          </p>
          <BotonInstalar />
        </header>

        {play && (
          <a
            href={play}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-3xl bg-rotary-azure text-white px-6 py-5 flex flex-col gap-1 hover:bg-rotary-azure-dark transition"
          >
            <span className="text-sm font-semibold uppercase tracking-widest text-white/80">
              Android
            </span>
            <span className="text-xl font-extrabold">Bajarla de Google Play →</span>
          </a>
        )}

        <Paso numero="Android" titulo="Chrome, Samsung Internet o Edge">
          <ol className="flex flex-col gap-2 list-decimal pl-5">
            <li>Abrí este sitio en el navegador.</li>
            <li>
              Tocá los <strong>tres puntitos</strong> de arriba a la derecha.
            </li>
            <li>
              Elegí <strong>Instalar app</strong> o <strong>Agregar a la pantalla principal</strong>.
            </li>
            <li>Confirmá, y el ícono aparece entre tus apps.</li>
          </ol>
          <p className="mt-3 text-sm text-foreground/60">
            Si arriba apareció el botón azul, con eso alcanza: hace lo mismo en un toque.
          </p>
        </Paso>

        <Paso numero="iPhone y iPad" titulo="Safari, Chrome o el que uses">
          <ol className="flex flex-col gap-2 list-decimal pl-5">
            <li>Abrí este sitio.</li>
            <li>
              Tocá <strong>Compartir</strong>, el cuadradito con la flecha para arriba (en
              Safari está abajo en el medio; en Chrome, arriba a la derecha).
            </li>
            <li>
              Bajá en la lista hasta <strong>Agregar a inicio</strong>.
            </li>
            <li>
              Tocá <strong>Agregar</strong>.
            </li>
          </ol>
          <p className="mt-3 text-sm text-foreground/60">
            En iPhone no hay cartel que lo ofrezca solo: hay que hacerlo desde Compartir, con
            cualquier navegador. Queda igual que en Android, con su ícono y sin la barra de
            arriba, y es la única forma de que te lleguen los avisos si administrás algo:
            tienen que abrirse desde ese ícono, no desde el navegador.
          </p>
        </Paso>

        <Paso numero="Computadora" titulo="Chrome o Edge">
          <ol className="flex flex-col gap-2 list-decimal pl-5">
            <li>
              Mirá el ícono de instalar en la barra de direcciones, a la derecha —una
              pantallita con una flecha—.
            </li>
            <li>
              Si no está, entrá a los tres puntitos y buscá{" "}
              <strong>Guardar y compartir → Instalar</strong>.
            </li>
          </ol>
        </Paso>

        <p className="text-sm text-foreground/60 border-t border-rotary-ink/10 pt-6">
          Lo que se guarda cuando usás el sitio está en{" "}
          <Link href="/privacidad" className="text-rotary-azure hover:underline">
            Privacidad
          </Link>
          .
        </p>
      </div>
    </main>
  );
}

function Paso({
  numero,
  titulo,
  children,
}: {
  numero: string;
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-3xl border border-rotary-ink/10 bg-white p-6">
      <p className="text-xs font-bold uppercase tracking-widest text-rotary-gold-dark">
        {numero}
      </p>
      <h2 className="text-xl font-extrabold text-rotary-azure">{titulo}</h2>
      <div className="text-foreground/80 text-pretty leading-relaxed">{children}</div>
    </section>
  );
}

import type { Metadata, Viewport } from "next";
import { Open_Sans } from "next/font/google";
import { siteOrigin } from "@/lib/config";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { MenuDeCuenta } from "@/components/cuenta/MenuDeCuenta";
import { MenuDelSitio } from "@/components/MenuDelSitio";
import { livianasDeLaBase } from "@/lib/campanias-base";
import { ServiceWorker } from "@/components/ServiceWorker";
import { SCRIPT_APARIENCIA } from "@/lib/tema";
import { SCRIPT_LETRA } from "@/lib/letra";
import { BarraDeCarga } from "@/components/BarraDeCarga";
import { marcaQueVeo } from "@/lib/marca";
import "./globals.css";

const openSans = Open_Sans({
  variable: "--font-open-sans",
  subsets: ["latin"],
  weight: ["300", "400", "600", "700", "800"],
});

/*
 * WhatsApp (y Facebook/Instagram) arman la tarjeta del link con estos
 * datos mas la imagen de opengraph-image.tsx. Sin metadataBase la URL de
 * la imagen sale relativa y esas apps no la muestran.
 */
/*
 * Es lo que hereda la pantalla que no dice nada propio, asi que tiene que
 * ser lo del distrito. Era lo del PolioPlus, de cuando el sitio era esa
 * campaña: la pestaña de "Mi cuenta" decia "Bono Solidario PolioPlus".
 * Aquello se mudo a /polioplus.
 */
const titulo = "Distrito Rotary 4921";
const description =
  "Bonos solidarios, Rotashop, calendario y novedades de los clubes rotarios del Distrito 4921.";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: titulo,
  description,
  openGraph: {
    type: "website",
    locale: "es_AR",
    url: "/",
    siteName: titulo,
    title: titulo,
    description,
  },
  twitter: {
    card: "summary_large_image",
    title: titulo,
    description,
  },
  /*
   * Para el iPhone, que no lee el manifest. Sin esto, agregarlo a la
   * pantalla de inicio deja abriendo Safari con la barra puesta, que es
   * lo mismo que un favorito.
   */
  appleWebApp: {
    capable: true,
    title: "Rotary 4921",
    statusBarStyle: "default",
  },
  /*
   * Next escribe la etiqueta nueva (`mobile-web-app-capable`), que es la
   * que pide Chrome. Los iPhone viejos solo entienden la de Apple, y son
   * justo los que mas hay entre los socios: va la vieja tambien.
   */
  other: { "apple-mobile-web-app-capable": "yes" },
};

/*
 * El color de la barra de arriba del telefono cuando el sitio esta
 * instalado: el mismo azul del encabezado, asi no queda una franja
 * blanca pegada al degrade.
 */
export const viewport: Viewport = {
  themeColor: "#0067c8",
};

/*
 * Dinamico porque la barra de secciones muestra distinto segun quien
 * mira, y esta en el layout raiz: una pagina que se sirve de un cache
 * compartido le mostraria a todos el menu del primero que entro.
 *
 * Costaba caro cuando el sitio era casi todo estatico; hoy no: las
 * pantallas que podrian cachearse pasaron a dinamicas al poder
 * reservarse (ver "Quien ve cada seccion" en CLAUDE.md), asi que lo
 * unico que esto agrega es una consulta por visita que la memoria
 * corta de lib/secciones.ts ya amortigua.
 *
 * Lo que **no** cambia: el color de la rama y el circulito de la
 * cuenta siguen saliendo de la cookie y no de la sesion. Leer la
 * sesion aca seguiria estando mal, porque haria una consulta mas por
 * visita para pintar colores.
 */
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: LayoutProps<"/">) {
  /*
   * Una consulta, con 20 segundos de memoria corta, para que el
   * encabezado y el pie conozcan los bonos cargados desde el panel. El
   * layout ya era dinamico por la barra de secciones, asi que no agrega
   * un costo nuevo de cacheo: agrega una consulta que casi siempre sale
   * de la memoria del proceso.
   */
  const deLaBase = await livianasDeLaBase();

  /*
   * La cara de la rama de quien mira. Sale de la cookie `apariencia`,
   * no de la sesion: es el mismo trato que los colores. Una consulta
   * que casi siempre sale de la memoria del proceso, y asi el logo
   * llega con el primer dibujado en vez de cambiar en la cara.
   */
  const marca = await marcaQueVeo();

  /*
   * El `suppressHydrationWarning` del <html> es por el script de mas
   * abajo, que le escribe `data-rama` antes de que React hidrate: React
   * encuentra un atributo que su propio dibujado no tiene y avisa de una
   * diferencia. Es a proposito que el servidor no lo escriba, para que
   * esto siga andando el dia que el layout vuelva a cachearse: un
   * `data-rama` en el HTML guardado le pinta a todos la rama del primero
   * que entro.
   *
   * Solo tapa los atributos de ese elemento; lo que pase adentro del
   * <body> se sigue avisando igual.
   */
  return (
    <html
      lang="es-AR"
      className={`${openSans.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/*
          * Los colores de la rama, antes del primer dibujado. Va inline y
          * en el <head> porque cualquier cosa que haya que bajar llega
          * despues de la primera pintura, y se veria el cambio de color
          * en la cara. No lee la sesion: lee una cookie que no decide
          * nada (ver lib/tema.ts).
          */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_APARIENCIA + ";" + SCRIPT_LETRA }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        {/*
          * Lo primero que encuentra el teclado y el lector de pantalla:
          * sin esto hay que pasar por toda la barra en cada pantalla
          * antes de llegar a lo que se vino a leer.
          */}
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-5 focus:py-3 focus:font-bold focus:text-rotary-azure-dark"
        >
          Saltar al contenido
        </a>
        <ServiceWorker />
        <BarraDeCarga />
        {/*
          * Va flotando arriba a la derecha y no adentro del encabezado
          * porque el encabezado no esta en todas las pantallas: la
          * portada y la home de cada campaña traen su propia marca y
          * SiteHeader no se dibuja. Ahi tambien tiene que poder
          * entrarse a la cuenta.
          */}
        <MenuDeCuenta />
        <MenuDelSitio />
        {/*
          * El encabezado y el pie son del navegador —miran la ruta— asi
          * que no pueden enterarse solos de los bonos que se cargaron
          * desde el panel. Se las pasa el layout, reducidas a la marca y
          * a los telefonos de soporte: sin eso, el bono de un club
          * mostraria la barra del distrito arriba de su propio hero y el
          * pie ofreceria el WhatsApp de otra campaña.
          */}
        <SiteHeader campanias={deLaBase} marca={marca} />
        <div id="contenido" tabIndex={-1} className="flex-1 flex flex-col outline-none">
          {children}
        </div>
        <SiteFooter campanias={deLaBase} />
      </body>
    </html>
  );
}

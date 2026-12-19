import type { MetadataRoute } from "next";

/*
 * Lo que convierte al sitio en algo instalable en el celular.
 *
 * Con esto, Chrome en Android ofrece "Instalar app" y el sitio queda con
 * icono propio y sin la barra del navegador. Y es ademas lo que lee
 * Bubblewrap para armar el .aab que va a Google Play: el nombre, el
 * icono, los colores y `start_url` de la app de Play salen de aca y de
 * ningun otro lado. Lo que se publica en Play sigue siendo la misma web
 * —se actualiza sola, sin version nueva por cada texto que se corrige—;
 * lo unico que hay que volver a subir a Play es cuando cambia algo de
 * este archivo. Ver PLAY-STORE.md.
 *
 * `start_url` es la portada y no una pantalla de adentro: el que lo
 * instala desde la pagina de una subasta no quiere que el icono le abra
 * siempre esa subasta.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    /*
     * Identifica la app aunque cambie `start_url`. Vale la pena ponerlo
     * antes de publicar en Play y no despues: si se agrega cuando la app
     * ya esta instalada en los telefonos, Chrome la toma por otra.
     */
    id: "/",
    name: "Comité de La Fundación Rotaria · Distrito 4921",
    // Lo que entra abajo del icono en la pantalla de inicio. Mas largo
    // que esto, Android lo corta con puntos suspensivos.
    short_name: "Rotary 4921",
    description:
      "Las campañas del distrito, el Informativo del comité, el calendario y las subastas solidarias.",
    lang: "es-AR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f2f3f5",
    theme_color: "#0067c8",
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      /*
       * El maskable es otro archivo y no el mismo: Android le recorta un
       * circulo al icono, y el que sirve para el navegador queda con los
       * dientes de la rueda comidos. Este trae el logo mas chico, con
       * aire alrededor.
       */
      {
        src: "/icono-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    // Lo que aparece al mantener apretado el icono. Son las dos
    // pantallas que se miran sueltas; la compra se entra desde la
    // portada, que es donde se ve que campaña esta abierta.
    shortcuts: [
      {
        name: "El Informativo",
        url: "/informativo",
        icons: [{ src: "/icono-192.png", sizes: "192x192" }],
      },
      {
        name: "Calendario",
        url: "/calendario",
        icons: [{ src: "/icono-192.png", sizes: "192x192" }],
      },
    ],
  };
}

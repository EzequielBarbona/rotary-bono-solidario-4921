"use client";

import { useEffect } from "react";

/*
 * Registra el service worker de `public/sw.js`.
 *
 * Va en un componente de cliente y dentro de un efecto porque
 * `navigator` no existe en el servidor. No dibuja nada.
 *
 * Se registra tambien en desarrollo: el service worker no cachea
 * pantallas, asi que no hay nada que se quede pegado, y tenerlo
 * apagado en local es la forma de que un problema de instalacion
 * aparezca recien en produccion.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      // No se le avisa a la persona: sin service worker el sitio anda
      // igual, lo unico que pierde es poder instalarse.
      console.error("[pwa] no se pudo registrar el service worker", error);
    });
  }, []);

  return null;
}

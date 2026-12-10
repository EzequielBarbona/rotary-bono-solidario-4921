/*
 * El service worker del sitio. Hace una sola cosa: contestar algo
 * decente cuando el telefono se queda sin señal.
 *
 * Existe porque Chrome no ofrece "Instalar app" si el sitio no tiene
 * uno, no porque haga falta cachear. Y **a proposito no cachea ninguna
 * pantalla**: casi todo lo que se muestra sale de la base —numeros
 * libres, ofertas de una subasta, pedidos— y un service worker que
 * guarde eso le muestra a alguien la grilla de hace media hora y lo deja
 * eligiendo un numero que ya se vendio. Es la misma trampa que la
 * memoria corta y el CDN, pero peor: esta vive en el telefono de la
 * persona y no se limpia con un redeploy.
 *
 * La pagina de "sin conexion" va escrita acá adentro, con los estilos
 * pegados, y no es una ruta del sitio: sin señal tampoco se puede bajar
 * la hoja de estilos ni el javascript, asi que una pagina de Next
 * guardada en el cache se veria sin formato. Lo unico que se garantiza
 * es lo que el service worker puede armar solo.
 */

const SIN_CONEXION = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sin conexión · Distrito 4921</title>
<style>
  body {
    margin: 0; min-height: 100vh; display: flex; align-items: center;
    justify-content: center; background: #f2f3f5; color: #393a4a;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    padding: 24px; text-align: center;
  }
  main { max-width: 26rem; display: flex; flex-direction: column; gap: 12px; }
  h1 { color: #17458f; font-size: 1.5rem; margin: 0; }
  p { margin: 0; line-height: 1.5; }
  button {
    margin-top: 8px; align-self: center; border: 0; border-radius: 999px;
    background: #0067c8; color: #fff; font-weight: 700; font-size: 1rem;
    padding: 12px 28px;
  }
</style>
</head>
<body>
  <main>
    <h1>Te quedaste sin conexión</h1>
    <p>No se pudo cargar la página. Fijate si tenés señal o datos y volvé a probar.</p>
    <button onclick="location.reload()">Reintentar</button>
  </main>
</body>
</html>`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (evento) => {
  evento.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;

  // Solo las navegaciones. Las fotos, los estilos y las llamadas a la
  // API pasan de largo: que falle una imagen es mejor que servir una
  // respuesta vieja de la API.
  if (pedido.mode !== "navigate" || pedido.method !== "GET") return;

  evento.respondWith(
    fetch(pedido).catch(
      () =>
        new Response(SIN_CONEXION, {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        })
    )
  );
});

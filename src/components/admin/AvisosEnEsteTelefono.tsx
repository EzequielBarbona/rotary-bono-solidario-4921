"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/*
 * El boton de prender los avisos, que es por telefono y no por cuenta.
 *
 * La misma persona entra desde la computadora del club y desde su
 * celular, y quiere los avisos en el celular: lo que se guarda es la
 * direccion que da el navegador de **este** aparato. Por eso la pantalla
 * dice "en este teléfono" y muestra aparte cuantos otros tiene prendidos;
 * sin eso, alguien que ya los prendio en el celular entra desde la
 * computadora, ve el boton apagado y cree que no le andan.
 */

type Estado =
  | "cargando"
  | "sin-soporte"
  | "sin-configurar"
  | "bloqueado"
  | "apagado"
  | "prendido";

/**
 * La clave VAPID viaja en base64 url-safe y `pushManager` la pide en
 * bytes. Es la conversion que todo el mundo copia y pega; va escrita acá
 * para no sumar una dependencia por doce lineas.
 */
function aBytes(base64UrlSafe: string): Uint8Array<ArrayBuffer> {
  const relleno = "=".repeat((4 - (base64UrlSafe.length % 4)) % 4);
  const normal = (base64UrlSafe + relleno).replace(/-/g, "+").replace(/_/g, "/");
  const crudo = atob(normal);
  const bytes = new Uint8Array(new ArrayBuffer(crudo.length));
  for (let i = 0; i < crudo.length; i++) bytes[i] = crudo.charCodeAt(i);
  return bytes;
}

/** Para distinguir un aparato de otro en la lista. No identifica a nadie. */
function comoSeLlamaEsteAparato(): string {
  const ua = navigator.userAgent;
  const sistema = /Android/i.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/i.test(ua)
      ? "iPhone o iPad"
      : /Windows/i.test(ua)
        ? "Windows"
        : /Mac/i.test(ua)
          ? "Mac"
          : "Otro";
  const navegador = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Safari\//.test(ua)
            ? "Safari"
            : "navegador";
  return `${sistema} · ${navegador}`;
}

/** Los otros aparatos de la misma cuenta, como los lista la API. */
type Aparato = { fin: string; aparato: string | null };

export function AvisosEnEsteTelefono() {
  const [estado, setEstado] = useState<Estado>("cargando");
  const [otros, setOtros] = useState<Aparato[]>([]);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const clave = useRef<string | null>(null);

  const mirar = useCallback(async () => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setEstado("sin-soporte");
      return;
    }

    const res = await fetch("/api/push").catch(() => null);
    const datos = res?.ok ? await res.json().catch(() => null) : null;
    if (!datos?.hay || !datos.clave) {
      setEstado("sin-configurar");
      return;
    }
    clave.current = datos.clave as string;

    const registro = await navigator.serviceWorker.ready;
    const suscripcion = await registro.pushManager.getSubscription();
    /*
     * "mios" son todos los aparatos de la cuenta, este incluido. Cual es
     * este lo descarta el navegador y no el servidor: el servidor no
     * sabe desde cual de ellos se esta mirando la pantalla.
     */
    const mios: Aparato[] = Array.isArray(datos.mios) ? datos.mios : [];
    const estaDireccion = suscripcion?.endpoint.slice(-24) ?? null;
    setOtros(mios.filter((m) => m.fin !== estaDireccion));

    if (suscripcion) {
      setEstado("prendido");
      return;
    }
    setEstado(Notification.permission === "denied" ? "bloqueado" : "apagado");
  }, []);

  useEffect(() => {
    /*
     * Va en un `setTimeout` y no derecho en el efecto porque lo que se
     * lee es de afuera de React —el permiso del navegador, la
     * suscripcion del service worker, las claves del servidor— y React
     * se queja si el primer dibujado queda encadenado a eso.
     */
    const reloj = setTimeout(() => {
      mirar().catch(() => setEstado("sin-soporte"));
    }, 0);
    return () => clearTimeout(reloj);
  }, [mirar]);

  async function prender() {
    setError(null);
    setAviso(null);
    setTrabajando(true);
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") {
        setEstado(permiso === "denied" ? "bloqueado" : "apagado");
        return;
      }

      const registro = await navigator.serviceWorker.ready;
      const suscripcion = await registro.pushManager.subscribe({
        // Obligatorio en Chrome: compromete a que cada aviso se vea en
        // la pantalla. Un push silencioso directamente no se entrega.
        userVisibleOnly: true,
        applicationServerKey: aBytes(clave.current!),
      });

      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          suscripcion: suscripcion.toJSON(),
          aparato: comoSeLlamaEsteAparato(),
        }),
      });
      if (!res.ok) {
        /*
         * Si el servidor no la pudo guardar, se desuscribe: dejarla viva
         * en el navegador haria que la pantalla diga "prendido" para
         * siempre y no llegue nunca nada.
         */
        await suscripcion.unsubscribe().catch(() => {});
        const datos = await res.json().catch(() => null);
        setError(datos?.error ?? "No se pudieron prender los avisos.");
        return;
      }
      await mirar();
      setAviso("Listo. Te van a llegar a este teléfono.");
    } catch {
      setError("El navegador no pudo suscribirse a los avisos.");
    } finally {
      setTrabajando(false);
    }
  }

  async function apagar() {
    setError(null);
    setAviso(null);
    setTrabajando(true);
    try {
      const registro = await navigator.serviceWorker.ready;
      const suscripcion = await registro.pushManager.getSubscription();
      if (suscripcion) {
        await fetch("/api/push", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op: "borrar", endpoint: suscripcion.endpoint }),
        }).catch(() => null);
        await suscripcion.unsubscribe().catch(() => {});
      }
      await mirar();
      setAviso("Apagados en este teléfono.");
    } catch {
      setError("No se pudieron apagar los avisos.");
    } finally {
      setTrabajando(false);
    }
  }

  async function probar() {
    setError(null);
    setAviso(null);
    setTrabajando(true);
    try {
      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "probar" }),
      });
      const datos = await res.json().catch(() => null);
      if (!res.ok) {
        setError(datos?.error ?? "No se pudo mandar la prueba.");
        return;
      }
      setAviso(
        datos?.mandados > 0
          ? "Mandado. Debería aparecer en un segundo."
          : "No salió a ningún teléfono. Probá apagar y volver a prender."
      );
    } catch {
      setError("No se pudo mandar la prueba.");
    } finally {
      setTrabajando(false);
    }
  }

  const otrosTexto =
    otros.length === 0
      ? null
      : `También los tenés prendidos en ${
          otros.length === 1 ? "otro aparato" : `otros ${otros.length} aparatos`
        }: ${otros.map((o) => o.aparato ?? "sin nombre").join(", ")}.`;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      {estado === "cargando" && <p className="text-slate-600">Viendo cómo está…</p>}

      {estado === "sin-soporte" && (
        <p className="text-slate-600">
          Este navegador no sabe recibir avisos. En Android andan con Chrome; en
          iPhone, agregando el sitio a la pantalla de inicio desde Compartir y
          abriéndolo desde ahí.
        </p>
      )}

      {estado === "sin-configurar" && (
        <p className="text-slate-600">
          Los avisos todavía no están configurados en el sitio. Falta cargar las
          claves del servicio de push.
        </p>
      )}

      {estado === "bloqueado" && (
        <div className="space-y-2 text-slate-600">
          <p className="font-medium text-slate-900">
            Los avisos están bloqueados en este navegador.
          </p>
          <p>
            El navegador no vuelve a preguntar una vez que se le dijo que no. Se
            destraba desde el candado de la barra de direcciones → Notificaciones
            → Permitir, y después se puede prender acá.
          </p>
        </div>
      )}

      {(estado === "apagado" || estado === "prendido") && (
        <div className="space-y-3">
          <p className="text-slate-900">
            {estado === "prendido"
              ? "Los avisos están prendidos en este teléfono."
              : "Los avisos están apagados en este teléfono."}
          </p>
          <div className="flex flex-wrap gap-2">
            {estado === "prendido" ? (
              <>
                <button
                  type="button"
                  onClick={probar}
                  disabled={trabajando}
                  className="rounded-lg bg-[#0067c8] px-4 py-2 font-medium text-white disabled:opacity-50"
                >
                  Mandarme una prueba
                </button>
                <button
                  type="button"
                  onClick={apagar}
                  disabled={trabajando}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700 disabled:opacity-50"
                >
                  Apagar en este teléfono
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={prender}
                disabled={trabajando}
                className="rounded-lg bg-[#0067c8] px-4 py-2 font-medium text-white disabled:opacity-50"
              >
                Prender los avisos
              </button>
            )}
          </div>
        </div>
      )}

      {otrosTexto && <p className="mt-3 text-sm text-slate-600">{otrosTexto}</p>}
      {aviso && <p className="mt-3 text-sm text-emerald-700">{aviso}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
    </div>
  );
}

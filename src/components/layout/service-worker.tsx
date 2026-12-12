"use client";

import { useEffect } from "react";

/**
 * Registra el service worker (public/sw.js) para que la app abra sin internet.
 * Solo en la versión publicada: en desarrollo (npm run dev) guardaría archivos viejos y confunde.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
  }, []);
  return null;
}

/** Al salir de la cuenta: borra los datos guardados de la API en el celu. */
export function clearOfflineApiCache() {
  if (typeof navigator !== "undefined" && navigator.serviceWorker?.controller) {
    navigator.serviceWorker.controller.postMessage("clear-api");
  }
}

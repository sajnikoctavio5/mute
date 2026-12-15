/*
  Service worker de MUTE: hace que la app abra sin internet.
  - Páginas: primero la red; si no hay conexión, la última versión guardada.
  - Archivos de la app (/_next/static): se guardan y se sirven desde el celu.
  - Datos de Supabase (temas, perfiles, posteos): primero la red; sin conexión, lo último que viste.
  - Temas guardados (mp3 y portadas en "mute-saved-v1"): siempre desde el celu.
  Cambiá VERSION cuando cambies este archivo, así se limpian las caches viejas.
*/
const VERSION = "v1";
const PAGES = `mute-pages-${VERSION}`;
const STATIC = `mute-static-${VERSION}`;
const API = `mute-api-${VERSION}`;
const MEDIA = `mute-media-${VERSION}`;
const SAVED = "mute-saved-v1"; // la maneja la app (src/lib/offline.ts): no se borra al actualizar
const STEMS = "mute-stems-v1"; // modelo de separación de stems (lo guarda public/workers/stems-worker.mjs)
const KEEP = [PAGES, STATIC, API, MEDIA, SAVED, STEMS];

// Tablas públicas que vale la pena tener sin conexión (nada privado como notificaciones o bloqueos).
const API_TABLES = /\/rest\/v1\/(tracks|posts|profiles|comments|post_replies)\b/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((c) => c.addAll(["/", "/guardados"]))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// La app avisa al salir de la cuenta: se borran los datos guardados de la API.
self.addEventListener("message", (event) => {
  if (event.data === "clear-api") event.waitUntil(caches.delete(API));
});

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(request)) || (fallbackUrl && (await cache.match(fallbackUrl)));
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

/** Responde un pedido con Range (el <audio> de Safari lo exige) a partir de un archivo guardado entero. */
async function rangeResponse(request, res) {
  const range = request.headers.get("range");
  if (!range) return res;
  const blob = await res.blob();
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const size = blob.size;
  let start = m && m[1] ? Number(m[1]) : 0;
  let end = m && m[2] ? Number(m[2]) : size - 1;
  if (m && !m[1] && m[2]) {
    start = size - Number(m[2]);
    end = size - 1;
  }
  end = Math.min(end, size - 1);
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type": res.headers.get("Content-Type") || "audio/mpeg",
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
    },
  });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Archivos de Supabase Storage (audio y portadas)
  if (url.pathname.includes("/storage/v1/object/public/")) {
    event.respondWith(
      (async () => {
        const saved = await caches.open(SAVED);
        const hit = await saved.match(url.href);
        if (hit) return rangeResponse(request, hit);
        // Las portadas se guardan solas para verlas sin conexión; los mp3 solo si los guardás vos.
        if (url.pathname.includes("/public/covers/")) return cacheFirst(request, MEDIA);
        return fetch(request);
      })(),
    );
    return;
  }

  // Datos públicos de Supabase
  if (url.pathname.startsWith("/rest/v1/") && API_TABLES.test(url.pathname)) {
    event.respondWith(networkFirst(request, API));
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request, STATIC));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, PAGES, "/"));
  }
});

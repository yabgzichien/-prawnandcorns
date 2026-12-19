// Only cache public offline assets. Never cache API responses, chat data,
// campus records, HTML navigation responses or deployment-specific JS chunks.
const CACHE = "xmum-compass-offline-v1";
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([
    "/offline.html", "/brand/pwa/icon-192.png",
  ])));
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("xmum-compass-offline-") && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (event.request.mode === "navigate" && !url.pathname.startsWith("/api/") && !url.pathname.startsWith("/demo")) {
    event.respondWith(fetch(event.request).catch(async () => {
      return await caches.match("/offline.html", { cacheName: CACHE }) || Response.error();
    }));
  } else if (url.pathname === "/brand/pwa/icon-192.png") {
    event.respondWith(caches.match(event.request, { cacheName: CACHE }).then(response => response || fetch(event.request)));
  }
});

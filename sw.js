// The cloud edition is online-only. Never cache account data, HTML, documents or sign-in responses.
const CACHE = "folio-art-1";
const artwork = new Set(["/icon-192.png", "/icon-512.png", "/lake.jpg", "/books.jpg"]);
self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const u = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    u.origin !== self.location.origin ||
    !artwork.has(u.pathname) ||
    u.search
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(event.request);
      if (cached) return cached;
      const r = await fetch(event.request);
      if (r.ok && !r.redirected && r.headers.get("content-type")?.startsWith("image/"))
        await cache.put(event.request, r.clone()).catch(() => {});
      return r;
    })().catch(() => fetch(event.request))
  );
});

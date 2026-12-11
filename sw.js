/*
 * Service worker: makes repeat visits near-instant and keeps the site readable offline.
 * - Pages: network first (always the latest deploy), cached copy only when offline.
 * - /static/ (content-hashed JS/CSS), /fonts/, /img/: cache first; a new deploy has new file names.
 * Only same-origin GET requests are touched: the tracking script, GitHub APIs and the contact form go straight to the network.
 * Bump VERSION to drop every cached file.
 */
const VERSION = "v1";
const CACHE = `zb-${VERSION}`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("zb-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("/", copy)); }
          return res;
        })
        .catch(() => caches.match("/"))
    );
    return;
  }

  if (/^\/(static|fonts|img)\//.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
  }
});

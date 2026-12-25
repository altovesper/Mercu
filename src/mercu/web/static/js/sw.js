/* Offline shell: the app screen and the last snapshots stay readable
   on a dock with no signal. Pages and data are network-first; static
   files are cache-first (their URLs carry a version). */
const VERSION = "mercu-v5";
const SHELL = [
  "/app",
  "/static/css/mercu.css?v=3",
  "/static/js/common.js?v=3",
  "/static/js/scene.js?v=3",
  "/static/js/replay.js?v=3",
  "/static/js/app.js?v=3",
  "/static/fonts/instrument-sans-latin-600-normal.woff2",
  "/static/fonts/hanken-grotesk-latin-400-normal.woff2",
  "/static/brand/mercu-lockup-reverse.svg",
  "/static/edge/shore.svg",
  "/static/brand/favicon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request) {
  const cache = await caches.open(VERSION);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) cache.put(request, fresh.clone());
    return fresh;
  } catch (err) {
    const hit = await cache.match(request, { ignoreSearch: request.mode === "navigate" && new URL(request.url).pathname === "/app" });
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(request);
  if (hit) return hit;
  const fresh = await fetch(request);
  if (fresh.ok) cache.put(request, fresh.clone());
  return fresh;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith("/static/")) {
    event.respondWith(cacheFirst(req));
  } else if (url.pathname.startsWith("/api/snapshot") || req.mode === "navigate") {
    event.respondWith(networkFirst(req));
  }
});

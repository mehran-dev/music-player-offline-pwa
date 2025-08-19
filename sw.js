/* Service Worker — PWA Music Player (fixed) */
const VERSION = "v1.0.1";
const APP_CACHE = `app-${VERSION}`;
const MEDIA_CACHE = `media-${VERSION}`;

const ORIGIN = self.location.origin;
// Helper to make absolute URLs relative to the SW scope
const ABS = (path) => new URL(path, self.registration.scope).toString();

// Precache (app shell + demo media)
const APP_SHELL = [
  ABS("index.html"),
  ABS("styles.css"),
  ABS("app.js"),
  ABS("manifest.webmanifest"),
  ABS("assets/img/cover.svg"),
  ABS("assets/music/track1.wav"),
  ABS("assets/music/track2.wav"),
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((k) => {
            const isCurrent = k === APP_CACHE || k === MEDIA_CACHE;
            return isCurrent ? null : caches.delete(k);
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;

  // Only handle GET http/https requests from same origin.
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isHttp = url.protocol === "http:" || url.protocol === "https:";
  if (!isHttp) return; // ignore chrome-extension:, blob:, etc.
  const sameOrigin = url.origin === ORIGIN;

  // Navigation requests: network-first with offline fallback to cached index.html
  if (req.mode === "navigate" && sameOrigin) {
    event.respondWith(networkFirstNavigation(req));
    return;
  }

  // Audio files: cache-first
  if (
    sameOrigin &&
    (req.destination === "audio" || /\.(mp3|wav|ogg)$/i.test(url.pathname))
  ) {
    event.respondWith(cacheFirst(req, MEDIA_CACHE));
    return;
  }

  // Images: cache-first
  if (
    sameOrigin &&
    (req.destination === "image" ||
      /\.(png|jpe?g|svg|webp|gif|avif)$/i.test(url.pathname))
  ) {
    event.respondWith(cacheFirst(req, APP_CACHE));
    return;
  }

  // Everything else (same-origin): stale-while-revalidate
  if (sameOrigin) {
    event.respondWith(staleWhileRevalidate(req, APP_CACHE));
    return;
  }

  // Cross-origin: let the network handle it (don’t interfere)
});

/* ---------- Strategies ---------- */

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;

  try {
    const res = await fetch(request);
    if (res && res.ok) cache.put(request, res.clone());
    return res;
  } catch {
    // No cached response and network failed
    return new Response("", {
      status: 504,
      statusText: "Gateway Timeout (offline)",
    });
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: true });

  const networkPromise = fetch(request)
    .then((res) => {
      if (res && res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => null);

  // Prefer cached immediately; if none, wait for network; if both fail, return a fallback Response
  if (cached) return cached;

  const networkRes = await networkPromise;
  if (networkRes) return networkRes;

  return new Response("", {
    status: 504,
    statusText: "Gateway Timeout (offline)",
  });
}

async function networkFirstNavigation(request) {
  try {
    const res = await fetch(request);
    // Optionally cache index when online (not required)
    return res;
  } catch {
    // Offline fallback to cached index.html
    const cache = await caches.open(APP_CACHE);
    const fallback = await cache.match(ABS("index.html"), {
      ignoreSearch: true,
    });
    return (
      fallback ||
      new Response("<h1>Offline</h1>", {
        headers: { "Content-Type": "text/html" },
        status: 200,
      })
    );
  }
}

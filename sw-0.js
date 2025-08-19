/* Service Worker for Offline PWA Music Player */
const VERSION = "v1.0.0";
const APP_CACHE = `app-shell-${VERSION}`;
const AUDIO_CACHE = `audio-${VERSION}`;

const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./assets/img/cover.svg",
  "./assets/music/track1.wav",
  "./assets/music/track2.wav",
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
          keys.map((k) =>
            (k.startsWith("app-shell-") || k.startsWith("audio-")) &&
            k !== APP_CACHE &&
            k !== AUDIO_CACHE
              ? caches.delete(k)
              : null
          )
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  // Only handle GET
  if (req.method !== "GET") return fetch(req);

  const url = new URL(req.url);

  // Navigation requests: always serve the cached shell (SPA-style)
  if (req.mode === "navigate") {
    event.respondWith(
      caches
        .match("./index.html", { cacheName: APP_CACHE })
        .then((res) => res || fetch(req))
    );
    return;
  }

  // Audio files: cache-first
  if (
    req.destination === "audio" ||
    url.pathname.endsWith(".mp3") ||
    url.pathname.endsWith(".wav") ||
    url.pathname.endsWith(".ogg")
  ) {
    event.respondWith(cacheFirst(req, AUDIO_CACHE));
    return;
  }

  // Images: cache-first
  if (
    req.destination === "image" ||
    url.pathname.match(/\.(png|jpg|jpeg|svg|webp)$/i)
  ) {
    event.respondWith(cacheFirst(req, APP_CACHE));
    return;
  }

  // Everything else: stale-while-revalidate
  event.respondWith(staleWhileRevalidate(req, APP_CACHE));
});

/* async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const res = await fetch(request);
  if (res && res.ok) cache.put(request, res.clone());
  return res;
} */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    // 🔥 skip chrome-extension:// and other unsupported schemes
    if (response.ok && request.url.startsWith("http")) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    return cached; // fallback if offline
  }
}

/* async function staleWhileRevalidate(request, cacheName) {

  
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: true });
  const networkPromise = fetch(request)
    .then((res) => {
      if (res && res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => cached);
  return cached || networkPromise;
} */

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);

  // 1. Try to get from cache first
  const cached = await cache.match(request, { ignoreSearch: true });

  // 2. Update cache in background (only http/https)
  const networkPromise = fetch(request)
    .then((res) => {
      if (res && res.ok && request.url.startsWith("http")) {
        cache.put(request, res.clone());
      }
      return res;
    })
    .catch(() => {
      // fallback to cache if offline
      return cached;
    });

  // 3. Return cached immediately, else wait for network
  return cached || networkPromise;
}

// Fragrances In — minimal service worker for the installable (PWA) app.
// Safe by design:
// - Navigation / HTML requests: network-first with cache fallback, so a new
//   deploy is never hidden behind a stale app shell.
// - Versioned, content-hashed static assets (/static/*, /images/*, fonts):
//   cache-first, refreshed in the background.
// - API calls (/api/*) and all other origins: network only, never cached.
// - Old caches are deleted on activate.
const CACHE_NAME = 'fragrances-in-v1';
const APP_SHELL = ['/', '/index.html'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // third-party: network only
  if (url.pathname.startsWith('/api/')) return; // API: network only, never cached

  if (request.mode === 'navigate' || url.pathname.endsWith('.html')) {
    // Pages: network-first so deploys show up immediately; offline falls back to cache.
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match('/index.html'))
        )
    );
    return;
  }

  if (
    url.pathname.startsWith('/static/') ||
    url.pathname.startsWith('/images/') ||
    /\.(js|css|png|jpg|jpeg|webp|svg|ico|woff2?|ttf)$/i.test(url.pathname)
  ) {
    // Hashed static assets: cache-first, refreshed in the background.
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
        return cached || network;
      })
    );
  }
  // Everything else: network only.
});

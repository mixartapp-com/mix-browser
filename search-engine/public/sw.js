/**
 * MIX Search — Service Worker для PWA
 * Кэширование статических ресурсов и офлайн-доступ к поисковому интерфейсу.
 * Отдаётся express.static из search-engine/public → /sw.js на origin mix-search.
 */

const CACHE_NAME = 'mix-search-v1.2.17';
const STATIC_ASSETS = [
  '/search.html',
  '/styles.css',
  '/search.js',
];
// Реальные маршруты mix-search (проверены в server.js).
const API_CACHE_ROUTES = [
  '/api/regions',
  '/api/bangs',
  '/api/safe-search',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // не валить install, если один ресурс временно недоступен
      return cache.addAll(STATIC_ASSETS).catch(() => Promise.resolve());
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Только same-origin
  if (url.origin !== self.location.origin) { event.respondWith(fetch(event.request)); return; }

  // Статика — кэш + обновление из сети, offline fallback
  if (STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        fetch(event.request).then((response) => {
          if (response && response.ok) cache.put(event.request, response.clone());
          return response;
        }).catch(() => cache.match(event.request))
      )
    );
    return;
  }

  // API-маршруты — сеть приоритет, кэш fallback
  if (API_CACHE_ROUTES.includes(url.pathname)) {
    event.respondWith(
      fetch(event.request).then((response) => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      }).catch(() => caches.match(event.request))
    );
    return;
  }

  // Поисковые запросы — сеть приоритет, кэш как fallback
  if (url.pathname.startsWith('/api/search')) {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
    return;
  }

  // Остальное — сеть
  event.respondWith(fetch(event.request));
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

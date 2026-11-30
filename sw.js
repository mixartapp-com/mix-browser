/**
 * MIX Browser — Service Worker для PWA
 * Кэширование статических ресурсов и офлайн-доступ к поисковому интерфейсу
 */

const CACHE_NAME = 'mix-search-v1.2.12';
const STATIC_ASSETS = [
  '/',
  '/search.html',
  '/styles.css',
  '/search.js',
  '/manifest.json',
];

// API кэшируемых маршрутов
const API_CACHE_ROUTES = [
  '/api/regions',
  '/api/bangs',
  '/api/safe-search',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Статические ресурсы — кэш с сетевым обновлением
  if (STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        return fetch(event.request).then((response) => {
          cache.put(event.request, response.clone());
          return response;
        }).catch(() => {
          return cache.match(event.request);
        });
      })
    );
    return;
  }

  // API запросы — кэш с коротким TTL (сеть приоритет)
  if (API_CACHE_ROUTES.includes(url.pathname)) {
    event.respondWith(
      fetch(event.request).then((response) => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, clone);
        });
        return response;
      }).catch(() => {
        return caches.match(event.request);
      })
    );
    return;
  }

  // Поисковые запросы — сеть приоритет, кэш как fallback
  if (url.pathname.startsWith('/api/search')) {
    event.respondWith(
      fetch(event.request).catch(() => {
        return caches.match(event.request);
      })
    );
    return;
  }

  // Остальные запросы — сеть сначала
  event.respondWith(fetch(event.request));
});

// Сообщение о завершении установки
self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') {
    self.skipWaiting();
  }
});
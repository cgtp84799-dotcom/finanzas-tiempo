// Service Worker simple y robusto - sin dependencias externas
const CACHE_NAME = "finanzas-tiempo-v1";
const STATIC_ASSETS = [
  "/",
  "/dashboard",
  "/chat",
  "/finanzas",
  "/tiempo",
  "/metas",
  "/manifest.json",
];

// Instalar: cachear assets estáticos
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(() => {
        // Ignorar errores de assets que aún no existen en build
      });
    })
  );
  self.skipWaiting();
});

// Activar: limpiar cachés antiguos
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch: estrategia network-first para API, cache-first para estáticos
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // No interceptar requests que no sean GET o que sean a otro origen
  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  // API routes: siempre red, no cachear
  if (url.pathname.startsWith("/api/")) {
    return;
  }

  // Páginas y assets: network-first con fallback a caché
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200) {
          const cloned = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, cloned));
        }
        return response;
      })
      .catch(() => caches.match(request).then((res) => res || caches.match("/")))
  );
});

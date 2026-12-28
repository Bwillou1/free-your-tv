const CACHE_NAME = 'free-your-tv-shell-v4';
const SHELL = ['./', './remote/', './manifest.json', './remote-manifest.json', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.allSettled(SHELL.map((path) => caches.open(CACHE_NAME).then((cache) => cache.add(path))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('free-your-tv-shell-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const containsPairingSecret = ['pair', 'secret', 'tv', 'token'].some((key) => url.searchParams.has(key));
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && !containsPairingSecret) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const remote = url.pathname.includes('/remote');
          return (await caches.match(remote ? './remote/' : './')) || Response.error();
        }
        return Response.error();
      })
  );
});

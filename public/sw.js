const CACHE_NAME = 'free-your-tv-shell-v5';
const SHELL = [
  './',
  './remote/',
  './manifest.json',
  './remote-manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

const STATIC_FILES = new Set([
  '',
  'index.html',
  'remote/',
  'remote/index.html',
  'manifest.json',
  'remote-manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png'
]);
const STATIC_ASSET_PATTERN = /^assets\/[A-Za-z0-9_.-]+\.(?:js|css|woff2?|ttf|svg)$/i;
const SENSITIVE_PATH_PATTERN = /(?:^|\/)(?:config\.json|config\.json\.sig|blocklist(?:\.json|\.csv)?|.*\.xml(?:\.gz)?|.*\.m3u8?|.*\.mpd|.*\.key)$/i;

function relativeAppPath(url) {
  try {
    const scope = new URL(self.registration.scope);
    if (url.origin !== scope.origin) return null;
    const scopePath = scope.pathname.endsWith('/') ? scope.pathname : `${scope.pathname}/`;
    if (!url.pathname.startsWith(scopePath)) return null;
    return url.pathname.slice(scopePath.length);
  } catch {
    return null;
  }
}

// Only cache known app shell/static build assets; never cache config, blocklists, EPG, or streams.
function isCacheableAsset(url) {
  const relative = relativeAppPath(url);
  if (relative === null || url.search) return false;
  if (SENSITIVE_PATH_PATTERN.test(relative) || relative.startsWith('wallpapers/')) return false;
  if (relative.includes('blocklist') || relative.endsWith('config.json')) return false;
  if (STATIC_FILES.has(relative)) return true;
  return STATIC_ASSET_PATTERN.test(relative);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(SHELL.map((path) => cache.add(path)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (!isCacheableAsset(url)) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          void caches.open(CACHE_NAME)
            .then((cache) => cache.put(request, copy))
            .catch(() => undefined);
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const relative = relativeAppPath(url);
        if (request.mode === 'navigate' && (relative === '' || relative === 'remote/' || relative === 'remote/index.html')) {
          return (await caches.match(relative.startsWith('remote') ? './remote/' : './')) || Response.error();
        }
        return Response.error();
      })
  );
});

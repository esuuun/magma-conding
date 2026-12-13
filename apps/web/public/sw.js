// Keeps the e-ticket and status pages usable without signal at the basecamp.
const CACHE_NAME = 'garis-v2-offline-3';

async function cacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  const res = await fetch('/index.html', { cache: 'no-store' });
  if (!res.ok) return;
  const html = await res.clone().text();
  await cache.put('/index.html', res);
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  await cache.addAll(assets);
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheAppShell().catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request, fallbackKey = request) {
  try {
    const res = await fetch(request);
    if (res.ok) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(fallbackKey, res.clone());
    }
    return res;
  } catch (err) {
    const cached = await caches.match(fallbackKey);
    if (cached) return cached;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate' && !url.pathname.startsWith('/api/')) {
    event.respondWith(networkFirst(request, '/index.html'));
  } else if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/api/public/tiket/') ||
    url.pathname.startsWith('/api/public/status/')
  ) {
    event.respondWith(networkFirst(request));
  }
});

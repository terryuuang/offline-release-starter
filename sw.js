const RELEASE = 'v1';
const SCOPE = self.registration.scope;
const PREFIX = `offline-release-starter:${SCOPE}:`;
const CACHE = PREFIX + RELEASE;
const urlFor = path => new URL(path, SCOPE).href;
const HOME = urlFor('./index.html');
const ASSETS = [HOME, urlFor('./style.css'), urlFor('./app.js')];
const ROOTS = new Set([SCOPE, HOME]);

self.addEventListener('install', event => {
  // A missing required file aborts this install before it can replace the old worker.
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== CACHE)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const isHome = request.mode === 'navigate' && ROOTS.has(url.origin + url.pathname);
  const key = isHome ? HOME : request.url;
  if (!ASSETS.includes(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(key)) || fetch(request);
  })());
});

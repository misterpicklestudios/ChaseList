// Always takes the newest version when online; keeps the app and seen photos for offline.
const SHELL = 'chaselist-shell', PHOTOS = 'chaselist-photos';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (['assets.tcgdex.net', 'images.pokemontcg.io', 'images.scrydex.com', 'tcgplayer-cdn.tcgplayer.com'].includes(url.hostname)) {
    e.respondWith(caches.open(PHOTOS).then(async (c) => {
      const hit = await c.match(url.href);
      if (hit) return hit;
      const res = await fetch(url.href, { mode: 'cors', credentials: 'omit' }).catch(() => fetch(e.request));
      if (res.ok) { c.put(url.href, res.clone()); c.keys().then((k) => k.length > 400 && c.delete(k[0])); }
      return res;
    }));
  } else if (url.origin === location.origin && !url.pathname.startsWith('/api/')) {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  }
});

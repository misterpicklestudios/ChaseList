// The newest version when online; the app, the card data and the photos you have seen when offline.
const VERSION = 'dev', SHELL = 'binderful-shell', PHOTOS = 'binderful-photos';
const FILES = ['/', 'style.css', 'text.js', 'core.js', 'ja.js', 'photos.js', 'photos.json', 'qr.js', 'store.js', 'scan.js', 'app.js', 'fresh.js', 'see.js', 'seeworker.js', 'icon.svg', 'icon-192.png', 'app.webmanifest', 'fonts/barlow-400.woff2', 'fonts/barlow-600.woff2', 'fonts/barlow-condensed-700.woff2', 'fonts/barlow-condensed-800i.woff2'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => 0))))); });
self.addEventListener('activate', (e) => e.waitUntil(clients.claim()));
let puts = 0;
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (['assets.tcgdex.net', 'images.pokemontcg.io', 'images.scrydex.com', 'tcgplayer-cdn.tcgplayer.com'].includes(url.hostname)) e.respondWith(caches.open(PHOTOS).then(async (c) => {
    const hit = await c.match(url.href); if (hit) return hit;
    const res = await fetch(url.href, { mode: 'cors', credentials: 'omit' }).catch(() => fetch(e.request));
    if (res.ok) { c.put(url.href, res.clone()).catch(() => 0); if (++puts % 50 === 0) c.keys().then((k) => k.slice(0, Math.max(0, k.length - 3000)).forEach((x) => c.delete(x))); }
    return res;
  }));
  else if (url.origin === location.origin && !url.pathname.startsWith('/api/') && !/\/cards[a-z-]*\.bin$/.test(url.pathname)) e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(url.pathname, copy)).catch(() => 0); }
    return res;
  }).catch(async () => (await caches.match(url.pathname, { ignoreSearch: true })) || (e.request.mode === 'navigate' && (await caches.match('/'))) || Response.error()));
});

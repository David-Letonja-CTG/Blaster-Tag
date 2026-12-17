// Keeps the game on the phone so it opens with no internet (spec: installable-app).
// `npm run build` replaces 'dev' with the release's version, so each release gets a fresh cache.
const VERSION = 'dev';
const CACHE = `blaster-tag-${VERSION}`;
const FILES = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'js/app.js',
  'js/color.js',
  'js/compass.js',
  'js/game.js',
  'js/qr.js',
  'js/sound.js',
  'js/net/link.js',
  'js/net/room.js',
  'js/net/signal.js',
  'vendor/jsqr.mjs',
  'vendor/qrcode.mjs',
  'img/blaster.png',
  'img/blaster.json',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Cache first, so the game opens offline at once; the cache is refreshed in the background.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => hit);
      return hit ?? fresh;
    }),
  );
});

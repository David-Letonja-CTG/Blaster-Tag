// Replaces the old game's service worker at the old address (change: online-lobbies): it empties
// the old caches and sends every open page to the game's new address, so an installed copy does not
// keep opening the old game. It caches nothing.
const NEW = 'https://NEW_ADDRESS/';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
      await self.clients.claim();
      for (const c of await self.clients.matchAll({ type: 'window' })) {
        c.navigate(NEW + new URL(c.url).search).catch(() => {});
      }
    })(),
  );
});

// Every page opened here goes to the new address at once: not the network, whose HTTP cache may
// still hold the old game for minutes.
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') {
    e.respondWith(Response.redirect(NEW + new URL(e.request.url).search, 302));
  }
});

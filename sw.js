// Authenticated release: never cache API responses or legacy dashboard.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('smart-dnevnik-')).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
// Fetch uses the browser network; user records in localStorage are preserved.

// The first version of this site installed a service worker that showed a saved copy of the old
// page, so phones that visited it kept seeing the old app. Browsers fetch this file again to look
// for updates: this version deletes the old copy, removes itself and reloads open pages into the
// current site. The current site does not register a service worker.
self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('match-')) await caches.delete(key)
      }
      await self.registration.unregister()
      for (const client of await self.clients.matchAll({ type: 'window' })) {
        client.navigate(client.url)
      }
    })(),
  )
})

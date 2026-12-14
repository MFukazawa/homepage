// Each localized installation keeps its own practice shell and open chart library.
const scope = self.registration.scope;
const cacheName = 'guide-tones-v1-' + scope;
const library = '/data/chords-wjazzd.json';
const resources = /^\/_astro\/[\w.-]+\.(js|css)$/;
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => {
  if (!e.source?.url.startsWith(scope) || !Array.isArray(e.data?.urls)) return;
  e.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const urls = [
        ...new Set(e.data.urls.filter((url) => resources.test(url))),
      ];
      if (!urls.length) return e.ports[0]?.postMessage(false);
      try {
        const files = [scope, library, '/guide-icon.png', ...urls];
        await cache.addAll(files);
        for (const req of await cache.keys()) {
          if (
            !files.includes(req.url) &&
            !files.includes(new URL(req.url).pathname)
          )
            await cache.delete(req);
        }
        e.ports[0]?.postMessage(true);
      } catch {
        e.ports[0]?.postMessage(Boolean(await cache.match(scope)));
      }
    })(),
  );
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== 'GET') return;
  const page = url.origin + url.pathname === scope;
  if (
    !page &&
    url.pathname !== library &&
    !resources.test(url.pathname) &&
    url.pathname !== '/guide-icon.png'
  )
    return;
  e.respondWith(
    fetch(e.request).catch(async () => {
      const cache = await caches.open(cacheName);
      return (
        (await cache.match(page ? scope : url.pathname)) || Response.error()
      );
    }),
  );
});

// Each localized installation keeps its own practice shell and open chart library.
const scope = self.registration.scope;
const cacheName = 'guide-tones-v1-' + scope;
const library = '/data/chords-wjazzd.json';
const resources = /^\/_astro\/[\w.-]+\.(js|css)$/;
const sounds = new Set(sampledAudio);
const cachedNavigations = new Set();
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => {
  if (!e.source?.url.startsWith(scope) || !Array.isArray(e.data?.urls)) return;
  const servedFromCache = cachedNavigations.delete(e.source.id);
  e.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const urls = [
        ...new Set(e.data.urls.filter((url) => resources.test(url))),
      ];
      if (!urls.length) return e.ports[0]?.postMessage(false);
      const files = [scope, library, '/guide-icon.png', ...urls, ...sounds];
      try {
        if (servedFromCache || e.data.verifyOnly === true) {
          const cached = await Promise.all(files.map((file) => cache.match(file)));
          e.ports[0]?.postMessage(cached.every(Boolean));
          return;
        }
        const updates = (await Promise.all(
          files.map(async (file) => sounds.has(file) && await cache.match(file) ? null : file),
        )).filter(Boolean);
        await cache.addAll(updates.map((file) => new Request(file, { cache: 'reload' })));
        for (const req of await cache.keys()) {
          if (
            !files.includes(req.url) &&
            !files.includes(new URL(req.url).pathname)
          )
            await cache.delete(req);
        }
        e.ports[0]?.postMessage(true);
      } catch {
        e.ports[0]?.postMessage(false);
      }
    })(),
  );
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== 'GET') return;
  if (sounds.has(url.pathname)) {
    e.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(url.pathname)) || fetch(e.request);
    })());
    return;
  }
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
      const cached = await cache.match(page ? scope : url.pathname);
      if (cached && page && e.resultingClientId) {
        cachedNavigations.add(e.resultingClientId);
        // Bound the set even if clients close before requesting status.
        if (cachedNavigations.size > 32)
          cachedNavigations.delete(cachedNavigations.values().next().value);
      }
      return cached || Response.error();
    }),
  );
});

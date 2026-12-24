// Raise VERSION here and in index.html and install.html with every release.
// Network first; the saved copy keeps the timings working offline (audio still needs a connection).
const VERSION = 3;
const CACHE = `ramadan-v${VERSION}`;
const FILES = ['./', ...['style.css', 'data.js', 'times.js', 'app.js'].map((f) => `${f}?v=${VERSION}`), 'icon.png'];
self.addEventListener('install', (e) => {
  // 'reload' skips any older copy the browser kept.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((k) => k.startsWith('ramadan-') && k !== CACHE);
  await Promise.all(old.map((k) => caches.delete(k)));
  await self.clients.claim();
  // A page opened from the previous version is reloaded once, so the update shows straight away.
  // Not awaited: the reload itself waits for this worker to become active.
  if (old.length) for (const c of await self.clients.matchAll({ type: 'window' })) if (!c.url.includes('install.html')) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(4000) });
      if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    } catch (err) {
      const hit = (await cache.match(e.request)) || (e.request.mode === 'navigate' && (await cache.match('./')));
      if (hit) return hit;
      throw err;
    }
  })());
});

/* AsbestKit – Service Worker
   Macht die Online-Fassung offline nutzbar und installierbar.
   „Netz zuerst“: online kommt immer die neueste Fassung von GitHub Pages, offline oder bei langsamem Netz (> 4 s)
   die zuletzt gespeicherte. Andere Spektron-Apps liegen unter derselben Adresse; dieser Worker fasst nur Caches
   mit eigenem Präfix an und antwortet nur innerhalb seines Bereichs. */
const SCOPE = self.registration.scope;
const PREFIX = 'asbestkit:' + SCOPE + ':';
const CACHE = PREFIX + 'v33';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png']
  .map(f => new URL(f, SCOPE).href);
const INDEX = new URL('index.html', SCOPE).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  if (new URL(req.url).searchParams.has('versionspruefung')) return;   // 1.17.1: Versionsabfrage nie in den Cache (Codex #20)
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = req.mode === 'navigate' ? INDEX : req;
    const fromNet = fetch(req, { cache: 'no-store' }).then(res => {
      if (res.ok && res.type === 'basic') cache.put(key, res.clone());
      return res;
    });
    const timeout = new Promise(r => setTimeout(r, 4000, null));
    try {
      const res = await Promise.race([fromNet, timeout]);
      if (res) return res;
    } catch (_) {}
    const hit = await cache.match(key, { ignoreSearch: true });
    return hit || fromNet;
  })());
});

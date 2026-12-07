/* Offline support: after the first visit the whole app works without internet.
   Network first: every request asks the server to revalidate (cache:'no-cache'), so a long browser/host cache lifetime can never leave
   an old script paired with a new page; the cache is only the offline fallback (matched ignoring ?v=). */
const CACHE = 'quiet-water-site-v40';
const V = '?v=51';
const FILES = ['./', 'index.html', 'css/style.css' + V, 'icon.svg', 'manifest.webmanifest', 'js/words.js', 'js/i18n.js', 'js/store.js', 'js/art.js', 'js/scenes.js', 'js/water-bg.js', 'js/audio.js', 'js/engine.js', 'js/ui.js', 'js/ui2.js', 'js/lava.js', 'js/hub.js', 'js/states-data.js', 'js/state-symbols.js', 'js/states.js', 'js/monkeys.js', 'js/balloons.js', 'js/pics.js', 'js/units-data.js', 'js/units-tab.js', 'js/lava-float-stop.js', 'js/main.js', 'assets/backgrounds/water.webp', 'assets/backgrounds/g4-geography.webp'].map(f => /^js\//.test(f) ? f + V : f);
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('quiet-water-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request).then(m => m || caches.match(e.request, { ignoreSearch: true }))));
});

/* Offline support: after the first visit the whole app works without internet. */
const CACHE = 'quiet-water-site-v8';
const FILES = ['./', 'index.html', 'css/style.css', 'icon.svg', 'manifest.webmanifest', 'js/words.js', 'js/i18n.js', 'js/store.js', 'js/art.js', 'js/scenes.js', 'js/audio.js', 'js/engine.js', 'js/ui.js', 'js/ui2.js', 'js/lava.js', 'js/hub.js', 'js/states-data.js', 'js/states.js', 'js/pics.js', 'js/main.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('quiet-water-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});

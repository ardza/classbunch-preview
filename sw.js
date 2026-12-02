/* Offline support for the dashboard and countdown (scope = this folder). Quiet Water has its own service worker in /quiet-water/. */
const CACHE = 'ma-site-v2';
const FILES = ['./', 'index.html', 'countdown/', 'css/site.css', 'js/calendar-data.js', 'js/countdown-core.js', 'js/countdown-view.js', 'js/countdown-page.js', 'js/weather.js', 'js/dashboard.js', 'icon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'site.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ma-site-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith(new URL('quiet-water/', self.registration.scope).pathname)) return;   // Quiet Water manages itself
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request).then(m => m || caches.match('./'))));
});

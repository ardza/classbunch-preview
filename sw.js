/* Offline support for the dashboard and countdown (scope = this folder). Quiet Time has its own service worker in /quiet-water/. */
const CACHE = 'ma-site-v36';
const ASSET_V = '6';
const FILES = ['./', 'index.html', 'countdown/', 'settings/', 'classroom-tools/', 'classroom-tools/base-ten/', 'classroom-tools/fractions/', 'classroom-tools/number-line/', 'classroom-tools/ten-frame/', 'classroom-tools/hundred-chart/', 'classroom-tools/scoreboard/', 'classroom-tools/xy-axis/', 'classroom-tools/spinner/', 'classroom-tools/dice/', 'classroom-tools/manipulatives/', 'classroom-tools/document/', 'games/', 'games/matching/', 'games/password/', 'games/hangman/', 'games/scramble/', 'games/bingo/',
  'css/site.css?v=36', 'css/tools.css?v=36', 'css/games.css?v=36', 'js/games-data.js?v=36', 'js/games-common.js?v=36', 'js/game-matching.js?v=36', 'js/game-password.js?v=36', 'js/game-hangman.js?v=36', 'js/game-scramble.js?v=36', 'js/game-bingo.js?v=36', 'js/lava-bg.js?v=36', 'js/teacher-name.js?v=36', 'js/tools-common.js?v=36', 'js/tool-base-ten.js?v=36', 'js/tool-fractions.js?v=36', 'js/tool-number-line.js?v=36', 'js/tool-ten-frame.js?v=36', 'js/tool-hundred-chart.js?v=36', 'js/tool-scoreboard.js?v=36', 'js/tool-xy-axis.js?v=36', 'js/tool-spinner.js?v=36', 'js/tool-dice.js?v=36', 'js/tool-icons.js?v=36', 'js/tool-document.js?v=36',
  'js/theme.js?v=36', 'js/settings-page.js?v=36', 'js/season.js?v=36',
  'js/calendar-data.js?v=36', 'js/countdown-core.js?v=36', 'js/countdown-view.js?v=36',
  'js/countdown-page.js?v=36', 'js/weather.js?v=36', 'js/lunch.js?v=36', 'js/district.js?v=36', 'js/lunch-ramona.js?v=36', 'js/dashboard.js?v=36',
  'icon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'site.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ma-site-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith(new URL('quiet-water/', self.registration.scope).pathname)) return;   // Quiet Time manages itself
  const isAsset = /\.(js|css|html)$/.test(u.pathname) || u.pathname.endsWith('/') || /index\.html$/.test(u.pathname);
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request, isAsset ? { cache: 'no-store' } : {});
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    } catch (err) {
      const m = await caches.match(e.request) || await caches.match(e.request, { ignoreSearch: true });
      return m || caches.match('./');
    }
  })());
});

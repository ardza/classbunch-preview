/* Offline support for the dashboard and countdown (scope = this folder). Quiet Time has its own service worker in /quiet-water/. */
const CACHE = 'ma-site-v90';   // Judge, 2026-12-11: bumped once for the 5-branch batch merge (Solar System, climber, lava lamp, wheel tool, picker wheel)
const ASSET_V = '6';
const FILES = ['./', 'index.html', 'privacy.html', 'terms.html', 'student-privacy.html', 'accessibility.html', 'contact.html', 'countdown/', 'settings/', 'classroom-tools/', 'classroom-tools/base-ten/', 'classroom-tools/fractions/', 'classroom-tools/number-line/', 'classroom-tools/ten-frame/', 'classroom-tools/hundred-chart/', 'classroom-tools/scoreboard/', 'classroom-tools/xy-axis/', 'classroom-tools/pie-chart/', 'classroom-tools/spinner/', 'classroom-tools/dice/', 'classroom-tools/manipulatives/', 'classroom-tools/document/', 'classroom-tools/whiteboard/', 'games/', 'games/matching/', 'games/password/', 'games/hangman/', 'games/scramble/',
  'css/site.css?v=64', 'css/shortcut-picker.css?v=1', 'js/nav-menu.js?v=46', 'css/tools.css?v=55', 'css/games.css?v=60', 'css/game-tug-of-war.css?v=60', 'css/game-cactus-garden.css?v=60', 'css/math-games-present.css?v=1', 'js/games-present.js?v=53', 'js/math-games-present.js?v=1', 'js/games-data.js?v=44', 'js/define.js?v=44', 'js/games-common.js?v=55', 'js/game-picker.js?v=6', 'js/game-matching.js?v=55', 'js/game-password.js?v=50', 'js/game-hangman.js?v=51', 'js/game-scramble.js?v=51', 'js/lava-bg.js?v=44', 'js/lava-float.js?v=60', 'js/lava-float-app.js?v=60', 'css/lava-float.css?v=60', 'js/noise-climber.js?v=59', 'css/noise-climber.css?v=59', 'js/teacher-name.js?v=55', 'js/tools-common.js?v=44', 'js/usage.js?v=44', 'js/tool-base-ten.js?v=44', 'js/tool-fractions.js?v=44', 'js/tool-number-line.js?v=44', 'js/tool-ten-frame.js?v=44', 'js/tool-hundred-chart.js?v=44', 'js/tool-scoreboard.js?v=50', 'js/tool-xy-axis.js?v=44', 'js/tool-spinner.js?v=51', 'js/tool-dice.js?v=50', 'js/tool-icons.js?v=54', 'js/tool-document.js?v=54', 'js/tool-whiteboard.js?v=54', 'js/tool-whiteboard-live.js?v=53',
  'js/theme.js?v=53', 'js/settings-page.js?v=50', 'js/season.js?v=51',
  'js/calendar-data.js?v=44', 'js/countdown-core.js?v=44', 'js/countdown-view.js?v=44',
  'js/countdown-page.js?v=51', 'js/weather.js?v=45', 'js/lunch.js?v=44', 'js/district.js?v=44', 'js/lunch-ramona.js?v=44', 'js/classes.js?v=50', 'js/spin-wheel.js?v=1', 'images/wheel/wheel-needle.svg', 'js/dashboard.js?v=64',
  'icon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'site.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ma-site-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (/^\/(admin-console-[0-9]+|_test-accounts)\//.test(u.pathname) || /\/api\//.test(u.pathname)) return;   // admin pages and account API calls are never cached here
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

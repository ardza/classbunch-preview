/* Retired service worker for the OLD address (the admin host: the public site has moved to its own address).
   The admin host serves this file in place of /sw.js and /quiet-water/sw.js (see deploy/htaccess-after-ssl.template.txt,
   rule 4; every other host is refused this file, rule 1b), so a device that installed the old worker on that address picks it
   up on its next update check, clears the old caches, removes the worker and reloads its open pages, which then follow the
   redirect to the public address. It has no fetch handler, so it never answers or stores a page, and it does not touch the
   admin console's pages. It names no host on purpose: the hosts come from tools/site-config.json. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    try { var ks = await caches.keys(); await Promise.all(ks.map(function (k) { return caches.delete(k); })); } catch (x) {}
    try { await self.registration.unregister(); } catch (x) {}
    try {
      var cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      cs.forEach(function (c) {
        var p = ''; try { p = new URL(c.url).pathname; } catch (x) {}
        if (/^\/admin-console-[0-9]+(\/|$)/i.test(p)) return;
        try { c.navigate(c.url).catch(function () {}); } catch (x) {}
      });
    } catch (x) {}
  })());
});

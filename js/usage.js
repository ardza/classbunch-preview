/* Anonymous usage counts for the admin Analytics page ("What gets used").
   Sends ONE tiny message when a Quiet Time scene or unit is opened, a tool is opened, or a game is started:
     { k: 'scene' | 'unit' | 'tool' | 'game', i: 'the-name' }
   No user, account, session, page address, referrer or anything about the device is sent or stored: the server keeps a count per day per name.
   Uses sendBeacon, fails silently, shows nothing, and does nothing when the accounts API is not on the page (the preview and the plain site). */
(function () {
  'use strict';
  var sent = {};
  function track(kind, item) {
    try {
      var api = window.MA_ACCOUNTS_ON && window.MA_ACCOUNTS_API;
      if (!api || window.MA_BEACON_OFF || navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
      if (/\/(admin|billing)(\/|$)/.test(location.pathname)) return;
      if (!/^[a-z]{1,8}$/.test(kind) || !/^[a-z0-9-]{1,40}$/.test(item)) return;
      var key = kind + '/' + item, now = Date.now();
      if (sent[key] && now - sent[key] < 30000) return;   // the same item twice in 30 seconds counts once
      sent[key] = now;
      if (!navigator.sendBeacon) return;
      navigator.sendBeacon(api + '?a=usage', new Blob([JSON.stringify({ k: kind, i: item })], { type: 'application/json' }));
    } catch (e) { /* never in the way */ }
  }
  window.MAUsage = { track: track };

  /* Tools: opening a tool page counts as one use of that tool. */
  var m = /\/classroom-tools\/([a-z0-9-]+)\/?(?:index\.html)?$/.exec(location.pathname);
  if (m) track('tool', m[1]);

  /* Quiet Time: Units (water words, States & Capitals) and Fun scenes (lava lamp, monkeys, balloons). Wraps the app's open calls, so the Quiet Time scripts are unchanged. */
  function hookQuietTime() {
    var A = window.App;
    if (!A || A.__usageHooked || !A.openUnit || !A.openFun) return;
    A.__usageHooked = true;
    var ou = A.openUnit, of = A.openFun;
    A.openUnit = function () { track('unit', 'water'); return ou.apply(this, arguments); };
    A.openFun = function (id) { track(window.Hub && window.Hub.has('units', id) ? 'unit' : 'scene', String(id)); return of.apply(this, arguments); };
  }
  if (/\/quiet-water\/?(?:index\.html)?$/.test(location.pathname)) {
    hookQuietTime();
    if (!(window.App && window.App.__usageHooked)) window.addEventListener('load', hookQuietTime);
  }
})();

/* Shared bits for the classroom tools pages: screen-reader announcements and the offline service worker. */
(function () {
  'use strict';
  var base = document.currentScript ? new URL('../', document.currentScript.src) : null;
  window.MATools = {
    announce: function (msg) { var a = document.getElementById('announce'); if (a) a.textContent = msg; },
    $: function (s, r) { return (r || document).querySelector(s); },
    clamp: function (v, a, b) { return Math.max(a, Math.min(b, v)); }
  };
  if (base && 'serviceWorker' in navigator && location.protocol !== 'file:' && location.search.indexOf('nosw=1') < 0) {
    navigator.serviceWorker.register(new URL('sw.js', base).href).then(function (r) { r.update(); }).catch(function () {});
  }
})();

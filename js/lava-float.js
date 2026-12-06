/* Floating Noise meter, the gate (console switch "tool-lava-float": Free, starts Off; the old lava names are kept on purpose).
   This tiny file is the one every dashboard, settings, tool and game page includes. It loads the meter itself
   (js/lava-float-app.js, same ?v=: the core and its styles) ONLY when the switch list says it may show for this person:
   accounts-switches.js (MASwitches) has it On and accounts-features.js (MAFeatures) does not lock it (Free / Premium comes from
   the console; nothing is hard-coded here). No switch list on the page = nothing loads (it starts Off).
   While Off: no timers, no polling, no extra files, nothing drawn. It looks again only when something tells it the switch list
   may have changed: the page is ready, the account state changes (ma-acc-state), the switch list or the account is read from
   the server (a PerformanceObserver notices those requests finishing), or the page is shown again. */
(function () {
  if (window.LavaFloat) return;
  var KEY = 'tool-lava-float', LISTEN = 'lavafloat:listen';
  var SELF = (document.currentScript && document.currentScript.src) || '';
  var ROOT = SELF ? SELF.replace(/js\/lava-float\.js(\?.*)?$/, '') : '/';
  var QS = (SELF.match(/\?[^#]*$/) || [''])[0];
  var appP = null;
  function allowed() {
    var W = window.MASwitches, F = window.MAFeatures;
    if (!W || !F || typeof W.isOff !== 'function') return false;
    if (W.isOff(KEY) || (W.isSoon && W.isSoon(KEY))) return false;
    if (F.blocked && F.blocked(KEY, false)) return false;
    return true;
  }
  function loadApp() {
    if (appP) return; appP = true;
    window.__lavaFloatBoot = { root: ROOT, qs: QS };
    var s = document.createElement('script'); s.src = ROOT + 'js/lava-float-app.js' + QS; s.async = true; s.setAttribute('data-lava-float', '1');
    s.onerror = function () { appP = null; s.remove(); };   /* missing file: show nothing, try again on the next signal */
    document.head.appendChild(s);
  }
  function check() {
    try {
      if (!document.body) return;
      var L = window.LavaFloat;
      if (L && L.app) { L.check(); return; }   /* the lamp is loaded: it follows the switch itself (and goes away when Off) */
      if (allowed()) loadApp();
      else if (window.MASwitches && window.MAFeatures) { try { sessionStorage.removeItem(LISTEN); } catch (e) {} }   /* Off or locked: a leftover "keep listening" flag never starts a mic later */
    } catch (e) { /* never break the page */ }
  }
  function soon() { setTimeout(check, 60); setTimeout(check, 400); }   /* one-shot, after a switch-list or account read has been applied */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check); else check();
  window.addEventListener('ma-acc-state', check);
  window.addEventListener('pageshow', check);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) soon(); });
  try {
    new PerformanceObserver(function (list) {
      if (list.getEntries().some(function (e) { return /[?&]a=(flags-get|me)\b/.test(e.name); })) soon();
    }).observe({ type: 'resource', buffered: true });
  } catch (e) {}
  window.LavaFloat = {
    key: KEY, gate: true, app: false, check: check,
    stats: function () { return { mounted: false, open: false, listening: false, heat: 0, loud: false, wax: 'none', meanY: 0, maxY: 0, level: 0, fastLevel: 0, reduced: false, h: 0, message: 'idle', badge: false, loaded: false }; }
  };
})();

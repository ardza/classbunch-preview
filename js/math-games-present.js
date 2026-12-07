/* Math games: Present mode (Tug-of-War Math, Hour Hand Heights, Sandy's Slice Shop, Lily Pad Leap, Cactus Garden).
   Works like the dashboard's Present: a Present button, a clean full-screen view sized for the projector (no site header,
   footer, Games link, account menu or Report a Bug), an "Exit present mode" button, and Esc to leave.
   It asks the browser for real full screen (Fullscreen API). If the browser says no, the page still fills the window
   (CSS in css/math-games-present.css), so Present works either way.
   The buttons carry data-ma-tile="game-present-mode": accounts-switches.js shows them only when the console switch
   game-present-mode is On (Free, starts Off; a saved console value always wins). With the switch Off there is no button
   and Present never opens. Leaving full screen with the browser's own Esc also leaves Present. Focus goes back to
   whatever opened it. Starting or leaving a game keeps Present on (js/games-present.js does not drop full screen then). */
(function () {
  'use strict';
  if (window.MAMathPresent) return;
  var on = false, opener = null, fsSeen = false, fsTimer = 0;

  function $(id) { return document.getElementById(id); }
  function buttons() { return [$('presentBtn'), $('presentBtnPlay')].filter(Boolean); }
  function exitBtn() { return $('mgExitPresent'); }
  function locked() {
    var r = document.documentElement;
    return r.classList.contains('ma-acc-gated') || r.classList.contains('ma-off-page') || r.classList.contains('ma-prem-page');
  }
  /* the console switch is On when accounts-switches.js has un-hidden the buttons */
  function allowed() { return !locked() && buttons().some(function (b) { return !b.hidden; }); }
  function shown(el) { return !!(el && el.isConnected && !el.closest('[hidden]') && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'); }
  function inFs() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function say(msg) { var a = $('announce'); if (a) { a.textContent = ''; setTimeout(function () { a.textContent = msg; }, 30); } }

  function paint() {
    document.body.classList.toggle('mg-present', on);
    buttons().forEach(function (b) { b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    var x = exitBtn(); if (x) x.hidden = !on;
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}   // math-games-common.js re-measures the play area
  }
  function enter() {
    if (on || !allowed()) return;
    var ae = document.activeElement;
    opener = ae && ae !== document.body ? ae : null;
    on = true; fsSeen = false; paint();
    var el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (rq) {
      try {
        var p = rq.call(el);
        if (p && p.then) p.then(function () { if (!on) { leaveFs(); return; } markFs(); }, function () {});   // refused: the CSS full-window view stays
        else markFs();
      } catch (e) {}
    }
    var x = exitBtn(); if (x) x.focus();
    say('Present mode. Press Escape or Exit present mode to leave.');
  }
  function markFs() {   // a tick later, so a full-screen exit left over from an earlier Present does not count
    if (fsTimer) clearTimeout(fsTimer);
    fsTimer = setTimeout(function () { fsTimer = 0; if (on && inFs()) fsSeen = true; }, 80);
  }
  function leaveFs() { if (inFs()) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} } }
  function exit() {
    if (!on) return;
    if (fsTimer) { clearTimeout(fsTimer); fsTimer = 0; }
    on = false; fsSeen = false; paint();
    leaveFs();
    var back = opener; opener = null;
    if (!shown(back) || back === exitBtn()) back = buttons().filter(shown)[0] || $('startBtn') || $('backBtn');
    if (shown(back)) { try { back.focus({ preventScroll: true }); } catch (e) {} }
    say('Present mode closed.');
  }
  function onFsChange() {
    if (!on) return;
    if (inFs()) { fsSeen = true; return; }
    if (fsSeen) exit();   // the browser's own Esc (or a swipe) left full screen
  }
  function onKey(e) {
    if (!on || (e.key !== 'Escape' && e.key !== 'Esc')) return;
    e.preventDefault(); e.stopImmediatePropagation();   // runs before js/games-present.js, so Esc leaves Present and the game keeps going
    exit();
  }

  function wire() {
    buttons().forEach(function (b) { b.addEventListener('click', function () { on ? exit() : enter(); }); });
    var x = exitBtn(); if (x) x.addEventListener('click', exit);
    /* the switch turned Off (or the page got locked) while presenting: leave Present */
    var mo = new MutationObserver(function () { if (on && !allowed()) exit(); });
    buttons().forEach(function (b) { mo.observe(b, { attributes: true, attributeFilter: ['hidden'] }); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
  window.addEventListener('keydown', onKey, true);
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();

  window.MAMathPresent = { enter: enter, exit: exit, isOn: function () { return on; } };
})();

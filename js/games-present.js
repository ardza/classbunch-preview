// Judge, 2026-12-12: game button says Present / Exit Present.
/* Present-style play for classroom games.
   When a game starts, the site header, nav and footer hide so the board fills the screen
   (the same idea as the whiteboard's Present mode). This is a page layout only: it does not
   use the browser Fullscreen API, so there is no permission prompt. An optional Present
   button can request that if the teacher wants it.
   Exit and Esc leave the game and go back to the setup screen. Focus returns to the Start
   button or the unit that was just chosen (never a hidden play control).
   Signed-out and lock screens keep the header. */
(function () {
  if (window.MAGamePresent) return;
  var on = false, prev = null, lastSetup = null, chrome = null, syncing = false;

  function $(id) { return document.getElementById(id); }
  function locked() {
    var r = document.documentElement;
    return r.classList.contains('ma-acc-gated') || r.classList.contains('ma-off-page') || r.classList.contains('ma-prem-page');
  }
  function playing() { var p = $('vPlay'); return !!(p && !p.hidden); }
  function visible(el) {
    if (!el || el.hidden) return false;
    var cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function focusable(el) { return el && typeof el.focus === 'function' && visible(el) && !el.disabled; }
  function restoreFocus() {
    var t = prev; prev = null;
    if (focusable(t)) { try { t.focus(); } catch (e) {} return; }
    var pick = $('vPick');
    var fb = $('startBtn') || (pick && pick.querySelector('.mt-unit:not([disabled]), button, a')) || $('editBtn');
    if (focusable(fb)) { try { fb.focus(); } catch (e) {} }
  }
  function mk(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }
  function ensureChrome() {
    if (chrome && chrome.parentNode) return chrome;
    chrome = mk('div', { id: 'gamePresentChrome', class: 'game-present-chrome' });
    var fs = mk('button', { type: 'button', id: 'gameFull', class: 'game-full' }, 'Present');
    fs.addEventListener('click', toggleFull);
    var exit = mk('button', { type: 'button', id: 'gameExit', class: 'game-exit' }, 'Exit');
    exit.addEventListener('click', function () { leave(); });
    chrome.appendChild(fs); chrome.appendChild(exit);
    document.body.appendChild(chrome);
    return chrome;
  }
  function paintFullLabel() {
    var fs = $('gameFull'); if (!fs) return;
    var onFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    fs.textContent = onFs ? 'Exit Present' : 'Present';
  }
  function exitFull() {
    var d = document;
    if (d.fullscreenElement || d.webkitFullscreenElement) {
      try { (d.exitFullscreen || d.webkitExitFullscreen).call(d); } catch (e) {}
    }
  }
  function toggleFull() {
    var d = document, el = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) { exitFull(); return; }
    var rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (rq) { try { var p = rq.call(el); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  }
  function setOn(want) {
    if (want && locked()) want = false;
    if (want === on) { if (chrome) chrome.hidden = !on; return; }
    on = want;
    document.body.classList.toggle('game-present', on);
    if (on) {
      ensureChrome(); chrome.hidden = false;
      if (document.body.getAttribute('data-view') !== 'play') document.body.setAttribute('data-view', 'play');
    } else {
      if (chrome) chrome.hidden = true;
      if (document.body.getAttribute('data-view') === 'play' && !playing()) document.body.setAttribute('data-view', 'pick');
      if (!document.body.classList.contains('mg-present')) exitFull();   // math games Present mode (js/math-games-present.js) keeps full screen on the setup screen
    }
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }
  function rememberSetup(el) {
    if (!el || on) return;
    var pick = $('vPick');
    if (pick && pick.contains(el)) lastSetup = el;
    else if (el.id === 'startBtn' || (el.closest && el.closest('#vPick'))) lastSetup = el;
  }
  function enter() {
    if (locked() || !playing()) return;
    if (!on) prev = lastSetup || $('startBtn') || document.activeElement;
    setOn(true);
  }
  function leave() {
    if (!on && !playing()) return;
    var back = $('backBtn') || $('unitsBtn');
    if (playing() && back) { back.click(); return; }
    setOn(false);
    restoreFocus();
  }
  function sync() {
    if (syncing) return;
    syncing = true;
    try {
      if (playing() && !locked()) enter();
      else if (on) { setOn(false); restoreFocus(); }
    } finally { syncing = false; }
  }
  function onKey(e) {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    if (!on && !playing()) return;
    if (e.defaultPrevented) return;
    var t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
    e.preventDefault();
    e.stopPropagation();
    leave();
  }

  document.addEventListener('keydown', onKey, true);
  document.addEventListener('focusin', function (e) { rememberSetup(e.target); }, true);
  document.addEventListener('click', function (e) { rememberSetup(e.target); }, true);
  document.addEventListener('fullscreenchange', paintFullLabel);
  document.addEventListener('webkitfullscreenchange', paintFullLabel);

  var obs = null;
  function watch() {
    if (!obs) obs = new MutationObserver(sync);
    var p = $('vPlay');
    if (p) obs.observe(p, { attributes: true, attributeFilter: ['hidden'] });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
  else watch();

  window.MAGamePresent = { enter: enter, exit: leave, isOn: function () { return on; } };
})();

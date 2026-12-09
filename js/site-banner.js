/* Site banner: shows the one message the Commissioner set in the admin console (top bar, pop-up box or corner note).
   Reads GET banner-get (public, read-only). FAILS CLOSED: if the switch is Off, the call fails, or anything looks wrong, nothing shows.
   The message is put on the page with textContent only, so it can never run as code. Type and color must be on fixed lists, and
   the message is capped at 200 characters here as well as on the server.

   Where it shows
   - Landing page (signed-out visitors, inside the sign-in landing page). A visitor can close it, unless the admin pinned it to the landing page.
   - Signed-in pages: "show once" shows it during the first browser session a teacher sees it; "every visit" keeps showing it until it is closed.
   - Settings page: when the admin pinned it to Settings it always shows there, with no close button, even if it was closed elsewhere.
   Closing is global: one key per banner (id.ver). Closing on any page hides it everywhere (settings included) unless Settings is pinned.
   WHERE A CLOSE IS KEPT (classroom computers are shared, so one person's close must never hide the banner from the next person):
   - A signed-in teacher's close is kept on the ACCOUNT only (POST banner-dismiss). Nothing about it is written to this browser's localStorage,
     and the page asks the server (banner-get -> dismissed) each time, so the next teacher or visitor on the same computer still sees the banner.
     If that save does not go through, the close is also remembered in this tab's sessionStorage for this teacher and this banner (id.ver) until
     the teacher signs out, and the page tries the save again on the next page. That session mark is cleared on sign-out, so a shared computer
     is not affected. It is never written to localStorage.
   - A signed-out visitor's close is kept in this browser's localStorage only; no server call is made. It is never used for a signed-in teacher.
   - "Show once" remembers the first session a teacher saw it, under a key that includes the teacher's account id, so it is never shared between people.
   An edited banner keeps its key (stays closed) unless the admin ticks "Show again to everyone"; a brand-new banner always has a new key.
   Only a top bar can be kept (pinned) on a page. A corner note or pop-up is never pinned (the page here ignores a pin on them too).
   Keyboard: the close button is focusable, Esc closes (when closing is allowed), the pop-up traps Tab. When a notice closes, focus goes back to
   the element that had it before, or else to the main part of the page (never to the top of the page).
   Hidden in Present mode (body.present, body.wb-present), in full screen, while the sign-in box is open, and until the site knows who is here. */
(function () {
  if (window.SiteBanner) return;
  var ON = !!(window.MA_BANNER_API || window.MA_ACCOUNTS_ON || (typeof location !== 'undefined' && /\/_test-accounts\/site(\/|$)/.test(location.pathname)));
  if (!ON) return;
  var API = window.MA_BANNER_API || window.MA_ACCOUNTS_API || '/_test-accounts/api/index.php';
  var TYPES = ['top', 'popup', 'corner'], COLORS = ['info', 'warning', 'success', 'problem'], MAX = 200;
  var LABELS = { info: 'Info', warning: 'Heads-up', success: 'Good news', problem: 'Problem' };
  var S = { banner: null, key: '', serverDismissed: false, root: null, box: null, closeBtn: null, okBtn: null, parent: null, mode: '', canClose: true, revealed: false,
    focused: false, prevFocus: null, lastOutside: null, inerted: [], skew: 0, endTimer: 0, ready: false,
    uid: '', dismissKnown: false, closedHere: {}, seq: 0 };

  /* ---------- the css file sits next to the js folder: .../js/site-banner.js -> .../css/site-banner.css ---------- */
  var SELF = document.currentScript && document.currentScript.src ? document.currentScript.src : '';
  function loadCss() {
    return new Promise(function (res) {
      if (document.querySelector('link[data-site-banner]')) return res();
      var href = SELF ? SELF.replace(/js\/site-banner\.js(\?.*)?$/, 'css/site-banner.css$1') : '/css/site-banner.css?v=55';
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.setAttribute('data-site-banner', '1');
      l.onload = l.onerror = function () { res(); };
      document.head.appendChild(l);
      setTimeout(res, 1500);
    });
  }

  /* ---------- remembering (keys are not ma: or qw:, so account sync never copies them) ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { } }
  function ssDel(k) { try { sessionStorage.removeItem(k); } catch (e) { } }
  var DIS = 'sitebanner:dismissed:', SEEN = 'sitebanner:seen:', PENDING = 'sitebanner:pending:';
  function session() { var t = ssGet('sitebanner:session'); if (!t) { t = String(Date.now()) + Math.random().toString(36).slice(2, 8); ssSet('sitebanner:session', t); } return t; }
  function uid() { var A = window.MAAccounts; return A && A.user && A.user.id != null ? String(A.user.id) : ''; }
  /* sessionStorage only: a signed-in close whose save has not yet reached the account (never localStorage; cleared on sign-out) */
  function pendingKey(b, userId) {
    userId = userId || uid();
    if (!b || !userId) return '';
    return PENDING + String(userId) + ':' + b.id + '.' + b.ver;
  }
  function clearPending(userId) {
    try {
      var i, k, keys = [], prefix = userId ? PENDING + String(userId) + ':' : PENDING;
      for (i = 0; i < sessionStorage.length; i++) { k = sessionStorage.key(i); if (k && k.indexOf(prefix) === 0) keys.push(k); }
      keys.forEach(function (k) { ssDel(k); });
    } catch (e) { }
  }
  /* signed in: the account's answer, a close made on this page, or a pending save in this tab; signed out: this browser's copy */
  function dismissed(m) {
    if (!S.key) return false;
    if ((m || S.mode) === 'app') return !!(S.serverDismissed || S.closedHere[S.key] === uid() || (uid() && ssGet(PENDING + uid() + ':' + S.key)));
    return !!lsGet(DIS + S.key);
  }

  /* ---------- checks (the server checks everything too) ---------- */
  function clean(b) {
    if (!b || typeof b !== 'object') return null;
    if (TYPES.indexOf(b.type) < 0 || COLORS.indexOf(b.color) < 0) return null;
    if (typeof b.message !== 'string') return null;
    var m = b.message.replace(/\s+/g, ' ').trim();
    if (!m || Array.from(m).length > MAX) return null;
    var id = parseInt(b.id, 10), ver = parseInt(b.ver, 10); if (!(id > 0) || !(ver > 0)) return null;
    function t(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
    var pins = b.type === 'top';   // only a top bar can be pinned (a corner note would sit on the page's buttons, a pop-up would lock the page)
    return { id: id, ver: ver, type: b.type, color: b.color, message: m, once: b.once === true, start: t(b.start), end: t(b.end), pinLanding: pins && b.pinLanding === true, pinSettings: pins && b.pinSettings === true };
  }
  function nowSec() { return Date.now() / 1000 + S.skew; }
  function inWindow(b) { var n = nowSec(); return (b.start === null || b.start <= n) && (b.end === null || b.end > n); }
  function blocked() {   // Present mode (dashboard / whiteboard) and full screen
    var c = document.body ? document.body.classList : null;
    return !!((c && (c.contains('present') || c.contains('wb-present'))) || document.fullscreenElement || document.webkitFullscreenElement);
  }
  function isSettings() { return /\/settings\/(index\.html)?$/.test(location.pathname); }
  function landingEl() { var l = document.getElementById('maLand'); return l && !l.hidden ? l : null; }
  /* landing = the sign-in landing page covers the site (signed out); app = a signed-in teacher; locked = the sign-in box is open; wait = not known yet */
  function mode() {
    var h = document.documentElement.classList;
    if (h.contains('ma-acc-locked')) return 'locked';
    if (h.contains('ma-acc-gated') && landingEl()) return 'landing';
    var A = window.MAAccounts;
    if (A && A.user) return 'app';
    return 'wait';
  }

  /* ---------- building (textContent only) ---------- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.appendChild(document.createTextNode(text)); return e; }
  function build(b, canClose) {
    var root = el('div', 'sbn sbn-' + b.type); root.setAttribute('data-color', b.color); root.setAttribute('data-banner', S.key);
    var label = el('span', 'sbn-label', LABELS[b.color]), msg = el('p', 'sbn-msg', b.message);
    var live = b.color === 'problem' ? 'alert' : 'status';
    S.closeBtn = null; S.okBtn = null; S.box = null;
    if (canClose) { S.closeBtn = el('button', 'sbn-close', '\u2715'); S.closeBtn.type = 'button'; S.closeBtn.setAttribute('aria-label', 'Close this notice'); S.closeBtn.addEventListener('click', userClose); }
    if (b.type === 'popup') {
      var box = el('div', 'sbn-box'), head = el('div', 'sbn-head');
      msg.id = 'sbnMsg' + S.key.replace('.', '-'); label.id = 'sbnLabel' + S.key.replace('.', '-');
      box.setAttribute('role', b.color === 'problem' ? 'alertdialog' : 'dialog'); box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-labelledby', label.id); box.setAttribute('aria-describedby', msg.id); box.tabIndex = -1;
      head.appendChild(label); if (S.closeBtn) head.appendChild(S.closeBtn); box.appendChild(head); box.appendChild(msg);
      var acts = el('div', 'sbn-actions'); S.okBtn = el('button', 'sbn-ok', 'OK'); S.okBtn.type = 'button'; acts.appendChild(S.okBtn); box.appendChild(acts);
      root.appendChild(box); S.box = box;
      root.addEventListener('mousedown', function (e) { if (e.target === root) userClose(); });
      S.okBtn.addEventListener('click', userClose);
    } else {
      root.setAttribute('role', live);
      var text = el('div', 'sbn-text'); text.appendChild(label); text.appendChild(msg); root.appendChild(text); if (S.closeBtn) root.appendChild(S.closeBtn);
    }
    return root;
  }

  /* ---------- popup: everything else next to it is inert while it is open, Tab stays inside ---------- */
  function trapOn() {
    if (!S.box || S.inerted.length || !S.root || !S.root.parentNode) return;
    Array.prototype.forEach.call(S.root.parentNode.children, function (n) {
      if (n === S.root || n.tagName === 'SCRIPT' || n.hasAttribute('inert')) return;
      n.setAttribute('inert', ''); S.inerted.push(n);
    });
  }
  function trapOff() { S.inerted.forEach(function (n) { n.removeAttribute('inert'); }); S.inerted = []; }
  function focusables() { return [S.closeBtn, S.okBtn].filter(Boolean); }

  /* ---------- show / hide ---------- */
  function destroy() {
    trapOff(); clearTimeout(S.endTimer);
    if (S.root && S.root.parentNode) S.root.parentNode.removeChild(S.root);
    S.root = null; S.parent = null; S.focused = false; S.endTimer = 0;
  }
  function parentFor(m, b) {
    if (m === 'landing') return landingEl();
    return document.body;
  }
  function place(m, canClose) {
    var b = S.banner, par = parentFor(m, b); if (!par) return false;
    destroy();
    S.root = build(b, canClose); S.parent = par; S.canClose = canClose; S.revealed = false; S.root.hidden = true;
    if (b.type === 'top') par.insertBefore(S.root, par.firstChild); else par.appendChild(S.root);
    return true;
  }
  /* what to do for this visitor right now */
  function decide(m) {
    var b = S.banner, d = dismissed(m);
    if (m === 'landing') return b.pinLanding ? { show: true, canClose: false } : { show: !d, canClose: true };
    if (m === 'app') {
      if (isSettings() && b.pinSettings) return { show: true, canClose: false };
      if (d) return { show: false };
      if (b.once) { var seen = lsGet(SEEN + uid() + ':' + S.key); if (seen && seen !== session()) return { show: false }; }   // show once: only during the session it was first seen
      return { show: true, canClose: true };
    }
    return { show: false };
  }
  function sync() {
    if (!S.banner || !S.ready) return;
    if (!inWindow(S.banner)) { destroy(); return; }
    var m = mode();
    if (m === 'wait' || m === 'locked' || blocked()) { if (S.root) { S.root.hidden = true; trapOff(); } return; }
    if (m !== S.mode || (m === 'app' && uid() !== S.uid)) {   // signed in, signed out, or a different teacher: forget the last person's answer
      if (S.mode === 'app' && m !== 'app') clearPending();   // sign-out: drop this tab's pending closes so the next person on this computer is not affected
      else if (S.mode === 'app' && uid() !== S.uid) clearPending(S.uid);
      S.mode = m; S.uid = m === 'app' ? uid() : ''; S.serverDismissed = false; S.dismissKnown = false;
      if (m === 'app') refresh();   // ask the server what THIS teacher already closed
    }
    if (m === 'app' && !S.dismissKnown) { if (S.root) S.root.hidden = true; return; }   // nothing shows until the account has answered
    var w = decide(m);
    if (!w.show) { destroy(); return; }
    if (!S.root || S.parent !== parentFor(m, S.banner) || !S.parent.contains(S.root) || S.canClose !== w.canClose) { if (!place(m, w.canClose)) return; }
    var b = S.banner;
    if (S.root.hidden) {   // just became visible
      S.root.hidden = false;
      if (m === 'app' && b.once && !(isSettings() && b.pinSettings) && !lsGet(SEEN + uid() + ':' + S.key)) lsSet(SEEN + uid() + ':' + S.key, session());
      if (b.type === 'popup') {
        if (!S.focused) { S.focused = true; S.prevFocus = document.activeElement && document.activeElement !== document.body ? document.activeElement : null; }
        trapOn(); try { (S.okBtn || S.closeBtn).focus({ preventScroll: true }); } catch (e) { }
      }
    }
    if (b.end !== null && !S.endTimer) {   // take it down when its end time passes, even on a page that stays open
      var ms = (b.end - nowSec()) * 1000;
      if (ms > 0) S.endTimer = setTimeout(function () { S.endTimer = 0; sync(); }, Math.min(ms + 250, 2147483000));
    }
  }

  /* ---------- closing ---------- */
  function userClose() {
    if (!S.root || !S.canClose || !S.banner) return;
    var b = S.banner, popup = b.type === 'popup', signedIn = S.mode === 'app', a = document.activeElement;
    var hadFocus = !a || a === document.body || S.root.contains(a);   // focus is on the notice (or nowhere), so it has to be put somewhere sensible
    var back = popup ? S.prevFocus : S.lastOutside;
    if (signedIn) { S.closedHere[S.key] = uid(); saveOnAccount(b); }   // a teacher's close lives on the account only, never in this browser
    else lsSet(DIS + S.key, '1');   // a signed-out visitor's close stays in this browser: no server call
    destroy();
    if (hadFocus) restoreFocus(back);
  }
  function usable(e) { return !!(e && e.isConnected && !e.disabled && !e.hasAttribute('inert') && (e.offsetWidth || e.offsetHeight || e.getClientRects().length)); }
  /* where focus goes when the notice closes: the element that had it before, else the main part of the page (never the top of the page) */
  function restoreFocus(back) {
    var t = usable(back) ? back : null;
    if (!t) {
      var host = landingEl() || document.getElementById('main') || document.querySelector('main, [role="main"]');
      if (host) { if (!host.hasAttribute('tabindex')) host.setAttribute('tabindex', '-1'); t = host; }
    }
    try { if (t) t.focus({ preventScroll: true }); } catch (e) { }
  }
  document.addEventListener('focusin', function (e) { var t = e.target; if (t && t !== document.body && t.nodeType === 1 && !(S.root && S.root.contains(t))) S.lastOutside = t; }, true);
  function saveOnAccount(b) {
    var A = window.MAAccounts, k = pendingKey(b);
    if (k) ssSet(k, '1');   // remember the close in this tab if the save does not go through (never localStorage)
    if (!A || !A.api) return;
    try {
      var p = A.api('banner-dismiss', { id: b.id, ver: b.ver });
      /* N1: an ok answer is not proof the save is committed, so the pending mark stays until banner-get itself says dismissed (see load()) */
      if (p && p.then) p.then(function (r) { if (r && r.ok && k) confirmSaved(b, k); }).catch(function () { });
    } catch (e) { }
  }

  /* N1: ask the server whether the close is on the account; only then drop this tab's pending mark. If it is not there yet, the mark stays and the next page tries the save again. */
  function confirmSaved(b, k) {
    fetch(API + (API.indexOf('?') >= 0 ? '&' : '?') + 'a=banner-get', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!(j && j.ok === true && j.dismissed === true && j.banner)) return;
        if (String(j.banner.id) + '.' + String(j.banner.ver) !== String(b.id) + '.' + String(b.ver)) return;
        ssDel(k); if (S.key === String(b.id) + '.' + String(b.ver)) S.serverDismissed = true;
      })
      .catch(function () { });
  }

  document.addEventListener('keydown', function (e) {
    if (!S.root || S.root.hidden || !S.canClose) return;
    var popup = S.banner.type === 'popup';
    if (e.key === 'Escape' || e.key === 'Esc') {
      var a = document.activeElement;
      /* the pop-up always answers Esc; a top bar or corner note answers it when focus is on it or on nothing, so Esc meant for something else is left alone */
      var mine = popup || (!e.defaultPrevented && (S.root.contains(a) || !a || a === document.body));
      if (mine) { if (popup) e.stopPropagation(); userClose(); e.preventDefault(); }
      return;
    }
    if (popup && e.key === 'Tab') {
      var f = focusables(), a2 = document.activeElement, i = f.indexOf(a2);
      if (i < 0) { e.preventDefault(); f[0].focus(); return; }
      if (e.shiftKey && i === 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  }, true);

  /* ---------- loading ---------- */
  function load(isRefresh) {
    var mySeq = ++S.seq;   // only the newest answer counts
    return fetch(API + (API.indexOf('?') >= 0 ? '&' : '?') + 'a=banner-get', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (mySeq !== S.seq) return;
        if (!j || j.ok !== true || j.on !== true || !j.banner) { if (S.banner) { destroy(); S.banner = null; } return; }
        if (typeof j.now === 'number') S.skew = j.now - Date.now() / 1000;
        var b = clean(j.banner); if (!b || !inWindow(b)) { if (S.banner) { destroy(); S.banner = null; } return; }
        var key = b.id + '.' + b.ver;
        if (S.key && S.key !== key) destroy();
        S.banner = b; S.key = key; S.serverDismissed = j.dismissed === true;   // the account's answer is used as is: it is never copied into this browser
        if (isRefresh || typeof j.dismissed === 'boolean') S.dismissKnown = true;
        if (S.serverDismissed) { var done = pendingKey(b); if (done) ssDel(done); }
        else if (uid() && ssGet(pendingKey(b))) saveOnAccount(b);   // a close from earlier in this session: try the save again
        return loadCss().then(function () { S.ready = true; sync(); });
      })
      .catch(function () { });   // fail closed
  }
  function refresh() { load(true); }   // once a teacher is known to be signed in, ask again: the answer now says whether that teacher already closed it

  function start() {
    try {
      var mo = new MutationObserver(sync);
      mo.observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      var lm = new MutationObserver(sync), watch = function () { var l = document.getElementById('maLand'); if (l && !l.__sbn) { l.__sbn = 1; lm.observe(l, { attributes: true, attributeFilter: ['hidden'] }); } };
      watch(); new MutationObserver(watch).observe(document.body, { childList: true });
    } catch (e) { }
    window.addEventListener('ma-acc-state', sync);
    document.addEventListener('fullscreenchange', sync); document.addEventListener('webkitfullscreenchange', sync);
    load();
  }
  window.SiteBanner = {
    state: function () { return { shown: !!(S.root && !S.root.hidden), id: S.banner ? S.banner.id : 0, ver: S.banner ? S.banner.ver : 0, key: S.key, type: S.banner ? S.banner.type : '', color: S.banner ? S.banner.color : '', mode: S.mode, canClose: !!(S.root && S.canClose), dismissed: dismissed() }; },
    close: userClose
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

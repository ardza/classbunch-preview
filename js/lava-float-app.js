/* Floating lava lamp noise meter, the app (console switch "tool-lava-float": Free, starts Off).
   Loaded ONLY by the tiny gate js/lava-float.js, and only after the switch list says the lamp may show (B2: while Off this file
   never loads and nothing runs on a timer).
   A small lava lamp that floats over the dashboard, the tools and the games. The wax floats while the room is quiet and
   rests at the bottom while it is loud, like the Quiet Time Lava Lamp.

   - Shows ONLY when the switch list says it may: accounts-switches.js (MASwitches) has it On, and accounts-features.js
     (MAFeatures) does not lock it for this person (Free / Premium comes from the console; nothing is hard-coded here).
     If the switch list cannot be read on this page, nothing loads and nothing shows (it starts Off).
   - Listening uses Quiet Time's own code, unchanged: quiet-water/js/audio.js (QAudio: the microphone becomes ONE loudness
     number; the DC-offset / background-hum fix that keeps a silent mic reading as quiet; Quiet Time's calibration) and
     quiet-water/js/engine.js (Engine: short noises are ignored, "too loud" latches until ~1 s of quiet). They are loaded
     only after the teacher taps Start. Audio is never recorded, stored or sent anywhere. Closing the lamp stops the mic.
   - Drag it by the grip or the lamp, resize it from the corner (120 to 300 px tall), arrow keys move or resize, Esc closes.
     Where it sits, how big it is and whether it is open are saved locally in localStorage ("lavafloat:v1"), not in the account.
   - Art: Chalkboard's images/lava-float/*.svg, fetched and inlined only while On (see ART_FILES). */
(function () {
  if (window.LavaFloat && window.LavaFloat.app) return;
  var KEY = 'tool-lava-float', STORE = 'lavafloat:v1';
  var BOOT = window.__lavaFloatBoot || {};   /* set by the gate: where the site root is and the ?v= of the include */
  var SELF = (document.currentScript && document.currentScript.src) || '';
  var ROOT = typeof BOOT.root === 'string' ? BOOT.root : (SELF ? SELF.replace(/js\/lava-float(-app)?\.js(\?.*)?$/, '') : '/');
  var QS = typeof BOOT.qs === 'string' ? BOOT.qs : (SELF.match(/\?[^#]*$/) || [''])[0];
  /* B1: the panel's own chrome (grip bar, message, Start row, padding) is measured on screen; CHROME_H is only the first guess */
  var MIN_H = 120, MAX_H = 300, CHROME_H = 190, EDGE = 8, FIT_MIN_H = 72;
  var WARM = 5, COOL = 2.5;   // seconds of quiet to float the wax, seconds of loud to settle it

  var NS = 'http://www.w3.org/2000/svg';
  /* Chalkboard's art (images/lava-float/): lamp-float.svg (viewBox 0 0 100 220) and three 44px chrome icons. Inlined so the theme
     variables (css/lava-float.css, lamp-theme-*) reach the gradients. To swap the art, replace those files and keep the .wax-1..5 / .glow classes. */
  var ART_FILES = { lamp: 'lamp-float.svg', drag: 'icon-drag.svg', size: 'icon-resize.svg', close: 'icon-close.svg' };
  /* where each blob goes in the loud puddle, relative to its quiet spot (tx, ty, sx, sy, rotate) and how it bobs while quiet (bx, by, period s) */
  var PUDDLE = [[0, 2, 1.06, 0.9, 0], [-10, 46, 1, 1, 0], [6, 82, 1, 1, 18], [8, 76, 1, 1, 0], [2, 26, 1, 1, -12]];
  var BOB = [[2, -10, 9], [-4, -16, 7.5], [4, -8, 8.2], [4, -12, 6.8], [-4, -16, 10]];
  var BLOBS = PUDDLE.map(function (q, i) { return { ph: i * 1.3, sp: 0.3 + i * 0.05 }; });
  var MSG = {
    idle: 'Tap Start and the lamp will listen.',
    asking: 'Waiting for the microphone\u2026',
    warming: 'Nice and quiet. The wax is warming up.',
    float: 'Nice and quiet. The wax is floating.',
    settle: 'A little loud. The wax is resting.',
    denied: 'The microphone is blocked. Allow it in the browser, then tap Start.',
    missing: 'No microphone was found.',
    unsupported: 'This browser cannot use the microphone here.',
    failed: 'The lamp could not use the microphone. Check that one is plugged in and allowed, then tap Start.',
    lost: 'The microphone stopped. Tap Start to listen again.',
    hidden: 'The lamp stopped listening while the page was hidden. Tap Start to listen again.',
    qt: 'Quiet Time is listening now, so the lamp stopped. Tap Start to listen again.',
    tap: 'Tap anywhere on the page to keep the lamp listening.',
    resumed: 'Still listening from the last page. Tap Stop to turn it off.'
  };

  /* ---------- saved place and size (localStorage, not synced) ---------- */
  function load() {
    var s = null; try { s = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) {}
    s = s && typeof s === 'object' ? s : {};
    return { x: isFinite(s.x) ? +s.x : null, y: isFinite(s.y) ? +s.y : null, h: clamp(isFinite(s.h) ? +s.h : (Math.min(window.innerWidth, window.innerHeight) < 500 ? MIN_H : 180), MIN_H, MAX_H)   /* a phone or a short screen starts with the small lamp */, open: s.open !== false };
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify({ x: st.x, y: st.y, h: st.h, open: st.open })); } catch (e) {} }
  /* "keep listening" flag: set by Start, cleared by Stop, Close, the switch going Off, a failed start and Quiet Time opening.
     sessionStorage, so it follows the teacher from page to page in THIS tab only (a new tab never starts a mic on its own). */
  var LISTEN = 'lavafloat:listen', QT_KEY = 'lavafloat:qt';
  function wantListen() { try { return sessionStorage.getItem(LISTEN) === '1'; } catch (e) { return false; } }
  function setListen(on) { try { if (on) sessionStorage.setItem(LISTEN, '1'); else sessionStorage.removeItem(LISTEN); } catch (e) {} }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function qwSettings() { try { var s = JSON.parse(localStorage.getItem('qw:settings') || 'null'); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } }
  var st = load();

  /* ---------- the switch (fails closed: no switch list, no lamp) ---------- */
  function allowed() {
    var W = window.MASwitches, F = window.MAFeatures;
    if (!W || !F || typeof W.isOff !== 'function') return false;
    if (W.isOff(KEY) || (W.isSoon && W.isSoon(KEY))) return false;
    if (F.blocked && F.blocked(KEY, false)) return false;
    return true;
  }

  /* ---------- loading files only when On ---------- */
  var cssP = null, scriptsP = null;
  function loadCss() {
    if (cssP) return cssP;
    cssP = new Promise(function (res) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = ROOT + 'css/lava-float.css' + QS; l.setAttribute('data-lava-float', '1');
      var done = false, fin = function () { if (!done) { done = true; res(); } };
      l.onload = fin; l.onerror = fin; setTimeout(fin, 2500);
      document.head.appendChild(l);
    });
    return cssP;
  }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.async = false; s.setAttribute('data-lava-float', '1');
      s.onload = function () { res(); }; s.onerror = function () { rej(Object.assign(new Error('load'), { code: 'failed' })); };
      document.head.appendChild(s);
    });
  }
  function loadListening() {   // Quiet Time's own listening code, unchanged
    if (window.QAudio && window.Engine) return Promise.resolve();
    if (!scriptsP) scriptsP = Promise.all([window.QAudio ? 0 : loadScript(ROOT + 'quiet-water/js/audio.js' + QS), window.Engine ? 0 : loadScript(ROOT + 'quiet-water/js/engine.js' + QS)]).catch(function (e) { scriptsP = null; throw e; });
    return scriptsP;
  }

  /* ---------- DOM ---------- */
  var panel = null, launcher = null, svg = null, glowEl = null, blobEls = [], msgEl = null, badgeEl = null, startBtn = null, gripBtn = null, sizeBtn = null;
  var mounted = false, listening = false, engine = null, heat = 0, loud = false, t = 0, lastMs = 0, raf = 0, timer = 0, msgKey = 'idle', errKey = '', resumedAt = 0;
  var ys = BLOBS.map(function () { return 0; });
  var rmq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return !!(rmq && rmq.matches); }

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }
  /* fetch Chalkboard's svg files once (only while On); ids get a prefix so they never clash with the page */
  var artP = null, art = null;
  function loadArt() {
    if (artP) return artP;
    var base = ROOT + 'images/lava-float/';
    artP = Promise.all(Object.keys(ART_FILES).map(function (k) {
      return fetch(base + ART_FILES[k] + QS).then(function (r) { if (!r.ok) throw new Error('art'); return r.text(); }).then(function (txt) { return [k, txt]; });
    })).then(function (list) { art = {}; list.forEach(function (x) { art[x[0]] = x[1]; }); return art; });
    artP.catch(function () { artP = null; });
    return artP;
  }
  function inlineSvg(txt, prefix, cls) {
    var ids = []; txt.replace(/\sid="([^"]+)"/g, function (m, id) { ids.push(id); return m; });
    ids.forEach(function (id) {
      var e = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      txt = txt.replace(new RegExp('id="' + e + '"', 'g'), 'id="' + prefix + id + '"').replace(new RegExp('url\\(#' + e + '\\)', 'g'), 'url(#' + prefix + id + ')').replace(new RegExp('href="#' + e + '"', 'g'), 'href="#' + prefix + id + '"');
    });
    var doc = new DOMParser().parseFromString(txt, 'image/svg+xml'), root = doc.documentElement;
    if (!root || root.nodeName.toLowerCase() !== 'svg') throw new Error('art');
    Array.prototype.forEach.call(root.querySelectorAll('title,desc,script,foreignObject'), function (n) { n.remove(); });
    Array.prototype.forEach.call(root.querySelectorAll('*'), function (n) { Array.prototype.slice.call(n.attributes).forEach(function (at) { if (/^on/i.test(at.name)) n.removeAttribute(at.name); }); });
    var s = document.importNode(root, true);
    ['role', 'aria-labelledby', 'width', 'height'].forEach(function (a) { s.removeAttribute(a); });
    s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false'); s.setAttribute('class', cls);
    return s;
  }
  function build() {
    panel = el('div', { id: 'lavaFloat', class: 'lf', role: 'region', 'aria-label': 'Lava lamp noise meter', 'data-wax': 'idle', hidden: '' });
    var bar = el('div', { class: 'lf-bar' });
    gripBtn = el('button', { type: 'button', class: 'lf-btn lf-grip', 'aria-label': 'Move the lava lamp. Use the arrow keys to move it.', title: 'Drag to move' });
    gripBtn.appendChild(inlineSvg(art.drag, 'lfid-', 'lf-icon'));
    var closeBtn = el('button', { type: 'button', class: 'lf-btn lf-close', 'aria-label': 'Close the lava lamp', title: 'Close' });
    closeBtn.appendChild(inlineSvg(art.close, 'lfic-', 'lf-icon'));
    bar.appendChild(gripBtn); bar.appendChild(closeBtn);
    var lamp = el('div', { class: 'lf-lamp' });
    svg = inlineSvg(art.lamp, 'lfl-', 'lf-art');
    blobEls = BLOBS.map(function (b, i) { return svg.querySelector('.wax-' + (i + 1)); }).filter(Boolean);
    glowEl = svg.querySelector('.glow');
    lamp.appendChild(svg);
    /* the listening sign: always in the page (a live region), filled only while the mic is on */
    badgeEl = el('div', { class: 'lf-badge', role: 'status', 'aria-live': 'polite', id: 'lavaFloatBadge' });
    lamp.appendChild(badgeEl);
    msgEl = el('p', { class: 'lf-msg', 'aria-live': 'polite', id: 'lavaFloatMsg' }, MSG.idle);
    var foot = el('div', { class: 'lf-foot' });
    startBtn = el('button', { type: 'button', class: 'lf-btn lf-start', 'aria-pressed': 'false', 'aria-describedby': 'lavaFloatPriv', title: 'Listens for loudness only. Nothing is recorded or saved.' }, 'Start');
    sizeBtn = el('button', { type: 'button', class: 'lf-btn lf-size', 'aria-label': 'Resize the lava lamp. Use the arrow keys to make it bigger or smaller.', title: 'Drag to resize' });
    sizeBtn.appendChild(inlineSvg(art.size, 'lfis-', 'lf-icon'));
    foot.appendChild(startBtn); foot.appendChild(sizeBtn);
    var priv = el('span', { id: 'lavaFloatPriv', class: 'lf-sr' }, 'The lamp only measures how loud the room is. Nothing is recorded, saved or sent.');
    panel.appendChild(bar); panel.appendChild(lamp); panel.appendChild(msgEl); panel.appendChild(foot); panel.appendChild(priv);

    launcher = el('button', { type: 'button', id: 'lavaFloatOpen', class: 'lf-open', 'aria-label': 'Open the lava lamp noise meter', title: 'Lava lamp', hidden: '' });
    launcher.appendChild(inlineSvg(art.lamp, 'lfm-', 'lf-mini'));

    closeBtn.addEventListener('click', function () { close(true); });
    startBtn.addEventListener('click', function () { if (listening) { stopMic(); setListen(false); } else startMic(false); });
    launcher.addEventListener('click', function () { open(true); });
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopPropagation(); close(true); } });
    window.addEventListener('keydown', escSnap, true);   /* capture: how the page looked BEFORE any page handler used the key */
    window.addEventListener('keydown', pageEsc);   /* bubble phase on window: every page handler runs first */
    gripBtn.addEventListener('keydown', function (e) {
      var d = e.shiftKey ? 50 : 10, dx = 0, dy = 0;
      if (e.key === 'ArrowLeft') dx = -d; else if (e.key === 'ArrowRight') dx = d; else if (e.key === 'ArrowUp') dy = -d; else if (e.key === 'ArrowDown') dy = d; else return;
      e.preventDefault(); var p = pos(); place(p.x + dx, p.y + dy); save();
    });
    sizeBtn.addEventListener('keydown', function (e) {
      var d = e.shiftKey ? 40 : 10, k = e.key;
      if (k === 'ArrowUp' || k === 'ArrowLeft' || k === '-') resize(st.h - d); else if (k === 'ArrowDown' || k === 'ArrowRight' || k === '+' || k === '=') resize(st.h + d); else return;
      e.preventDefault(); save();
    });
    dragOn(gripBtn, 'move'); dragOn(lamp, 'move'); dragOn(sizeBtn, 'size');
    document.body.appendChild(panel); document.body.appendChild(launcher); tint();
  }

  var THEMES = ['default', 'spring', 'summer', 'fall', 'winter', 'ocean', 'western', 'lava'];
  function tint() {
    var th = document.documentElement.getAttribute('data-theme') || 'default'; if (THEMES.indexOf(th) < 0) th = 'default';
    [panel, launcher].forEach(function (e) { if (!e) return; THEMES.forEach(function (x) { e.classList.toggle('lamp-theme-' + x, x === th); }); });
  }
  try { new MutationObserver(function () { if (panel) tint(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch (e) {}

  /* ---------- Esc from the page (B3), kept conservative ----------
     Closes an open lamp only when focus is on the page itself (body), no key was already used by the page (defaultPrevented),
     no modifier is held, nothing is fullscreen, no dialog / modal / open menu or palette (aria-expanded) is showing, the page is not
     in a Present mode (body.present, game-present ...), and the page is not the whiteboard or the document tool (they use Esc on the
     page itself to drop a selection). Otherwise Esc belongs to the page and the lamp leaves it alone. */
  function shown(n) { return !!(n && !n.closest('#lavaFloat,#lavaFloatOpen') && n.getClientRects().length); }
  function escFree(e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return false;
    var a = document.activeElement; if (a && a !== document.body && a !== document.documentElement) return false;
    if (document.fullscreenElement || document.webkitFullscreenElement) return false;
    if (/\/classroom-tools\/(whiteboard|document)\//.test(location.pathname)) return false;
    if (/(^|[\s-])present\b/.test((document.documentElement.className || '') + ' ' + (document.body.className || ''))) return false;
    var open = document.querySelectorAll('dialog[open],[role="dialog"],[role="alertdialog"],[aria-modal="true"],[aria-expanded="true"],.modal');
    for (var i = 0; i < open.length; i++) if (shown(open[i])) return false;
    return true;
  }
  var escWasFree = false;
  function escSnap(e) { escWasFree = false; if (e.key !== 'Escape' && e.key !== 'Esc') return; try { escWasFree = escFree(e); } catch (er) {} }
  function pageEsc(e) {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    var was = escWasFree; escWasFree = false;
    if (!mounted || !panel || panel.hidden || !st.open) return;
    try { if (!was || !escFree(e)) return; } catch (er) { return; }   /* free before the page saw it (a game closing its win box with Esc keeps it) and still free after */
    e.preventDefault(); close(true);
  }

  /* ---------- place and size ---------- */
  function rendered() { return !!(panel && !panel.hidden && panel.getClientRects().length); }
  function chrome() {   /* B1: everything in the panel that is not the lamp art, as drawn right now */
    if (!rendered() || !svg) return CHROME_H;
    var c = panel.offsetHeight - svg.getBoundingClientRect().height;
    return c > 60 ? Math.ceil(c) : CHROME_H;
  }
  function maxH() { return clamp(Math.min(MAX_H, window.innerHeight - chrome() - 2 * EDGE), MIN_H, MAX_H); }
  /* the whole panel must stay on screen: a long message on a short (landscape) screen shrinks only the lamp art, never the text or buttons */
  function fit() {
    if (!rendered()) return;
    var room = window.innerHeight - 2 * EDGE, cur = parseFloat(panel.style.getPropertyValue('--lf-h')) || st.h;
    var want = Math.min(st.h, Math.max(FIT_MIN_H, room - chrome()));
    if (Math.round(want) !== Math.round(cur)) applySize(want);
    var r = panel.getBoundingClientRect();
    if (r.top < EDGE || r.bottom > window.innerHeight - EDGE || r.left < EDGE || r.right > window.innerWidth - EDGE) place(r.left, r.top);
  }
  /* first visit (nothing saved yet): the bottom-left corner, unless that covers controls and another corner or edge is clear */
  var CONTROLS = 'a[href],button,input,select,textarea,canvas,[role="button"],[role="link"],[role="slider"],[role="tab"],[contenteditable="true"],[tabindex]:not([tabindex="-1"])';
  function defaultSpot() {
    var W = window.innerWidth, H = window.innerHeight, w = panel.offsetWidth, h = panel.offsetHeight;
    var head = document.querySelector('header, .site-header, nav'), top = EDGE;
    if (head) { var hr = head.getBoundingClientRect(); if (hr.bottom > 0 && hr.bottom + h + EDGE <= H - EDGE) top = Math.max(EDGE, Math.round(hr.bottom) + EDGE); }
    var L = 16, R = W - w - 16, B = H - h - 16, M = Math.round((H - h) / 2);
    var spots = [[L, B], [R, B], [R, top], [L, top], [L, M], [R, M]];
    var rects = [], list = document.querySelectorAll(CONTROLS);
    for (var i = 0; i < list.length && i < 1500; i++) {
      var n = list[i]; if (!shown(n)) continue;
      var q = n.getBoundingClientRect(); if (q.width < 1 || q.height < 1 || q.bottom <= 0 || q.top >= H || q.right <= 0 || q.left >= W) continue;
      rects.push(q);
    }
    var best = null;
    spots.forEach(function (sp, k) {
      var x = clamp(sp[0], EDGE, Math.max(EDGE, W - w - EDGE)), y = clamp(sp[1], EDGE, Math.max(EDGE, H - h - EDGE)), n = 0, area = 0;
      rects.forEach(function (q) { var ox = Math.min(x + w, q.right) - Math.max(x, q.left), oy = Math.min(y + h, q.bottom) - Math.max(y, q.top); if (ox > 0 && oy > 0) { n++; area += ox * oy; } });
      var score = n * 1e7 + area + k;   /* fewest controls covered, then least covered area, then the usual order */
      if (!best || score < best.score) best = { x: x, y: y, score: score, n: n };
    });
    return best;
  }
  function pos() { if (!rendered() && st.x != null) return { x: st.x, y: st.y }; var r = panel.getBoundingClientRect(); return { x: r.left, y: r.top }; }
  function place(x, y) {
    if (!rendered()) return;
    x = isFinite(x) ? x : EDGE; y = isFinite(y) ? y : EDGE;
    var w = panel.offsetWidth, h = panel.offsetHeight;
    x = clamp(x, EDGE, Math.max(EDGE, window.innerWidth - w - EDGE)); y = clamp(y, EDGE, Math.max(EDGE, window.innerHeight - h - EDGE));
    panel.style.left = Math.round(x) + 'px'; panel.style.top = Math.round(y) + 'px'; panel.style.bottom = 'auto';
    st.x = Math.round(x); st.y = Math.round(y);
  }
  function applySize(h) { panel.style.setProperty('--lf-h', Math.round(h) + 'px'); }
  function resize(h) {
    st.h = Math.round(clamp(h, MIN_H, maxH())); applySize(st.h);
    var p = pos(); place(p.x, p.y);
  }
  var placed = false;
  function placeSaved() {
    placed = rendered(); if (!placed) return;   /* the page is still hidden (sign-in check): place it on the first frame it shows */
    applySize(Math.min(st.h, maxH()));
    if (st.x == null || st.y == null) {   /* first time on this page: not saved, so every page picks its own clear spot until she drags it */
      panel.style.left = '16px'; panel.style.top = 'auto'; panel.style.bottom = '16px'; fit();
      var sp = defaultSpot(); if (sp) { panel.style.left = sp.x + 'px'; panel.style.top = sp.y + 'px'; panel.style.bottom = 'auto'; }
    } else place(st.x, st.y);
    fit();
  }
  function dragOn(target, kind) {
    target.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      var sx = e.clientX, sy = e.clientY, p0 = pos(), h0 = st.h, moved = false;
      try { target.setPointerCapture(e.pointerId); } catch (er) {}
      function mv(ev) {
        var dx = ev.clientX - sx, dy = ev.clientY - sy; if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
        if (kind === 'move') place(p0.x + dx, p0.y + dy); else { st.h = Math.round(clamp(h0 + Math.max(dy, dx * 2), MIN_H, maxH())); applySize(st.h); place(p0.x, p0.y); }
      }
      function up() { window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); if (moved) save(); }
      window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    });
  }
  window.addEventListener('resize', function () { if (mounted && st.open && panel && !panel.hidden) { applySize(Math.min(st.h, maxH())); var p = pos(); place(p.x, p.y); fit(); } });

  /* ---------- open / close ---------- */
  function open(focus) {
    st.open = true; save(); launcher.hidden = true; panel.hidden = false; placeSaved(); loop();
    if (wantListen() && !document.hidden) startMic(true);   /* she pressed Start on an earlier page: keep listening */
    if (focus) gripBtn.focus();
  }
  function close(focus) {
    stopMic(); setListen(false); st.open = false; save(); panel.hidden = true; launcher.hidden = false; stopLoop();
    if (focus) launcher.focus();
  }
  var watchdog = 0;   /* only while the lamp is on the page: notices the switch going Off; cleared on unmount */
  function mount() {
    if (mounted) return; mounted = true; listenChannel();
    if (!watchdog) watchdog = setInterval(check, 5000);
    Promise.all([loadCss(), loadArt()]).then(function () {
      if (!mounted || panel) return;
      try { build(); } catch (e) { if (panel) panel.remove(); if (launcher) launcher.remove(); panel = launcher = null; mounted = false; return; }
      if (st.open) open(false); else launcher.hidden = false;
    }, function () { mounted = false; });   /* art or css missing: show nothing, try again on the next check */
  }
  function unmount() {
    if (!mounted) return; mounted = false; stopMic(); setListen(false); stopLoop();
    if (watchdog) { clearInterval(watchdog); watchdog = 0; } window.removeEventListener('keydown', pageEsc); window.removeEventListener('keydown', escSnap, true);
    if (panel) panel.remove(); if (launcher) launcher.remove(); panel = launcher = null;
  }

  /* ---------- listening (Quiet Time's audio.js + engine.js) ---------- */
  function setBadge(on) {
    if (panel) panel.setAttribute('data-listening', on ? 'true' : 'false');
    if (!badgeEl || !!badgeEl.firstChild === on) return;
    if (on) { var b = el('span', { class: 'lf-badge-in' }); b.appendChild(el('span', { class: 'lf-dot', 'aria-hidden': 'true' })); b.appendChild(el('span', { class: 'lf-badge-txt' }, 'Listening')); badgeEl.appendChild(b); }
    else badgeEl.textContent = '';
  }
  function setMsg(k) { msgKey = k; if (msgEl && msgEl.textContent !== MSG[k]) { msgEl.textContent = MSG[k]; fit(); } }
  /* B4: audio.js tags the browser's error with .code, and on a DOMException that assignment can throw a TypeError, losing the
     reason. While audio.js asks for the mic, this notes the NAME of the browser's own error (NotAllowedError, NotFoundError ...)
     and nothing else; audio.js is unchanged and the stream itself is never touched here. Put back right after. */
  var gumErr = '';
  function watchGum(run) {
    var md = navigator.mediaDevices; gumErr = '';
    if (!md || typeof md.getUserMedia !== 'function') return run();
    var own = Object.getOwnPropertyDescriptor(md, 'getUserMedia'), real = md.getUserMedia;
    try { Object.defineProperty(md, 'getUserMedia', { configurable: true, writable: true, value: function () { return real.apply(md, arguments).catch(function (err) { gumErr = (err && err.name) || ''; throw err; }); } }); }
    catch (e) { return run(); }
    function back() { try { if (own) Object.defineProperty(md, 'getUserMedia', own); else delete md.getUserMedia; } catch (e) {} }
    var p; try { p = Promise.resolve(run()); } catch (e) { back(); return Promise.reject(e); }
    return p.then(function (v) { back(); return v; }, function (e) { back(); throw e; });
  }
  var resumeHook = null;
  function dropResumeHook() { if (resumeHook) { document.removeEventListener('pointerdown', resumeHook, true); document.removeEventListener('keydown', resumeHook, true); resumeHook = null; } }
  function startMic(auto) {
    if (listening || !startBtn || startBtn.disabled) return;
    errKey = ''; startBtn.disabled = true; setMsg('asking');
    loadListening().then(function () {
      var QA = window.QAudio, s = qwSettings();
      QA.cal = s.calibration || null;   // Quiet Time's own calibration, if she made one there
      QA.onLost = function () { if (listening) { stopMic(); errKey = 'lost'; setMsg('lost'); } };
      return watchGum(function () { return QA.startMic(s.deviceId || undefined); }).catch(function (e) {
        if (s.deviceId && e && e.code === 'missing') return watchGum(function () { return QA.startMic(); });   // a saved mic that is gone: fall back to the default one
        throw e;
      });
    }).then(function () {
      if (!mounted || !panel || panel.hidden) { window.QAudio.stop(); return; }
      listening = true; engine = new window.Engine(); loud = false; setListen(true); setBadge(true);
      if (auto) { errKey = 'resumed'; resumedAt = Date.now(); setMsg('resumed'); }   /* started without a press: say so */
      startBtn.textContent = 'Stop'; startBtn.setAttribute('aria-pressed', 'true');
      var ctx = window.QAudio.ctx;   /* started without a tap: a browser may hold the audio until the next tap or key */
      if (auto && ctx && ctx.state === 'suspended') {
        errKey = 'tap'; setMsg('tap'); dropResumeHook();
        resumeHook = function () { dropResumeHook(); var c = window.QAudio && window.QAudio.ctx; if (c && c.resume) c.resume().then(function () { if (errKey === 'tap') { errKey = ''; } }, function () {}); };
        document.addEventListener('pointerdown', resumeHook, true); document.addEventListener('keydown', resumeHook, true);
      }
    }, function (e) {
      setListen(false);
      var c = e && e.code, n = gumErr || (e && e.name); gumErr = '';
      if (n === 'NotAllowedError' || n === 'SecurityError') c = 'denied'; else if (n === 'NotFoundError' || n === 'OverconstrainedError') c = 'missing';
      errKey = (c === 'denied' || c === 'missing' || c === 'unsupported') ? c : 'failed'; setMsg(errKey);
      /* audio.js tags a browser DOMException with .code, which can itself throw; ask the browser whether the mic is blocked */
      if (errKey === 'failed' && navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'microphone' }).then(function (r) { if (r && r.state === 'denied' && errKey === 'failed' && !listening) { errKey = 'denied'; setMsg('denied'); } }, function () {});
    }).then(function () { if (startBtn) startBtn.disabled = false; });
  }
  function stopMic() {
    if (window.QAudio && (listening || window.QAudio.mode !== 'none')) { try { window.QAudio.stop(); } catch (e) {} }
    listening = false; engine = null; loud = false; dropResumeHook(); setBadge(false); if (errKey === 'resumed') errKey = '';
    if (startBtn) { startBtn.textContent = 'Start'; startBtn.setAttribute('aria-pressed', 'false'); }
    if (msgEl) setMsg('idle');
  }
  window.addEventListener('pagehide', stopMic);
  /* hidden tab: the mic stops fully (tracks stopped, AudioContext closed) but the flag stays; back on the tab it starts again by itself */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (listening) { stopMic(); if (wantListen()) { errKey = ''; } else { errKey = 'hidden'; setMsg('hidden'); } } }
    else if (mounted && panel && !panel.hidden && wantListen() && !listening) startMic(true);
  });
  /* Quiet Time opened (this tab or another): stop and forget the flag. quiet-water/index.html writes lavafloat:qt and posts on the "lavafloat" channel. */
  function quietTimeOpened() { var was = listening || wantListen(); setListen(false); if (!mounted || !was) return; stopMic(); if (msgEl) { errKey = 'qt'; setMsg('qt'); } }   /* the storage event and the channel can both arrive: only the first one acts */
  window.addEventListener('storage', function (e) { if (e && e.key === QT_KEY && e.newValue) quietTimeOpened(); });
  var bc = null;
  function listenChannel() { if (bc) return; try { if (window.BroadcastChannel) { bc = new BroadcastChannel('lavafloat'); bc.onmessage = function (e) { if (e && e.data === 'quiet-time') quietTimeOpened(); }; } } catch (e) {} }

  /* ---------- the wax ---------- */
  function funCfg() { var s = qwSettings(); var g = +s.goal; return { goal: isFinite(g) && g > 0 ? g : 30, mode: 'pause', paceMin: 60, chances: { common: 1, uncommon: 0, rare: 0 }, words: [], place: function () { return { x: 0, y: 0 }; }, seen: function () { return false; } }; }
  var cfgCache = null, cfgAt = 0;
  function step(dt) {
    t += dt;
    if (listening && window.QAudio) {
      if (!cfgCache || t - cfgAt > 2) { cfgCache = funCfg(); cfgAt = t; }
      var n = Math.max(1, Math.ceil(dt / 0.1));
      for (var i = 0; i < n; i++) { window.QAudio.sample(dt / n); engine.tick(dt / n, window.QAudio.fastLevel, cfgCache, false); }
      loud = !!engine.tooLoud;
      heat = clamp(heat + (loud ? -dt / COOL : dt / WARM), 0, 1);
    } else heat = clamp(heat - dt / (COOL * 2), 0, 1);
    var lift = smooth(0.3, 0.85, heat), rm = reduced();
    BLOBS.forEach(function (b, i) {
      var target;
      target = rm ? (lift > 0.5 ? 1 : 0) : lift;
      ys[i] = rm ? target : ys[i] + (target - ys[i]) * (1 - Math.exp(-dt * 1.6));
    });
    var wax = !listening ? 'idle' : loud ? 'settle' : lift > 0.5 ? 'float' : 'warming';
    if (panel) {
      if (panel.getAttribute('data-wax') !== wax) panel.setAttribute('data-wax', wax);
      if (errKey === 'resumed' && (!listening || loud || Date.now() - resumedAt > 4000)) errKey = '';   /* the wax messages take over after a few seconds or when it gets loud */
      if (listening && !errKey) setMsg(wax);
    }
  }
  function smooth(a, b, v) { var x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function draw() {
    if (!blobEls.length) return;
    var rm = reduced(), lift = smooth(0.3, 0.85, heat);
    blobEls.forEach(function (g, i) {
      var y = ys[i], k = 1 - y, P = PUDDLE[i], B = BOB[i], bob = rm ? 0 : y * (0.5 - 0.5 * Math.cos(2 * Math.PI * t / B[2] + BLOBS[i].ph));
      var tx = P[0] * k + B[0] * bob, ty = P[1] * k + B[1] * bob, sx = 1 + (P[2] - 1) * k, sy = 1 + (P[3] - 1) * k;
      g.style.transform = 'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) rotate(' + (P[4] * k).toFixed(2) + 'deg) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')';
    });
    if (glowEl) glowEl.style.opacity = (rm ? (lift > 0.5 ? 1 : 0.3) : 0.3 + 0.7 * lift).toFixed(2);
  }
  function frame() {
    raf = 0; if (!mounted || !panel || panel.hidden) return;
    var now = performance.now(), dt = lastMs ? Math.min(1, (now - lastMs) / 1000) : 1 / 60; lastMs = now;
    try { if (!placed) placeSaved(); step(dt); draw(); } catch (e) { stopMic(); return; }
    raf = requestAnimationFrame(frame);
  }
  function loop() { if (!raf) { lastMs = 0; raf = requestAnimationFrame(frame); }  }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (timer) clearInterval(timer); timer = 0; }

  /* ---------- follow the switch ---------- */
  function check() {
    try {
      if (!document.body) return;
      if (allowed()) mount();
      else { unmount(); if (window.MASwitches && window.MAFeatures) setListen(false); }   /* the switch list says Off or locked: a leftover flag never starts a mic later */
    } catch (e) { /* never break the page */ }
  }
  /* no listeners or timers of its own here: the gate (js/lava-float.js) calls check() whenever the switch list may have changed */

  window.LavaFloat = {
    key: KEY, app: true, gate: window.LavaFloat && window.LavaFloat.gate ? window.LavaFloat.gate : null,
    stats: function () {
      var mean = 0, max = 0; ys.forEach(function (y) { mean += y; max = Math.max(max, y); });
      return { mounted: mounted, open: !!(panel && !panel.hidden), listening: listening, heat: heat, loud: loud, wax: panel ? panel.getAttribute('data-wax') : 'none',
        meanY: mean / ys.length, maxY: max, level: window.QAudio ? window.QAudio.level : 0, fastLevel: window.QAudio ? window.QAudio.fastLevel : 0, reduced: reduced(), h: st.h, message: msgKey, badge: !!(badgeEl && badgeEl.firstChild && badgeEl.offsetParent !== null) };
    },
    check: check
  };
  check();
})();

/* Floating lava lamp noise meter (console switch "tool-lava-float": Free, starts Off).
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
  if (window.LavaFloat) return;
  var KEY = 'tool-lava-float', STORE = 'lavafloat:v1';
  var SELF = (document.currentScript && document.currentScript.src) || '';
  var ROOT = SELF ? SELF.replace(/js\/lava-float\.js(\?.*)?$/, '') : '/';
  var QS = (SELF.match(/\?[^#]*$/) || [''])[0];
  var MIN_H = 120, MAX_H = 300, CHROME_H = 150, EDGE = 8;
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
    hidden: 'The lamp stopped listening while the page was hidden. Tap Start to listen again.'
  };

  /* ---------- saved place and size (localStorage, not synced) ---------- */
  function load() {
    var s = null; try { s = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) {}
    s = s && typeof s === 'object' ? s : {};
    return { x: isFinite(s.x) ? +s.x : null, y: isFinite(s.y) ? +s.y : null, h: clamp(isFinite(s.h) ? +s.h : 180, MIN_H, MAX_H), open: s.open !== false };
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify({ x: st.x, y: st.y, h: st.h, open: st.open })); } catch (e) {} }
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
  var panel = null, launcher = null, svg = null, glowEl = null, blobEls = [], msgEl = null, startBtn = null, gripBtn = null, sizeBtn = null;
  var mounted = false, listening = false, engine = null, heat = 0, loud = false, t = 0, lastMs = 0, raf = 0, timer = 0, msgKey = 'idle', errKey = '';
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
    startBtn.addEventListener('click', function () { if (listening) stopMic(); else startMic(); });
    launcher.addEventListener('click', function () { open(true); });
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopPropagation(); close(true); } });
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

  /* ---------- place and size ---------- */
  function maxH() { return clamp(Math.min(MAX_H, window.innerHeight - CHROME_H - 2 * EDGE), MIN_H, MAX_H); }
  function rendered() { return !!(panel && !panel.hidden && panel.getClientRects().length); }
  function pos() { if (!rendered() && st.x != null) return { x: st.x, y: st.y }; var r = panel.getBoundingClientRect(); return { x: r.left, y: r.top }; }
  function place(x, y) {
    if (!rendered()) return;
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
    if (st.x == null || st.y == null) { panel.style.left = '16px'; panel.style.top = 'auto'; panel.style.bottom = '16px'; }   /* first time: bottom-left corner */
    else place(st.x, st.y);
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
  window.addEventListener('resize', function () { if (mounted && st.open && panel && !panel.hidden) { applySize(Math.min(st.h, maxH())); var p = pos(); place(p.x, p.y); } });

  /* ---------- open / close ---------- */
  function open(focus) {
    st.open = true; save(); launcher.hidden = true; panel.hidden = false; placeSaved(); loop();
    if (focus) gripBtn.focus();
  }
  function close(focus) {
    stopMic(); st.open = false; save(); panel.hidden = true; launcher.hidden = false; stopLoop();
    if (focus) launcher.focus();
  }
  function mount() {
    if (mounted) return; mounted = true;
    Promise.all([loadCss(), loadArt()]).then(function () {
      if (!mounted || panel) return;
      try { build(); } catch (e) { if (panel) panel.remove(); if (launcher) launcher.remove(); panel = launcher = null; mounted = false; return; }
      if (st.open) open(false); else launcher.hidden = false;
    }, function () { mounted = false; });   /* art or css missing: show nothing, try again on the next check */
  }
  function unmount() {
    if (!mounted) return; mounted = false; stopMic(); stopLoop();
    if (panel) panel.remove(); if (launcher) launcher.remove(); panel = launcher = null;
  }

  /* ---------- listening (Quiet Time's audio.js + engine.js) ---------- */
  function setMsg(k) { msgKey = k; if (msgEl && msgEl.textContent !== MSG[k]) msgEl.textContent = MSG[k]; }
  function startMic() {
    if (listening || !startBtn) return;
    errKey = ''; startBtn.disabled = true; setMsg('asking');
    loadListening().then(function () {
      var QA = window.QAudio, s = qwSettings();
      QA.cal = s.calibration || null;   // Quiet Time's own calibration, if she made one there
      QA.onLost = function () { if (listening) { stopMic(); errKey = 'lost'; setMsg('lost'); } };
      return QA.startMic(s.deviceId || undefined).catch(function (e) {
        if (s.deviceId && e && e.code === 'missing') return QA.startMic();   // a saved mic that is gone: fall back to the default one
        throw e;
      });
    }).then(function () {
      if (!mounted || !panel || panel.hidden) { window.QAudio.stop(); return; }
      listening = true; engine = new window.Engine(); loud = false;
      startBtn.textContent = 'Stop'; startBtn.setAttribute('aria-pressed', 'true');
    }, function (e) {
      var c = e && e.code, n = e && e.name;
      if (n === 'NotAllowedError' || n === 'SecurityError') c = 'denied'; else if (n === 'NotFoundError' || n === 'OverconstrainedError') c = 'missing';
      errKey = (c === 'denied' || c === 'missing' || c === 'unsupported') ? c : 'failed'; setMsg(errKey);
      /* audio.js tags a browser DOMException with .code, which can itself throw; ask the browser whether the mic is blocked */
      if (errKey === 'failed' && navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'microphone' }).then(function (r) { if (r && r.state === 'denied' && errKey === 'failed' && !listening) { errKey = 'denied'; setMsg('denied'); } }, function () {});
    }).then(function () { if (startBtn) startBtn.disabled = false; });
  }
  function stopMic() {
    if (window.QAudio && (listening || window.QAudio.mode !== 'none')) { try { window.QAudio.stop(); } catch (e) {} }
    listening = false; engine = null; loud = false;
    if (startBtn) { startBtn.textContent = 'Start'; startBtn.setAttribute('aria-pressed', 'false'); }
    if (msgEl) setMsg('idle');
  }
  window.addEventListener('pagehide', stopMic);
  document.addEventListener('visibilitychange', function () { if (document.hidden && listening) { stopMic(); errKey = 'hidden'; setMsg('hidden'); } });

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
  function check() { try { if (!document.body) return; if (allowed()) mount(); else unmount(); } catch (e) { /* never break the page */ } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check); else check();
  window.addEventListener('ma-acc-state', check);
  var fastChecks = 0, fastTimer = setInterval(function () { check(); if (++fastChecks >= 20) clearInterval(fastTimer); }, 500);
  setInterval(check, 5000);

  window.LavaFloat = {
    key: KEY,
    stats: function () {
      var mean = 0, max = 0; ys.forEach(function (y) { mean += y; max = Math.max(max, y); });
      return { mounted: mounted, open: !!(panel && !panel.hidden), listening: listening, heat: heat, loud: loud, wax: panel ? panel.getAttribute('data-wax') : 'none',
        meanY: mean / ys.length, maxY: max, level: window.QAudio ? window.QAudio.level : 0, fastLevel: window.QAudio ? window.QAudio.fastLevel : 0, reduced: reduced(), h: st.h, message: msgKey };
    },
    check: check
  };
})();

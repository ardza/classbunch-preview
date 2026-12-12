/* Floating Noise meter, the app (console switch "tool-lava-float": Free, starts Off; the key, the file names and the saved
   keys lavafloat:v1 / lavafloat:listen keep their old lava names so saved console values and saved places carry over).
   Loaded ONLY by the tiny gate js/lava-float.js, and only after the switch list says the meter may show (B2: while Off this file
   never loads and nothing runs on a timer).
   A small noise meter that floats over the dashboard, the tools and the games. It has a CORE and plug-in STYLES:
   - The core (this file) owns everything that is not drawing: the switch, the mic (Quiet Time's audio.js + engine.js, unchanged),
     the loudness level and the quiet / loud state with its timing, open / close, place and size, the style picker, keep-listening
     page to page, the Quiet Time stop (this tab and other tabs), the Listening sign, the privacy rules, and Present mode
     (on fullscreenchange the meter moves into document.fullscreenElement and back to body, so it stays on screen).
   - A style only draws. It plugs in with window.NoiseMeterStyles.register({ id, name, aspect, messages, mount(el, api),
     update(level, state), unmount(), stats() }). A page or a later file may also set window.NoiseMeterStyles = [def, ...]
     before this file loads; those are registered on start. The first style is the lava lamp (registered at the end of this file).
     update() runs every frame with level (Quiet Time's 0-100 loudness) and state = { listening, loud, quiet, dt, t, quietFor,
     loudFor, quietTotal, loudTotal, listenedFor, level, fastLevel, goal, reduced }: quietFor / loudFor are seconds of the
     current quiet or loud stretch, quietTotal / loudTotal add up every quiet or loud second since Start (so a style can, say,
     climb for 20 minutes of quiet and calmly come down when it is loud). api = { el, art(name, idPrefix, cls), say(key),
     setData(name, value), keep(obj), kept(), reduced() }: say() shows one of the style's own messages (only while listening and
     no core message is showing), keep() saves a small bit of progress for this style in lavafloat:v1 (never audio).
   - Audio is never recorded, stored or sent anywhere: only the loudness number is read. Closing the meter, the switch going Off
     and a hidden tab all stop the mic. Every start without a press shows the Listening sign and says so.
   - Lamp only (Dec 8, Zach): with the lava lamp style the meter shows JUST the lamp, with no panel background and no buttons
     (class lf-clean). The lamp is a real button (.lf-lamp-btn, "Lava lamp ..." label, aria-expanded): a tap, Enter or Space shows the
     panel background together with the menu (grip, style, close, message, Start, resize; class lf-show), and a second tap, Escape or
     8 seconds without use hides them again (never while focus is in the menu, the style list is open or a microphone problem needs
     reading). A drag on the lamp still moves the meter and does not toggle. The Listening sign always stays on the lamp. Other
     styles (the climber) keep the full panel. Place, size, style and progress are saved as before; open / shown is never saved.
   - Drag it by the grip or the picture, resize it from the corner (120 to 300 px tall), arrow keys move or resize, Esc closes.
     Where it sits, how big it is and which style is picked are saved locally in localStorage ("lavafloat:v1"), not in the account.
   - Closed by default (Zach, Dec 7): the meter NEVER opens by itself. On every page (dashboard, whiteboard and the other tools, games,
     Settings) only the small bottom-left "Noise meter" toggle shows, and the panel opens only when the teacher taps it. A saved open
     state from before this change (lavafloat:v1 .open, or none) is ignored, so it starts closed too; place, size, style and progress
     in the same record carry over. Open / closed is kept for this page only and is not saved.
     Keep-listening follows this: on the next page the panel stays closed and the mic is not started; the keep-listening flag
     (sessionStorage lavafloat:listen) is kept, so when she taps the toggle the meter opens and listens again by itself.
   - The toggle is an on/off button: tap to open, tap again (or the panel's X, or Esc) to close. It stays in the bottom-left corner,
     small and muted, with aria-pressed and the name "Noise meter" (also its tooltip). It comes after the panel in the page, so it is
     drawn on top of the panel and stays clickable even if the panel sits in that corner.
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
  var DEFAULT_STYLE = 'lava', STYLE_ID = /^[a-z0-9-]{1,32}$/;

  var NS = 'http://www.w3.org/2000/svg';
  /* Chalkboard's art (images/lava-float/): lamp-float.svg (viewBox 0 0 100 220) and three 44px chrome icons. Inlined so the theme
     variables (css/lava-float.css, lamp-theme-*) reach the gradients. To swap the art, replace those files and keep the .wax-1..5 / .glow classes. */
  var ART_FILES = { lamp: 'lamp-float.svg', drag: 'icon-drag.svg', size: 'icon-resize.svg', close: 'icon-close.svg' };
  var MSG = {
    idle: 'Tap Start and the noise meter will listen.',
    asking: 'Waiting for the microphone\u2026',
    denied: 'The microphone is blocked. Allow it in the browser, then tap Start.',
    missing: 'No microphone was found.',
    unsupported: 'This browser cannot use the microphone here.',
    failed: 'The noise meter could not use the microphone. Check that one is plugged in and allowed, then tap Start.',
    lost: 'The microphone stopped. Tap Start to listen again.',
    hidden: 'The noise meter stopped listening while the page was hidden. Tap Start to listen again.',
    qt: 'Quiet Time is listening now, so the noise meter stopped. Tap Start to listen again.',
    tap: 'Tap anywhere on the page to keep the noise meter listening.',
    resumed: 'Still listening from the last page. Tap Stop to turn it off.'
  };

  /* ---------- saved place and size (localStorage, not synced) ---------- */
  function load() {
    var s = null; try { s = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) {}
    s = s && typeof s === 'object' ? s : {};
    return { x: isFinite(s.x) ? +s.x : null, y: isFinite(s.y) ? +s.y : null, h: clamp(isFinite(s.h) ? +s.h : (Math.min(window.innerWidth, window.innerHeight) < 500 ? MIN_H : 180), MIN_H, MAX_H)   /* a phone or a short screen starts with the small size */, open: false,   /* closed by default on every page; an old saved .open is ignored */
      style: typeof s.style === 'string' && STYLE_ID.test(s.style) ? s.style : DEFAULT_STYLE, prog: s.prog && typeof s.prog === 'object' && !Array.isArray(s.prog) ? s.prog : {} };
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify({ x: st.x, y: st.y, h: st.h, style: st.style, prog: st.prog })); } catch (e) {} }   /* open is not saved: every page starts closed */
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
  /* more styles in their own files (each registers itself with window.NoiseMeterStyles.register). A file with a switchKey is loaded
     only when that console switch is On; if the switch is Off, unknown, or locked, the file is never requested (fails closed). A missing file is skipped. */
  var STYLE_FILES = [{ src: 'js/noise-climber.js', switchKey: 'tool-noise-climber' }], styleFileP = {};
  function styleSwitchOn(key) {
    var W = window.MASwitches, F = window.MAFeatures;
    if (!key) return true;
    if (!W || !F || typeof W.isOff !== 'function') return false;   /* no switch list: starts Off, so do not load */
    if (W.isOff(key) || (W.isSoon && W.isSoon(key))) return false;
    if (F.blocked && F.blocked(key, false)) return false;
    return true;
  }
  function defOk(def) { return !!(def && (!def.switchKey || styleSwitchOn(def.switchKey))); }
  function loadStyleFiles() {
    return Promise.all(STYLE_FILES.map(function (f) {
      if (f.switchKey && !styleSwitchOn(f.switchKey)) return Promise.resolve();   /* Off or unknown: do not fetch the file at all */
      if (styleFileP[f.src]) return styleFileP[f.src];
      return styleFileP[f.src] = loadScript(ROOT + f.src + QS).catch(function () { delete styleFileP[f.src]; });
    }));
  }
  function refreshStyles() {
    if (!mounted) return;
    loadStyleFiles().then(function () {
      if (!mounted || !panel) return;
      fillPicker();
      if (cur && !defOk(cur.def)) useStyle(DEFAULT_STYLE);   /* switch went Off: drop the style; a saved id stays until she picks another */
      else if (st.style && defOk(styles[st.style]) && (!cur || cur.def.id !== st.style)) useStyle(st.style);
    });
  }
  function loadListening() {   // Quiet Time's own listening code, unchanged
    if (window.QAudio && window.Engine) return Promise.resolve();
    if (!scriptsP) scriptsP = Promise.all([window.QAudio ? 0 : loadScript(ROOT + 'quiet-water/js/audio.js' + QS), window.Engine ? 0 : loadScript(ROOT + 'quiet-water/js/engine.js' + QS)]).catch(function (e) { scriptsP = null; throw e; });
    return scriptsP;
  }

  /* ---------- DOM ---------- */
  var panel = null, launcher = null, stage = null, artBox = null, msgEl = null, badgeEl = null, startBtn = null, gripBtn = null, sizeBtn = null, styleBtn = null, pickRow = null, pickSel = null, lampBtn = null;
  var CHROME_MS = 8000, chromeOn = false, chromeT = 0, dragMoved = false;
  var ERR_SHOW = { denied: 1, missing: 1, unsupported: 1, failed: 1, lost: 1, tap: 1 };   /* a microphone problem keeps the menu up so the message can be read */
  function isClean() { return !!(panel && panel.classList.contains('lf-clean')); }
  function chromeFocus() { var a = document.activeElement; return !!(a && panel && panel.contains(a) && a !== lampBtn); }
  function armChrome() {
    if (chromeT) clearTimeout(chromeT); chromeT = 0;
    if (!chromeOn || !isClean()) return;
    chromeT = setTimeout(function () {
      chromeT = 0;
      if (!chromeOn || !isClean() || !panel || panel.hidden) return;
      if (chromeFocus() || (pickRow && !pickRow.hidden) || ERR_SHOW[errKey]) { armChrome(); return; }   /* still in use: look again later */
      setChrome(false);
    }, CHROME_MS);
  }
  function setChrome(on) {
    on = !!on;
    if (!panel) return;
    var moveFocus = !on && chromeFocus();
    chromeOn = on; panel.classList.toggle('lf-show', on);
    if (lampBtn) lampBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (!on && pickRow && !pickRow.hidden) showPicker(false);
    if (moveFocus && lampBtn && !lampBtn.hidden) { try { lampBtn.focus({ preventScroll: true }); } catch (e) {} }
    armChrome();
  }
  var mounted = false, listening = false, engine = null, loud = false, t = 0, lastMs = 0, raf = 0, timer = 0, msgKey = 'idle', errKey = '', resumedAt = 0;
  var quietFor = 0, loudFor = 0, quietTotal = 0, loudTotal = 0, listenedFor = 0, styleKey = '';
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
  /* the style button's icon: three small paint dots (drawn here, theme colors) */
  function styleIcon() {
    var g = document.createElementNS(NS, 'svg'); g.setAttribute('viewBox', '0 0 44 44'); g.setAttribute('class', 'lf-icon'); g.setAttribute('aria-hidden', 'true'); g.setAttribute('focusable', 'false');
    [[15, 17, 'var(--lamp-wax,#FF4E50)'], [29, 17, 'var(--lamp-wax2,#FFB347)'], [22, 29, 'var(--lamp-glow,#FF7A3D)']].forEach(function (c) {
      var k = document.createElementNS(NS, 'circle'); k.setAttribute('cx', c[0]); k.setAttribute('cy', c[1]); k.setAttribute('r', '6'); k.setAttribute('fill', c[2]);
      k.setAttribute('stroke', 'var(--lamp-icon,#26243A)'); k.setAttribute('stroke-width', '2'); g.appendChild(k);
    });
    return g;
  }
  /* the toggle's icon: three small level bars (drawn here, theme colors), muted so it does not dominate the page */
  function toggleIcon() {
    var g = document.createElementNS(NS, 'svg'); g.setAttribute('viewBox', '0 0 24 24'); g.setAttribute('class', 'lf-mini'); g.setAttribute('aria-hidden', 'true'); g.setAttribute('focusable', 'false');
    [[4, 14, 6], [10, 9, 11], [16, 4, 16]].forEach(function (b) {
      var k = document.createElementNS(NS, 'rect'); k.setAttribute('x', b[0]); k.setAttribute('y', b[1]); k.setAttribute('width', '4'); k.setAttribute('height', b[2]); k.setAttribute('rx', '2');
      k.setAttribute('fill', 'currentColor'); g.appendChild(k);
    });
    return g;
  }
  function build() {
    panel = el('div', { id: 'lavaFloat', class: 'lf', role: 'region', 'aria-label': 'Noise meter', 'data-wax': 'idle', hidden: '' });
    var bar = el('div', { class: 'lf-bar' });
    gripBtn = el('button', { type: 'button', class: 'lf-btn lf-grip', 'aria-label': 'Move the noise meter. Use the arrow keys to move it.', title: 'Drag to move' });
    gripBtn.appendChild(inlineSvg(art.drag, 'lfid-', 'lf-icon'));
    styleBtn = el('button', { type: 'button', class: 'lf-btn lf-style', 'aria-label': 'Choose a meter style', 'aria-expanded': 'false', 'aria-controls': 'noiseMeterPick', title: 'Meter style' });
    styleBtn.appendChild(styleIcon());
    var closeBtn = el('button', { type: 'button', class: 'lf-btn lf-close', 'aria-label': 'Close the noise meter', title: 'Close' });
    closeBtn.appendChild(inlineSvg(art.close, 'lfic-', 'lf-icon'));
    bar.appendChild(gripBtn); bar.appendChild(styleBtn); bar.appendChild(closeBtn);
    /* the style picker: a labelled list, shown by the style button */
    pickRow = el('div', { class: 'lf-pick', id: 'noiseMeterPick', hidden: '' });
    pickRow.appendChild(el('label', { for: 'noiseMeterStyle', class: 'lf-pick-label' }, 'Meter style'));
    pickSel = el('select', { id: 'noiseMeterStyle', class: 'lf-select' });
    pickRow.appendChild(pickSel); fillPicker();
    stage = el('div', { class: 'lf-lamp lf-stage' });
    artBox = el('div', { class: 'lf-art-box' });
    stage.appendChild(artBox);
    /* lamp only: the lamp itself is the button that shows / hides the background and the menu (lava lamp style only) */
    lampBtn = el('button', { type: 'button', class: 'lf-lamp-btn', 'aria-label': 'Lava lamp. Press to show or hide the noise meter menu.', 'aria-expanded': 'false', 'aria-controls': 'lavaFloat', title: 'Show or hide the menu', hidden: '' });
    stage.appendChild(lampBtn);
    /* the listening sign: always in the page (a live region), filled only while the mic is on */
    badgeEl = el('div', { class: 'lf-badge', role: 'status', 'aria-live': 'polite', id: 'lavaFloatBadge' });
    stage.appendChild(badgeEl);
    msgEl = el('p', { class: 'lf-msg', 'aria-live': 'polite', id: 'lavaFloatMsg' }, MSG.idle);
    var foot = el('div', { class: 'lf-foot' });
    startBtn = el('button', { type: 'button', class: 'lf-btn lf-start', 'aria-pressed': 'false', 'aria-describedby': 'lavaFloatPriv', title: 'Listens for loudness only. Nothing is recorded or saved.' }, 'Start');
    sizeBtn = el('button', { type: 'button', class: 'lf-btn lf-size', 'aria-label': 'Resize the noise meter. Use the arrow keys to make it bigger or smaller.', title: 'Drag to resize' });
    sizeBtn.appendChild(inlineSvg(art.size, 'lfis-', 'lf-icon'));
    foot.appendChild(startBtn); foot.appendChild(sizeBtn);
    var priv = el('span', { id: 'lavaFloatPriv', class: 'lf-sr' }, 'The noise meter only measures how loud the room is. Nothing is recorded, saved or sent.');
    panel.appendChild(bar); panel.appendChild(pickRow); panel.appendChild(stage); panel.appendChild(msgEl); panel.appendChild(foot); panel.appendChild(priv);

    /* the bottom-left on/off toggle: small and muted, always there while the switch is On; aria-pressed says if the panel is open */
    launcher = el('button', { type: 'button', id: 'lavaFloatOpen', class: 'lf-open', 'aria-label': 'Noise meter', 'aria-pressed': 'false', 'aria-controls': 'lavaFloat', title: 'Noise meter', hidden: '' });
    launcher.appendChild(toggleIcon());

    closeBtn.addEventListener('click', function () { close(true); });
    /* on the stage, not the lamp button: the stage's drag code captures the pointer, so a mouse or touch click lands on the stage;
       Enter / Space on the lamp button bubble here too */
    stage.addEventListener('click', function () { if (!isClean() || !lampBtn || lampBtn.hidden) return; if (dragMoved) { dragMoved = false; return; } setChrome(!chromeOn); });
    ['pointerdown', 'keydown', 'focusin', 'input', 'change'].forEach(function (t) { panel.addEventListener(t, function () { if (chromeOn) armChrome(); }); });
    styleBtn.addEventListener('click', function () { showPicker(pickRow.hidden); });
    pickSel.addEventListener('change', function () { var id = pickSel.value; if (!styles[id]) return; st.style = id; save(); useStyle(id); });
    startBtn.addEventListener('click', function () { if (listening) { stopMic(); setListen(false); } else startMic(false); });
    launcher.addEventListener('click', function () { if (panel && !panel.hidden) close(false); else open(true); });   /* tap: open; tap again: close (focus stays on the toggle) */
    panel.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' && e.key !== 'Esc') return;
      e.preventDefault(); e.stopPropagation();
      if (!pickRow.hidden) { showPicker(false); styleBtn.focus(); return; }   /* Esc closes the open picker first */
      if (isClean() && chromeOn) { setChrome(false); try { lampBtn.focus({ preventScroll: true }); } catch (er) {} return; }   /* then hides the menu (lamp only again) */
      close(true);
    });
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
    dragOn(gripBtn, 'move'); dragOn(stage, 'move'); dragOn(sizeBtn, 'size');
    var home = host(); home.appendChild(panel); home.appendChild(launcher); tint();
    useStyle(st.style);
  }
  function showPicker(on) {
    if (!pickRow) return;
    pickRow.hidden = !on; styleBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) { fillPicker(); try { pickSel.focus(); } catch (e) {} }
    if (rendered()) { applySize(Math.min(st.h, maxH())); var p = pos(); place(p.x, p.y); fit(); }
  }
  function fillPicker() {
    if (!pickSel) return;
    var ids = order.filter(function (id) { return defOk(styles[id]); });
    var want = ids.map(function (id) { return id + '\n' + styles[id].name; }).join('|');
    if (pickSel.getAttribute('data-list') !== want) {
      pickSel.textContent = '';
      ids.forEach(function (id) { pickSel.appendChild(el('option', { value: id }, styles[id].name)); });
      pickSel.setAttribute('data-list', want);
    }
    pickSel.value = cur ? cur.def.id : DEFAULT_STYLE;
  }

  /* ---------- styles (plug-ins) ---------- */
  var styles = {}, order = [], cur = null;
  function register(def) {
    if (!def || typeof def !== 'object' || typeof def.id !== 'string' || !STYLE_ID.test(def.id) || styles[def.id]) return false;
    if (typeof def.mount !== 'function' || typeof def.update !== 'function') return false;
    if (typeof def.name !== 'string' || !def.name.trim()) return false;
    styles[def.id] = def; order.push(def.id);
    fillPicker();
    if (panel && st.style === def.id && (!cur || cur.def.id !== def.id)) useStyle(def.id);   /* her saved style arrived after the meter was built */
    return true;
  }
  function makeApi(def) {
    var live = true;
    return {
      el: el,
      art: function (name, prefix, cls) { if (!art || !art[name]) return null; return inlineSvg(art[name], String(prefix || 'nms-'), String(cls || '')); },
      say: function (key) { if (!live) return; styleKey = def.messages && Object.prototype.hasOwnProperty.call(def.messages, key) ? key : ''; },
      setData: function (name, value) { if (live && panel && /^[a-z][a-z0-9-]{0,20}$/.test(name)) { var v = String(value); if (panel.getAttribute('data-' + name) !== v) panel.setAttribute('data-' + name, v); } },
      keep: function (obj) { if (!live) return; try { var j = JSON.stringify(obj == null ? null : obj); if (j && j.length <= 2000) { st.prog[def.id] = JSON.parse(j); save(); } } catch (e) {} },
      kept: function () { var v = st.prog[def.id]; return v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : (v === undefined ? null : v); },
      reduced: reduced,
      _end: function () { live = false; }
    };
  }
  function msgText(k) { if (MSG[k]) return MSG[k]; var m = cur && cur.def.messages; return m && typeof m[k] === 'string' ? m[k] : ''; }
  function useStyle(id) {
    if (!artBox) return;
    var def = defOk(styles[id]) ? styles[id] : styles[DEFAULT_STYLE];   /* unknown, missing, or a switched-off style (e.g. the climber) falls back to the lava lamp */
    if (!def || (cur && cur.def === def)) { fillPicker(); return; }
    dropStyle();
    var api = makeApi(def); cur = { def: def, api: api };
    try { def.mount(artBox, api); }
    catch (e) { dropStyle(); if (def.id !== DEFAULT_STYLE && styles[DEFAULT_STYLE]) return useStyle(DEFAULT_STYLE); throw e; }
    panel.setAttribute('data-style', def.id);
    var clean = def.id === DEFAULT_STYLE;   /* lamp only for the lava lamp; other styles keep the full panel */
    panel.classList.toggle('lf-clean', clean); lampBtn.hidden = !clean;
    if (clean) armChrome(); else { if (chromeT) clearTimeout(chromeT); chromeT = 0; }
    var asp = +def.aspect; panel.style.setProperty('--lf-aspect', isFinite(asp) && asp > 0.2 && asp < 3 ? String(asp) : '.4545');
    styleKey = ''; if (!listening && !errKey) setMsg('idle'); else if (listening && !errKey) setMsg(msgKey in MSG ? msgKey : 'idle');
    fillPicker();
    if (rendered()) { applySize(Math.min(st.h, maxH())); var p = pos(); place(p.x, p.y); fit(); }
  }
  function dropStyle() {
    if (!cur) return; var c = cur; cur = null; c.api._end();
    try { if (typeof c.def.unmount === 'function') c.def.unmount(artBox); } catch (e) {}
    if (artBox) artBox.textContent = '';
    if (panel) { panel.setAttribute('data-wax', 'idle'); }
    styleKey = '';
  }
  var pending = window.NoiseMeterStyles;
  window.NoiseMeterStyles = {
    register: register,
    list: function () { return order.map(function (id) { return { id: id, name: styles[id].name }; }); },
    current: function () { return cur ? cur.def.id : null; }
  };

  /* ---------- Present mode: stay on screen when a part of the page goes full screen ----------
     The dashboard, whiteboard and document Present modes put the whole page (documentElement) in full screen and add a body class,
     so the meter (fixed, z-index 70, above their stage at 60) stays as it is. If a page ever puts just ONE element in full screen,
     only that element shows, so the meter moves inside it, and back to body afterwards. Same nodes: the mic, the state, the place stay. */
  function host() {
    var f = document.fullscreenElement || document.webkitFullscreenElement;
    if (f && f.nodeType === 1 && f !== document.documentElement && f !== document.body && !/^(VIDEO|IMG|CANVAS|IFRAME|SVG|svg)$/.test(f.tagName) && document.body) return f;
    return document.body;
  }
  function rehome() {
    if (!panel || !launcher) return;
    var h = host(); if (!h) return;
    var a = document.activeElement, had = a && (panel.contains(a) || launcher === a);
    [panel, launcher].forEach(function (n) { if (n.parentNode !== h) h.appendChild(n); });
    panel.classList.toggle('lf-in-fs', h !== document.body); launcher.classList.toggle('lf-in-fs', h !== document.body);
    if (had && document.activeElement !== a) { try { a.focus({ preventScroll: true }); } catch (e) {} }
    if (rendered()) { applySize(Math.min(st.h, maxH())); var p = pos(); place(p.x, p.y); fit(); }
  }
  document.addEventListener('fullscreenchange', function () { rehome(); setTimeout(rehome, 120); });
  document.addEventListener('webkitfullscreenchange', function () { rehome(); setTimeout(rehome, 120); });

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
  function chrome() {   /* B1: everything in the panel that is not the style's picture, as drawn right now */
    if (!rendered() || !artBox) return CHROME_H;
    var c = panel.offsetHeight - artBox.getBoundingClientRect().height;
    return c > 60 ? Math.ceil(c) : CHROME_H;
  }
  function maxH() { return clamp(Math.min(MAX_H, window.innerHeight - chrome() - 2 * EDGE), MIN_H, MAX_H); }
  /* the whole panel must stay on screen: a long message on a short (landscape) screen shrinks only the picture, never the text or buttons */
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
      if (kind === 'move') dragMoved = false;
      function up() { window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); if (moved) { save(); if (kind === 'move') { dragMoved = true; setTimeout(function () { dragMoved = false; }, 400); } } }
      window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    });
  }
  window.addEventListener('resize', function () { if (mounted && st.open && panel && !panel.hidden) { applySize(Math.min(st.h, maxH())); var p = pos(); place(p.x, p.y); fit(); } });

  /* ---------- open / close ---------- */
  function setToggle(on) { if (!launcher) return; launcher.hidden = false; launcher.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  function open(focus) {
    st.open = true; setToggle(true); setChrome(false); panel.hidden = false; placeSaved(); loop();
    if (wantListen() && !document.hidden) startMic(true);   /* she pressed Start on an earlier page: keep listening */
    if (focus) { if (isClean() && lampBtn && !lampBtn.hidden) lampBtn.focus(); else gripBtn.focus(); }
  }
  function close(focus) {
    stopMic(); setListen(false); st.open = false; showPicker(false); setChrome(false); panel.hidden = true; setToggle(false); stopLoop();
    if (focus) launcher.focus();
  }
  var watchdog = 0;   /* only while the lamp is on the page: notices the switch going Off; cleared on unmount */
  function mount() {
    if (mounted) return; mounted = true; listenChannel();
    if (!watchdog) watchdog = setInterval(check, 5000);
    Promise.all([loadCss(), loadArt(), loadStyleFiles()]).then(function () {
      if (!mounted || panel) return;
      try { build(); } catch (e) { dropStyle(); if (panel) panel.remove(); if (launcher) launcher.remove(); panel = launcher = null; artBox = null; mounted = false; return; }
      st.open = false; panel.hidden = true; setToggle(false);   /* closed by default on every page: only the toggle shows until she taps it */
    }, function () { mounted = false; });   /* art or css missing: show nothing, try again on the next check */
  }
  function unmount() {
    if (!mounted) return; mounted = false; stopMic(); setListen(false); stopLoop();
    if (watchdog) { clearInterval(watchdog); watchdog = 0; } window.removeEventListener('keydown', pageEsc); window.removeEventListener('keydown', escSnap, true);
    dropStyle();
    if (chromeT) clearTimeout(chromeT); chromeT = 0; chromeOn = false;
    if (panel) panel.remove(); if (launcher) launcher.remove(); panel = launcher = null; artBox = stage = pickRow = pickSel = styleBtn = lampBtn = null;
  }

  /* ---------- listening (Quiet Time's audio.js + engine.js) ---------- */
  function setBadge(on) {
    if (panel) panel.setAttribute('data-listening', on ? 'true' : 'false');
    if (!badgeEl || !!badgeEl.firstChild === on) return;
    if (on) { var b = el('span', { class: 'lf-badge-in' }); b.appendChild(el('span', { class: 'lf-dot', 'aria-hidden': 'true' })); b.appendChild(el('span', { class: 'lf-badge-txt' }, 'Listening')); badgeEl.appendChild(b); }
    else badgeEl.textContent = '';
  }
  function setMsg(k) { var tx = msgText(k); if (!tx) { k = 'idle'; tx = MSG.idle; } msgKey = k; if (msgEl && msgEl.textContent !== tx) { msgEl.textContent = tx; fit(); } if (ERR_SHOW[k] && isClean() && !chromeOn && panel && !panel.hidden) setChrome(true); }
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
      listening = true; engine = new window.Engine(); loud = false; quietFor = loudFor = quietTotal = loudTotal = listenedFor = 0; setListen(true); setBadge(true);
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

  /* ---------- level, quiet / loud and timing (the core), then the style draws ---------- */
  function funCfg() { var s = qwSettings(); var g = +s.goal; return { goal: isFinite(g) && g > 0 ? g : 30, mode: 'pause', paceMin: 60, chances: { common: 1, uncommon: 0, rare: 0 }, words: [], place: function () { return { x: 0, y: 0 }; }, seen: function () { return false; } }; }
  var cfgCache = null, cfgAt = 0;
  function step(dt) {
    t += dt;
    if (listening && window.QAudio) {
      if (!cfgCache || t - cfgAt > 2) { cfgCache = funCfg(); cfgAt = t; }
      var n = Math.max(1, Math.ceil(dt / 0.1));
      for (var i = 0; i < n; i++) { window.QAudio.sample(dt / n); engine.tick(dt / n, window.QAudio.fastLevel, cfgCache, false); }
      loud = !!engine.tooLoud; listenedFor += dt;
      if (loud) { loudFor += dt; quietFor = 0; loudTotal += dt; } else { quietFor += dt; loudFor = 0; quietTotal += dt; }
    } else { quietFor = loudFor = 0; }
    var lv = listening && window.QAudio ? +window.QAudio.level || 0 : 0;
    var state = { listening: listening, loud: listening && loud, quiet: listening && !loud, dt: dt, t: t, quietFor: quietFor, loudFor: loudFor, quietTotal: quietTotal, loudTotal: loudTotal,
      listenedFor: listenedFor, level: lv, fastLevel: listening && window.QAudio ? +window.QAudio.fastLevel || 0 : 0, goal: cfgCache ? cfgCache.goal : 30, reduced: reduced() };
    if (cur) {
      try { cur.def.update(lv, state); }
      catch (e) { if (cur.def.id !== DEFAULT_STYLE && styles[DEFAULT_STYLE]) { st.style = DEFAULT_STYLE; useStyle(DEFAULT_STYLE); } else throw e; }   /* a broken style never breaks the meter */
    }
    if (panel) {
      if (errKey === 'resumed' && (!listening || loud || Date.now() - resumedAt > 4000)) errKey = '';   /* the style's messages take over after a few seconds or when it gets loud */
      if (listening && !errKey) setMsg(styleKey || 'idle');
    }
  }
  function smooth(a, b, v) { var x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function frame() {
    raf = 0; if (!mounted || !panel || panel.hidden) return;
    var now = performance.now(), dt = lastMs ? Math.min(1, (now - lastMs) / 1000) : 1 / 60; lastMs = now;
    try { if (!placed) placeSaved(); step(dt); } catch (e) { stopMic(); return; }
    raf = requestAnimationFrame(frame);
  }
  function loop() { if (!raf) { lastMs = 0; raf = requestAnimationFrame(frame); }  }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (timer) clearInterval(timer); timer = 0; }

  /* ---------- follow the switch ---------- */
  function check() {
    try {
      if (!document.body) return;
      if (allowed()) { mount(); if (mounted) refreshStyles(); }   /* also (re)load a style file if its own switch just went On, or drop it if it went Off */
      else { unmount(); if (window.MASwitches && window.MAFeatures) setListen(false); }   /* the switch list says Off or locked: a leftover flag never starts a mic later */
    } catch (e) { /* never break the page */ }
  }
  /* no listeners or timers of its own here: the gate (js/lava-float.js) calls check() whenever the switch list may have changed */

  window.LavaFloat = {
    key: KEY, app: true, gate: window.LavaFloat && window.LavaFloat.gate ? window.LavaFloat.gate : null,
    stats: function () {
      var o = { mounted: mounted, open: !!(panel && !panel.hidden), listening: listening, heat: 0, loud: loud, wax: panel ? panel.getAttribute('data-wax') : 'none',
        meanY: 0, maxY: 0, level: window.QAudio ? window.QAudio.level : 0, fastLevel: window.QAudio ? window.QAudio.fastLevel : 0, reduced: reduced(), h: st.h, message: msgKey, badge: !!(badgeEl && badgeEl.firstChild && badgeEl.offsetParent !== null),
        style: cur ? cur.def.id : null, savedStyle: st.style, quietFor: quietFor, loudFor: loudFor, quietTotal: quietTotal, loudTotal: loudTotal,
        inFullscreen: !!(panel && panel.parentNode && panel.parentNode !== document.body), picker: !!(pickRow && !pickRow.hidden) };
      if (cur && typeof cur.def.stats === 'function') { try { var x = cur.def.stats(); Object.keys(x || {}).forEach(function (k) { if (!(k in { mounted: 1, open: 1, listening: 1, loud: 1, message: 1, badge: 1, style: 1 })) o[k] = x[k]; }); } catch (e) {} }
      return o;
    },
    check: check
  };
  /* ---------- style 1: the lava lamp (Chalkboard's lamp art; the wax floats while it is quiet and rests while it is loud) ---------- */
  (function () {
    var WARM = 5, COOL = 2.5;   // seconds of quiet to float the wax, seconds of loud to settle it
    /* where each blob goes in the loud puddle, relative to its quiet spot (tx, ty, sx, sy, rotate) and how it bobs while quiet (bx, by, period s) */
    var PUDDLE = [[0, 2, 1.06, 0.9, 0], [-10, 46, 1, 1, 0], [6, 82, 1, 1, 18], [8, 76, 1, 1, 0], [2, 26, 1, 1, -12]];
    var BOB = [[2, -10, 9], [-4, -16, 7.5], [4, -8, 8.2], [4, -12, 6.8], [-4, -16, 10]];
    var BLOBS = PUDDLE.map(function (q, i) { return { ph: i * 1.3 }; });
    var svgEl = null, glowEl = null, blobEls = [], heat = 0, ys = BLOBS.map(function () { return 0; }), A = null;
    register({
      id: 'lava', name: 'Lava lamp', aspect: 0.4545,
      messages: { warming: 'Nice and quiet. The wax is warming up.', float: 'Nice and quiet. The wax is floating.', settle: 'A little loud. The wax is resting.' },
      mount: function (box, api) {
        A = api; heat = 0; ys = BLOBS.map(function () { return 0; });
        svgEl = api.art('lamp', 'lfl-', 'lf-art'); if (!svgEl) throw new Error('art');
        blobEls = BLOBS.map(function (b, i) { return svgEl.querySelector('.wax-' + (i + 1)); }).filter(Boolean);
        glowEl = svgEl.querySelector('.glow');
        box.appendChild(svgEl);
      },
      update: function (level, s) {
        var dt = s.dt;
        if (s.listening) heat = clamp(heat + (s.loud ? -dt / COOL : dt / WARM), 0, 1);
        else heat = clamp(heat - dt / (COOL * 2), 0, 1);
        var lift = smooth(0.3, 0.85, heat), rm = s.reduced;
        BLOBS.forEach(function (b, i) { var target = rm ? (lift > 0.5 ? 1 : 0) : lift; ys[i] = rm ? target : ys[i] + (target - ys[i]) * (1 - Math.exp(-dt * 1.6)); });
        var wax = !s.listening ? 'idle' : s.loud ? 'settle' : lift > 0.5 ? 'float' : 'warming';
        A.setData('wax', wax); A.say(wax);
        blobEls.forEach(function (g, i) {
          var y = ys[i], k = 1 - y, P = PUDDLE[i], B = BOB[i], bob = rm ? 0 : y * (0.5 - 0.5 * Math.cos(2 * Math.PI * s.t / B[2] + BLOBS[i].ph));
          var tx = P[0] * k + B[0] * bob, ty = P[1] * k + B[1] * bob, sx = 1 + (P[2] - 1) * k, sy = 1 + (P[3] - 1) * k;
          g.style.transform = 'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) rotate(' + (P[4] * k).toFixed(2) + 'deg) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')';
        });
        if (glowEl) glowEl.style.opacity = (rm ? (lift > 0.5 ? 1 : 0.3) : 0.3 + 0.7 * lift).toFixed(2);
      },
      unmount: function () { svgEl = glowEl = null; blobEls = []; A = null; },
      stats: function () { var mean = 0, max = 0; ys.forEach(function (y) { mean += y; max = Math.max(max, y); }); return { heat: heat, meanY: mean / ys.length, maxY: max }; }
    });
  })();
  /* styles a page set up before this file loaded */
  if (pending && typeof pending.length === 'number') { try { Array.prototype.slice.call(pending).forEach(register); } catch (e) {} }
  check();
})();

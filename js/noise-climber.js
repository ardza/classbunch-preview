/* Noise meter style 2: the edge climber (art by Chalkboard, images/noise-climber/, v3 "edge" set; left/ has the mirrored copies).
   Loaded by the core (js/lava-float-app.js) only while the console switch tool-lava-float is On AND tool-noise-climber is On
   (Free, starts Off; a missing or unread switch list fails closed, so this file is never requested). Plugs in with
   window.NoiseMeterStyles.register(). Its look and its page padding live in css/noise-climber.css (loaded by this file).
   - While the meter listens, a small climber on a rocky strip is pinned to the right edge of the window (or the left edge, her choice,
     saved with api.keep). The floating panel tucks away; it comes back as soon as listening stops. No drag, no resize.
   - He moves ONLY up and down: y = lerp(H - 72, 63, pct), and 25 minutes of quiet reach the top. He climbs in short bursts
     (4 steps of 6.5 px, about 180 ms each) and rests on a ledge (rest-hold, y = 53.1 + 26n) between bursts. When it is loud he climbs
     down calmly (never falls). At the top: he plants the flag, cheers, confetti for about 3 s, everything fades, and he starts again at 0%.
   - The level is locked at Partner work (Quiet Time's own "partner" goal, 50) and has no slider.
   - Calibration is optional (Dec 8 fix): Start always works. Before, Start stayed off until Quiet Time had a calibration, so a teacher
     who had never calibrated in Quiet Time could not make him climb at all. Without a calibration he uses audio.js's normal loudness
     scale (the same one the lava lamp uses). The start card has its own "Calibrate mic" button (quiet for 5 s, then normal talking
     for 5 s, with a live level bar). It uses Quiet Time's own steps, math and storage (qw:settings .calibration, 90th percentile of
     the quiet part, 75th of the talking part, at least 6 dB apart), so a calibration made here or in Quiet Time is the same one and
     the saved value wins in both. Only loudness numbers are read; nothing is recorded, and the mic stops when it is done or cancelled.
   - If the mic stops mid-finale, the flag, cheer, confetti and fade still play out, and only then he resets to 0% and steps off.
   - The whole edge layer lets clicks through (flag, rock, tiles and confetti are pointer-events:none), except the climber himself: pressing him opens a small Stop / Close / side menu.
   - Exactly ONE climber: a single node with id "noiseClimber" (checked before creating; strays are removed). It follows the meter into
     a full screen element (Present mode) and back.
   - Privacy is the core's: only the loudness number is read, nothing is recorded, saved or sent; the core stops the mic on close, Off and
     a hidden tab, and every start shows the Listening sign (here on the edge, next to him). */
(function () {
  if (window.NoiseClimber) return;
  var BOOT = window.__lavaFloatBoot || {};
  var SELF = (document.currentScript && document.currentScript.src) || '';
  var ROOT = typeof BOOT.root === 'string' ? BOOT.root : (SELF ? SELF.replace(/js\/noise-climber\.js(\?.*)?$/, '') : '/');
  var QS = typeof BOOT.qs === 'string' ? BOOT.qs : (SELF.match(/\?[^#]*$/) || [''])[0];
  var ID = 'noiseClimber', STYLE = 'climber';
  var MINUTES = 25, TOP_S = MINUTES * 60;            /* 25 minutes of quiet to the top */
  var GOAL = 50;                                     /* Quiet Time's "Partner work" goal (store.js GOALS.partner), locked */
  var DOWN_RATE = 6;                                 /* a loud second takes back six quiet seconds (about one ledge for 10 loud seconds) */
  var COL = 46, FRAME_H = 64, TOP_Y = 63, FOOT = 8, HOLD0 = 53.1, HOLD = 26, PLANT_UP = 29;
  var STEP_MS = 180, DOWN_MS = 900, PLANT_MS = 600, XFADE_MS = 150, CHEER_MS = 3000, CHEER_FRAME_MS = 450, WAVE_MS = 500, FADE_MS = 500, IN_MS = 300;
  var FRAMES = ['climb-up-1', 'climb-up-2', 'climb-down-1', 'climb-down-2', 'rest-hold', 'flag-plant', 'cheer-1', 'cheer-2'];
  var NS = 'http://www.w3.org/2000/svg';

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function ease(k) { k = clamp(k, 0, 1); return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
  function artUrl(side, file) { return ROOT + 'images/noise-climber/' + (side === 'left' ? 'left/' : '') + file + QS; }
  function calibrated() {
    try { var s = JSON.parse(localStorage.getItem('qw:settings') || 'null'), c = s && s.calibration; return !!(c && isFinite(c.talkDb) && isFinite(c.quietDb) && c.talkDb - c.quietDb >= 6); } catch (e) { return false; }
  }
  var cssP = null;
  function loadCss() {
    if (cssP || document.querySelector('link[data-noise-climber]')) return;
    cssP = true;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = ROOT + 'css/noise-climber.css' + QS; l.setAttribute('data-noise-climber', '1');
    document.head.appendChild(l);
  }
  /* the flag and the confetti are inlined (the flag waves, every confetti piece moves); same clean-up as the core's inliner */
  var svgCache = {}, motionP = null, motion = null;
  function fetchSvg(side, file) {
    var k = side + '/' + file;
    if (!svgCache[k]) { svgCache[k] = fetch(artUrl(side, file)).then(function (r) { if (!r.ok) throw new Error('art'); return r.text(); }); svgCache[k].catch(function () { delete svgCache[k]; }); }
    return svgCache[k];
  }
  function inline(txt, prefix, cls) {
    var ids = []; txt.replace(/\sid="([^"]+)"/g, function (m, id) { ids.push(id); return m; });
    ids.forEach(function (id) { var e = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); txt = txt.replace(new RegExp('id="' + e + '"', 'g'), 'id="' + prefix + id + '"').replace(new RegExp('url\\(#' + e + '\\)', 'g'), 'url(#' + prefix + id + ')'); });
    var root = new DOMParser().parseFromString(txt, 'image/svg+xml').documentElement;
    if (!root || root.nodeName.toLowerCase() !== 'svg') throw new Error('art');
    Array.prototype.forEach.call(root.querySelectorAll('title,desc,script,foreignObject'), function (n) { n.remove(); });
    Array.prototype.forEach.call(root.querySelectorAll('*'), function (n) { Array.prototype.slice.call(n.attributes).forEach(function (at) { if (/^on/i.test(at.name) || (/href$/i.test(at.name) && !/^#/.test(at.value))) n.removeAttribute(at.name); }); });
    var s = document.importNode(root, true);
    ['role', 'aria-labelledby'].forEach(function (a) { s.removeAttribute(a); });
    s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false'); s.setAttribute('class', cls);
    return s;
  }
  function loadMotion() {
    if (!motionP) { motionP = fetch(ROOT + 'images/noise-climber/confetti.json' + QS).then(function (r) { if (!r.ok) throw new Error('art'); return r.json(); }).then(function (j) { motion = j && Array.isArray(j.pieces) ? j : null; return motion; }); motionP.catch(function () { motionP = null; }); }
    return motionP;
  }

  /* ---------- state ---------- */
  var A = null, panel = null, card = null, layer = null, btn = null, menu = null, pill = null, frameImgs = {}, flagBox = null, flagSvg = null, confBox = null, confSvg = null, pieces = [];
  var side = 'right', q = 0, hold = -1, anim = null, finale = null, eng = null, engCfg = null, mine = false, keptAt = 0, lastKeepQ = -1, calOk = false, calAt = -9, iDisabled = false;
  var showing = false, pillUntil = 0, obs = null, frameName = 'climb-up-1', yNow = 0, lastH = 0, curOp = 1, wave = 0, sinceStart = 0, wasListening = false;
  var finRaf = 0, finLast = 0;
  function H() { return Math.max(200, window.innerHeight || 0); }
  function bottomY() { return H() - FOOT - FRAME_H; }
  function nHolds() { return Math.max(0, Math.floor((bottomY() - HOLD0) / HOLD)); }   /* holds 0..N (0 = the top ledge) */
  function holdY(h) { return h > nHolds() ? bottomY() : HOLD0 + HOLD * h; }
  function targetHold(pct) { var y = lerp(bottomY(), TOP_Y, clamp(pct, 0, 1)), n = Math.round((y - HOLD0) / HOLD); return clamp(n, 0, nHolds() + 1); }   /* N + 1 = the start, at the bottom */

  function el(tag, attrs, text) { return A ? A.el(tag, attrs, text) : null; }
  function stopIt(e) { e.stopPropagation(); }

  /* ---------- the edge layer (ONE node, id noiseClimber) ---------- */
  function buildLayer() {
    var all = document.querySelectorAll('[id="' + ID + '"]');
    for (var i = 0; i < all.length; i++) all[i].remove();   /* strays (never expected) go first, so there is only ever one */
    layer = el('div', { id: ID, class: 'nmc', 'data-side': side, hidden: '' });
    var rock = el('div', { class: 'nmc-rock', 'aria-hidden': 'true' });
    rock.appendChild(el('div', { class: 'nmc-tiles' }));
    rock.appendChild(el('img', { class: 'nmc-peak', alt: '', src: artUrl(side, 'edge-top.svg'), width: '26', height: '25', draggable: 'false' }));
    rock.appendChild(el('img', { class: 'nmc-foot', alt: '', src: artUrl(side, 'edge-bottom.svg'), width: '26', height: '18', draggable: 'false' }));
    layer.appendChild(rock);
    flagBox = el('div', { class: 'nmc-flag', 'aria-hidden': 'true' }); layer.appendChild(flagBox);
    confBox = el('div', { class: 'nmc-confetti', 'aria-hidden': 'true' }); layer.appendChild(confBox);
    btn = el('button', { type: 'button', class: 'nmc-climber', 'aria-label': 'Noise meter climber. Press for Stop, Close or the other edge.', 'aria-expanded': 'false', 'aria-controls': 'noiseClimberMenu', title: 'Noise meter' });
    frameImgs = {};
    FRAMES.forEach(function (f) {
      var tall = f === 'flag-plant', im = el('img', { class: 'nmc-frame nmc-f-' + f + (tall ? ' nmc-tall' : ''), alt: '', src: artUrl(side, 'climber-' + f + '.svg'), width: String(COL), height: tall ? '93' : '64', draggable: 'false' });
      frameImgs[f] = im; btn.appendChild(im);
    });
    layer.appendChild(btn);
    menu = el('div', { class: 'nmc-menu', id: 'noiseClimberMenu', role: 'group', 'aria-label': 'Noise meter', hidden: '' });
    var stopB = el('button', { type: 'button', class: 'nmc-mbtn nmc-stop' }, 'Stop listening');
    var sideB = el('button', { type: 'button', class: 'nmc-mbtn nmc-swap' }, side === 'left' ? 'Move to the right edge' : 'Move to the left edge');
    var closeB = el('button', { type: 'button', class: 'nmc-mbtn nmc-close' }, 'Close the noise meter');
    menu.appendChild(stopB); menu.appendChild(sideB); menu.appendChild(closeB);
    layer.appendChild(menu);
    pill = el('div', { class: 'nmc-pill', role: 'status', 'aria-live': 'polite', id: 'noiseClimberSign' }); layer.appendChild(pill);
    btn.addEventListener('click', function () { showMenu(menu.hidden); });
    stopB.addEventListener('click', function () { showMenu(false); coreStop(); });
    closeB.addEventListener('click', function () { showMenu(false); var c = panel && panel.querySelector('.lf-close'); if (c) c.click(); });
    sideB.addEventListener('click', function () { setSide(side === 'left' ? 'right' : 'left'); showMenu(false); try { btn.focus({ preventScroll: true }); } catch (e) {} });
    layer.addEventListener('keydown', function (e) { if ((e.key === 'Escape' || e.key === 'Esc') && !menu.hidden) { e.preventDefault(); e.stopPropagation(); showMenu(false); try { btn.focus({ preventScroll: true }); } catch (er) {} } });
    [btn, menu].forEach(function (n) { n.addEventListener('pointerdown', stopIt); });
    document.addEventListener('pointerdown', outside, true);
    (panel && panel.parentNode ? panel.parentNode : document.body).appendChild(layer);
    loadArtFx();
  }
  function outside(e) { if (menu && !menu.hidden && layer && !layer.contains(e.target)) showMenu(false); }
  function showMenu(on) { if (!menu) return; menu.hidden = !on; btn.setAttribute('aria-expanded', on ? 'true' : 'false'); if (on) { place(); var f = menu.querySelector('button'); if (f) try { f.focus({ preventScroll: true }); } catch (e) {} } }
  function coreStop() { var s = panel && panel.querySelector('.lf-start'); if (s && s.getAttribute('aria-pressed') === 'true') s.click(); }   /* the core's own Stop (mic off, keep-listening flag cleared) */
  function loadArtFx() {
    var want = side;
    fetchSvg(want, 'flag.svg').then(function (txt) { if (!layer || side !== want) return; flagBox.textContent = ''; flagSvg = inline(txt, 'nmcf-', 'nmc-flag-art'); flagBox.appendChild(flagSvg); }, function () {});
    Promise.all([fetchSvg(want, 'confetti.svg'), loadMotion()]).then(function (r) {
      if (!layer || side !== want) return; confBox.textContent = ''; confSvg = inline(r[0], 'nmcc-', 'nmc-confetti-art'); confBox.appendChild(confSvg);
      var mv = {}; (motion ? motion.pieces : []).forEach(function (p) { mv[p.id] = p; });
      pieces = Array.prototype.map.call(confSvg.querySelectorAll('.confetti-piece'), function (g) {
        var id = (g.getAttribute('id') || '').replace(/^nmcc-/, ''), m = mv[id], tr = g.getAttribute('transform') || '';
        var t = /translate\(\s*([-\d.]+)[ ,]+([-\d.]+)\s*\)/.exec(tr), r2 = /rotate\(\s*([-\d.]+)/.exec(tr);
        if (!m || !t) return null;
        var flip = want === 'left' ? -1 : 1;
        return { g: g, x: +t[1], y: +t[2], rot: r2 ? +r2[1] : 0, dx: flip * m.driftDx, dy: m.fallDy, dr: flip * m.rotateDeg, delay: m.delayMs || 0, dur: m.durationMs || 3000, fade: m.fadeOutLastMs || 500 };
      }).filter(Boolean);
    }, function () {});
  }
  function setSide(s) {
    if (s !== 'left' && s !== 'right') return;
    if (s === side && layer && layer.getAttribute('data-side') === s) return;
    side = s; save(true);
    if (layer) {
      layer.setAttribute('data-side', side);
      FRAMES.forEach(function (f) { frameImgs[f].src = artUrl(side, 'climber-' + f + '.svg'); });
      layer.querySelector('.nmc-peak').src = artUrl(side, 'edge-top.svg'); layer.querySelector('.nmc-foot').src = artUrl(side, 'edge-bottom.svg');
      var sw = layer.querySelector('.nmc-swap'); if (sw) sw.textContent = side === 'left' ? 'Move to the right edge' : 'Move to the left edge';
      flagSvg = confSvg = null; pieces = []; flagBox.textContent = ''; confBox.textContent = ''; loadArtFx();
    }
    pad(); syncCard();
  }
  function save(now) {
    if (!A) return;
    if (!now && Math.abs(q - lastKeepQ) < 1) return;
    lastKeepQ = q; A.keep({ q: Math.round(q * 10) / 10, side: side });
  }
  /* page padding while he is on, so the clock and the Present button are never under him (css/noise-climber.css) */
  function pad() {
    var r = document.documentElement, on = showing;
    r.classList.toggle('nmc-pad-right', on && side === 'right'); r.classList.toggle('nmc-pad-left', on && side === 'left');
  }

  /* ---------- the card inside the panel (shown while not listening) ---------- */
  function buildCard(box) {
    card = el('div', { class: 'nmc-card' });
    var top = el('div', { class: 'nmc-card-top' });
    var thumb = el('div', { class: 'nmc-thumb', 'aria-hidden': 'true' });
    thumb.appendChild(el('img', { alt: '', src: artUrl('right', 'climber-rest-hold.svg'), width: '46', height: '64', draggable: 'false' }));
    top.appendChild(thumb);
    var txt = el('div', { class: 'nmc-card-txt' });
    txt.appendChild(el('p', { class: 'nmc-info' }, 'Climbs to the top in ' + MINUTES + ' quiet minutes. Level: Partner work.'));
    txt.appendChild(el('p', { class: 'nmc-prog' }, ''));
    txt.appendChild(el('p', { class: 'nmc-cal', id: 'noiseClimberCalNote' }, ''));
    top.appendChild(txt);
    card.appendChild(top);
    var calB = el('button', { type: 'button', class: 'nmc-calbtn', 'aria-describedby': 'noiseClimberCalNote', 'aria-haspopup': 'dialog' }, 'Calibrate mic');
    calB.addEventListener('click', function () { openCal(); });
    card.appendChild(calB);
    var row = el('div', { class: 'nmc-sides', role: 'group', 'aria-label': 'Which edge of the screen' });
    ['left', 'right'].forEach(function (s) {
      var b = el('button', { type: 'button', class: 'nmc-side nmc-side-' + s, 'aria-pressed': 'false' }, s === 'left' ? 'Left edge' : 'Right edge');
      b.addEventListener('click', function () { setSide(s); });
      row.appendChild(b);
    });
    card.appendChild(row);
    card.addEventListener('pointerdown', stopIt);   /* the panel's picture area drags the panel: not from these buttons */
    box.appendChild(card);
  }
  function syncCard() {
    if (!card) return;
    Array.prototype.forEach.call(card.querySelectorAll('.nmc-side'), function (b) { b.setAttribute('aria-pressed', b.classList.contains('nmc-side-' + side) ? 'true' : 'false'); });
    var p = card.querySelector('.nmc-prog'), pct = Math.floor(clamp(q / TOP_S, 0, 1) * 100), t = pct > 0 ? 'So far: ' + pct + '% of the way up.' : '';
    if (p.textContent !== t) p.textContent = t;
    var note = card.querySelector('.nmc-cal'), nt = calOk ? 'The mic is calibrated for this room.' : 'Tip: calibrate the mic so he knows how quiet your room is.';
    if (note.textContent !== nt) note.textContent = nt;
    note.classList.toggle('nmc-cal-ok', calOk);
    var cb = card.querySelector('.nmc-calbtn'), bt = calOk ? 'Calibrate again' : 'Calibrate mic';
    if (cb.textContent !== bt) cb.textContent = bt;
  }
  function gateStart() {   /* Start is off only while the calibration window is open (it uses the mic); calibration itself is optional */
    var s = panel && panel.querySelector('.lf-start'); if (!s) return;
    if (calDlg && panel.getAttribute('data-listening') !== 'true') { if (!s.disabled) { s.disabled = true; iDisabled = true; s.setAttribute('data-nmc-off', '1'); } }
    else if (iDisabled) { iDisabled = false; s.removeAttribute('data-nmc-off'); if (s.disabled) s.disabled = false; }
  }

  /* ---------- mic calibration on the start card (Quiet Time's own steps, math and storage: qw:settings .calibration) ---------- */
  var CAL_SECS = 5, calDlg = null, calRun = null, calBack = null;
  function loadAudio() {
    if (window.QAudio) return Promise.resolve();
    return new Promise(function (res, rej) {
      var sc = document.createElement('script'); sc.src = ROOT + 'quiet-water/js/audio.js' + QS; sc.async = false; sc.setAttribute('data-lava-float', '1');
      sc.onload = function () { res(); }; sc.onerror = function () { rej(Object.assign(new Error('load'), { code: 'failed' })); };
      document.head.appendChild(sc);
    });
  }
  function qwSet() { try { var o = JSON.parse(localStorage.getItem('qw:settings') || 'null'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
  function saveCal(c) {   /* read, change one field, write: every other Quiet Time setting is kept (the account sync sees the write too) */
    var o = qwSet(); o.calibration = c;
    try { localStorage.setItem('qw:settings', JSON.stringify(o)); } catch (e) { return false; }
    if (window.QAudio) window.QAudio.cal = c;
    return true;
  }
  function pctl(arr, p) { var a = arr.slice().sort(function (x, y) { return x - y; }); return a[Math.min(a.length - 1, Math.floor(a.length * p))]; }   /* same as Quiet Time's ui.js */
  var CAL_TXT = {
    intro: ['This helps the climber learn what your room sounds like. It takes about 10 seconds, and Quiet Time uses it too.'],
    quiet: ['Step 1 of 2: Everyone stay quiet for a few seconds.'],
    ready: ['Step 2 of 2: Now ask the class to talk in their normal partner-work voices.'],
    talk: ['Step 2 of 2: Keep talking normally.'],
    done: ['All set! The mic is calibrated for this room.'],
    retry: ['The quiet part and the talking part sounded almost the same. Try again in a quieter room, or with a little more talking.'],
    denied: ['The browser did not let this page use the microphone. Allow the microphone for this site, then try again.'],
    missing: ['No microphone was found. Plug one in, then try again.'],
    failed: ['The microphone did not start. Please try again in a moment.']
  };
  function calBtn(text, cls, fn) { var b = el('button', { type: 'button', class: 'nmc-cal-b ' + cls }, text); b.addEventListener('click', fn); return b; }
  function openCal() {
    if (calDlg || !A || listeningNow()) return;
    var host = (panel && panel.parentNode) || document.body;
    calBack = el('div', { class: 'nmc-cal-back' });
    calDlg = el('div', { class: 'nmc-cal-dlg', id: 'noiseClimberCal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'noiseClimberCalTitle', 'aria-describedby': 'noiseClimberCalText' });
    calDlg.appendChild(el('h2', { class: 'nmc-cal-title', id: 'noiseClimberCalTitle' }, 'Calibrate the mic'));
    calDlg.appendChild(el('p', { class: 'nmc-cal-text', id: 'noiseClimberCalText', 'aria-live': 'polite' }, ''));
    calDlg.appendChild(el('p', { class: 'nmc-cal-left', 'aria-live': 'off' }, ''));
    var m = el('div', { class: 'nmc-cal-meter', role: 'meter', 'aria-label': 'How loud the mic hears the room', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' });
    m.appendChild(el('div', { class: 'nmc-cal-fill' })); calDlg.appendChild(m);
    var pr = el('div', { class: 'nmc-cal-prog', 'aria-hidden': 'true' }); pr.appendChild(el('div', { class: 'nmc-cal-prog-fill' })); calDlg.appendChild(pr);
    var sign = el('p', { class: 'nmc-cal-sign', hidden: '' }); sign.appendChild(el('span', { class: 'nmc-dot', 'aria-hidden': 'true' })); sign.appendChild(el('span', {}, 'Listening for loudness only. Nothing is recorded or saved.')); calDlg.appendChild(sign);
    calDlg.appendChild(el('div', { class: 'nmc-cal-row' }));
    calBack.appendChild(calDlg);
    calBack.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    calDlg.addEventListener('keydown', calKey);
    host.appendChild(calBack);
    calRun = { step: 'intro', quiet: [], talk: [], t0: 0, last: 0, raf: 0, mic: false, ariaAt: 0, back: document.activeElement };
    document.addEventListener('visibilitychange', calHidden);
    window.addEventListener('pagehide', calGone);
    gateStart(); drawCal();
  }
  function calHidden() { if (document.hidden) closeCal(false); }
  function calGone() { closeCal(false); }   /* leaving the page: every mic track stops and the AudioContext closes (QAudio.stop) */
  function calKey(e) {
    if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopPropagation(); closeCal(true); return; }
    if (e.key !== 'Tab' || !calDlg) return;   /* keep Tab inside the window while it is open */
    var f = Array.prototype.filter.call(calDlg.querySelectorAll('button'), function (b) { return !b.disabled && b.offsetParent !== null; });
    if (!f.length) { e.preventDefault(); return; }
    var i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  }
  function drawCal() {
    if (!calDlg || !calRun) return;
    var st = calRun.step, row = calDlg.querySelector('.nmc-cal-row');
    calDlg.setAttribute('data-step', st);
    calDlg.querySelector('.nmc-cal-text').textContent = (CAL_TXT[st] || CAL_TXT.failed)[0];
    var timing = st === 'quiet' || st === 'talk', live = calRun.mic;
    calDlg.querySelector('.nmc-cal-left').hidden = !timing;
    calDlg.querySelector('.nmc-cal-prog').hidden = !timing;
    calDlg.querySelector('.nmc-cal-meter').hidden = !live;
    calDlg.querySelector('.nmc-cal-sign').hidden = !live;
    row.textContent = '';
    if (st === 'intro') { row.appendChild(calBtn('Begin', 'nmc-cal-go', function () { calBegin(); })); row.appendChild(calBtn('Cancel', 'nmc-cal-x', function () { closeCal(true); })); }
    else if (st === 'ready') { row.appendChild(calBtn('We are talking now', 'nmc-cal-go', function () { calRecord('talk'); })); row.appendChild(calBtn('Cancel', 'nmc-cal-x', function () { closeCal(true); })); }
    else if (st === 'done') row.appendChild(calBtn('Done', 'nmc-cal-go', function () { closeCal(true); }));
    else if (st === 'retry' || st === 'denied' || st === 'missing' || st === 'failed') { row.appendChild(calBtn('Try again', 'nmc-cal-go', function () { calRun.step = 'intro'; drawCal(); })); row.appendChild(calBtn('Cancel', 'nmc-cal-x', function () { closeCal(true); })); }
    else row.appendChild(calBtn('Cancel', 'nmc-cal-x', function () { closeCal(true); }));
    var go = row.querySelector('.nmc-cal-go') || row.querySelector('button');
    if (go) try { go.focus({ preventScroll: true }); } catch (e) {}
    calTickUi();
  }
  function calBegin() {
    if (!calRun || calRun.busy) return;
    calRun.busy = true;
    var run = calRun;
    loadAudio().then(function () {
      var QA = window.QAudio, s = qwSet();
      return QA.startMic(s.deviceId || undefined).catch(function (e) { if (s.deviceId && e && e.code === 'missing') return QA.startMic(); throw e; });
    }).then(function () {
      if (calRun !== run) { if (!listeningNow() && window.QAudio) window.QAudio.stop(); return; }   /* cancelled while the browser was asking */
      run.busy = false; run.mic = true; calRecord('quiet'); calLoop();
    }, function (e) {
      if (calRun !== run) return;
      run.busy = false;
      var n = e && e.name, c = e && e.code;
      run.step = (n === 'NotAllowedError' || n === 'SecurityError' || c === 'denied') ? 'denied' : (n === 'NotFoundError' || n === 'OverconstrainedError' || c === 'missing') ? 'missing' : 'failed';
      drawCal();
    });
  }
  function calRecord(which) { if (!calRun) return; calRun.step = which; calRun[which] = []; calRun.t0 = performance.now(); drawCal(); }
  function calMicOff() { if (calRun && calRun.mic) { calRun.mic = false; if (!listeningNow() && window.QAudio) window.QAudio.stop(); } }
  function calLoop() {
    if (!calRun || calRun.raf) return;
    var run = calRun;
    function frame(now) {
      run.raf = 0; if (calRun !== run || !run.mic) return;
      var dt = run.last ? Math.min(0.25, (now - run.last) / 1000) : 1 / 60; run.last = now;
      var QA = window.QAudio; if (QA) QA.sample(dt);
      if (run.step === 'quiet' || run.step === 'talk') {
        if (QA) run[run.step].push(QA.rawDb);
        if ((now - run.t0) / 1000 >= CAL_SECS) {
          if (run.step === 'quiet') { run.step = 'ready'; drawCal(); }
          else {
            var quietDb = pctl(run.quiet, 0.9), talkDb = pctl(run.talk, 0.75);
            calMicOff();
            if (!isFinite(quietDb) || !isFinite(talkDb) || talkDb - quietDb < 6) run.step = 'retry';
            else { saveCal({ quietDb: quietDb, talkDb: talkDb, at: Date.now() }); calOk = calibrated(); run.step = calOk ? 'done' : 'failed'; syncCard(); }
            drawCal(); return;
          }
        }
      }
      calTickUi();
      run.raf = requestAnimationFrame(frame);
    }
    run.raf = requestAnimationFrame(frame);
  }
  function calTickUi() {
    if (!calDlg || !calRun) return;
    var QA = window.QAudio, lv = calRun.mic && QA ? clamp(+QA.level || 0, 0, 100) : 0, now = performance.now();
    var fill = calDlg.querySelector('.nmc-cal-fill'); if (fill) fill.style.width = lv.toFixed(1) + '%';
    if (now - calRun.ariaAt > 400) { calRun.ariaAt = now; var m = calDlg.querySelector('.nmc-cal-meter'); if (m) m.setAttribute('aria-valuenow', String(Math.round(lv))); }
    if (calRun.step === 'quiet' || calRun.step === 'talk') {
      var el_ = (now - calRun.t0) / 1000, left = Math.max(0, Math.ceil(CAL_SECS - el_));
      var lt = left === 1 ? '1 second left' : left + ' seconds left', l = calDlg.querySelector('.nmc-cal-left'); if (l && l.textContent !== lt) l.textContent = lt;
      var pf = calDlg.querySelector('.nmc-cal-prog-fill'); if (pf) pf.style.width = Math.min(100, el_ / CAL_SECS * 100).toFixed(1) + '%';
    }
  }
  function closeCal(focusBack) {
    if (!calRun && !calDlg) return;
    var run = calRun;
    if (run && run.raf) cancelAnimationFrame(run.raf);
    calMicOff(); calRun = null;
    document.removeEventListener('visibilitychange', calHidden); window.removeEventListener('pagehide', calGone);
    if (calBack) calBack.remove(); calBack = calDlg = null;
    gateStart();
    if (focusBack) { var b = card && card.querySelector('.nmc-calbtn'); if (b) try { b.focus({ preventScroll: true }); } catch (e) {} }
  }

  /* ---------- show / hide with listening ---------- */
  function listeningNow() { return !!(panel && !panel.hidden && panel.getAttribute('data-listening') === 'true'); }
  function wantShown() { return !!(finale || listeningNow()); }   /* a mid-finale mic stop keeps him on until the fade finishes */
  function stopFinaleLoop() { if (finRaf) { cancelAnimationFrame(finRaf); finRaf = 0; } }
  function kickFinaleLoop() {   /* the core stops its loop when the panel is closed; keep the finale going ourselves */
    if (finRaf || !finale || !layer) return;
    finLast = 0;
    function tick(now) {
      finRaf = 0; if (!finale || !layer) return;
      var dt = finLast ? Math.min(0.25, (now - finLast) / 1000) : 1 / 60; finLast = now;
      runFinale(dt, !!(A && A.reduced && A.reduced()));
      if (finale) finRaf = requestAnimationFrame(tick); else { sync(); syncCard(); }
    }
    finRaf = requestAnimationFrame(tick);
  }
  function sync() {
    if (!layer || !panel) return;
    if (calDlg && (panel.hidden || listeningNow())) closeCal(false);
    if (panel.parentNode && layer.parentNode !== panel.parentNode) {   /* Present mode: the core moved the panel into a full screen element, follow it */
      var a = document.activeElement, had = a && layer.contains(a);
      panel.parentNode.appendChild(layer);
      if (had) try { a.focus({ preventScroll: true }); } catch (e) {}
    }
    var on = wantShown();
    if (finale && panel.hidden) kickFinaleLoop();   /* Close mid-finale: the core's loop has stopped, so we drive the rest */
    if (on === showing) return;
    showing = on;
    var act = document.activeElement;
    layer.hidden = !on; panel.classList.toggle('nmc-tucked', on);
    if (on) {
      if (!finale) {   /* a mid-finale stop must not snap him off the peak or clear the sequence */
        pillUntil = performance.now() + 8000; sinceStart = 0;
        hold = targetHold(q / TOP_S); anim = null; show(hold > nHolds() ? 'climb-up-1' : 'rest-hold', holdY(hold), 1);
      }
      setPill(); place();
      if (act && panel.contains(act)) try { btn.focus({ preventScroll: true }); } catch (e) {}
    } else {
      showMenu(false); stopFinaleLoop();
      if (act && layer.contains(act)) { var s = panel.querySelector('.lf-start'); if (s) try { s.focus({ preventScroll: true }); } catch (e) {} }
    }
    pad();
  }
  var liftAt = 0;
  function liftPill() {   /* a fixed button at the bottom on his side (Present mode's Exit button) stays readable: the sign sits just above it */
    var ex = document.getElementById('exitPresent'), b = 8;
    if (ex && !ex.hidden && ex.getClientRects().length) { var r = ex.getBoundingClientRect(), W = document.documentElement.clientWidth; if (r.bottom > H() - 70 && r.right > W / 2 === (side === 'right')) b = Math.max(8, Math.round(H() - r.top + 6)); }
    var v = b + 'px'; if (pill.style.bottom !== v) pill.style.bottom = v;
  }
  function setPill() {
    if (!pill) return;
    if (!listeningNow()) { if (pill.firstChild) pill.textContent = ''; return; }   /* the sign is only for a live mic */
    var now = performance.now(); if (now - liftAt > 400) { liftAt = now; liftPill(); }
    var big = performance.now() < pillUntil, msg = window.LavaFloat && window.LavaFloat.stats ? window.LavaFloat.stats().message : '';
    var txt = msg === 'tap' ? 'Listening. Tap the page to keep it on.' : 'Listening';
    pill.classList.toggle('nmc-pill-small', !big && msg !== 'tap');
    var t = pill.querySelector('.nmc-pill-txt');
    if (!t) { pill.textContent = ''; pill.appendChild(el('span', { class: 'nmc-dot', 'aria-hidden': 'true' })); t = el('span', { class: 'nmc-pill-txt' }); pill.appendChild(t); }
    if (t.textContent !== txt) t.textContent = txt;
  }

  /* ---------- drawing ---------- */
  function show(name, y, op) {
    if (!btn) return;
    frameName = name; yNow = y;
    FRAMES.forEach(function (f) { var on = f === name; if (frameImgs[f].classList.contains('nmc-on') !== on) frameImgs[f].classList.toggle('nmc-on', on); });
    var top = name === 'flag-plant' ? y - PLANT_UP : y;
    btn.style.transform = 'translateY(' + top.toFixed(1) + 'px)';
    btn.classList.toggle('nmc-is-tall', name === 'flag-plant');
    setOp(op == null ? 1 : op);
  }
  function setOp(o) { curOp = o; btn.style.opacity = o >= 1 ? '' : o.toFixed(3); }
  function place() {
    if (!menu || menu.hidden) return;
    var y = clamp(yNow, 8, H() - menu.offsetHeight - 8); menu.style.top = Math.round(y) + 'px';
  }
  function flagOn(o) { if (flagBox) { flagBox.style.opacity = o.toFixed(3); flagBox.classList.toggle('nmc-on', o > 0); } }
  function waveFlag(k) {
    if (!flagSvg) return;
    var c1 = flagSvg.querySelector('#nmcf-flag-cloth-1'), c2 = flagSvg.querySelector('#nmcf-flag-cloth-2'), halo = flagSvg.querySelectorAll('.halo path');
    if (!c1 || !c2) return;
    if (k) { c1.setAttribute('display', 'none'); c2.removeAttribute('display'); } else { c2.setAttribute('display', 'none'); c1.removeAttribute('display'); }
    if (halo.length >= 3) { var a = halo[halo.length - 2], b = halo[halo.length - 1]; if (k) { a.setAttribute('display', 'none'); b.removeAttribute('display'); } else { b.setAttribute('display', 'none'); a.removeAttribute('display'); } }
  }
  function confetti(ms, reduced, fade) {
    if (!confBox) return;
    if (ms == null) { confBox.classList.remove('nmc-on'); return; }
    confBox.classList.add('nmc-on'); confBox.style.opacity = fade == null ? '' : fade.toFixed(3);
    pieces.forEach(function (p, i) {
      var k, o;
      if (reduced) { k = 0; o = i % 3 === 0 ? 1 : 0; }   /* reduced motion: a few still pieces, no fall */
      else { var tt = ms - p.delay; k = ease(tt / p.dur); o = tt < 0 ? 1 : clamp((p.dur - tt) / p.fade, 0, 1); }
      p.g.setAttribute('transform', 'translate(' + (p.x + p.dx * k).toFixed(2) + ' ' + (p.y + p.dy * k).toFixed(2) + ') rotate(' + (p.rot + p.dr * k).toFixed(1) + ')');
      p.g.setAttribute('opacity', o.toFixed(3));
    });
  }
  function startFinale() { finale = { t: 0 }; anim = null; }
  function endFinale() { finale = null; q = 0; hold = nHolds() + 1; flagOn(0); waveFlag(0); confetti(null); show('climb-up-1', holdY(hold), 1); save(true); }
  function runFinale(dt, rm) {
    var f = finale; f.t += dt * 1000; var t = f.t, y = holdY(0);
    var a = PLANT_MS, b = a + XFADE_MS, c = b + CHEER_MS, d = c + FADE_MS, e = d + IN_MS;
    if (t < a) { var nudge = rm ? 0 : 2 * Math.sin(Math.PI * clamp(t / 300, 0, 1)); show('flag-plant', y + nudge, 1); flagOn(0); }
    else if (t < b) { var k = (t - a) / XFADE_MS; show(k < 0.5 ? 'flag-plant' : 'cheer-1', y, k < 0.5 ? 1 - k : k); flagOn(k); if (!f.conf) { f.conf = true; } confetti(t - a, rm); }
    else if (t < c) { show(Math.floor((t - b) / CHEER_FRAME_MS) % 2 ? 'cheer-2' : 'cheer-1', y, 1); flagOn(1); if (!rm) waveFlag(Math.floor((t - b) / WAVE_MS) % 2); confetti(t - a, rm); }
    else if (t < d) { var o = 1 - (t - c) / FADE_MS; show('cheer-1', y, o); flagOn(o); confetti(t - a, rm, o); }
    else if (t < e) { if (!f.reset) { f.reset = true; flagOn(0); waveFlag(0); confetti(null); q = 0; hold = nHolds() + 1; save(true); } show('climb-up-1', holdY(hold), (t - d) / IN_MS); }
    else { finale = null; show('climb-up-1', holdY(hold), 1); }
  }
  /* one burst = one hold: 4 steps (up-1, up-2, up-1, up-2) of a quarter each, ~180 ms apiece, then rest-hold on the new ledge.
     Going down (loud): down-1, down-2, slow (~900 ms each), half a hold each, then rest-hold. Never a slide, never a fall. */
  function runAnim(dt, rm) {
    var a = anim; a.t += dt * 1000;
    if (a.dir < 0) {
      var steps = rm ? 1 : 4, ms = rm ? 300 : STEP_MS, i = Math.floor(a.t / ms);
      if (i >= steps) { anim = null; hold = a.to; show('rest-hold', holdY(hold), 1); return; }
      show(rm ? 'climb-up-1' : (i % 2 ? 'climb-up-2' : 'climb-up-1'), rm ? a.y0 : lerp(a.y0, a.y1, (i + 1) / steps), 1);
    } else {
      var ms2 = rm ? 500 : DOWN_MS, j = Math.floor(a.t / ms2);
      if (j >= 2 || (rm && j >= 1)) { anim = null; hold = a.to; show(hold > nHolds() ? 'climb-up-1' : 'rest-hold', holdY(hold), 1); return; }
      show(j ? 'climb-down-2' : 'climb-down-1', rm ? a.y0 : lerp(a.y0, a.y1, (j + 1) / 2), 1);
    }
  }

  window.NoiseClimber = { loaded: true };
  if (!window.NoiseMeterStyles || typeof window.NoiseMeterStyles.register !== 'function') return;
  window.NoiseMeterStyles.register({
    id: STYLE, name: 'Mountain climber', switchKey: 'tool-noise-climber', aspect: 1.2,
    messages: {
      climb: 'Nice and quiet. The climber is going up.',
      rest: 'Nice and quiet. The climber is resting on a ledge.',
      down: 'A bit loud. The climber is climbing down carefully.',
      top: 'Quiet all the way. The climber made it to the top!'
    },
    mount: function (box, api) {
      A = api; loadCss();
      panel = box.closest ? box.closest('#lavaFloat') : null;
      var k = api.kept() || {};
      q = isFinite(k.q) ? clamp(+k.q, 0, TOP_S) : 0; side = k.side === 'left' ? 'left' : 'right';
      lastKeepQ = q; hold = -1; anim = finale = null; showing = false; calOk = calibrated(); calAt = 0;
      eng = null; mine = false; wasListening = false;
      buildCard(box); buildLayer(); syncCard(); gateStart();
      if (panel && window.MutationObserver) { obs = new MutationObserver(function () { sync(); }); obs.observe(panel, { attributes: true, attributeFilter: ['data-listening', 'hidden'] }); }
      sync();
    },
    update: function (level, s) {
      if (!A) return;
      stopFinaleLoop();   /* the core is driving this frame */
      var dt = Math.min(s.dt || 0, 0.25), rm = !!s.reduced;
      if (s.t - calAt > 2 || calAt === 0) { calAt = s.t || 0.001; var c = calibrated(); if (c !== calOk) { calOk = c; syncCard(); } gateStart(); }
      sync();
      if (finale) { runFinale(dt, rm); A.say('top'); setPill(); if (!finale) { sync(); syncCard(); wasListening = !!(s.listening); } return; }   /* mic may already be off: finish, then hide */
      if (!showing) { syncCard(); wasListening = false; return; }
      if (H() !== lastH) { lastH = H(); if (!anim && !finale) { hold = Math.min(hold, nHolds() + 1); show(frameName, holdY(hold), curOp); } }
      /* the level is locked at Partner work: our own loud / quiet from Quiet Time's engine with the partner goal */
      if (!wasListening || !eng) { eng = window.Engine ? new window.Engine() : null; engCfg = { goal: GOAL, mode: 'pause', paceMin: 60, chances: { common: 1, uncommon: 0, rare: 0 }, words: [], place: function () { return { x: 0, y: 0 }; }, seen: function () { return false; } }; }
      wasListening = true;
      if (eng) { try { eng.tick(dt, +s.fastLevel || 0, engCfg, false); mine = !!eng.tooLoud; } catch (e) { mine = !!s.loud; } } else mine = !!s.loud;
      sinceStart += dt;
      if (mine) q = Math.max(0, q - DOWN_RATE * dt); else q = Math.min(TOP_S, q + dt);
      save(false);
      if (anim) runAnim(dt, rm);
      if (!anim) {
        var tg = targetHold(q / TOP_S);
        if (hold === 0 && q >= TOP_S) startFinale();
        else if (tg < hold) { anim = { dir: -1, t: 0, y0: holdY(hold), y1: holdY(hold - 1), to: hold - 1 }; runAnim(0, rm); }
        else if (tg > hold) { anim = { dir: 1, t: 0, y0: holdY(hold), y1: holdY(hold + 1), to: hold + 1 }; runAnim(0, rm); }
      }
      A.setData('climb', finale ? 'top' : anim ? (anim.dir < 0 ? 'up' : 'down') : 'rest');
      A.say(finale ? 'top' : mine ? 'down' : anim && anim.dir < 0 ? 'climb' : 'rest');
      setPill();
    },
    unmount: function () {
      closeCal(false);
      stopFinaleLoop(); finale = null;
      if (obs) { obs.disconnect(); obs = null; }
      document.removeEventListener('pointerdown', outside, true);
      if (panel) { panel.classList.remove('nmc-tucked'); var s = panel.querySelector('.lf-start'); if (s && iDisabled) { s.disabled = false; s.removeAttribute('data-nmc-off'); } }
      iDisabled = false;
      var all = document.querySelectorAll('[id="' + ID + '"]'); for (var i = 0; i < all.length; i++) all[i].remove();
      showing = false; pad();
      layer = btn = menu = pill = flagBox = flagSvg = confBox = confSvg = card = null; frameImgs = {}; pieces = []; anim = finale = eng = null; panel = null; A = null;
    },
    stats: function () {
      var n = document.querySelectorAll('[id="' + ID + '"]').length;
      return { climbPct: Math.round(clamp(q / TOP_S, 0, 1) * 1000) / 10, climbQ: Math.round(q * 10) / 10, climbHold: hold, climbHolds: nHolds(), climbFrame: frameName, climbY: Math.round(yNow * 10) / 10,
        climbSide: side, climbShowing: showing, climbFinale: finale ? Math.round(finale.t) : -1, climbAnim: anim ? (anim.dir < 0 ? 'up' : 'down') : '', climbLoud: mine, climbCal: calOk, climbCalStep: calRun ? calRun.step : '', climbers: n };
    }
  });
  /* tests and the console can nudge progress (never audio) */
  window.NoiseClimber = { loaded: true, setQuiet: function (sec, snap) { if (!A) return false; q = clamp(+sec || 0, 0, TOP_S); if (snap && showing && !finale) { anim = null; hold = targetHold(q / TOP_S); show(hold > nHolds() ? 'climb-up-1' : 'rest-hold', holdY(hold), 1); } save(true); return true; }, minutes: MINUTES, goal: GOAL };
})();

/* Unit: STATES & CAPITALS. A greyed-out map of the United States (outlines in js/states-data.js, nothing downloaded).
   Quiet room  -> one state at a time fills in with a color, a star marks its capital and the capital's name appears
                  (a big banner at the bottom names the newest state and its capital, and shows its flag, state bird and state flower:
                  data in js/state-symbols.js, art in assets/states/{flags,birds,flowers}/; without that data file it is the plain state + capital banner).
   Loud room   -> all the colored states fade out together, gently; when the room is calm again the map starts building from the beginning.
   Same listening engine as the other scenes (short noises are ignored, "too loud" latches), same Add text / Add picture / timer tools.
   Pace: 6 seconds per state by default (about 5 minutes for all 50). ?speed=N speeds up the clock like the other scenes, ?pace=S sets seconds per state,
   ?seed=N makes the order of the states repeatable. Options (capital names on the map, pace) are saved in localStorage key qw:states. */
(function () {
  const D = window.USMAP; if (!D) return;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const KEY = 'qw:states', PACES = { fast: 3, normal: 6, slow: 10 };
  const COLS = ['#E4572E', '#F2A900', '#2FA36B', '#2E86DE'];
  const GREY = [92, 106, 132], BG1 = '#0f2038', BG2 = '#1d3a63';
  const params = new URLSearchParams(location.search);

  function load() {
    let o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    return { caps: o.caps !== false, pace: PACES[o.pace] ? o.pace : 'normal' };
  }
  const O = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(O)); } catch (e) {} };
  let paceOverride = parseFloat(params.get('pace')); if (!isFinite(paceOverride) || paceOverride <= 0) paceOverride = 0;
  const interval = () => paceOverride || PACES[O.pace];

  let rng = Math.random;
  const sd = parseInt(params.get('seed') || '', 10);
  function seeded(n) { let a = (n >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  if (isFinite(sd)) rng = seeded(sd);

  const sts = D.states.map((s, i) => ({ i, n: s.n, ab: s.ab, cap: s.cap, c: s.c, k: s.k, path: new Path2D(s.p), on: false, a: 0, delay: 0 }));
  /* hand-placed capital labels (design units, relative to the star). Default: to the right of the star. 'o' = in the ocean with a leader line. */
  const LAB = {
    MA: { o: 1 }, RI: { o: 1 }, CT: { o: 1 }, NJ: { o: 1 }, DE: { o: 1 }, MD: { o: 1 }, NH: { o: 1 },
    VT: { dx: -8, dy: -9, al: 'right' }, ME: { dx: 8, dy: 12 }, NY: { dx: -10, dy: -8, al: 'right' }, PA: { dx: -6, dy: 17, al: 'center' }, WV: { dx: -9, dy: 15, al: 'right' }, VA: { dx: 9, dy: 4 },
    NC: { dx: 9, dy: 4 }, SC: { dx: 9, dy: 8 }, GA: { dx: -8, dy: 4, al: 'right' }, FL: { dx: -8, dy: 16, al: 'center' }, AL: { dx: -8, dy: 16, al: 'center' }, MS: { dx: -9, dy: 4, al: 'right' }, LA: { dx: -9, dy: 4, al: 'right' },
    TN: { dx: -3, dy: -9, al: 'center' }, KY: { dx: 6, dy: -7, al: 'left' }, OH: { dx: 8, dy: 14, al: 'center' }, IN: { dx: -9, dy: 4, al: 'right' }, IL: { dx: -8, dy: 16, al: 'center' }, MI: { dx: 0, dy: -10, al: 'center' }, WI: { dx: -2, dy: -10, al: 'center' },
    MN: { dx: -2, dy: -10, al: 'center' }, IA: { dx: 0, dy: 17, al: 'center' }, MO: { dx: -2, dy: 17, al: 'center' }, AR: { dx: -8, dy: 17, al: 'center' }, TX: { dx: 0, dy: 17, al: 'center' }, OK: { dx: 0, dy: -10, al: 'center' }, KS: { dx: 0, dy: -10, al: 'center' }, NE: { dx: 0, dy: -10, al: 'center' },
    SD: { dx: -8, dy: 4, al: 'right' }, ND: { dx: 0, dy: -10, al: 'center' }, MT: { dx: 0, dy: -10, al: 'center' }, WY: { dx: 0, dy: 17, al: 'center' }, CO: { dx: 0, dy: 17, al: 'center' }, NM: { dx: 0, dy: 17, al: 'center' }, AZ: { dx: 0, dy: -10, al: 'center' }, UT: { dx: 0, dy: -10, al: 'center' }, NV: { dx: -8, dy: 4, al: 'right' },
    ID: { dx: 0, dy: -10, al: 'center' }, WA: { dx: -9, dy: -4, al: 'right' }, OR: { dx: -9, dy: 4, al: 'right' }, CA: { dx: -10, dy: 16, al: 'right' }, AK: { dx: 10, dy: 14 }, HI: { dx: 0, dy: -10, al: 'center' }
  };
  const byAb = {}; sts.forEach(s => byAb[s.ab] = s);

  let order = [], lit = 0, timer = 0, cur = -1, wasLoud = false, wasIdle = true, loudNow = false, capFade = 1, capShown = -1, mode = 'idle', tNow = 0, twinkle = [];
  function reshuffle() { order = sts.map(s => s.i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } }
  reshuffle();
  let live = null;
  function say(msg) { if (!live) { live = document.createElement('div'); live.id = 'stLive'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite'); live.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden'; document.body.appendChild(live); } live.textContent = msg; }
  function lightNext() {
    if (lit >= sts.length) return; const s = sts[order[lit++]]; s.on = true; s.delay = 0; cur = s.i; capShown = cur; capFade = 0;
    const y = SYM && SYM.states[s.ab]; warmAhead();
    say(s.n + ', capital ' + s.cap + '.' + (y ? ' State bird: ' + y.bird + '. State flower: ' + y.flower + '.' : '') + ' ' + lit + ' of ' + sts.length + ' states.');
  }
  function fadeAll() { sts.forEach(s => { if (s.on || s.a > 0) { s.on = false; s.delay = rng() * 0.8; } }); lit = 0; cur = -1; say('The map is fading. It will build again when the room is quiet.'); }
  function resetAll(instant) { sts.forEach(s => { s.on = false; s.delay = 0; if (instant) s.a = 0; }); lit = 0; cur = -1; capShown = -1; timer = 0; reshuffle(); warmAhead(); }

  const States = window.States = {
    O, count: sts.length,
    get lit() { return lit; }, get interval() { return interval(); }, get loud() { return loudNow; }, get current() { return cur >= 0 ? sts[cur].n : ''; },
    states: sts.map(s => ({ n: s.n, ab: s.ab, cap: s.cap })),
    alpha() { return sts.map(s => s.a); }, litNames() { return sts.filter(s => s.on).map(s => s.n); },
    stats() { return { lit, on: sts.filter(s => s.on).length, visible: sts.filter(s => s.a > 0.02).length, full: sts.filter(s => s.a > 0.98).length, current: States.current, loud: loudNow, mode, timer, order: order.map(i => sts[i].ab) }; },
    reset() { resetAll(true); },
    /* test/screenshots: light n states instantly (in the current order) */
    setLit(n) { resetAll(true); for (let i = 0; i < clamp(n, 0, sts.length); i++) { lightNext(); } sts.forEach(s => { if (s.on) s.a = 1; }); capFade = 1; },
    /* test/screenshots: make the bar show this state (lights it if it is not lit yet) */
    showState(name) { const st = sts.find(q => q.n === name); if (!st) return false; if (!st.on) { st.on = true; st.a = 1; lit = Math.min(sts.length, lit + 1); } cur = st.i; capShown = cur; capFade = 1; warmAhead(); return true; },
    /* test: have this state's flag, bird and flower images finished loading? (a file that is missing counts as 'gone', not 'loading') */
    symbolsState(ab) { const y = SYM && SYM.states[ab]; if (!y) return null; const o = {}; [['flag', 'flags', y.flag], ['bird', 'birds', y.birdIcon], ['flower', 'flowers', y.flowerIcon]].forEach(([k, d, n]) => { const e = pic(d, n); o[k] = e.ok ? 'ok' : e.bad ? 'missing' : 'loading'; }); return o; },
    seed(n) { rng = seeded(n); resetAll(true); },
    set(k, v) { O[k] = v; save(); },
    /* dt real seconds; loud = engine.tooLoud; sp = clock speed; m = 'listening' | 'paused' | 'idle' */
    update(dt, loud, sp, m) {
      dt = Math.min(dt, 0.1); const spd = clamp(sp || 1, 1, 200), phys = clamp(sp || 1, 1, 6); m = m || 'listening'; tNow += dt; mode = m; loudNow = m === 'listening' && !!loud;
      if (m === 'listening') {
        if (loud) { if (!wasLoud) { fadeAll(); wasLoud = true; } timer = 0; }
        else {
          if (wasLoud || wasIdle) { wasLoud = false; wasIdle = false; timer = interval() - 2.2; }   // the first state arrives about two seconds after it gets quiet
          timer += dt * spd; let guard = 0;
          while (timer >= interval() && lit < sts.length && guard++ < 60) { timer -= interval(); lightNext(); }
          if (lit >= sts.length) timer = 0;
        }
      } else if (m === 'idle') { if (!wasIdle) { wasIdle = true; wasLoud = false; resetAll(false); } }
      const up = dt * phys / 1.1, down = dt * phys / 2.2;
      for (const s of sts) {
        if (s.on) s.a = Math.min(1, s.a + up);
        else if (s.delay > 0) s.delay -= dt * phys;
        else s.a = Math.max(0, s.a - down);
      }
      capFade = Math.min(1, capFade + dt * phys / 0.5);
    }
  };

  /* ---------- drawing ---------- */
  const X0 = D.box[0], Y0 = D.box[1], X1 = Math.max(D.box[2] + 105, 1062), Y1 = D.box[3];
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function hex(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const rgb = c => 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')';
  const COLR = COLS.map(hex);
  function star(c, x, y, r) {
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath();
  }
  function layout(vw, vh) {
    const topM = Math.min(70, vh * 0.1), pad = Math.max(8, vw * 0.01), md = capMode(vw, vh);
    /* the bar is a little taller when it also carries the flag, bird and flower (wide: at least 124 px; small landscape screens: two rows, 150+ px; portrait phones: stacked, 292+ px) */
    const band = md === 'stack' ? clamp(vh * 0.32, 276, 330) : md === 'compact' ? clamp(vh * 0.4, 150, 190) : md === 'wide' ? clamp(vh * 0.2, 124, 230) : clamp(vh * 0.2, 96, 230);
    const aw = vw - pad * 2, ah = vh - topM - band - pad;
    const s = Math.max(0.2, Math.min(aw / (X1 - X0), ah / (Y1 - Y0)));
    return { s, ox: (vw - (X1 - X0) * s) / 2 - X0 * s, oy: topM + (ah - (Y1 - Y0) * s) / 2 - Y0 * s, topM, band, pad };
  }
  States.layout = layout;
  States.labelFont = (vw, vh) => Math.max(16, layout(vw, vh).s * 15);   // on-map capital names, in screen pixels
  States.captionFont = (vw, vh) => { const b = layout(vw, vh).band, h = b - Math.max(8, vw * 0.01) * 0.5; return nameSize(capMode(vw, vh), h, b); };   // big state name in the banner, in screen pixels
  function labelPos(s, i, oceanSlots) {
    const L = LAB[s.ab] || {};
    if (L.o) { const sl = oceanSlots[s.ab]; return { x: sl.x, y: sl.y, al: 'left', lead: true }; }
    return { x: s.c[0] + (L.dx != null ? L.dx : 9), y: s.c[1] + (L.dy != null ? L.dy : 4), al: L.al || 'left' };
  }
  /* the little states of the north-east get their label out in the ocean, stacked, with a thin line to the star */
  const OCEAN = ['NH', 'MA', 'RI', 'CT', 'NJ', 'DE', 'MD'];
  const oceanSlots = (() => {
    const o = {}, xs = { NH: 905, MA: 905, RI: 905, CT: 905, NJ: 880, DE: 880, MD: 880 };
    let y = 0; OCEAN.forEach(ab => { const s = byAb[ab]; y = Math.max(y + 17, s.c[1] - 4); o[ab] = { x: xs[ab], y }; }); return o;
  })();

  /* label positions for all 50 (so they never jump around as states appear); overlapping labels are pushed apart vertically */
  let labCache = null, labKey = '';
  function labelsFor(c, fontPx) {
    const key = fontPx.toFixed(2); if (labCache && labKey === key) return labCache;
    c.font = '800 ' + fontPx + 'px system-ui,Segoe UI,Roboto,Arial,sans-serif';
    const L = sts.map(st => { const p = labelPos(st, st.i, oceanSlots), w = c.measureText(st.cap).width + fontPx * 0.3; p.w = w; p.h = fontPx * 1.05; p.l = p.al === 'left' ? p.x - 1 : p.al === 'right' ? p.x - w + 1 : p.x - w / 2; return p; });
    const fixed = sts.map((st, i) => !!(LAB[st.ab] && LAB[st.ab].o));
    for (let it = 0; it < 40; it++) {
      let moved = false;
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j]; if (a.l + a.w <= b.l || b.l + b.w <= a.l) continue;
        const dy = (a.y) - (b.y), ov = (a.h + b.h) / 2 - Math.abs(dy); if (ov <= 0.5) continue;
        const up = dy <= 0 ? -1 : 1, mv = ov / 2 + 0.5;   // push a away from b
        if (!fixed[i]) a.y += up * mv; else if (!fixed[j]) b.y -= up * (ov + 1); if (!fixed[j]) b.y -= up * mv; moved = true;
      }
      if (!moved) break;
    }
    labCache = L; labKey = key; return L;
  }
  function fitFont(c, txt, maxW, px) { c.font = '800 ' + px + 'px system-ui,Segoe UI,Roboto,Arial,sans-serif'; const w = c.measureText(txt).width; if (w > maxW) { px = Math.max(16, Math.floor(px * maxW / w)); c.font = '800 ' + px + 'px system-ui,Segoe UI,Roboto,Arial,sans-serif'; } return px; }

  States.draw = function (c, t, vw, vh) {
    vw = vw || 1920; vh = vh || 1080;
    const g = c.createLinearGradient(0, 0, 0, vh); g.addColorStop(0, BG1); g.addColorStop(1, BG2); c.fillStyle = g; c.fillRect(-4, -4, vw + 8, vh + 8);
    /* art pass: a soft pool of light behind the map and a gentle vignette at the edges */
    const glow = c.createRadialGradient(vw * 0.5, vh * 0.42, 0, vw * 0.5, vh * 0.42, Math.max(vw, vh) * 0.62);
    glow.addColorStop(0, 'rgba(72,118,178,0.38)'); glow.addColorStop(0.55, 'rgba(40,74,124,0.12)'); glow.addColorStop(1, 'rgba(6,14,30,0.35)');
    c.fillStyle = glow; c.fillRect(-4, -4, vw + 8, vh + 8);
    const { s, ox, oy, band, pad } = layout(vw, vh);
    c.save(); c.translate(ox, oy); c.scale(s, s); c.lineJoin = 'round';
    if (!States._all) { const u = new Path2D(); for (const st of sts) u.addPath(st.path); States._all = u; }
    c.save(); c.translate(3, 5); c.fillStyle = 'rgba(4,10,24,0.45)'; c.fill(States._all); c.restore();     /* the map floats a little above the page */
    /* states, back to front (grey first, then colored ones that are fading in/out) */
    for (const st of sts) {
      const a = st.a, col = a > 0 ? mix(GREY, COLR[st.k], a) : GREY;
      c.fillStyle = rgb(col); c.fill(st.path);
      c.lineWidth = 1.4; c.strokeStyle = a > 0 ? 'rgba(255,255,255,' + (0.55 + 0.4 * a).toFixed(2) + ')' : 'rgba(20,32,56,.75)'; c.stroke(st.path);
    }
    { const bb = c.createLinearGradient(0, Y0, 0, Y1); bb.addColorStop(0, 'rgba(255,255,255,0.10)'); bb.addColorStop(0.5, 'rgba(255,255,255,0)'); bb.addColorStop(1, 'rgba(0,12,32,0.14)'); c.fillStyle = bb; c.fill(States._all); }   /* soft top light over the whole map */
    for (const st of sts) if (st.a > 0 && st.a < 1 && st.on) { c.lineWidth = 3 + (1 - st.a) * 3; c.strokeStyle = 'rgba(255,255,255,' + (0.9 * (1 - st.a)).toFixed(2) + ')'; c.stroke(st.path); }
    /* capitals: a star and (optionally) the name */
    const fontPx = Math.max(16, s * 15) / s; c.font = '800 ' + fontPx + 'px system-ui,Segoe UI,Roboto,Arial,sans-serif'; const LP = labelsFor(c, fontPx);
    for (const st of sts) {
      if (st.a < 0.25) continue; const al = clamp((st.a - 0.25) / 0.6, 0, 1), p = LP[st.i], r = 6.2 + (st.on && st.a < 1 ? (1 - st.a) * 5 : 0);
      c.globalAlpha = al;
      if (O.caps && p.lead) { c.lineWidth = 1.1; c.strokeStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.moveTo(st.c[0], st.c[1]); c.lineTo(p.x - 3, p.y - fontPx * 0.32); c.stroke(); }
      star(c, st.c[0], st.c[1], r); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = '#14203a'; c.stroke();
      if (O.caps) {
        c.font = '800 ' + fontPx + 'px system-ui,Segoe UI,Roboto,Arial,sans-serif'; c.textAlign = p.al; c.textBaseline = 'alphabetic';
        c.lineWidth = fontPx * 0.26; c.strokeStyle = 'rgba(12,22,42,.92)'; c.strokeText(st.cap, p.x, p.y); c.fillStyle = '#fff'; c.fillText(st.cap, p.x, p.y);
      }
      c.globalAlpha = 1;
    }
    /* a gentle twinkle when all 50 are in */
    if (lit >= sts.length && sts.every(q => q.a > 0.98)) {
      if (!twinkle.length) for (let i = 0; i < 26; i++) twinkle.push({ x: X0 + rng() * (X1 - X0), y: Y0 + rng() * (Y1 - Y0), p: rng() * 6.28, r: 3 + rng() * 5 });
      for (const q of twinkle) { const a = 0.5 + 0.5 * Math.sin(t * 1.4 + q.p); c.globalAlpha = 0.15 + 0.35 * a; star(c, q.x, q.y, q.r * (0.6 + 0.6 * a)); c.fillStyle = '#fff6c9'; c.fill(); } c.globalAlpha = 1;
    }
    c.restore();
    drawCaption(c, vw, vh, band, pad);
  };

  /* ---------- the bottom bar: state + capital + flag + bird + flower ---------- */
  /* data: js/state-symbols.js (optional; without it the bar is the plain state + capital bar). Images are loaded lazily, a few states ahead. */
  const SYM = window.STATE_SYMBOLS && window.STATE_SYMBOLS.states ? window.STATE_SYMBOLS : null;
  const imgs = {};
  function pic(kind, name) {
    if (!SYM || !name) return null; const url = SYM.base + kind + '/' + name + '.' + (kind === 'flags' ? SYM.flagExt || 'svg' : 'svg') + (SYM.v ? '?v=' + SYM.v : ''); let e = imgs[url];
    if (!e) { e = imgs[url] = { im: new Image(), ok: false, bad: false }; e.im.onload = () => { e.ok = true; }; e.im.onerror = () => { e.bad = true; }; e.im.src = url; }
    return e;
  }
  function warm(st) { const y = SYM && SYM.states[st.ab]; if (y) { pic('flags', y.flag); pic('birds', y.birdIcon); pic('flowers', y.flowerIcon); } }
  function warmAhead() { if (!SYM) return; if (cur >= 0) warm(sts[cur]); for (let k = 0; k < 3 && lit + k < order.length; k++) warm(sts[order[lit + k]]); }
  const FAM = 'system-ui,Segoe UI,Roboto,Arial,sans-serif';
  const T_TEAL = '#0A545B', T_CORAL = '#B83A25', CHIP_B = ['#E3F5F4', '#0E6F78'], CHIP_F = ['#FDE8E1', '#F2593F'];
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  /* shrink a font until the text fits (never below `floor`); if it still does not fit, cut it with an ellipsis */
  function fitText(c, txt, weight, px, floor, maxW) {
    let f = px; c.font = weight + ' ' + f + 'px ' + FAM; let w = c.measureText(txt).width;
    if (w > maxW) { f = Math.max(floor, Math.floor(px * maxW / w)); c.font = weight + ' ' + f + 'px ' + FAM; w = c.measureText(txt).width; }
    if (w > maxW) { while (txt.length > 3 && c.measureText(txt + '…').width > maxW) txt = txt.slice(0, -1); txt = txt.replace(/\s+$/, '') + '…'; w = c.measureText(txt).width; }
    return { txt, f, w };
  }
  /* which bar layout: 'wide' (flag | name + capital | two chips | count) or 'stack' (portrait phones and small tablets) */
  function capMode(vw, vh) { return !SYM ? 'basic' : (vw >= 900 || (vw > vh && vw >= 800)) ? 'wide' : vw > vh ? 'compact' : 'stack'; }
  function nameSize(mode, h, band) { return mode === 'stack' ? Math.max(34, Math.round(h * 0.12)) : mode === 'compact' ? 30 : Math.round(clamp(h * 0.42, 34, 110)); }
  const note = States._cap = { mode: 'basic', fonts: [], boxes: {}, fits: true };

  function drawFlag(c, y0, fx, fy, bw, bh) {
    const e = pic('flags', y0 && y0.flag), ratio = clamp(e && e.ok && e.im.naturalWidth ? e.im.naturalWidth / e.im.naturalHeight : 1.5, 1.0, 1.9);
    let w = Math.min(bw, bh * ratio), h = w / ratio; if (h > bh) { h = bh; w = h * ratio; }
    const x = fx + (bw - w) / 2, y = fy + (bh - h) / 2, m = Math.max(3, bh * 0.045), r = Math.max(4, bh * 0.07);
    for (let i = 3; i >= 1; i--) { c.globalAlpha *= 1; c.fillStyle = 'rgba(14,30,58,' + (0.10 * (4 - i) / 1.6).toFixed(3) + ')'; rr(c, x - m + i * 0.5, y - m + i * 1.4 + 2, w + 2 * m + i * 0.5, h + 2 * m + i * 1.6, r + m); c.fill(); }
    c.fillStyle = '#fff'; rr(c, x - m, y - m, w + 2 * m, h + 2 * m, r + m * 0.6); c.fill(); c.lineWidth = 1.2; c.strokeStyle = 'rgba(20,32,58,.45)'; c.stroke();
    c.save(); rr(c, x, y, w, h, r * 0.6); c.clip();
    if (e && e.ok && e.im.naturalWidth) { c.drawImage(e.im, x, y, w, h); const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.05)'); c.fillStyle = g; c.fillRect(x, y, w, h); }
    else { c.fillStyle = '#D9F1F0'; c.fillRect(x, y, w, h); c.fillStyle = '#0A545B'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 ' + Math.round(h * 0.42) + 'px ' + FAM; c.fillText(y0 ? sts[cur >= 0 ? cur : Math.max(capShown, 0)].ab : '', x + w / 2, y + h / 2); c.textBaseline = 'alphabetic'; }
    c.restore(); c.lineWidth = 1; c.strokeStyle = 'rgba(20,32,58,.35)'; rr(c, x, y, w, h, r * 0.6); c.stroke();
    return { x: x - m, y: y - m, w: w + 2 * m, h: h + 2 * m };
  }
  function drawIcon(c, kind, name, x, y, s) { const e = pic(kind, name); if (e && e.ok && e.im.naturalWidth) c.drawImage(e.im, x, y, s, s); }
  /* a chip: tinted pill, icon on a white disc, small label (BIRD / FLOWER) over the name. Returns false if the name had to be cut. */
  function drawChip(c, folder, iconName, tone, labelTxt, labelCol, name, x, y, w, h, nf, lf) {
    const r = h / 2, ip = Math.max(4, h * 0.09); c.fillStyle = 'rgba(14,30,58,.10)'; rr(c, x, y + 2, w, h, r); c.fill();
    c.fillStyle = tone[0]; rr(c, x, y, w, h, r); c.fill(); c.lineWidth = Math.max(2, h * 0.05); c.strokeStyle = tone[1]; c.stroke();
    const d = h - ip * 2; c.fillStyle = '#fff'; c.beginPath(); c.arc(x + ip + d / 2, y + h / 2, d / 2, 0, 6.2832); c.fill(); c.lineWidth = 1.2; c.strokeStyle = 'rgba(20,32,58,.18)'; c.stroke();
    const sz = d * 0.9; drawIcon(c, folder, iconName, x + ip + (d - sz) / 2, y + (h - sz) / 2, sz);
    const tx = x + ip * 2 + d + h * 0.1, tw = x + w - h * 0.27 - tx;
    c.textAlign = 'left'; const label = () => { c.font = '800 ' + lf + 'px ' + FAM; c.fillStyle = labelCol; c.fillText(labelTxt, tx, y + h / 2 - nf * 0.38 + 1); };
    const t = fitText(c, name, 800, nf, 16, tw); c.fillStyle = '#14203a';
    if (t.txt === name) { label(); c.fillStyle = '#14203a'; c.font = '800 ' + t.f + 'px ' + FAM; c.fillText(t.txt, tx, y + h / 2 + lf * 0.2 + t.f * 0.86 - 1); return { ok: true, f: t.f }; }
    /* a very long name: drop the small label and split the name over two lines (never smaller than 16 px) */
    const ws = name.split(' '); let best = null; c.font = '800 16px ' + FAM;
    for (let i = 1; i < ws.length; i++) { const a = ws.slice(0, i).join(' '), b = ws.slice(i).join(' '), m = Math.max(c.measureText(a).width, c.measureText(b).width); if (!best || m < best.m) best = { a, b, m }; }
    if (best && h >= 40) {
      const f2 = Math.max(16, Math.min(Math.floor(nf * 0.85), Math.floor(16 * tw / best.m)));
      const l1 = fitText(c, best.a, 800, f2, 16, tw), l2 = fitText(c, best.b, 800, f2, 16, tw), lh = Math.max(l1.f, l2.f) * 1.08;
      c.fillStyle = '#14203a'; c.font = '800 ' + l1.f + 'px ' + FAM; c.fillText(l1.txt, tx, y + h / 2 - lh * 0.5 + l1.f * 0.36 + 1); c.font = '800 ' + l2.f + 'px ' + FAM; c.fillText(l2.txt, tx, y + h / 2 + lh * 0.5 + l2.f * 0.36 + 1);
      return { ok: l1.txt === best.a && l2.txt === best.b, f: Math.min(l1.f, l2.f) };
    }
    label(); c.fillStyle = '#14203a'; c.font = '800 ' + t.f + 'px ' + FAM; c.fillText(t.txt, tx, y + h / 2 + lf * 0.2 + t.f * 0.86 - 1);
    return { ok: false, f: t.f };
  }
  function chipWant(c, name, nf, h) { c.font = '800 ' + nf + 'px ' + FAM; const ip = Math.max(4, h * 0.09); return ip * 2 + (h - ip * 2) + h * 0.1 + c.measureText(name).width + h * 0.27; }
  function capLine(c, st, nx, baseY, small, maxW, fonts) {
    c.textAlign = 'left'; c.font = '700 ' + small + 'px ' + FAM; const cl = 'Capital: ', clw = c.measureText(cl).width;
    c.fillStyle = '#3b4a68'; c.fillText(cl, nx, baseY); const cp = fitText(c, st.cap, 800, small, 16, Math.max(40, maxW - clw)); c.fillStyle = '#14203a'; c.fillText(cp.txt, nx + clw, baseY); fonts.push(small, cp.f);
    return cp.txt === st.cap;
  }
  function drawSymbols(c, vw, vh, band, pad, x, y, w, h, st, mode) {
    const Y = SYM.states[st.ab], big = nameSize(mode, h, band), col = COLS[st.k], fonts = [];
    note.bar = { x, y, w, h }; note.mode = mode; note.fits = true; note.boxes = {}; note.bottom = 0; note.cut = [];
    const BIRD = ['BIRD', Y.bird, Y.birdIcon, 'birds', CHIP_B, T_TEAL], FLOWER = ['FLOWER', Y.flower, Y.flowerIcon, 'flowers', CHIP_F, T_CORAL];
    const chip = (a, cx, cy, cw, ch, nf, lf) => { const r = drawChip(c, a[3], a[2], a[4], a[0], a[5], a[1], cx, cy, cw, ch, nf, lf); fonts.push(lf, r.f); if (!r.ok) { note.fits = false; (note.cut = note.cut || []).push(a[1]); } };
    c.textBaseline = 'alphabetic';
    if (mode === 'wide') {
      const cardPad = Math.max(10, h * 0.1), inner = h - cardPad * 2, gap = cardPad * 0.33;
      const fh = clamp(h * 0.58, 56, 132), fbox = fh * 1.6, fx = x + cardPad * 1.3, fy = y + (h - fh) / 2;
      note.boxes.flag = drawFlag(c, Y, fx, fy, fbox, fh);
      /* count (right) */
      const pf = Math.round(clamp(h * 0.27, 26, 70)), sf = Math.max(16, Math.round(pf * 0.45)), rx = x + w - cardPad * 1.3, sub = lit >= sts.length ? 'All 50 states!' : 'states';
      c.textAlign = 'right'; c.font = '900 ' + pf + 'px ' + FAM; const cw = Math.max(c.measureText('50 / 50').width, (c.font = '700 ' + sf + 'px ' + FAM, c.measureText(sub).width));
      c.font = '900 ' + pf + 'px ' + FAM; c.fillStyle = '#14203a'; c.fillText(lit + ' / ' + sts.length, rx, y + h / 2 + pf * 0.12);
      c.font = '700 ' + sf + 'px ' + FAM; c.fillStyle = '#3b4a68'; c.fillText(sub, rx, y + h / 2 + pf * 0.12 + sf * 1.3); fonts.push(pf, sf);
      const countL = rx - cw; note.boxes.count = { x: countL, y, w: cw, h };
      /* chips */
      const ch = (inner - gap) / 2, nf = Math.max(18, Math.round(ch * 0.42)), lf = Math.max(16, Math.round(ch * 0.27));
      let cwid = Math.max(chipWant(c, Y.bird, nf, ch), chipWant(c, Y.flower, nf, ch), ch * 3.6); cwid = Math.min(cwid, Math.min(w * 0.44, 560));
      const cx = countL - cardPad * 1.1 - cwid, cy = y + (h - (ch * 2 + gap)) / 2; note.boxes.chips = { x: cx, y: cy, w: cwid, h: ch * 2 + gap };
      chip(BIRD, cx, cy, cwid, ch, nf, lf); chip(FLOWER, cx, cy + ch + gap, cwid, ch, nf, lf);
      /* name + capital */
      const nx = fx + fbox + cardPad * 1.1, nw = cx - cardPad * 1.1 - nx, small = Math.round(clamp(h * 0.19, 20, 44)); note.boxes.name = { x: nx, y, w: nw, h };
      const nm = fitText(c, st.n, 800, big, 28, nw), top = y + (h - (nm.f * 0.82 + small * 1.5)) / 2; c.fillStyle = '#14203a'; c.textAlign = 'left'; c.fillText(nm.txt, nx, top + nm.f * 0.82); fonts.push(nm.f); if (nm.txt !== st.n) note.fits = false;
      if (!capLine(c, st, nx, top + nm.f * 0.82 + small * 1.38, small, nw, fonts)) note.fits = false; note.nameFont = nm.f;
    } else if (mode === 'compact') {
      /* small landscape screens (phones turned sideways): row 1 = flag, name + capital, count; row 2 = the two chips side by side */
      const pd = Math.max(8, h * 0.07), px = pd * 1.4, rowA = Math.round((h - pd * 2) * 0.5), gap = 8, ch = h - pd * 2 - rowA - gap;
      const fh = rowA - 4, fbox = fh * 1.5, fx = x + px, fy = y + pd + 2;
      note.boxes.flag = drawFlag(c, Y, fx, fy, fbox, fh);
      const cf = 24, rx = x + w - px; c.textAlign = 'right'; c.font = '900 ' + cf + 'px ' + FAM; c.fillStyle = '#14203a'; const ct = lit + ' / ' + sts.length; const cw = c.measureText(ct).width;
      c.fillText(ct, rx, fy + fh / 2 + cf * 0.35); fonts.push(cf); note.boxes.count = { x: rx - cw, y: fy, w: cw, h: fh };
      const nx = fx + fbox + 14, nw = rx - cw - 14 - nx, small = 18; note.boxes.name = { x: nx, y: fy, w: nw, h: fh };
      const nm = fitText(c, st.n, 800, 30, 22, nw); c.fillStyle = '#14203a'; c.textAlign = 'left'; c.fillText(nm.txt, nx, fy + nm.f * 0.82); fonts.push(nm.f); if (nm.txt !== st.n) note.fits = false;
      if (!capLine(c, st, nx, fy + nm.f * 0.82 + small * 1.25, small, nw, fonts)) note.fits = false;
      const cy = y + pd + rowA + gap, avail = w - px * 2 - gap, w1 = chipWant(c, Y.bird, 18, ch), w2 = chipWant(c, Y.flower, 18, ch);
      const cw1 = w1 + w2 <= avail ? avail / 2 : clamp(avail * w1 / (w1 + w2), avail * 0.38, avail * 0.62), cw2 = avail - cw1; note.boxes.chips = { x: x + px, y: cy, w: w - px * 2, h: ch };
      chip(BIRD, x + px, cy, cw1, ch, 18, 16); chip(FLOWER, x + px + cw1 + gap, cy, cw2, ch, 18, 16); note.nameFont = nm.f; note.bottom = cy + ch;
    } else {
      /* stack (portrait phones, small tablets): row 1 = flag + name + capital, then two chips, then a progress bar */
      const s = clamp(h / 280, 1, 1.4), px = 16 * s, innerW = w - px * 2, pd = 14 * s;
      const fh = Math.round(58 * s), fbox = Math.round(fh * 1.55), fx = x + px, fy = y + pd;
      note.boxes.flag = drawFlag(c, Y, fx, fy, fbox, fh);
      const nx = fx + fbox + 14 * s, nw = x + w - px - nx, capF = Math.round(20 * s); let lines = [st.n]; c.font = '800 ' + big + 'px ' + FAM;
      if (c.measureText(st.n).width > nw && st.n.indexOf(' ') > 0) { const w2 = st.n.split(' '); let best = null; for (let i = 1; i < w2.length; i++) { const a = w2.slice(0, i).join(' '), b = w2.slice(i).join(' '), m = Math.max(c.measureText(a).width, c.measureText(b).width); if (!best || m < best.m) best = { a, b, m }; } lines = [best.a, best.b]; }
      const nws = lines.map(l => fitText(c, l, 800, big, 24, nw)), lh = big * 1.03, blockH = (lines.length - 1) * lh + big * 0.84 + capF * 1.45;
      const ty = fy + Math.max(0, (fh - blockH) / 2) + big * 0.84; c.fillStyle = '#14203a'; c.textAlign = 'left';
      nws.forEach((t, i) => { c.font = '800 ' + t.f + 'px ' + FAM; c.fillText(t.txt, nx, ty + i * lh); fonts.push(t.f); if (t.txt !== lines[i]) note.fits = false; });
      const capY = ty + (lines.length - 1) * lh + capF * 1.38; if (!capLine(c, st, nx, capY, capF, nw, fonts)) note.fits = false; note.boxes.name = { x: nx, y: fy, w: nw, h: capY - fy };
      const rowTop = Math.max(fy + fh + 6 * s, capY + capF * 0.4) + 8 * s, chH = Math.round(50 * s), g = 8 * s, nf = Math.round(21 * s), lf = Math.max(16, Math.round(16 * s));
      chip(BIRD, x + px, rowTop, innerW, chH, nf, lf); chip(FLOWER, x + px, rowTop + chH + g, innerW, chH, nf, lf); note.boxes.chips = { x: x + px, y: rowTop, w: innerW, h: chH * 2 + g };
      const by = rowTop + chH * 2 + g + 16 * s, cf = Math.max(18, Math.round(20 * s)); c.textAlign = 'right'; c.font = '900 ' + cf + 'px ' + FAM; c.fillStyle = '#14203a';
      const ct = lit + ' / ' + sts.length + (lit >= sts.length ? ' · All 50!' : ''); c.fillText(ct, x + w - px, by + cf * 0.35); fonts.push(cf);
      const cw2 = c.measureText(ct).width, tw = innerW - cw2 - 14, th = Math.max(8, 9 * s);
      c.fillStyle = '#dfe6f1'; rr(c, x + px, by - th / 2, tw, th, th / 2); c.fill(); c.fillStyle = col === '#F2A900' ? '#E09A00' : col; if (lit > 0) { rr(c, x + px, by - th / 2, Math.max(th, tw * lit / sts.length), th, th / 2); c.fill(); }
      note.boxes.progress = { x: x + px, y: by - cf * 0.8, w: innerW, h: cf * 1.4 }; note.nameFont = nws[0].f; note.bottom = by + cf * 0.7;
    }
    note.fonts = fonts; note.minFont = Math.min.apply(null, fonts);
  }

  function drawCaption(c, vw, vh, band, pad) {
    const mode = capMode(vw, vh), x = pad, w = vw - pad * 2, h = band - pad * 0.5, y = vh - band;
    const loud = loudNow, any = sts.some(q => q.a > 0.02);
    c.save();
    const r = Math.min(26, h * 0.2), card = () => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
    c.save(); c.translate(0, Math.max(3, vh * 0.006)); c.fillStyle = 'rgba(4,10,24,0.45)'; card(); c.fill(); c.restore();    /* soft drop shadow */
    const cg = c.createLinearGradient(0, y, 0, y + h); cg.addColorStop(0, '#ffffff'); cg.addColorStop(1, '#eef2f8');
    c.fillStyle = cg; card(); c.fill(); c.strokeStyle = 'rgba(20,32,58,0.85)'; c.lineWidth = Math.max(2, vh * 0.003); c.stroke();
    const fam = 'system-ui,Segoe UI,Roboto,Arial,sans-serif', big = Math.round(clamp(h * 0.42, 34, 110)), small = Math.round(clamp(h * 0.25, 22, 64));
    c.fillStyle = '#14203a'; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    const leftW = w * 0.7;
    if (loud || (!any && lit === 0 && mode === 'listening' && capShown < 0 && false)) {
      c.font = '800 ' + Math.round(big * 0.62) + 'px ' + fam; fitFont(c, 'Shhh… the map builds again when it is quiet.', leftW, Math.round(big * 0.62)); c.fillText('Shhh… the map builds again when it is quiet.', x + h * 0.28, y + h * 0.58);
    } else if (cur >= 0 || capShown >= 0) {
      const st = sts[cur >= 0 ? cur : capShown], al = clamp(capFade, 0, 1); c.globalAlpha = 0.25 + 0.75 * al;
      if (mode !== 'basic' && SYM.states[st.ab]) { drawSymbols(c, vw, vh, band, pad, x, y, w, h, st, mode); c.globalAlpha = 1; c.restore(); return; }
      fitFont(c, st.n, leftW, big); c.fillStyle = COLS[st.k] === '#F2A900' ? '#8a5b00' : COLS[st.k]; c.fillStyle = '#14203a'; c.fillText(st.n, x + h * 0.28, y + h * 0.5);
      c.font = '700 ' + small + 'px ' + fam; c.fillStyle = '#3b4a68'; c.fillText('Capital: ', x + h * 0.28, y + h * 0.84);
      const cw = c.measureText('Capital: ').width; c.font = '800 ' + small + 'px ' + fam; c.fillStyle = '#14203a'; fitFont(c, st.cap, leftW - cw, small); c.fillText(st.cap, x + h * 0.28 + cw, y + h * 0.84);
      c.globalAlpha = 1;
    } else {
      const msg = mode === 'listening' ? 'Stay quiet… the first state is on its way.' : 'Stay quiet and the map fills in, one state at a time.';
      fitFont(c, msg, leftW, Math.round(big * 0.62)); c.fillText(msg, x + h * 0.28, y + h * 0.58);
    }
    /* progress on the right */
    c.textAlign = 'right'; c.font = '900 ' + big + 'px ' + fam; c.fillStyle = '#14203a'; c.fillText(lit + ' / ' + sts.length, x + w - h * 0.28, y + h * 0.5);
    c.font = '700 ' + small + 'px ' + fam; c.fillStyle = '#3b4a68'; c.fillText(lit >= sts.length ? 'All 50 states!' : 'states', x + w - h * 0.28, y + h * 0.84);
    c.restore();
  }

  /* ---------- options (capital names, pace, start over) ---------- */
  States.openOptions = function () {
    const el = (...a) => UI.el(...a), t = (k, v) => I18N.t(k, v);
    const body = el('div', { class: 'st-opts' });
    function draw() {
      body.textContent = '';
      const tog = (label, on, fn, id) => el('div', { class: 'row' }, el('button', { class: 'btn' + (on ? ' pri' : ''), id, 'aria-pressed': String(!!on), onclick: () => { fn(); draw(); } }, (on ? '✓ ' : '') + label));
      body.append(tog(t('stCapNames'), O.caps, () => { O.caps = !O.caps; save(); }, 'stCapBtn'),
        el('h3', { text: t('stPace') }), el('div', { class: 'row' }, ...Object.keys(PACES).map(k => el('button', { class: 'btn' + (O.pace === k && !paceOverride ? ' pri' : ''), id: 'stPace-' + k, 'aria-pressed': String(O.pace === k && !paceOverride), onclick: () => { O.pace = k; paceOverride = 0; save(); draw(); } }, t('stPace_' + k, { s: PACES[k] })))),
        el('p', { class: 'hint', text: t('stPaceHint', { s: Math.round(interval() * sts.length / 60 * 10) / 10 }) }),
        el('div', { class: 'row' }, el('button', { class: 'btn', id: 'stRestart', onclick: () => { resetAll(true); say('Map cleared.'); UI.closeAll(); } }, '↺ ' + t('stRestart'))));
    }
    draw(); return UI.modal(t('stOptions'), body, { narrow: true });
  };

  /* ---------- hub + text ---------- */
  Object.assign(I18N.dicts.en, {
    stName: 'States & Capitals', stBlurb: 'A map of the USA fills in, state by state, while the room stays quiet.',
    stSub: 'The map starts out gray. While the room stays quiet, one state at a time lights up with its capital. If it gets loud, the map fades away and starts again when it is quiet.',
    mapOptions: 'Map options', stOptions: 'Map options', stCapNames: 'Show capital names on the map', stPace: 'How fast do states appear?',
    stPace_fast: 'Fast ({s} s)', stPace_normal: 'Normal ({s} s)', stPace_slow: 'Slow ({s} s)', stPaceHint: 'About {s} minutes of quiet to fill the whole map.', stRestart: 'Start the map over'
  });
  let ico = '<svg viewBox="' + [D.box[0], D.box[1], D.box[2] - D.box[0], D.box[3] - D.box[1]].join(' ') + '" aria-hidden="true" focusable="false">';
  D.states.forEach(s => { ico += '<path d="' + s.p + '" fill="' + COLS[s.k] + '" stroke="#fff" stroke-width="3"/>'; }); ico += '</svg>';
  /* Safety net: if the browser kept an OLD copy of main.js / hub.js / ui.js (a long cache lifetime on the host), opening this unit would show the
     lava lamp (the old main.js always draws it). Detect that, fetch fresh copies of every script and reload once. */
  (window.QWParts = window.QWParts || []).push('states');
  const need = ['main', 'hub', 'ui', 'ui2', 'states'];
  States.isCurrent = () => need.every(n => (window.QWParts || []).indexOf(n) >= 0);
  States.heal = function () {
    let tried = false; try { tried = sessionStorage.getItem('qw:healed') === '1'; sessionStorage.setItem('qw:healed', '1'); } catch (e) {}
    if (tried) { UI.toast('Quiet Time needs a refresh to finish updating: press Ctrl+Shift+R (or reload the page twice).'); return; }
    UI.toast('Updating Quiet Time…');
    const urls = Array.prototype.map.call(document.scripts, x => x.src).filter(Boolean);
    const clear = window.caches ? caches.keys().then(ks => Promise.all(ks.filter(k => k.indexOf('quiet-water-') === 0).map(k => caches.delete(k)))).catch(() => 0) : Promise.resolve();
    Promise.all(urls.map(u => fetch(u, { cache: 'reload' }).catch(() => 0)).concat([clear])).then(() => location.reload());
  };
  States.open = function () { if (States.isCurrent()) App.openFun('states'); else States.heal(); };
  if (window.Hub && !Hub.has('units', 'states')) Hub.register('units', { id: 'states', name: () => I18N.t('stName'), blurb: () => I18N.t('stBlurb'), icon: ico, open() { States.open(); } });
})();

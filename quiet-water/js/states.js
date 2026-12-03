/* Unit: STATES & CAPITALS. A greyed-out map of the United States (outlines in js/states-data.js, nothing downloaded).
   Quiet room  -> one state at a time fills in with a color, a star marks its capital and the capital's name appears
                  (a big banner at the bottom names the newest state and its capital).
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
    say(s.n + ', capital ' + s.cap + '. ' + lit + ' of ' + sts.length + ' states.');
  }
  function fadeAll() { sts.forEach(s => { if (s.on || s.a > 0) { s.on = false; s.delay = rng() * 0.8; } }); lit = 0; cur = -1; say('The map is fading. It will build again when the room is quiet.'); }
  function resetAll(instant) { sts.forEach(s => { s.on = false; s.delay = 0; if (instant) s.a = 0; }); lit = 0; cur = -1; capShown = -1; timer = 0; reshuffle(); }

  const States = window.States = {
    O, count: sts.length,
    get lit() { return lit; }, get interval() { return interval(); }, get loud() { return loudNow; }, get current() { return cur >= 0 ? sts[cur].n : ''; },
    states: sts.map(s => ({ n: s.n, ab: s.ab, cap: s.cap })),
    alpha() { return sts.map(s => s.a); }, litNames() { return sts.filter(s => s.on).map(s => s.n); },
    stats() { return { lit, on: sts.filter(s => s.on).length, visible: sts.filter(s => s.a > 0.02).length, full: sts.filter(s => s.a > 0.98).length, current: States.current, loud: loudNow, mode, timer, order: order.map(i => sts[i].ab) }; },
    reset() { resetAll(true); },
    /* test/screenshots: light n states instantly (in the current order) */
    setLit(n) { resetAll(true); for (let i = 0; i < clamp(n, 0, sts.length); i++) { lightNext(); } sts.forEach(s => { if (s.on) s.a = 1; }); capFade = 1; },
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
    const topM = Math.min(70, vh * 0.1), band = clamp(vh * 0.2, 96, 230), pad = Math.max(8, vw * 0.01);
    const aw = vw - pad * 2, ah = vh - topM - band - pad;
    const s = Math.max(0.2, Math.min(aw / (X1 - X0), ah / (Y1 - Y0)));
    return { s, ox: (vw - (X1 - X0) * s) / 2 - X0 * s, oy: topM + (ah - (Y1 - Y0) * s) / 2 - Y0 * s, topM, band, pad };
  }
  States.layout = layout;
  States.labelFont = (vw, vh) => Math.max(16, layout(vw, vh).s * 15);   // on-map capital names, in screen pixels
  States.captionFont = (vw, vh) => { const b = layout(vw, vh).band, h = b - Math.max(8, vw * 0.01) * 0.5; return Math.round(clamp(h * 0.42, 34, 110)); };   // big state name in the banner, in screen pixels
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
  function fitFont(c, txt, maxW, px) { c.font = '800 ' + px + 'px system-ui,Segoe UI,Roboto,Arial,sans-serif'; const w = c.measureText(txt).width; if (w > maxW) { px = Math.max(10, Math.floor(px * maxW / w)); c.font = '800 ' + px + 'px system-ui,Segoe UI,Roboto,Arial,sans-serif'; } return px; }

  States.draw = function (c, t, vw, vh) {
    vw = vw || 1920; vh = vh || 1080;
    const g = c.createLinearGradient(0, 0, 0, vh); g.addColorStop(0, BG1); g.addColorStop(1, BG2); c.fillStyle = g; c.fillRect(-4, -4, vw + 8, vh + 8);
    const { s, ox, oy, band, pad } = layout(vw, vh);
    c.save(); c.translate(ox, oy); c.scale(s, s); c.lineJoin = 'round';
    /* states, back to front (grey first, then colored ones that are fading in/out) */
    for (const st of sts) {
      const a = st.a, col = a > 0 ? mix(GREY, COLR[st.k], a) : GREY;
      c.fillStyle = rgb(col); c.fill(st.path);
      c.lineWidth = 1.4; c.strokeStyle = a > 0 ? 'rgba(255,255,255,' + (0.55 + 0.4 * a).toFixed(2) + ')' : 'rgba(20,32,56,.75)'; c.stroke(st.path);
    }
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

  function drawCaption(c, vw, vh, band, pad) {
    const x = pad, w = vw - pad * 2, h = band - pad * 0.5, y = vh - band;
    const loud = loudNow, any = sts.some(q => q.a > 0.02);
    c.save(); c.fillStyle = 'rgba(255,255,255,.95)'; c.strokeStyle = '#14203a'; c.lineWidth = Math.max(2, vh * 0.004);
    const r = Math.min(26, h * 0.2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill(); c.stroke();
    const fam = 'system-ui,Segoe UI,Roboto,Arial,sans-serif', big = Math.round(clamp(h * 0.42, 34, 110)), small = Math.round(clamp(h * 0.25, 22, 64));
    c.fillStyle = '#14203a'; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    const leftW = w * 0.7;
    if (loud || (!any && lit === 0 && mode === 'listening' && capShown < 0 && false)) {
      c.font = '800 ' + Math.round(big * 0.62) + 'px ' + fam; fitFont(c, 'Shhh… the map builds again when it is quiet.', leftW, Math.round(big * 0.62)); c.fillText('Shhh… the map builds again when it is quiet.', x + h * 0.28, y + h * 0.58);
    } else if (cur >= 0 || capShown >= 0) {
      const st = sts[cur >= 0 ? cur : capShown], al = clamp(capFade, 0, 1); c.globalAlpha = 0.25 + 0.75 * al;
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
    stSub: 'The map starts out grey. While the room stays quiet, one state at a time lights up with its capital. If it gets loud, the map fades away and starts again when it is quiet.',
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

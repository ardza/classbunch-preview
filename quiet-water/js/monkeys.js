/* Fun scene: Monkey Chain. Original canvas art (not a licensed toy). One monkey starts hanging from a branch.
   Every minute (the teacher can change this) another monkey links on. If the room gets louder than the limit,
   they all fall and it starts over with one. Settings are saved in this browser (localStorage key qw:monkeys). */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TAU = Math.PI * 2;
  const KEY = 'qw:monkeys';
  const DEFAULTS = { interval: 60 };
  const MIN_I = 15, MAX_I = 300, MAX_N = 40;
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  Object.assign(I18N.dicts.en, {
    mkName: 'Monkey Chain',
    mkBlurb: 'Monkeys link up while the room is quiet. Get loud and they all fall down.',
    mkSub: 'It starts with one monkey hanging on. Every minute (you can change this) another one links on. If the noise goes over the limit, they all fall and it starts over.',
    mkSettings: 'Chain settings'
  });
  Object.assign(I18N.dicts.es, { mkName: 'Cadena de monos', mkBlurb: 'Los monos se enlazan si el aula está en silencio. Si hay ruido, se caen.', mkSettings: 'Ajustes de la cadena' });
  Object.assign(I18N.dicts.fr, { mkName: 'Chaîne de singes', mkBlurb: 'Les singes s’accrochent tant que la classe est calme. Trop de bruit, et ils tombent.', mkSettings: 'Réglages de la chaîne' });

  function load() {
    let o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    return { interval: clamp(Math.round(+o.interval || DEFAULTS.interval), MIN_I, MAX_I), best: Math.max(0, Math.round(+o.best || 0)) };
  }
  const L = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ interval: L.interval, best: L.best })); } catch (e) {} }

  /* warm, natural fur colors (original; not the plastic toy palette) */
  const PALS = [
    { fur: '#c46a2b', dark: '#8a3e12', belly: '#efc27a', face: '#f3d5a4', hook: '#6b2e0e' },
    { fur: '#a33c1c', dark: '#6a1f0c', belly: '#e8a878', face: '#f0c9a0', hook: '#5a1c0c' },
    { fur: '#7a4a22', dark: '#4a2a12', belly: '#d4b07a', face: '#ead4a8', hook: '#3d2410' },
    { fur: '#d4892a', dark: '#9a5a12', belly: '#f3d9a0', face: '#f7e6c0', hook: '#7a4810' },
    { fur: '#b85a38', dark: '#7a3018', belly: '#e8b896', face: '#f2d4bc', hook: '#5c2414' }
  ];

  let hanging = [], falling = [], addT = 0, lastMode = 'idle', needQuiet = false, tAbs = 0, nextId = 1, previewed = false;
  function fresh(swing) { return { id: nextId++, pal: PALS[(nextId - 2) % PALS.length], swing: swing || 0, born: tAbs }; }
  function noteBest(n) { if (n > L.best) { L.best = n; save(); } }

  function resetChain(n) {
    hanging = []; falling = []; addT = 0; needQuiet = false;
    for (let i = 0; i < (n || 1); i++) hanging.push(fresh(0));
    noteBest(hanging.length);
  }
  resetChain(1);

  function fmtSec(s) {
    s = Math.round(s);
    if (s < 60) return s + (s === 1 ? ' second' : ' seconds');
    const m = Math.floor(s / 60), r = s % 60;
    if (!r) return m + (m === 1 ? ' minute' : ' minutes');
    return m + (m === 1 ? ' minute ' : ' minutes ') + r + (r === 1 ? ' second' : ' seconds');
  }

  function layout(vw, vh) {
    const hookX = vw * 0.54, hookY = Math.max(86, vh * 0.20), ground = vh * 0.93;
    const n = Math.max(hanging.length, falling.length, 1);
    const room = Math.max(80, ground - hookY - 16);
    const S = Math.min(vh * 0.155, vw * 0.13, room / (Math.min(n, MAX_N) + 0.7));
    return { hookX, hookY, ground, S, trunkX: vw * 0.14, trunkBase: ground + 4 };
  }

  function poses(t, vw, vh) {
    const L2 = layout(vw, vh);
    let x = L2.hookX, y = L2.hookY, ang = 0;
    return hanging.map((m, i) => {
      const age = Math.max(0, tAbs - (m.born || 0));
      const intro = reduceMotion ? 0 : (1 - Math.min(1, age / 0.75)) * 0.95;
      const sway = reduceMotion ? 0 : Math.sin(t * 1.45 - i * 0.55) * (0.11 - Math.min(i, 10) * 0.006);
      ang += sway + intro;
      const p = { x, y, ang, pal: m.pal, S: L2.S, id: m.id };
      const len = L2.S * 1.02;
      x += Math.sin(ang) * len;
      y += Math.cos(ang) * len;
      return p;
    });
  }

  function startFall(vw, vh) {
    if (falling.length) return;
    const t = tAbs, ps = poses(t, vw || 1920, vh || 1080);
    noteBest(ps.length);
    falling = ps.map((p, i) => ({
      x: p.x, y: p.y, ang: p.ang, pal: p.pal, S: p.S,
      vx: (i % 2 ? 1 : -1) * (40 + (i * 17) % 80) + Math.sin(i * 2.1) * 50,
      vy: 40 + (i * 13) % 70,
      rv: (i % 2 ? 1 : -1) * (1.2 + (i % 5) * 0.35),
      delay: reduceMotion ? 0 : i * 0.04
    }));
    hanging = [];
    addT = 0;
  }

  function drawMonkey(c, pal, S) {
    const e = (x, y, rx, ry) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    /* top hook (arm) */
    c.strokeStyle = pal.hook;
    c.lineWidth = S * 0.13;
    c.beginPath();
    c.arc(0, S * 0.13, S * 0.15, Math.PI * 0.95, Math.PI * 2.2, false);
    c.stroke();
    /* shoulder into the hook */
    c.strokeStyle = pal.fur;
    c.lineWidth = S * 0.12;
    c.beginPath();
    c.moveTo(S * 0.02, S * 0.26);
    c.quadraticCurveTo(S * 0.16, S * 0.22, S * 0.12, S * 0.13);
    c.stroke();
    /* ears */
    c.fillStyle = pal.fur;
    e(-S * 0.16, S * 0.32, S * 0.09, S * 0.08);
    e(S * 0.22, S * 0.30, S * 0.09, S * 0.08);
    c.fillStyle = pal.face;
    e(-S * 0.16, S * 0.33, S * 0.05, S * 0.045);
    e(S * 0.22, S * 0.31, S * 0.05, S * 0.045);
    /* head + face */
    c.fillStyle = pal.fur;
    e(S * 0.03, S * 0.40, S * 0.21, S * 0.19);
    c.fillStyle = pal.face;
    e(S * 0.04, S * 0.44, S * 0.15, S * 0.13);
    /* eyes */
    c.fillStyle = '#2a1a10';
    e(-S * 0.03, S * 0.40, S * 0.032, S * 0.038);
    e(S * 0.12, S * 0.39, S * 0.032, S * 0.038);
    c.fillStyle = '#fff';
    e(-S * 0.02, S * 0.388, S * 0.011, S * 0.011);
    e(S * 0.13, S * 0.378, S * 0.011, S * 0.011);
    /* smile + nose */
    c.fillStyle = pal.dark;
    e(S * 0.045, S * 0.47, S * 0.028, S * 0.018);
    c.strokeStyle = '#5a3020';
    c.lineWidth = Math.max(1.5, S * 0.022);
    c.beginPath();
    c.arc(S * 0.045, S * 0.49, S * 0.07, 0.2, Math.PI - 0.2);
    c.stroke();
    /* body */
    c.fillStyle = pal.fur;
    e(0, S * 0.70, S * 0.20, S * 0.18);
    c.fillStyle = pal.belly;
    e(S * 0.015, S * 0.72, S * 0.12, S * 0.12);
    /* free arm */
    c.strokeStyle = pal.fur;
    c.lineWidth = S * 0.11;
    c.beginPath();
    c.moveTo(-S * 0.12, S * 0.64);
    c.quadraticCurveTo(-S * 0.28, S * 0.62, -S * 0.26, S * 0.48);
    c.stroke();
    c.fillStyle = pal.face;
    e(-S * 0.27, S * 0.45, S * 0.055, S * 0.05);
    /* tail */
    c.strokeStyle = pal.dark;
    c.lineWidth = S * 0.07;
    c.beginPath();
    c.moveTo(S * 0.14, S * 0.80);
    c.quadraticCurveTo(S * 0.36, S * 0.86, S * 0.32, S * 0.62);
    c.quadraticCurveTo(S * 0.30, S * 0.50, S * 0.40, S * 0.52);
    c.stroke();
    /* bottom hook (curled legs) */
    c.strokeStyle = pal.hook;
    c.lineWidth = S * 0.13;
    c.beginPath();
    c.arc(0, S * 0.94, S * 0.13, Math.PI * 1.15, Math.PI * 2.35, false);
    c.stroke();
    c.restore();
  }

  function drawBg(c, t, vw, vh, L2) {
    const g = c.createLinearGradient(0, 0, 0, vh);
    g.addColorStop(0, '#8ec8e8'); g.addColorStop(0.55, '#d7eef7'); g.addColorStop(1, '#f3e2b0');
    c.fillStyle = g; c.fillRect(-20, -20, vw + 40, vh + 40);
    /* sun */
    const sx = vw * 0.88, sy = vh * 0.14, sr = Math.min(vw, vh) * 0.08;
    const sg = c.createRadialGradient(sx, sy, sr * 0.3, sx, sy, sr * 1.8);
    sg.addColorStop(0, 'rgba(255,220,80,0.95)'); sg.addColorStop(0.5, 'rgba(255,200,60,0.45)'); sg.addColorStop(1, 'rgba(255,200,60,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(sx, sy, sr * 1.8, 0, TAU); c.fill();
    c.fillStyle = '#ffe27a'; c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill();
    /* clouds */
    c.fillStyle = 'rgba(255,255,255,0.85)';
    const cloud = (x, y, s) => { c.beginPath(); c.arc(x, y, s, 0, TAU); c.arc(x + s * 0.9, y + s * 0.1, s * 0.8, 0, TAU); c.arc(x - s * 0.8, y + s * 0.15, s * 0.7, 0, TAU); c.fill(); };
    cloud((vw * 0.18 + t * 6) % (vw + 160) - 80, vh * 0.16, Math.min(vw, vh) * 0.045);
    cloud((vw * 0.62 + t * 4) % (vw + 160) - 80, vh * 0.11, Math.min(vw, vh) * 0.035);
    /* ground */
    c.fillStyle = '#7cb342';
    c.beginPath(); c.moveTo(-20, L2.ground - vh * 0.04); c.quadraticCurveTo(vw * 0.3, L2.ground - vh * 0.09, vw * 0.55, L2.ground - vh * 0.03); c.quadraticCurveTo(vw * 0.8, L2.ground + vh * 0.01, vw + 20, L2.ground - vh * 0.06); c.lineTo(vw + 20, vh + 20); c.lineTo(-20, vh + 20); c.closePath(); c.fill();
    c.fillStyle = '#689f38';
    c.fillRect(-20, L2.ground, vw + 40, vh);
    /* tree trunk and canopy */
    const tx = L2.trunkX, tb = L2.trunkBase;
    c.fillStyle = '#6d4c2b';
    c.beginPath();
    c.moveTo(tx - vw * 0.03, tb);
    c.lineTo(tx - vw * 0.018, L2.hookY + 10);
    c.quadraticCurveTo(tx, L2.hookY - 20, tx + vw * 0.03, L2.hookY + 8);
    c.lineTo(tx + vw * 0.04, tb);
    c.closePath(); c.fill();
    c.fillStyle = '#5a3a1c';
    c.beginPath(); c.moveTo(tx - vw * 0.008, tb); c.lineTo(tx, L2.hookY + 20); c.lineTo(tx + vw * 0.01, tb); c.closePath(); c.fill();
    /* branch to the hook and a little past it */
    c.strokeStyle = '#6d4c2b';
    c.lineWidth = Math.max(14, Math.min(vw, vh) * 0.028);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(tx + vw * 0.01, L2.hookY + 16);
    c.quadraticCurveTo((tx + L2.hookX) / 2, L2.hookY - 28, L2.hookX + vw * 0.10, L2.hookY + 8);
    c.stroke();
    c.strokeStyle = '#8d6238';
    c.lineWidth = Math.max(6, Math.min(vw, vh) * 0.012);
    c.beginPath();
    c.moveTo(tx + vw * 0.012, L2.hookY + 8);
    c.quadraticCurveTo((tx + L2.hookX) / 2, L2.hookY - 34, L2.hookX + vw * 0.09, L2.hookY + 2);
    c.stroke();
    /* leaves */
    const leaf = (x, y, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, -0.4, 0, TAU); c.fill(); };
    const cs = Math.min(vw, vh);
    leaf(tx - cs * 0.02, L2.hookY - cs * 0.06, cs * 0.09, cs * 0.07, '#43a047');
    leaf(tx + cs * 0.08, L2.hookY - cs * 0.10, cs * 0.11, cs * 0.08, '#2e7d32');
    leaf(tx + cs * 0.04, L2.hookY - cs * 0.02, cs * 0.08, cs * 0.06, '#66bb6a');
    leaf(tx - cs * 0.06, L2.hookY + cs * 0.01, cs * 0.07, cs * 0.05, '#388e3c');
    /* a knot at the hook so the first monkey has a clear place to hang */
    c.fillStyle = '#5a3a1c';
    c.beginPath(); c.arc(L2.hookX, L2.hookY - 2, Math.max(6, cs * 0.01), 0, TAU); c.fill();
  }

  function drawHud(c, vw, vh) {
    const n = hanging.length || (falling.length ? falling.length : 0);
    const label = (hanging.length ? n + (n === 1 ? ' monkey' : ' monkeys') : 'Falling!') + (L.best ? '  ·  Best ' + L.best : '');
    const size = Math.max(22, Math.min(42, vw * 0.028, vh * 0.05));
    c.save();
    c.font = '800 ' + size + 'px system-ui,Segoe UI,sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const x = vw / 2, y = vh - Math.max(36, vh * 0.07);
    c.lineWidth = 8; c.strokeStyle = 'rgba(20,40,10,0.45)'; c.strokeText(label, x, y);
    c.fillStyle = '#fff'; c.fillText(label, x, y);
    c.restore();
  }

  const Monkeys = window.Monkeys = {
    S: L, DEFAULTS,
    stats() { return { count: hanging.length, falling: falling.length, isFalling: falling.length > 0, best: L.best, interval: L.interval, addT, mode: lastMode }; },
    reset() { resetChain(1); lastMode = 'idle'; previewed = false; },
    set(k, v) {
      if (k === 'interval') L.interval = clamp(Math.round(+v || 60), MIN_I, MAX_I);
      else if (k === 'best') L.best = Math.max(0, Math.round(+v || 0));
      save(); if (this._redrawPanel) this._redrawPanel();
    },
    update(dt, loud, sp, mode) {
      dt = Math.min(Math.max(0, dt || 0), 0.2);
      const spd = clamp(sp || 1, 1, 200);
      tAbs += dt;
      mode = mode || 'listening';
      /* a new listening session always starts with one monkey */
      if (mode === 'listening' && lastMode !== 'listening') { resetChain(1); previewed = false; }
      lastMode = mode;
      /* start screen: a short, still-looking chain so the backdrop is not empty */
      if (mode === 'idle') {
        if (!previewed && !falling.length) { resetChain(3); previewed = true; }
        return;
      }
      if (mode === 'paused') return;
      /* falling uses real time so a mid-fall screenshot is possible even with ?speed= */
      if (falling.length) {
        const L2 = layout(lastVw || 1920, lastVh || 1080);
        for (const f of falling) {
          if ((f.delay -= dt) > 0) continue;
          f.vy += 1400 * dt;
          f.x += f.vx * dt; f.y += f.vy * dt; f.ang += f.rv * dt;
        }
        const allGone = falling.every(f => f.y - (f.delay > 0 ? 0 : 0) > (L2.ground + 220) || (f.delay <= 0 && f.y > (lastVh || 1080) + 80));
        const minAge = falling.every(f => f.delay <= 0);
        if (minAge && (allGone || falling.every(f => f.y > (lastVh || 1080) + 40))) {
          falling = []; resetChain(1); needQuiet = true; addT = 0;
        }
        return;
      }
      if (needQuiet) { if (!loud) needQuiet = false; else return; }
      if (loud) { startFall(lastVw, lastVh); return; }
      addT += dt * spd;
      const iv = L.interval;
      while (addT >= iv && hanging.length < MAX_N) { hanging.push(fresh(reduceMotion ? 0 : 0.9)); addT -= iv; noteBest(hanging.length); }
      if (hanging.length >= MAX_N) addT = 0;
    },
    draw(c, t, vw, vh) {
      vw = vw || 1920; vh = vh || 1080; lastVw = vw; lastVh = vh;
      const L2 = layout(vw, vh);
      c.save();
      drawBg(c, t, vw, vh, L2);
      const list = hanging.length ? poses(t, vw, vh) : falling.map(f => f);
      for (const p of list) {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.ang);
        drawMonkey(c, p.pal, p.S);
        c.restore();
      }
      drawHud(c, vw, vh);
      c.restore();
    },
    openPanel() {
      if (panel && panel.isConnected) return;
      const el = UI.el, t = (k, v) => I18N.t(k, v);
      const root = document.getElementById('app');
      panel = el('aside', { id: 'monkeyPanel', role: 'dialog', 'aria-label': t('mkSettings') });
      root.append(panel); draw();
      function draw() {
        const st = panel.querySelector('.lp-body') ? panel.querySelector('.lp-body').scrollTop : 0;
        panel.textContent = '';
        const slider = el('label', { class: 'lp-slide' },
          el('span', { text: 'Add a monkey every' }),
          el('input', { type: 'range', id: 'mk_interval', min: String(MIN_I), max: String(MAX_I), step: '5', value: String(L.interval), oninput: e => Monkeys.set('interval', e.target.value) }),
          el('output', { id: 'mk_intervalOut', text: fmtSec(L.interval) }));
        panel.append(
          el('div', { class: 'lp-head' }, el('h2', { text: '🐒 ' + t('mkSettings') }), el('button', { class: 'lp-x', 'aria-label': t('close'), onclick: () => Monkeys.closePanel() }, '×')),
          el('div', { class: 'lp-body' },
            el('p', { class: 'lp-note', text: 'While the room stays under the noise limit, a new monkey links onto the chain on this timer. If the meter goes over, they all fall and it starts with one again.' }),
            slider,
            el('p', { class: 'lp-note', text: L.best ? ('Best chain so far: ' + L.best + (L.best === 1 ? ' monkey' : ' monkeys') + '.') : 'No best chain yet — it is saved in this browser.' }),
            el('button', { class: 'lp-reset', onclick: () => { L.interval = DEFAULTS.interval; save(); draw(); } }, 'Back to 1 minute')));
        panel.querySelector('.lp-body').scrollTop = st;
      }
      Monkeys._redrawPanel = draw;
    },
    closePanel() { if (panel) { panel.remove(); panel = null; } }
  };
  let panel = null, lastVw = 1920, lastVh = 1080;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel && panel.isConnected) Monkeys.closePanel(); });

  const SVG_MK = '<svg viewBox="0 0 200 160" aria-hidden="true" focusable="false"><rect x="0" y="0" width="200" height="160" fill="none"/><path d="M20 78 Q70 40 150 70 T210 78" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"/><circle cx="96" cy="92" r="18" fill="#c46a2b"/><circle cx="102" cy="96" r="10" fill="#f3d5a4"/><circle cx="98" cy="93" r="2.2" fill="#2a1a10"/><circle cx="108" cy="93" r="2.2" fill="#2a1a10"/><path d="M96 74 q0-16 14-10" fill="none" stroke="#6b2e0e" stroke-width="6" stroke-linecap="round"/><path d="M96 110 q0 16-2 22" fill="none" stroke="#6b2e0e" stroke-width="6" stroke-linecap="round"/><circle cx="94" cy="128" r="16" fill="#a33c1c"/><circle cx="98" cy="131" r="8" fill="#f0c9a0"/></svg>';
  if (window.Hub && !Hub.has('fun', 'monkeys')) {
    Hub.register('fun', { id: 'monkeys', name: () => I18N.t('mkName'), blurb: () => I18N.t('mkBlurb'), icon: SVG_MK, open() { App.openFun('monkeys'); } });
  }
})();

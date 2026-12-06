/* Fun scene: a glowing LAVA LAMP, all drawn in code (canvas). No images, nothing downloaded.
   Quiet room  -> the wax heats up, rises, stretches, merges, splits and floats around (metaballs).
   Loud room   -> the wax slowly cools, sinks and settles into a puddle at the bottom, the glow dims a little.
   Quiet again -> it warms up and starts rising again. No score, no needle, no red, nothing recorded.
   Colors are customizable (see Lava.openPanel) and saved in this browser (localStorage key qw:lava). */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const TAU = Math.PI * 2;
  const KEY = 'qw:lava';

  /* ---------- look presets (big swatches in the panel) ---------- */
  const PRESETS = [
    { id: 'sunset',  name: 'Sunset',       wax1: '#ff4e50', wax2: '#ffb347', liquid: '#3b0a45', glow: '#ff7a3d' },
    { id: 'ocean',   name: 'Ocean',        wax1: '#19d3da', wax2: '#3b82f6', liquid: '#04243f', glow: '#22b8ff' },
    { id: 'toxic',   name: 'Toxic Glow',   wax1: '#b6ff00', wax2: '#22ff88', liquid: '#0b2a0f', glow: '#7dff2a' },
    { id: 'cotton',  name: 'Cotton Candy', wax1: '#ff9ad5', wax2: '#9ad7ff', liquid: '#3a2a5c', glow: '#ffa6e6' },
    { id: 'galaxy',  name: 'Galaxy',       wax1: '#8a5cff', wax2: '#ff4fd8', liquid: '#0a0630', glow: '#6a5cff' },
    { id: 'fire',    name: 'Fire',         wax1: '#ff3b00', wax2: '#ffd000', liquid: '#2a0500', glow: '#ff5a00' },
    { id: 'rainbow', name: 'Rainbow',      wax1: '#ff4e50', wax2: '#4facfe', liquid: '#120a2e', glow: '#ff7ad9', rainbow: true }
  ];
  const DEFAULTS = { preset: 'sunset', rainbow: false, wax1: '#ff4e50', wax2: '#ffb347', liquid: '#3b0a45', glow: '#ff7a3d', sparkle: true, glowStr: 70, size: 50, count: 8 };

  function load() {
    let o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    const s = Object.assign({}, DEFAULTS, o);
    for (const k of ['wax1', 'wax2', 'liquid', 'glow']) if (!/^#[0-9a-f]{6}$/i.test(s[k])) s[k] = DEFAULTS[k];
    s.glowStr = clamp(+s.glowStr || 0, 0, 100); s.size = clamp(+s.size || 0, 0, 100); s.count = clamp(Math.round(+s.count || 8), 4, 14);
    s.sparkle = !!s.sparkle; s.rainbow = !!s.rainbow;
    return s;
  }
  const L = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch (e) {} }

  /* ---------- color helpers ---------- */
  function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgb2hex(r, g, b) { return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
  function hsl2rgb(h, s, l) {   // h 0-360, s/l 0-1
    h = ((h % 360) + 360) % 360; const a = s * Math.min(l, 1 - l);
    const f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }
  const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const css = (c, a) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a == null ? 1 : a})`;

  /* the colors actually used this frame (rainbow mode slowly cycles hues) */
  const COL = { w1: [255, 80, 80], w2: [255, 180, 70], liq: [60, 10, 70], glow: [255, 120, 60] };
  function updateColors(t) {
    if (L.rainbow) {
      const h = (t * 4) % 360;   // full cycle in 90 s
      COL.w1 = hsl2rgb(h, 0.95, 0.58); COL.w2 = hsl2rgb(h + 70, 0.95, 0.6);
      COL.liq = hsl2rgb(h + 190, 0.65, 0.1); COL.glow = hsl2rgb(h, 1, 0.62);
    } else { COL.w1 = hex2rgb(L.wax1); COL.w2 = hex2rgb(L.wax2); COL.liq = hex2rgb(L.liquid); COL.glow = hex2rgb(L.glow); }
  }

  /* ---------- timing (easy to tune) ----------
     heat is 0 (cold solid puddle) to 1 (fully active). It GROWS only with continuous quiet and FALLS while the room is loud.
       0 - 0.45  slow soft glow and a gentle wobble of the wax
       0.45-LIFT_START the wax softens and heaves
       LIFT_START - 1   blobs lift off and start to rise (staggered)
     So with WARM_SECONDS = 10 the first blobs start rising within about 8 to 10 s and the lamp is fully lively at 10 s.
     A short noise spike only cools a little; it takes a long stretch of real loudness to settle back to a puddle.
     ?warm=3 (seconds) in the URL shortens the warm-up for testing/demos. */
  const WARM_SECONDS = 10;        // continuous quiet needed to go from cold wax to rising blobs (must stay 8-12)
  const COOL_SECONDS = 30;        // continuous loud noise needed to go from fully active back to the cold puddle (24-36)
  const LIFT_START = 0.25;        // heat at which blobs begin to lift off
  let warmSeconds = WARM_SECONDS;
  try { const w = parseFloat(new URLSearchParams(location.search).get('warm')); if (isFinite(w) && w > 0) warmSeconds = clamp(w, 0.2, 600); } catch (e) {}

  /* ---------- lamp geometry (design coordinates; draw() scales the whole lamp to fill the screen) ---------- */
  const CX = 960, GTOP = 170, GBOT = 905, HW_TOP = 185, HW_BOT = 320, FLOOR_Y = 1068, BASE_HW = 400;
  const DESIGN_TOP = 26, DESIGN_BOT = 1074, DESIGN_HALF_W = BASE_HW + 2, HS = (GBOT - GTOP) / 640;
  const hwAt = y => lerp(HW_TOP, HW_BOT, clamp((y - GTOP) / (GBOT - GTOP), 0, 1));
  function glassPath(c, inset) {
    inset = inset || 0; const ht = HW_TOP - inset, hb = HW_BOT - inset, g = GBOT - inset;
    c.beginPath(); c.moveTo(CX - ht, GTOP + inset); c.lineTo(CX - hb, g - 22); c.quadraticCurveTo(CX - hb, g, CX - hb + 24, g);
    c.lineTo(CX + hb - 24, g); c.quadraticCurveTo(CX + hb, g, CX + hb, g - 22); c.lineTo(CX + ht, GTOP + inset); c.closePath();
  }

  /* ---------- the wax blobs ---------- */
  const CELL = 3, X0 = CX - HW_BOT - 6, Y0 = GTOP - 6, GW = Math.ceil((2 * HW_BOT + 12) / CELL), GH = Math.ceil((GBOT - GTOP + 12) / CELL);
  const T_ISO = 0.28, SUPPORT = 1 / Math.sqrt(1 - Math.cbrt(T_ISO));   // support radius = SUPPORT * visible radius
  const F = new Float32Array(GW * GH), AR = new Float32Array(GW * GH), AG = new Float32Array(GW * GH), AB = new Float32Array(GW * GH);
  const fc = document.createElement('canvas'); fc.width = GW; fc.height = GH;
  const fctx = fc.getContext('2d'), img = fctx.createImageData(GW, GH);
  const BASE_R = [58, 40, 50, 34, 62, 44, 36, 52, 30, 46, 40, 56, 34, 48].map(r => r * 1.4);   // base blob radii (px); count slider uses the first N
  const WAX_BUDGET = 62000;   // cap on the sum of squared blob radii (default 8 blobs at 50% size is about 48000)
  let blobs = [], heat = 0, simT = 0, warmed = false;
  const sizeScale = () => 0.7 + L.size / 100 * 0.9;
  const smoothstep = smooth;
  /* how "ready" the wax is to rise (0 cold ... 1 rising). Hysteresis: it takes the full warm-up to start, but once warm it only settles as heat really falls */
  function readiness() { const up = smooth(LIFT_START, 0.7, heat); const hold = warmed ? smooth(0.1, 0.7, heat) : 0; return Math.max(up, hold); }
  function makeBlob(i) {
    const r0 = BASE_R[i % BASE_R.length];
    return { x: CX + (Math.random() - 0.5) * 300, y: GBOT - 40 - Math.random() * 30, vx: 0, vy: 0, r0, r: r0, temp: 0,
      hs: 0.65 + Math.random() * 0.7, ph: Math.random() * TAU, mix: Math.random(), mixPh: Math.random() * TAU, stretch: 1 };
  }
  function syncCount() { while (blobs.length < L.count) blobs.push(makeBlob(blobs.length)); if (blobs.length > L.count) blobs.length = L.count; }

  function physics(h, tt) {
    let sumR2 = 0; for (const q of blobs) sumR2 += q.r0 * q.r0;
    const sc = Math.min(sizeScale(), Math.sqrt(WAX_BUDGET / (sumR2 || 1))), rdy = readiness(), soft = smooth(0.45, 0.85, heat), wob = smooth(0.05, 0.45, heat) * (1 - rdy);
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i]; b.r = b.r0 * sc * (1 + (0.025 + 0.05 * wob + 0.04 * rdy) * Math.sin(tt * (0.5 + 0.4 * wob) + b.ph));
      const yn = clamp((b.y - GTOP) / (GBOT - GTOP), 0, 1);
      const heating = rdy * b.hs * 0.5 * smooth(0.55, 0.92, yn);
      const cooling = b.temp * (0.008 + 0.16 * Math.pow(1 - yn, 3) + 0.55 * (1 - rdy));
      b.temp = clamp(b.temp + (heating - cooling) * h, 0, 1);
      const warmT = Math.min(0.42, 0.4 * soft * b.hs) * (1 - rdy);   // while warming up the wax only gets soft, it stays below the lift-off temperature
      if (b.temp < warmT) b.temp += (warmT - b.temp) * Math.min(1, h * 1.2);
      const bigger = (0.8 + 0.4 * (b.r0 / 60)) * HS;
      let ay = -(b.temp - 0.48) * 150 * bigger;
      // soft wax heaves a little before lift-off (the "wobble")
      ay += wob * Math.sin(tt * 0.9 + b.ph * 1.7) * 26 * HS;
      let ax = Math.sin(tt * 0.35 + b.ph) * 10 * (1 + 2 * wob) + Math.sin(tt * 0.13 + b.ph * 2.3) * 8 - (b.x - CX) * 0.12 * b.temp;
      b.vx += ax * h; b.vy += ay * h;
      const drag = Math.exp(-1.7 * h); b.vx *= drag; b.vy *= drag;
    }
    for (let i = 0; i < blobs.length; i++) for (let j = i + 1; j < blobs.length; j++) {
      const a = blobs[i], b = blobs[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01; const rr = a.r + b.r;
      const cold = 1 - (a.temp + b.temp) / 2, minD = rr * (0.28 + 0.3 * cold * (1 - 0.35 * soft));
      if (cold < 0.5 && d < rr * 1.1 && d > rr * 0.45) {   // warm blobs attract a little so they merge, stretch and split again
        const f = 9 * h; a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f;
      }
      if (d < minD) {   // cool blobs pile up instead of sitting on one spot
        const push = (minD - d) * 0.5; if (Math.abs(dx) < 1) dx = (i % 2 ? 1 : -1) * 1; const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
      }
      if (cold > 0.5 && d < minD * 1.6) { const s = Math.sign(dx) || 1, f = 90 * cold * h; a.vx -= s * f; b.vx += s * f; }
    }
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i]; b.x += b.vx * h; b.y += b.vy * h;
      const sp = Math.abs(b.vy); b.stretch += (1 + Math.min(0.7, sp / 70) - b.stretch) * Math.min(1, h * 3);
      const lim = Math.max(10, hwAt(b.y) - b.r * 0.78);
      if (b.x < CX - lim) { b.x = CX - lim; b.vx = Math.abs(b.vx) * 0.2; } else if (b.x > CX + lim) { b.x = CX + lim; b.vx = -Math.abs(b.vx) * 0.2; }
      const fl = GBOT - b.r * 0.55; if (b.y > fl) { b.y = fl; b.vy = 0; b.vx *= 0.9; }
      const tp = GTOP + b.r * 0.7; if (b.y < tp) { b.y = tp; b.vy = 0; }
    }
  }

  /* where the lamp sits on a viewport of vw x vh CSS pixels: scale s, and the screen position of design (0,0) */
  function layoutFor(vw, vh) {
    const topM = vw < 1100 ? clamp(vh * 0.105, 70, 124) : clamp(vh * 0.07, 40, 66), botM = 6, availH = vh - topM - botM;   // narrow screens wrap the top bar onto two rows
    const s = Math.min(availH / (DESIGN_BOT - DESIGN_TOP), vw * 0.97 / (2 * DESIGN_HALF_W));
    return { s, topM, ox: vw / 2 - s * CX, oy: topM + (availH - s * (DESIGN_BOT - DESIGN_TOP)) / 2 - s * DESIGN_TOP };
  }

  /* ---------- glitter ---------- */
  const glit = []; for (let i = 0; i < 110; i++) glit.push({ x: CX + (Math.random() - 0.5) * 520, y: GTOP + 10 + Math.random() * (GBOT - GTOP - 20), ph: Math.random() * TAU, sz: 2.8 + Math.random() * 4.2, sp: 4 + Math.random() * 12 });

  /* ---------- the Lava object ---------- */
  const Lava = window.Lava = {
    S: L, presets: PRESETS, DEFAULTS,
    get heat() { return heat; },
    /* test/debug: where is the wax? 0 = bottom, 1 = top */
    stats() { const ys = blobs.map(b => 1 - (b.y - GTOP) / (GBOT - GTOP)); return { heat, n: blobs.length, meanY: ys.reduce((a, b) => a + b, 0) / (ys.length || 1), maxY: Math.max(...ys), minY: Math.min(...ys), ys, temps: blobs.map(b => b.temp) }; },
    /* lamp extents in CSS pixels for a viewport (cap tip to base bottom, widest point of the base) */
    layout(vw, vh) { const L2 = layoutFor(vw, vh); return { scale: L2.s, top: L2.oy + DESIGN_TOP * L2.s, bottom: L2.oy + DESIGN_BOT * L2.s, left: vw / 2 - DESIGN_HALF_W * L2.s, right: vw / 2 + DESIGN_HALF_W * L2.s, topMargin: L2.topM }; },
    reset() { blobs = []; syncCount(); heat = 0; warmed = false; },
    /* test/tuning */
    CONST: { WARM_SECONDS, COOL_SECONDS, LIFT_START },
    get warmSeconds() { return warmSeconds; },
    get warmed() { return warmed; },
    get ready() { return readiness(); },
    setHeat(v) { heat = clamp(v, 0, 1); warmed = heat >= 0.999 ? true : (heat <= 0.04 ? false : warmed); },
    /* dt real seconds; loud = engine.tooLoud; sp = demo speed; mode: 'listening' (default) | 'paused' (heat holds) | 'idle' (not listening: slowly cools) */
    update(dt, loud, sp, mode) {
      dt = Math.min(dt, 0.1); const spd = clamp(sp || 1, 1, 200), phys = clamp(sp || 1, 1, 6); syncCount(); mode = mode || 'listening';
      if (mode === 'listening') heat += (loud ? -dt / COOL_SECONDS : dt / warmSeconds) * spd;
      else if (mode === 'idle') heat -= dt / COOL_SECONDS * spd;
      heat = clamp(heat, 0, 1); if (heat >= 0.999) warmed = true; else if (heat <= 0.04) warmed = false;
      const total = dt * phys, n = Math.max(1, Math.ceil(total / (1 / 60))), h = total / n;
      for (let i = 0; i < n; i++) { simT += h; physics(h, simT); }
      const act = 0.12 + 0.88 * readiness();
      for (const p of glit) { p.y -= p.sp * act * total * 0.6; if (p.y < GTOP + 8) p.y += GBOT - GTOP - 16; }
    },
    setPreset(id) {
      const p = PRESETS.find(x => x.id === id); if (!p) return;
      L.preset = id; L.rainbow = !!p.rainbow; L.wax1 = p.wax1; L.wax2 = p.wax2; L.liquid = p.liquid; L.glow = p.glow; save();
    },
    setColor(k, v) { L[k] = v; L.rainbow = false; L.preset = 'custom'; save(); },
    set(k, v) { L[k] = v; save(); if (k === 'count') syncCount(); },
    /* effective colors (hex) as drawn right now */
    currentColors() { return { w1: rgb2hex(...COL.w1), w2: rgb2hex(...COL.w2), liq: rgb2hex(...COL.liq), glow: rgb2hex(...COL.glow) }; },

    /* c: 2D context in CSS pixels; vw/vh: the viewport size. The lamp is scaled to fill the screen height (minus a small top margin
       so the top bar does not cover it) and as much width as fits; the room glow, table and sparkles scale with it. */
    draw(c, t, vw, vh) {
      if (!blobs.length) syncCount();
      updateColors(t); vw = vw || 1920; vh = vh || 1080;
      const { s, ox, oy } = layoutFor(vw, vh);
      const gs = (0.15 + L.glowStr / 100 * 0.95) * (0.25 + 0.75 * smooth(0, 0.75, heat));   // cold wax = dim glow, warming = brighter
      const dark = mixc(COL.glow, [0, 0, 0], 0.93), liq = COL.liq;
      c.save();
      /* room (screen space) */
      c.fillStyle = css(dark); c.fillRect(-60, -60, vw + 120, vh + 120);
      const rr = Math.max(vw, vh) * 0.78, cy = oy + 560 * s;
      let g = c.createRadialGradient(vw / 2, cy, 40 * s, vw / 2, cy, rr);
      g.addColorStop(0, css(COL.glow, clamp(0.5 * gs, 0, 0.9))); g.addColorStop(0.45, css(COL.glow, clamp(0.17 * gs, 0, 0.5))); g.addColorStop(1, css(COL.glow, 0));
      c.fillStyle = g; c.fillRect(-60, -60, vw + 120, vh + 120);
      const tY = oy + FLOOR_Y * s;   // table top
      if (tY < vh + 10) {
        g = c.createLinearGradient(0, tY, 0, Math.max(vh, tY + 4)); g.addColorStop(0, css(mixc(COL.glow, [10, 8, 14], 0.8))); g.addColorStop(1, 'rgba(6,5,10,1)');
        c.fillStyle = g; c.fillRect(-60, tY, vw + 120, vh - tY + 60);
      }
      c.save(); c.translate(vw / 2, tY + 4 * s); c.scale(1, 0.14); g = c.createRadialGradient(0, 0, 0, 0, 0, 760 * s);
      g.addColorStop(0, css(COL.glow, clamp(0.75 * gs, 0, 0.95))); g.addColorStop(1, css(COL.glow, 0)); c.fillStyle = g; c.fillRect(-800 * s, -800 * s, 1600 * s, 1600 * s); c.restore();
      c.translate(ox, oy); c.scale(s, s);   // from here on: lamp design coordinates

      /* glass interior */
      c.save(); glassPath(c); c.clip();
      g = c.createLinearGradient(0, GTOP, 0, GBOT);
      g.addColorStop(0, css(mixc(liq, [0, 0, 0], 0.35))); g.addColorStop(0.7, css(liq)); g.addColorStop(1, css(mixc(liq, COL.glow, 0.45 * clamp(gs, 0, 1))));
      c.fillStyle = g; c.fillRect(CX - HW_BOT - 20, GTOP - 10, 2 * HW_BOT + 40, GBOT - GTOP + 20);
      // bulb light from the bottom
      g = c.createRadialGradient(CX, GBOT + 10, 10, CX, GBOT + 10, 600);
      g.addColorStop(0, css(COL.glow, clamp(0.85 * gs, 0, 1))); g.addColorStop(0.5, css(COL.glow, clamp(0.28 * gs, 0, 0.6))); g.addColorStop(1, css(COL.glow, 0));
      c.fillStyle = g; c.fillRect(CX - HW_BOT - 20, GTOP, 2 * HW_BOT + 40, GBOT - GTOP + 20);

      /* wax: metaball field */
      this._field(t);
      const wx0 = X0, wy0 = Y0, ww = GW * CELL, hh = GH * CELL;
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.drawImage(fc, wx0, wy0, ww, hh);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = clamp(0.07 * gs, 0, 0.2); c.drawImage(fc, wx0, wy0, ww, hh);   // makes the wax glow
      c.globalAlpha = 1;
      for (const b of blobs) {   // soft halo around each blob
        const col = mixc(COL.w1, COL.w2, b.mix), r = b.r * 2.3;
        const rg = c.createRadialGradient(b.x, b.y, b.r * 0.3, b.x, b.y, r);
        rg.addColorStop(0, css(col, clamp(0.14 * gs * (0.3 + 0.7 * b.temp), 0, 0.3))); rg.addColorStop(1, css(col, 0));
        c.fillStyle = rg; c.fillRect(b.x - r, b.y - r, r * 2, r * 2);
      }
      /* sparkle / glitter */
      if (L.sparkle) {
        const vis = 0.15 + 0.85 * smooth(0, 0.8, heat);
        for (const p of glit) {
          const wob = Math.sin(t * 0.4 + p.ph) * 14;
          const yy = p.y, xx = CX + (p.x - CX) * (hwAt(yy) / HW_BOT) + wob * 0.3;
          const ci = Math.floor((xx - X0) / CELL), cj = Math.floor((yy - Y0) / CELL);
          const inWax = ci >= 0 && cj >= 0 && ci < GW && cj < GH && F[cj * GW + ci] > T_ISO;
          const tw = Math.pow(0.5 + 0.5 * Math.sin(t * (2 + p.sz * 0.4) + p.ph * 3), 3);
          const a = (inWax ? 0.9 : 0.4) * tw * vis; if (a < 0.03) continue;
          const s = p.sz * (inWax ? 1.4 : 1);
          c.fillStyle = inWax ? `rgba(255,255,255,${a})` : css(mixc(COL.glow, [255, 255, 255], 0.6), a);
          c.beginPath(); c.moveTo(xx, yy - s * 2.2); c.lineTo(xx + s * 0.55, yy); c.lineTo(xx, yy + s * 2.2); c.lineTo(xx - s * 0.55, yy);
          c.moveTo(xx - s * 2.2, yy); c.lineTo(xx, yy - s * 0.55); c.lineTo(xx + s * 2.2, yy); c.lineTo(xx, yy + s * 0.55); c.fill();
        }
      }
      c.globalCompositeOperation = 'source-over';
      c.restore();

      /* glass shine */
      c.save(); glassPath(c, 2);
      c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 6; c.stroke();
      c.clip();
      g = c.createLinearGradient(0, GTOP, 0, GBOT); g.addColorStop(0, 'rgba(255,255,255,0.26)'); g.addColorStop(1, 'rgba(255,255,255,0.05)');
      c.fillStyle = g; c.beginPath(); c.moveTo(CX - HW_TOP + 22, GTOP + 14); c.lineTo(CX - HW_TOP + 52, GTOP + 14); c.lineTo(CX - HW_BOT + 72, GBOT - 56); c.lineTo(CX - HW_BOT + 34, GBOT - 56); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.10)'; c.beginPath(); c.moveTo(CX + HW_TOP - 26, GTOP + 14); c.lineTo(CX + HW_TOP - 14, GTOP + 14); c.lineTo(CX + HW_BOT - 26, GBOT - 56); c.lineTo(CX + HW_BOT - 40, GBOT - 56); c.closePath(); c.fill();
      c.restore();

      /* metal base and top cap (tinted by the glow color) */
      const metal = (x0, x1) => { const m = c.createLinearGradient(x0, 0, x1, 0); const tint = mixc([120, 120, 130], COL.glow, 0.25);
        m.addColorStop(0, css(mixc(tint, [0, 0, 0], 0.75))); m.addColorStop(0.28, css(mixc(tint, [255, 255, 255], 0.25))); m.addColorStop(0.55, css(mixc(tint, [0, 0, 0], 0.5))); m.addColorStop(1, css(mixc(tint, [0, 0, 0], 0.85))); return m; };
      const bw = HW_BOT + 12;
      c.fillStyle = metal(CX - BASE_HW, CX + BASE_HW);
      c.beginPath(); c.moveTo(CX - bw, GBOT - 4); c.quadraticCurveTo(CX - bw - 12, GBOT + 70, CX - BASE_HW, FLOOR_Y); c.lineTo(CX + BASE_HW, FLOOR_Y); c.quadraticCurveTo(CX + bw + 12, GBOT + 70, CX + bw, GBOT - 4); c.closePath(); c.fill();
      c.fillStyle = metal(CX - bw - 4, CX + bw + 4); c.beginPath(); c.moveTo(CX - bw - 2, GBOT - 10); c.lineTo(CX + bw + 2, GBOT - 10); c.lineTo(CX + bw + 4, GBOT + 30); c.lineTo(CX - bw - 4, GBOT + 30); c.closePath(); c.fill();
      c.fillStyle = css(COL.glow, clamp(0.55 * gs, 0, 0.9)); c.fillRect(CX - bw, GBOT - 10, 2 * bw, 5);   // light leaking from the bulb
      c.fillStyle = metal(CX - 200, CX + 200);
      c.beginPath(); c.moveTo(CX - HW_TOP - 10, GTOP + 8); c.lineTo(CX - HW_TOP - 10, GTOP - 24); c.quadraticCurveTo(CX - 150, GTOP - 50, CX - 58, GTOP - 104); c.lineTo(CX + 58, GTOP - 104); c.quadraticCurveTo(CX + 150, GTOP - 50, CX + HW_TOP + 10, GTOP - 24); c.lineTo(CX + HW_TOP + 10, GTOP + 8); c.closePath(); c.fill();
      c.beginPath(); c.arc(CX, GTOP - 122, 26, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(CX - 8, GTOP - 130, 7, 0, TAU); c.fill();
      c.restore();
    },

    /* fills F/AR/AG/AB and paints the field canvas */
    _field(t) {
      F.fill(0); AR.fill(0); AG.fill(0); AB.fill(0);
      for (const b of blobs) {
        b.mix = clamp(0.5 + 0.5 * Math.sin(t * 0.05 + b.mixPh) * 1.2 + (b.y - GTOP) / (GBOT - GTOP) * 0.0, 0, 1);
        const col = mixc(COL.w1, COL.w2, b.mix), bright = 0.62 + 0.38 * b.temp;
        const cr = col[0] * bright, cg = col[1] * bright, cb = col[2] * bright;
        const sq = Math.sqrt(b.stretch), R = b.r * SUPPORT, Rx = R / sq, Ry = R * sq, R2 = R * R;
        const cx0 = Math.max(0, Math.floor((b.x - Rx - X0) / CELL)), cx1 = Math.min(GW - 1, Math.ceil((b.x + Rx - X0) / CELL));
        const cy0 = Math.max(0, Math.floor((b.y - Ry - Y0) / CELL)), cy1 = Math.min(GH - 1, Math.ceil((b.y + Ry - Y0) / CELL));
        for (let cy = cy0; cy <= cy1; cy++) {
          const dy = ((Y0 + (cy + 0.5) * CELL) - b.y) / sq, dy2 = dy * dy;
          for (let cx = cx0; cx <= cx1; cx++) {
            const dx = ((X0 + (cx + 0.5) * CELL) - b.x) * sq, q = (dx * dx + dy2) / R2;
            if (q >= 1) continue; const u = 1 - q, f = u * u * u, i = cy * GW + cx;
            F[i] += f; AR[i] += f * cr; AG[i] += f * cg; AB[i] += f * cb;
          }
        }
      }
      const d = img.data, lo = T_ISO - 0.04, hi = T_ISO + 0.05, hot = heat;
      for (let i = 0, p = 0; i < F.length; i++, p += 4) {
        const f = F[i];
        if (f < lo) { d[p + 3] = 0; continue; }
        const a = smooth(lo, hi, f), core = smooth(T_ISO, T_ISO * 3.4, f), shade = 0.8 + 0.3 * core, inv = 1 / f, lift = 14 * core * hot;
        d[p] = Math.min(255, AR[i] * inv * shade + lift); d[p + 1] = Math.min(255, AG[i] * inv * shade + lift); d[p + 2] = Math.min(255, AB[i] * inv * shade + lift); d[p + 3] = a * 255;
      }
      fctx.putImageData(img, 0, 0);
    }
  };

  /* ---------- color / look panel (live preview: the lamp behind it changes as you pick) ---------- */
  let panel = null;
  function swatchBg(p) {
    const w1 = p.wax1, w2 = p.wax2;
    if (p.rainbow) return 'radial-gradient(circle at 32% 72%,#ff4e50 0 17%,transparent 19%),radial-gradient(circle at 66% 40%,#ffd000 0 14%,transparent 16%),radial-gradient(circle at 40% 24%,#4facfe 0 11%,transparent 13%),linear-gradient(135deg,#ff4e50,#ffd000,#2cdc7c,#4facfe,#a45cff)';
    return `radial-gradient(circle at 32% 74%,${w1} 0 18%,transparent 20%),radial-gradient(circle at 66% 42%,${w2} 0 15%,transparent 17%),radial-gradient(circle at 40% 22%,${w1} 0 10%,transparent 12%),radial-gradient(circle at 50% 100%,${p.glow}88,transparent 70%),${p.liquid}`;
  }
  Lava.openPanel = function () {
    if (panel && panel.isConnected) return;
    const el = UI.el, t = (k, v) => I18N.t(k, v);
    const root = document.getElementById('app');
    panel = el('aside', { id: 'lavaPanel', role: 'dialog', 'aria-label': t('lampColors') });
    root.append(panel); root.classList.add('lava-open'); draw();
    setTimeout(() => { const x = panel && panel.querySelector('.lp-x'); x && x.focus(); }, 30);
    function draw() {
      const st = panel.querySelector('.lp-body') ? panel.querySelector('.lp-body').scrollTop : 0;
      panel.textContent = '';
      const cur = Lava.currentColors();
      const sw = PRESETS.map(p => el('button', { class: 'lp-swatch' + (L.preset === p.id ? ' on' : ''), 'data-preset': p.id, 'aria-pressed': String(L.preset === p.id), onclick: () => { Lava.setPreset(p.id); draw(); } },
        el('span', { class: 'lp-art', style: 'background:' + swatchBg(p) }), el('span', { class: 'lp-name', text: (L.preset === p.id ? '✓ ' : '') + p.name })));
      const colorRow = (k, label) => {
        const inp = el('input', { type: 'color', id: 'lp_' + k, value: L.rainbow ? cur[{ wax1: 'w1', wax2: 'w2', liquid: 'liq', glow: 'glow' }[k]] : L[k], 'aria-label': label,
          oninput: e => { Lava.setColor(k, e.target.value); markCustom(); } });
        return el('label', { class: 'lp-color' }, el('span', { text: label }), inp);
      };
      function markCustom() { panel.querySelectorAll('.lp-swatch').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); b.querySelector('.lp-name').textContent = PRESETS.find(p => p.id === b.dataset.preset).name; }); const cu = panel.querySelector('#lpCustom'); if (cu) cu.hidden = false; }
      const slider = (k, label, min, max, fmt) => {
        const out = el('output', { text: fmt(L[k]) }), r = el('input', { type: 'range', id: 'lp_' + k, min, max, step: 1, value: L[k], 'aria-label': label, oninput: e => { Lava.set(k, +e.target.value); out.textContent = fmt(+e.target.value); } });
        return el('div', { class: 'lp-slide' }, el('span', { text: label }), r, out);
      };
      const spark = el('label', { class: 'lp-switch' }, el('input', { type: 'checkbox', id: 'lp_sparkle', checked: L.sparkle ? 'checked' : null, onchange: e => Lava.set('sparkle', e.target.checked) }), el('span', { text: '✨ ' + 'Sparkle' }));
      panel.append(
        el('div', { class: 'lp-head' }, el('h2', { text: '🎨 ' + t('lampColors') }), el('button', { class: 'lp-x', 'aria-label': t('close'), onclick: () => Lava.closePanel() }, '×')),
        el('div', { class: 'lp-body' },
          el('h3', { text: 'Pick a look' }), el('div', { class: 'lp-swatches' }, sw),
          el('p', { id: 'lpCustom', class: 'lp-custom', hidden: L.preset === 'custom' ? null : true, text: 'Your own colors' }),
          el('h3', { text: 'Make your own' }),
          colorRow('wax1', 'Wax color 1'), colorRow('wax2', 'Wax color 2'), colorRow('liquid', 'Liquid color'), colorRow('glow', 'Room glow'),
          L.rainbow ? el('p', { class: 'lp-note', text: 'Rainbow is on. Pick a color to switch it off.' }) : null,
          el('h3', { text: 'Fine tune' }), spark,
          slider('glowStr', 'Glow', 0, 100, v => v + '%'), slider('size', 'Blob size', 0, 100, v => v + '%'), slider('count', 'Blobs', 4, 14, v => String(v)),
          el('button', { class: 'lp-reset', onclick: () => { Object.assign(L, DEFAULTS); save(); syncCount(); draw(); } }, 'Reset to Sunset')));
      panel.querySelector('.lp-body').scrollTop = st;
    }
    Lava._redrawPanel = draw;
  };
  Lava.closePanel = function () { if (panel) { panel.remove(); panel = null; } const a = document.getElementById('app'); a && a.classList.remove('lava-open'); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel && panel.isConnected) Lava.closePanel(); });
  function mod(a, n) { return ((a % n) + n) % n; }
  syncCount();
})();

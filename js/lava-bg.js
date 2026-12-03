/* Site-wide Lava Lamp theme background.
   Same color presets and sliders as Quiet Time's lamp (qw:lava), stored in ma:settings:v1.lava.
   Physics and metaball rendering follow quiet-water/js/lava.js: a wax pool at the bottom heats,
   stretches, pinches off into blobs that rise, merge and split with gooey blending, cool near the
   top, and sink back into the pool. Drawn as a full-page field (no lamp glass or repeating icons).
   Low CPU: capped field resolution, 30fps, paused when the tab is hidden, still if reduced-motion.
   Shortcuts: ?lavaSeed=7&lavaSpeed=8&lavaT=0  (seeded start; lavaT skips the live pre-warm). */
(function () {
  'use strict';
  var KEY = 'ma:settings:v1';
  var PRESETS = [
    { id: 'sunset',  name: 'Sunset',       wax1: '#ff4e50', wax2: '#ffb347', liquid: '#3b0a45', glow: '#ff7a3d' },
    { id: 'ocean',   name: 'Ocean',        wax1: '#19d3da', wax2: '#3b82f6', liquid: '#04243f', glow: '#22b8ff' },
    { id: 'toxic',   name: 'Toxic Glow',   wax1: '#b6ff00', wax2: '#22ff88', liquid: '#0b2a0f', glow: '#7dff2a' },
    { id: 'cotton',  name: 'Cotton Candy', wax1: '#ff9ad5', wax2: '#9ad7ff', liquid: '#3a2a5c', glow: '#ffa6e6' },
    { id: 'galaxy',  name: 'Galaxy',       wax1: '#8a5cff', wax2: '#ff4fd8', liquid: '#0a0630', glow: '#6a5cff' },
    { id: 'fire',    name: 'Fire',         wax1: '#ff3b00', wax2: '#ffd000', liquid: '#2a0500', glow: '#ff5a00' },
    { id: 'rainbow', name: 'Rainbow',      wax1: '#ff4e50', wax2: '#4facfe', liquid: '#120a2e', glow: '#ff7ad9', rainbow: true }
  ];
  var DEFAULTS = { preset: 'sunset', rainbow: false, wax1: '#ff4e50', wax2: '#ffb347', liquid: '#3b0a45', glow: '#ff7a3d', sparkle: true, glowStr: 70, size: 50, count: 8, speed: 50, heat: 90 };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function hex2rgb(h) { var n = parseInt(String(h).slice(1), 16); if (!isFinite(n)) return [255, 80, 80]; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgb2hex(r, g, b) { return '#' + [r, g, b].map(function (v) { return clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0'); }).join(''); }
  function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360; var a = s * Math.min(l, 1 - l);
    var f = function (n) { var k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }
  function mixc(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function css(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a == null ? 1 : a) + ')'; }
  function reduced() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function themeIsLava() { return window.MATheme && MATheme.get() === 'lava'; }
  function fxOn() { return !window.MATheme || MATheme.fxOn(); }
  function mulberry32(a) {
    return function () { var t = a += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  var params = {};
  try { params = Object.fromEntries(new URLSearchParams(location.search).entries()); } catch (e) { params = {}; }
  var urlSeed = parseInt(params.lavaSeed, 10);
  var urlSpeed = parseFloat(params.lavaSpeed);
  var urlT = params.lavaT;
  var seed0 = isFinite(urlSeed) ? urlSeed : 1;
  var rng = mulberry32(seed0);
  function rand() { return rng(); }

  function normalize(o) {
    var s = Object.assign({}, DEFAULTS, o && typeof o === 'object' ? o : {});
    ['wax1', 'wax2', 'liquid', 'glow'].forEach(function (k) { if (!/^#[0-9a-f]{6}$/i.test(s[k])) s[k] = DEFAULTS[k]; });
    s.glowStr = clamp(+s.glowStr || 0, 0, 100); s.size = clamp(+s.size || 0, 0, 100);
    s.count = clamp(Math.round(+s.count || 8), 4, 14);
    s.speed = clamp(+s.speed || 0, 0, 100); s.heat = clamp(+s.heat || 0, 0, 100);
    s.sparkle = !!s.sparkle; s.rainbow = !!s.rainbow;
    if (s.preset && s.preset !== 'custom' && !PRESETS.some(function (p) { return p.id === s.preset; })) s.preset = 'sunset';
    return s;
  }
  function read() {
    var raw = {}; try { raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { raw = {}; }
    return normalize(raw.lava);
  }
  function write(L) {
    var raw = {}; try { raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { raw = {}; }
    raw.v = 1; raw.lava = L;
    try { localStorage.setItem(KEY, JSON.stringify(raw)); } catch (e) {}
  }
  var L = read();

  /* Design space (same idea as Quiet Time's lamp, stretched to fill the page — no glass). */
  var TAU = Math.PI * 2;
  var CX = 960, GTOP = 70, GBOT = 1010, HW_TOP = 900, HW_BOT = 940, DESIGN_W = 1920, DESIGN_H = 1080;
  var hwAt = function (y) { return lerp(HW_TOP, HW_BOT, clamp((y - GTOP) / (GBOT - GTOP), 0, 1)); };
  var CELL = 8, X0 = CX - HW_BOT - 8, Y0 = GTOP - 8;
  var GW = Math.ceil((2 * HW_BOT + 16) / CELL), GH = Math.ceil((GBOT - GTOP + 16) / CELL);
  var T_ISO = 0.28, SUPPORT = 1 / Math.sqrt(1 - Math.cbrt(T_ISO));
  var F = new Float32Array(GW * GH), AR = new Float32Array(GW * GH), AG = new Float32Array(GW * GH), AB = new Float32Array(GW * GH);
  var fc = document.createElement('canvas'); fc.width = GW; fc.height = GH;
  var fctx = fc.getContext('2d', { willReadFrequently: true }), img = fctx.createImageData(GW, GH);
  var BASE_R = [58, 40, 50, 34, 62, 44, 36, 52, 30, 46, 40, 56, 34, 48].map(function (r) { return r * 1.7; });
  var WAX_BUDGET = 160000;
  var LIFT_START = 0.9;
  var HS = (GBOT - GTOP) / 640;

  var cv, ctx, raf = 0, last = 0, acc = 0, looping = false, fieldDirty = true;
  var blobs = [], glit = [], heat = 0, simT = 0, warmed = false, prewarmed = false;
  var POOL = { x: CX, y: GBOT - 28, r: 200, r0: 200, stretch: 0.5, temp: 0.2, mix: 0.45, mixPh: 1.1 };
  var COL = { w1: [255, 80, 80], w2: [255, 180, 70], liq: [60, 10, 70], glow: [255, 120, 60] };
  var sizeScale = function () { return 0.7 + L.size / 100 * 0.9; };
  function readiness() { var up = smooth(LIFT_START, 1, heat); var hold = warmed ? smooth(0.1, 0.7, heat) : 0; return Math.max(up, hold); }
  function targetHeat() { return L.heat / 100; }
  function speedMul() {
    var slider = 0.2 + L.speed / 100 * 2.8;
    var u = isFinite(urlSpeed) && urlSpeed > 0 ? clamp(urlSpeed, 0.1, 200) : 1;
    return slider * u;
  }

  function updateColors(t) {
    if (L.rainbow) {
      var h = (t * 4) % 360;
      COL.w1 = hsl2rgb(h, 0.95, 0.58); COL.w2 = hsl2rgb(h + 70, 0.95, 0.6);
      COL.liq = hsl2rgb(h + 190, 0.65, 0.1); COL.glow = hsl2rgb(h, 1, 0.62);
    } else { COL.w1 = hex2rgb(L.wax1); COL.w2 = hex2rgb(L.wax2); COL.liq = hex2rgb(L.liquid); COL.glow = hex2rgb(L.glow); }
  }
  function applyLiquidBg() {
    if (!themeIsLava()) return;
    document.documentElement.style.setProperty('--lava-liquid', L.rainbow ? css(COL.liq, 1) : L.liquid);
  }

  function makeBlob(i) {
    var r0 = BASE_R[i % BASE_R.length];
    return { x: CX + (rand() - 0.5) * (HW_BOT * 1.4), y: GBOT - 50 - rand() * 40, vx: 0, vy: 0, r0: r0, r: r0, temp: 0,
      hs: 0.65 + rand() * 0.7, ph: rand() * TAU, mix: rand(), mixPh: rand() * TAU, stretch: 1 };
  }
  function syncCount() { while (blobs.length < L.count) blobs.push(makeBlob(blobs.length)); if (blobs.length > L.count) blobs.length = L.count; }
  function makeGlit() {
    glit = [];
    for (var i = 0; i < 36; i++) glit.push({ x: CX + (rand() - 0.5) * 1700, y: GTOP + 10 + rand() * (GBOT - GTOP - 20), ph: rand() * TAU, sz: 2.2 + rand() * 3.4, sp: 4 + rand() * 12 });
  }

  function physics(h, tt) {
    var sumR2 = 0, q, i, j;
    for (i = 0; i < blobs.length; i++) { q = blobs[i]; sumR2 += q.r0 * q.r0; }
    var sc = Math.min(sizeScale(), Math.sqrt(WAX_BUDGET / (sumR2 || 1))), rdy = readiness(), soft = smooth(0.45, 0.85, heat), wob = smooth(0.05, 0.45, heat) * (1 - rdy);
    for (i = 0; i < blobs.length; i++) {
      var b = blobs[i];
      b.r = b.r0 * sc * (1 + (0.025 + 0.05 * wob + 0.04 * rdy) * Math.sin(tt * (0.5 + 0.4 * wob) + b.ph));
      var yn = clamp((b.y - GTOP) / (GBOT - GTOP), 0, 1);
      var heating = rdy * b.hs * 0.5 * smooth(0.55, 0.92, yn);
      var cooling = b.temp * (0.008 + 0.16 * Math.pow(1 - yn, 3) + 0.55 * (1 - rdy));
      b.temp = clamp(b.temp + (heating - cooling) * h, 0, 1);
      var warmT = Math.min(0.42, 0.4 * soft * b.hs) * (1 - rdy);
      if (b.temp < warmT) b.temp += (warmT - b.temp) * Math.min(1, h * 1.2);
      var bigger = (0.8 + 0.4 * (b.r0 / 60)) * HS;
      var ay = -(b.temp - 0.48) * 150 * bigger;
      ay += wob * Math.sin(tt * 0.9 + b.ph * 1.7) * 26 * HS;
      var ax = Math.sin(tt * 0.35 + b.ph) * 10 * (1 + 2 * wob) + Math.sin(tt * 0.13 + b.ph * 2.3) * 8 - (b.x - CX) * 0.12 * b.temp;
      b.vx += ax * h; b.vy += ay * h;
      var drag = Math.exp(-1.7 * h); b.vx *= drag; b.vy *= drag;
    }
    for (i = 0; i < blobs.length; i++) for (j = i + 1; j < blobs.length; j++) {
      var a = blobs[i], b2 = blobs[j], dx = b2.x - a.x, dy = b2.y - a.y, d = Math.hypot(dx, dy) || 0.01, rr = a.r + b2.r;
      var cold = 1 - (a.temp + b2.temp) / 2, minD = rr * (0.28 + 0.3 * cold * (1 - 0.35 * soft));
      if (cold < 0.5 && d < rr * 1.1 && d > rr * 0.45) {
        var f = 9 * h; a.vx += dx / d * f; a.vy += dy / d * f; b2.vx -= dx / d * f; b2.vy -= dy / d * f;
      }
      if (d < minD) {
        var push = (minD - d) * 0.5; if (Math.abs(dx) < 1) dx = (i % 2 ? 1 : -1) * 1; var ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push; b2.x += ux * push; b2.y += uy * push;
      }
      if (cold > 0.5 && d < minD * 1.6) { var sg = Math.sign(dx) || 1, f2 = 90 * cold * h; a.vx -= sg * f2; b2.vx += sg * f2; }
    }
    for (i = 0; i < blobs.length; i++) {
      var b3 = blobs[i]; b3.x += b3.vx * h; b3.y += b3.vy * h;
      var sp = Math.abs(b3.vy); b3.stretch += (1 + Math.min(0.7, sp / 70) - b3.stretch) * Math.min(1, h * 3);
      var lim = Math.max(10, hwAt(b3.y) - b3.r * 0.78);
      if (b3.x < CX - lim) { b3.x = CX - lim; b3.vx = Math.abs(b3.vx) * 0.2; } else if (b3.x > CX + lim) { b3.x = CX + lim; b3.vx = -Math.abs(b3.vx) * 0.2; }
      var fl = GBOT - b3.r * 0.55; if (b3.y > fl) { b3.y = fl; b3.vy = 0; b3.vx *= 0.9; }
      var tp = GTOP + b3.r * 0.7; if (b3.y < tp) { b3.y = tp; b3.vy = 0; }
    }
    fieldDirty = true;
  }

  function stepSim(dt, raw) {
    dt = Math.min(dt, 0.1); syncCount();
    heat += (targetHeat() - heat) * Math.min(1, dt * 3);
    if (Math.abs(targetHeat() - heat) < 0.01) heat = targetHeat();
    heat = clamp(heat, 0, 1); if (heat >= LIFT_START) warmed = true; else if (heat <= 0.04) warmed = false;
    var total = dt * (raw ? 1 : speedMul()), n = Math.max(1, Math.ceil(total / (1 / 60))), h = total / n;
    for (var i = 0; i < n; i++) { simT += h; physics(h, simT); }
    var act = 0.12 + 0.88 * readiness();
    for (var p = 0; p < glit.length; p++) { glit[p].y -= glit[p].sp * act * total * 0.6; if (glit[p].y < GTOP + 8) glit[p].y += GBOT - GTOP - 16; }
  }

  function splat(b, t, cr, cg, cb) {
    var sq = Math.sqrt(b.stretch || 1), R = b.r * SUPPORT, Rx = R / sq, Ry = R * sq, R2 = R * R;
    var cx0 = Math.max(0, Math.floor((b.x - Rx - X0) / CELL)), cx1 = Math.min(GW - 1, Math.ceil((b.x + Rx - X0) / CELL));
    var cy0 = Math.max(0, Math.floor((b.y - Ry - Y0) / CELL)), cy1 = Math.min(GH - 1, Math.ceil((b.y + Ry - Y0) / CELL));
    for (var cy = cy0; cy <= cy1; cy++) {
      var dy = ((Y0 + (cy + 0.5) * CELL) - b.y) / sq, dy2 = dy * dy;
      for (var cx = cx0; cx <= cx1; cx++) {
        var dx = ((X0 + (cx + 0.5) * CELL) - b.x) * sq, q = (dx * dx + dy2) / R2;
        if (q >= 1) continue; var u = 1 - q, f = u * u * u, i = cy * GW + cx;
        F[i] += f; AR[i] += f * cr; AG[i] += f * cg; AB[i] += f * cb;
      }
    }
  }
  function buildField(t) {
    F.fill(0); AR.fill(0); AG.fill(0); AB.fill(0);
    var psc = sizeScale();
    POOL.r = POOL.r0 * psc * (0.92 + 0.08 * Math.sin(t * 0.35));
    POOL.x = CX + Math.sin(t * 0.21) * 40;
    POOL.y = GBOT - 28 - 10 * readiness();
    POOL.temp = 0.15 + 0.2 * heat;
    var pcol = mixc(COL.w1, COL.w2, 0.35 + 0.2 * heat), pbr = 0.62 + 0.38 * POOL.temp;
    splat(POOL, t, pcol[0] * pbr, pcol[1] * pbr, pcol[2] * pbr);
    for (var bi = 0; bi < blobs.length; bi++) {
      var b = blobs[bi];
      b.mix = clamp(0.5 + 0.5 * Math.sin(t * 0.05 + b.mixPh) * 1.2, 0, 1);
      var col = mixc(COL.w1, COL.w2, b.mix), bright = 0.62 + 0.38 * b.temp;
      splat(b, t, col[0] * bright, col[1] * bright, col[2] * bright);
    }
    var d = img.data, lo = T_ISO - 0.04, hi = T_ISO + 0.05, hot = heat;
    for (var i = 0, p = 0; i < F.length; i++, p += 4) {
      var f = F[i];
      if (f < lo) { d[p + 3] = 0; continue; }
      var a = smooth(lo, hi, f), core = smooth(T_ISO, T_ISO * 3.4, f), shade = 0.8 + 0.3 * core, inv = 1 / f, lift = 14 * core * hot;
      d[p] = Math.min(255, AR[i] * inv * shade + lift); d[p + 1] = Math.min(255, AG[i] * inv * shade + lift); d[p + 2] = Math.min(255, AB[i] * inv * shade + lift); d[p + 3] = a * 255;
    }
    fctx.putImageData(img, 0, 0);
    fieldDirty = false;
  }

  function visualCount() {
    if (fieldDirty) { updateColors(simT); buildField(simT); }
    var seen = new Uint8Array(GW * GH), n = 0, stack = [];
    for (var i = 0; i < F.length; i++) {
      if (F[i] <= T_ISO || seen[i]) continue;
      n++; stack.length = 0; stack.push(i); seen[i] = 1;
      while (stack.length) {
        var k = stack.pop(), x = k % GW, y = (k / GW) | 0;
        var nb = [k + 1, k - 1, k + GW, k - GW];
        for (var t = 0; t < 4; t++) {
          var j = nb[t], nx = j % GW, ny = (j / GW) | 0;
          if (j < 0 || j >= F.length) continue;
          if (t < 2 && ny !== y) continue;
          if (!seen[j] && F[j] > T_ISO) { seen[j] = 1; stack.push(j); }
        }
      }
    }
    return n;
  }
  function hasPool() {
    if (fieldDirty) { updateColors(simT); buildField(simT); }
    var y0 = Math.floor(GH * 0.82), cols = 0, x, y;
    for (x = 0; x < GW; x++) {
      for (y = y0; y < GH; y++) { if (F[y * GW + x] > T_ISO) { cols++; break; } }
    }
    return cols / GW >= 0.28;
  }

  function size() {
    if (!cv) return;
    var dpr = 1;
    var w = innerWidth, h = innerHeight;
    cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function ensure() {
    if (cv && cv.parentNode) return;
    cv = document.createElement('canvas');
    cv.id = 'lavaFx'; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    ctx = cv.getContext('2d', { alpha: false });
    size();
  }
  function destroy() {
    stop();
    if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
    cv = ctx = null;
    document.documentElement.style.removeProperty('--lava-liquid');
  }

  function draw() {
    if (!ctx || !cv) return;
    var w = innerWidth, h = innerHeight;
    updateColors(simT);
    applyLiquidBg();
    if (!blobs.length) syncCount();
    if (fieldDirty) buildField(simT);
    var gs = (0.15 + L.glowStr / 100 * 0.95) * (0.25 + 0.75 * smooth(0, 0.75, heat));
    ctx.fillStyle = css(COL.liq, 1); ctx.fillRect(0, 0, w, h);
    var g = ctx.createRadialGradient(w * 0.5, h * 0.92, 8, w * 0.5, h * 0.55, Math.max(w, h) * 0.8);
    g.addColorStop(0, css(COL.glow, clamp(0.7 * gs, 0, 0.9)));
    g.addColorStop(0.45, css(COL.glow, clamp(0.22 * gs, 0, 0.5)));
    g.addColorStop(1, css(COL.liq, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var sx = w / DESIGN_W, sy = h / DESIGN_H;
    ctx.save();
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fc, X0, Y0, GW * CELL, GH * CELL);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(0.07 * gs, 0, 0.2);
    ctx.drawImage(fc, X0, Y0, GW * CELL, GH * CELL);
    ctx.globalAlpha = 1;
    for (var i = 0; i < blobs.length; i++) {
      var b = blobs[i], col = mixc(COL.w1, COL.w2, b.mix), r = b.r * 2.3;
      var rg = ctx.createRadialGradient(b.x, b.y, b.r * 0.3, b.x, b.y, r);
      rg.addColorStop(0, css(col, clamp(0.14 * gs * (0.3 + 0.7 * b.temp), 0, 0.3))); rg.addColorStop(1, css(col, 0));
      ctx.fillStyle = rg; ctx.fillRect(b.x - r, b.y - r, r * 2, r * 2);
    }
    if (L.sparkle) {
      var vis = 0.15 + 0.85 * smooth(0, 0.8, heat);
      for (var p = 0; p < glit.length; p++) {
        var s = glit[p], wob = Math.sin(simT * 0.4 + s.ph) * 14;
        var yy = s.y, xx = CX + (s.x - CX) * (hwAt(yy) / HW_BOT) + wob * 0.3;
        var ci = Math.floor((xx - X0) / CELL), cj = Math.floor((yy - Y0) / CELL);
        var inWax = ci >= 0 && cj >= 0 && ci < GW && cj < GH && F[cj * GW + ci] > T_ISO;
        var tw = Math.pow(0.5 + 0.5 * Math.sin(simT * (2 + s.sz * 0.4) + s.ph * 3), 3);
        var a = (inWax ? 0.9 : 0.4) * tw * vis; if (a < 0.03) continue;
        var sz = s.sz * (inWax ? 1.4 : 1);
        ctx.fillStyle = inWax ? 'rgba(255,255,255,' + a + ')' : css(mixc(COL.glow, [255, 255, 255], 0.6), a);
        ctx.beginPath(); ctx.moveTo(xx, yy - sz * 2.2); ctx.lineTo(xx + sz * 0.55, yy); ctx.lineTo(xx, yy + sz * 2.2); ctx.lineTo(xx - sz * 0.55, yy);
        ctx.moveTo(xx - sz * 2.2, yy); ctx.lineTo(xx, yy - sz * 0.55); ctx.lineTo(xx + sz * 2.2, yy); ctx.lineTo(xx, yy + sz * 0.55); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    /* restore identity after setTransform inside the scaled block */
    var dpr = 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function loop(now) {
    raf = 0;
    if (!looping) return;
    if (!last) last = now;
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    acc += dt;
    if (acc >= 1 / 30) {
      if (!reduced()) stepSim(acc);
      acc = 0;
      draw();
    }
    if (looping && !document.hidden && !reduced()) raf = requestAnimationFrame(loop);
  }
  function resetSim(opts) {
    opts = opts || {};
    stopRAF();
    rng = mulberry32((opts.seed != null ? opts.seed : seed0) >>> 0 || 1);
    blobs = []; glit = []; simT = 0; warmed = false; prewarmed = false; fieldDirty = true;
    heat = opts.heat != null ? clamp(opts.heat, 0, 1) : 0;
    syncCount(); makeGlit();
  }
  function advance(seconds) {
    stopRAF();
    var left = Math.max(0, +seconds || 0);
    while (left > 0.0001) { var step = Math.min(0.05, left); stepSim(step, true); left -= step; }
    fieldDirty = true; if (cv) draw();
  }
  function start() {
    if (!themeIsLava() || !fxOn()) { destroy(); return; }
    ensure();
    if (!blobs.length) { resetSim({ heat: 0 }); }
    updateColors(simT); applyLiquidBg();
    /* Live pages pre-warm so the lamp is already alive; tests/screenshots pass ?lavaT=0 (or call resetSim). */
    var wantT = urlT != null && urlT !== '' && isFinite(parseFloat(urlT)) ? Math.max(0, parseFloat(urlT)) : null;
    if (wantT != null && !prewarmed) { resetSim({ heat: 0 }); heat = 0; advance(wantT); prewarmed = true; }
    else if (wantT == null && !prewarmed && !reduced()) { heat = targetHeat(); warmed = heat >= 0.9; advance(22); prewarmed = true; }
    else if (reduced() && !prewarmed) { heat = targetHeat(); warmed = heat >= 0.9; advance(12); prewarmed = true; }
    looping = true; last = 0; acc = 0;
    if (reduced() || document.hidden) { draw(); stopRAF(); }
    else if (!raf) raf = requestAnimationFrame(loop);
  }
  function stopRAF() { looping = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  function stop() { stopRAF(); }

  function sync() {
    L = read();
    if (themeIsLava() && fxOn()) start(); else destroy();
  }

  function set(k, v) {
    if (k === 'sparkle') L.sparkle = !!v;
    else if (k === 'rainbow') L.rainbow = !!v;
    else if (k === 'preset') return setPreset(v);
    else L[k] = v;
    if (['wax1', 'wax2', 'liquid', 'glow'].indexOf(k) >= 0) { L.preset = 'custom'; L.rainbow = false; }
    L = normalize(L); write(L); syncCount(); fieldDirty = true; if (cv) draw();
    try { document.dispatchEvent(new CustomEvent('ma:lava')); } catch (e) {}
    return L;
  }
  function setPreset(id) {
    var p = PRESETS.filter(function (x) { return x.id === id; })[0]; if (!p) return L;
    L.preset = p.id; L.wax1 = p.wax1; L.wax2 = p.wax2; L.liquid = p.liquid; L.glow = p.glow; L.rainbow = !!p.rainbow;
    L = normalize(L); write(L); fieldDirty = true; if (cv) draw();
    try { document.dispatchEvent(new CustomEvent('ma:lava')); } catch (e) {}
    return L;
  }
  function reset() { L = normalize(DEFAULTS); write(L); resetSim({ heat: 0 }); if (cv) draw(); try { document.dispatchEvent(new CustomEvent('ma:lava')); } catch (e) {} return L; }

  window.MALavaBg = {
    PRESETS: PRESETS, DEFAULTS: DEFAULTS,
    settings: function () { return Object.assign({}, L); },
    colors: function () { updateColors(simT); return { w1: rgb2hex(COL.w1[0], COL.w1[1], COL.w1[2]), w2: rgb2hex(COL.w2[0], COL.w2[1], COL.w2[2]), liq: rgb2hex(COL.liq[0], COL.liq[1], COL.liq[2]), glow: rgb2hex(COL.glow[0], COL.glow[1], COL.glow[2]) }; },
    set: set, setPreset: setPreset, reset: reset,
    sync: sync, start: start, resetSim: resetSim, advance: advance,
    time: function () { return simT; },
    heat: function () { return heat; },
    stats: function () {
      var ys = blobs.map(function (b) { return 1 - (b.y - GTOP) / (GBOT - GTOP); });
      return { heat: heat, n: blobs.length, meanY: ys.reduce(function (a, b) { return a + b; }, 0) / (ys.length || 1), maxY: ys.length ? Math.max.apply(null, ys) : 0, minY: ys.length ? Math.min.apply(null, ys) : 0, temps: blobs.map(function (b) { return b.temp; }), visual: visualCount(), pool: hasPool(), t: simT };
    },
    visualCount: visualCount, hasPool: hasPool,
    mode: function () { if (!themeIsLava() || !fxOn() || !cv) return 'off'; return reduced() ? 'lava-static' : 'lava'; },
    running: function () { return looping && !document.hidden && !reduced(); },
    positions: function () { return blobs.map(function (b) { return { x: b.x / DESIGN_W, y: (b.y - GTOP) / (GBOT - GTOP), temp: b.temp, kind: b.y > GBOT - b.r * 1.2 ? 'pool' : 'blob' }; }); }
  };

  window.addEventListener('resize', function () { if (cv) { size(); draw(); } });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stopRAF(); else if (themeIsLava() && fxOn()) start(); });
  document.addEventListener('ma:theme', sync);
  window.addEventListener('storage', function (e) { if (e.key === KEY) sync(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync);
  else sync();
})();

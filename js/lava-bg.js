/* Site-wide Lava Lamp theme background. Same color presets and sliders as Quiet Time's lamp (qw:lava),
   but settings live in ma:settings:v1.lava so the two can be customized separately.
   Low CPU: soft gradient blobs (not the lamp metaball field), paused when the tab is hidden, still if reduced-motion. */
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
  function hex2rgb(h) { var n = parseInt(String(h).slice(1), 16); if (!isFinite(n)) return [255, 80, 80]; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgb2hex(r, g, b) { return '#' + [r, g, b].map(function (v) { return clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0'); }).join(''); }
  function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360; var a = s * Math.min(l, 1 - l);
    var f = function (n) { var k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }
  function css(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a == null ? 1 : a) + ')'; }
  function reduced() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function themeIsLava() { return window.MATheme && MATheme.get() === 'lava'; }
  function fxOn() { return !window.MATheme || MATheme.fxOn(); }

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

  var cv, ctx, raf = 0, last = 0, elapsed = 0, blobs = [], glints = [], looping = false;
  var COL = { w1: [255, 80, 80], w2: [255, 180, 70], liq: [60, 10, 70], glow: [255, 120, 60] };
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
    return { i: i, x: 0.2 + (i * 0.13) % 0.6, y: 0.55 + (i % 5) * 0.08, r: 0.08 + (i % 4) * 0.02, vx: (i % 2 ? 1 : -1) * 0.015, ph: i * 1.3, wax: i % 2 };
  }
  function syncBlobs() {
    while (blobs.length < L.count) blobs.push(makeBlob(blobs.length));
    if (blobs.length > L.count) blobs.length = L.count;
  }
  function size() {
    if (!cv) return;
    var dpr = Math.min(1.5, window.devicePixelRatio || 1);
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
    cv = ctx = null; blobs = []; glints = [];
    document.documentElement.style.removeProperty('--lava-liquid');
  }

  function step(dt) {
    var heat = L.heat / 100, spd = 0.25 + L.speed / 100 * 1.5;
    syncBlobs();
    blobs.forEach(function (b, i) {
      var wob = Math.sin(elapsed * (0.4 + i * 0.05) + b.ph);
      b.x += b.vx * dt * spd * 0.15;
      if (b.x < 0.08 || b.x > 0.92) b.vx *= -1;
      b.x = clamp(b.x, 0.06, 0.94);
      /* heat 0: sit in a puddle near the bottom; heat 1: drift up and down the screen */
      var rest = 0.82 + (i % 3) * 0.04;
      var travel = 0.18 + (i * 0.07) % 0.5;
      var osc = 0.5 + 0.5 * Math.sin(elapsed * 0.35 * spd + b.ph);
      var target = lerp(rest, 0.15 + travel * osc, heat);
      b.y += (target - b.y) * Math.min(1, dt * (0.3 + spd * 0.4));
      b.y += wob * 0.004 * spd;
    });
  }
  function draw() {
    if (!ctx || !cv) return;
    var w = innerWidth, h = innerHeight;
    updateColors(elapsed);
    applyLiquidBg();
    ctx.fillStyle = css(COL.liq, 1); ctx.fillRect(0, 0, w, h);
    var glowA = 0.15 + (L.glowStr / 100) * 0.45;
    var g = ctx.createRadialGradient(w * 0.5, h * 0.55, 10, w * 0.5, h * 0.4, Math.max(w, h) * 0.7);
    g.addColorStop(0, css(COL.glow, glowA)); g.addColorStop(1, css(COL.liq, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var scale = 0.55 + L.size / 100 * 0.9;
    syncBlobs();
    blobs.forEach(function (b) {
      var col = b.wax ? COL.w2 : COL.w1;
      var R = Math.min(w, h) * b.r * scale;
      var x = b.x * w, y = b.y * h;
      var rg = ctx.createRadialGradient(x - R * 0.2, y - R * 0.25, R * 0.1, x, y, R);
      rg.addColorStop(0, css([Math.min(255, col[0] + 40), Math.min(255, col[1] + 40), Math.min(255, col[2] + 20)], 0.92));
      rg.addColorStop(0.55, css(col, 0.75));
      rg.addColorStop(1, css(col, 0));
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
    });
    if (L.sparkle) {
      if (!glints.length) for (var i = 0; i < 24; i++) glints.push({ x: Math.random(), y: 0.15 + Math.random() * 0.7, ph: Math.random() * 10, sz: 1.2 + Math.random() * 2.2 });
      glints.forEach(function (s) {
        var a = 0.15 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 2 + s.ph));
        ctx.fillStyle = 'rgba(255,255,255,' + a + ')';
        ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.sz, 0, Math.PI * 2); ctx.fill();
      });
    }
  }
  function loop(now) {
    raf = 0;
    if (!looping) return;
    if (!last) last = now;
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    elapsed += dt;
    if (!reduced()) step(dt);
    draw();
    if (looping && !document.hidden && !reduced()) raf = requestAnimationFrame(loop);
  }
  function start() {
    if (!themeIsLava() || !fxOn()) { destroy(); return; }
    ensure(); syncBlobs(); updateColors(elapsed); applyLiquidBg();
    looping = true; last = 0;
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
    L = normalize(L); write(L); syncBlobs(); if (cv) draw();
    try { document.dispatchEvent(new CustomEvent('ma:lava')); } catch (e) {}
    return L;
  }
  function setPreset(id) {
    var p = PRESETS.filter(function (x) { return x.id === id; })[0]; if (!p) return L;
    L.preset = p.id; L.wax1 = p.wax1; L.wax2 = p.wax2; L.liquid = p.liquid; L.glow = p.glow; L.rainbow = !!p.rainbow;
    L = normalize(L); write(L); if (cv) draw();
    try { document.dispatchEvent(new CustomEvent('ma:lava')); } catch (e) {}
    return L;
  }
  function reset() { L = normalize(DEFAULTS); write(L); syncBlobs(); if (cv) draw(); try { document.dispatchEvent(new CustomEvent('ma:lava')); } catch (e) {} return L; }

  window.MALavaBg = {
    PRESETS: PRESETS, DEFAULTS: DEFAULTS,
    settings: function () { return Object.assign({}, L); },
    colors: function () { updateColors(elapsed); return { w1: rgb2hex(COL.w1[0], COL.w1[1], COL.w1[2]), w2: rgb2hex(COL.w2[0], COL.w2[1], COL.w2[2]), liq: rgb2hex(COL.liq[0], COL.liq[1], COL.liq[2]), glow: rgb2hex(COL.glow[0], COL.glow[1], COL.glow[2]) }; },
    set: set, setPreset: setPreset, reset: reset,
    sync: sync, start: start,
    mode: function () { if (!themeIsLava() || !fxOn() || !cv) return 'off'; return reduced() ? 'lava-static' : 'lava'; },
    running: function () { return looping && !document.hidden && !reduced(); },
    positions: function () { return blobs.map(function (b) { return { x: b.x, y: b.y, kind: 'blob' }; }); }
  };

  window.addEventListener('resize', function () { if (cv) { size(); draw(); } });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stopRAF(); else if (themeIsLava() && fxOn()) start(); });
  document.addEventListener('ma:theme', sync);
  window.addEventListener('storage', function (e) { if (e.key === KEY) sync(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync);
  else sync();
})();

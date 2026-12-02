/* Winter snow: falling flakes + a soft cap that builds up on widget tops.
   Only runs for the Winter theme when the Snow effect setting is on. */
(function () {
  'use strict';
  var cv, ctx, raf = 0, flakes = [], elapsed = 0, last = 0, looping = false, lastCaps = [];
  var MAX_FLAKES = 64, CAP_MAX = 13, CAP_MS = 110000;   // cap grows to ~13px over ~2 minutes
  var land = {};   // extra height per card key, from flakes that landed

  function reduced() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function presenting() { return document.body && document.body.classList.contains('present'); }
  function on() { return window.MATheme && MATheme.get() === 'winter' && MATheme.snowOn(); }
  function staticOnly() { return reduced(); }   // Present mode keeps falling snow; only reduced-motion is static

  function px(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function cards() {
    var list = [], nodes = document.querySelectorAll('#grid > .card:not(.card-header), .cdp-card, .clock');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i], r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      var cs = getComputedStyle(el);
      var k = el.classList.contains('clock') ? 'clock' : (el.getAttribute('data-id') || ('i' + i));
      list.push({
        x: r.left, y: r.top, w: r.width, h: r.height, k: k,
        radiusL: Math.max(0, px(cs.borderTopLeftRadius)),
        radiusR: Math.max(0, px(cs.borderTopRightRadius)),
        borderTop: Math.max(0, px(cs.borderTopWidth))
      });
    }
    return list;
  }
  /* same inset for the clock and every widget: sit on the top edge, inside the rounded corners */
  function capInset(c, side) {
    var r = side === 'R' ? c.radiusR : c.radiusL;
    return Math.min(Math.max(r * 0.72, 6), c.w / 3);
  }
  function capH(k) {
    var base = Math.min(CAP_MAX, (elapsed / CAP_MS) * CAP_MAX);
    if (staticOnly()) base = Math.min(7, Math.max(base, 5));   // a light dusting, no animation
    return Math.min(CAP_MAX, base + (land[k] || 0));
  }

  function ensure() {
    if (cv && cv.parentNode) return;
    cv = document.createElement('canvas');
    cv.id = 'snowFx'; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    ctx = cv.getContext('2d', { alpha: true });
    size();
  }
  function size() {
    if (!cv) return;
    var dpr = Math.min(1.5, window.devicePixelRatio || 1);
    var w = innerWidth, h = innerHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function remove() {
    stopLoop();
    if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
    cv = ctx = null; flakes = []; elapsed = 0; last = 0; land = {};
  }

  function seedFlakes(n) {
    flakes = [];
    for (var i = 0; i < n; i++) flakes.push(makeFlake(true));
  }
  function makeFlake(anywhere) {
    var roll = Math.random(), r, v, glow, a;
    if (roll < 0.5) { r = 1.7 + Math.random() * 1.2; v = 26 + Math.random() * 22; glow = 3.2; a = 0.82; }
    else if (roll < 0.84) { r = 2.8 + Math.random() * 1.5; v = 18 + Math.random() * 16; glow = 5.5; a = 0.92; }
    else { r = 4.2 + Math.random() * 2.2; v = 12 + Math.random() * 12; glow = 8; a = 0.98; }
    return {
      x: Math.random() * innerWidth,
      y: anywhere ? Math.random() * innerHeight : -8 - Math.random() * 50,
      r: r, v: v, glow: glow, a: a,
      drift: (Math.random() - 0.5) * 16,
      ph: Math.random() * Math.PI * 2,
      freq: 0.55 + Math.random() * 1.1
    };
  }
  function overCard(list, x, y) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return c;
    }
    return null;
  }

  function drawCaps(list) {
    lastCaps = [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i], h = capH(c.k); if (h < 0.8) continue;
      var seed = 0;
      for (var s = 0; s < c.k.length; s++) seed = (seed * 33 + c.k.charCodeAt(s)) % 1000;
      var insetL = capInset(c, 'L'), insetR = capInset(c, 'R');
      var x = c.x + insetL, y = c.y, w = Math.max(8, c.w - insetL - insetR);
      var top = y + Math.min(2, Math.max(1, c.borderTop * 0.35)), ridge = 0;
      var n = Math.max(5, Math.round(w / 16)), pts = [];
      for (var j = 0; j <= n; j++) {
        var tt = j / n;
        var bump = Math.sin(tt * Math.PI) * h;
        var lump = Math.sin(tt * 7.2 + seed) * h * 0.3 + Math.sin(tt * 15.5 + seed * 0.7) * h * 0.14;
        var py = top - bump - lump;
        pts.push({ x: x + tt * w, y: py });
        if (top - py > ridge) ridge = top - py;
      }
      function capPath() {
        ctx.beginPath();
        ctx.moveTo(x, top);
        for (var j = 0; j < pts.length; j++) ctx.lineTo(pts[j].x, pts[j].y);
        ctx.lineTo(x + w, top);
        ctx.closePath();
      }
      lastCaps.push({ k: c.k, x: x, y: top - ridge, w: w, boxX: c.x, boxY: c.y, boxW: c.w, insetL: insetL, insetR: insetR, radiusL: c.radiusL, radiusR: c.radiusR });
      // clip to the box's width so the contact shadow cannot stick out past the sides
      ctx.save();
      ctx.beginPath();
      ctx.rect(c.x, c.y - 60, c.w, 60 + Math.max(c.borderTop, 8) + 2);
      ctx.clip();
      // soft contact shadow where the cap meets the box
      ctx.save();
      capPath();
      ctx.shadowColor = 'rgba(15, 30, 55, 0.35)';
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fill();
      ctx.restore();
      // the cap itself: opaque/bright at the lumpy ridge, feathered and slightly translucent at the bottom
      capPath();
      var g = ctx.createLinearGradient(0, top - ridge, 0, top + 1);
      g.addColorStop(0, 'rgba(255,255,255,0.98)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.88)');
      g.addColorStop(0.82, 'rgba(255,255,255,0.4)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }
  }
  function drawFlakes(list, dt) {
    var tsec = elapsed / 1000;
    for (var i = flakes.length - 1; i >= 0; i--) {
      var f = flakes[i];
      f.x += (f.drift + Math.sin(tsec * f.freq + f.ph) * 14) * dt;
      f.y += f.v * dt;
      if (f.x < -8) f.x = innerWidth + 4; else if (f.x > innerWidth + 8) f.x = -4;
      var hit = overCard(list, f.x, f.y);
      if (hit && f.y >= hit.y - 2) {
        if (f.y <= hit.y + 10) { land[hit.k] = Math.min(4, (land[hit.k] || 0) + 0.12); }
        flakes[i] = makeFlake(false);
        continue;
      }
      if (f.y > innerHeight + 8) { flakes[i] = makeFlake(false); continue; }
      if (hit) continue;   // flake is over a card interior or the clock face: skip so text stays clear
      ctx.beginPath();
      ctx.fillStyle = 'rgba(220,240,255,' + (f.a * 0.35) + ')';
      ctx.arc(f.x, f.y, f.r + f.glow, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,255,255,' + f.a + ')';
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function frame(now) {
    if (!looping) return;
    var dt = last ? Math.min(0.048, (now - last) / 1000) : 0.016;
    if (last) elapsed += Math.min(48, now - last);
    last = now;
    if (!ctx) { looping = false; return; }
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    var list = cards();
    drawCaps(list);
    if (!staticOnly()) drawFlakes(list, dt);
    raf = requestAnimationFrame(frame);
  }
  function startLoop() {
    if (looping) return;
    looping = true; last = 0;
    raf = requestAnimationFrame(frame);
  }
  function stopLoop() {
    looping = false; last = 0;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function sync() {
    if (!on()) { remove(); return; }
    ensure();
    cv.setAttribute('data-snow', staticOnly() ? 'static' : 'falling');
    if (staticOnly()) {
      stopLoop();
      if (!elapsed) elapsed = CAP_MS;   // show a modest cap right away
      size();
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      drawCaps(cards());
    } else {
      var n = Math.min(MAX_FLAKES, 22 + Math.round(innerWidth / 32));
      if (flakes.length !== n) seedFlakes(n);
      startLoop();
    }
  }

  function onResize() { if (cv) { size(); if (staticOnly() && ctx) { ctx.clearRect(0, 0, innerWidth, innerHeight); drawCaps(cards()); } } }

  document.addEventListener('ma:theme', sync);
  document.addEventListener('visibilitychange', function () {
    if (!on()) return;
    if (document.hidden) stopLoop(); else sync();
  });
  window.addEventListener('resize', onResize);
  if (document.body) {
    new MutationObserver(function () { if (on()) sync(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync);
  else sync();

  window.MASnow = {
    setElapsed: function (ms) { elapsed = Math.max(0, ms); if (cv && ctx) { if (!looping) { ctx.clearRect(0, 0, innerWidth, innerHeight); drawCaps(cards()); } } },
    elapsed: function () { return elapsed; },
    flakeCount: function () { return flakes.length; },
    positions: function () { return flakes.map(function (f) { return { x: f.x, y: f.y, r: f.r }; }); },
    targets: function () { return cards().map(function (c) { return c.k; }); },
    mode: function () { return cv ? cv.getAttribute('data-snow') : 'off'; },
    refresh: sync,
    capHeight: function (k) { return capH(k || ''); },
    capLayout: function () { return lastCaps.slice(); },
    paintCapsOnly: function (ms) {
      if (ms != null) elapsed = Math.max(0, ms);
      if (!cv || !ctx) return lastCaps.slice();
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      drawCaps(cards());
      return lastCaps.slice();
    }
  };
})();

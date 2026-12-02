/* Winter snow: falling flakes + a soft cap that builds up on widget tops.
   Only runs for the Winter theme when the Snow effect setting is on. */
(function () {
  'use strict';
  var cv, ctx, raf = 0, flakes = [], elapsed = 0, last = 0, looping = false;
  var MAX_FLAKES = 64, CAP_MAX = 13, CAP_MS = 110000;   // cap grows to ~13px over ~2 minutes
  var land = {};   // extra height per card key, from flakes that landed

  function reduced() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function presenting() { return document.body && document.body.classList.contains('present'); }
  function on() { return window.MATheme && MATheme.get() === 'winter' && MATheme.snowOn(); }
  function staticOnly() { return reduced() || presenting(); }

  function cards() {
    var list = [], nodes = document.querySelectorAll('#grid > .card:not(.card-header), .cdp-card');
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect();
      if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      list.push({ x: r.left, y: r.top, w: r.width, h: r.height, k: nodes[i].getAttribute('data-id') || ('i' + i) });
    }
    return list;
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
    return {
      x: Math.random() * innerWidth,
      y: anywhere ? Math.random() * innerHeight : -6 - Math.random() * 40,
      r: 1.1 + Math.random() * 2.1,
      v: 16 + Math.random() * 26,
      drift: (Math.random() - 0.5) * 18,
      ph: Math.random() * Math.PI * 2,
      freq: 0.6 + Math.random() * 1.1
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
    for (var i = 0; i < list.length; i++) {
      var c = list[i], h = capH(c.k); if (h < 0.8) continue;
      var x = c.x, y = c.y, w = c.w, seed = 0;
      for (var s = 0; s < c.k.length; s++) seed = (seed * 33 + c.k.charCodeAt(s)) % 1000;
      ctx.beginPath();
      ctx.moveTo(x, y + 3);
      var n = Math.max(5, Math.round(w / 16));
      for (var j = 0; j <= n; j++) {
        var t = j / n;
        var bump = Math.sin(t * Math.PI) * h;
        var lump = Math.sin(t * 7.2 + seed) * h * 0.3 + Math.sin(t * 15.5 + seed * 0.7) * h * 0.14;
        ctx.lineTo(x + t * w, y + 3 - bump - lump);
      }
      ctx.lineTo(x + w, y + 3);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,190,220,0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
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
      if (hit) continue;   // flake is over a card interior: skip so text stays clear
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,255,255,' + (0.55 + f.r * 0.15) + ')';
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
    mode: function () { return cv ? cv.getAttribute('data-snow') : 'off'; },
    refresh: sync,
    capHeight: function (k) { return capH(k || ''); }
  };
})();

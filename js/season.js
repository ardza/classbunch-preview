/* Seasonal page effects: winter snow, fall leaves, spring butterflies and bees, ocean waves with seagulls, bubbles and a crab, western tumbleweed and dust.
   Runs only for the matching theme when Seasonal effects is on. */
(function () {
  'use strict';
  var gulls = [], bubbles = [], crab = null, tumble = null, motes = [];
  var cv, ctx, raf = 0, flakes = [], leaves = [], critters = [], elapsed = 0, last = 0, looping = false, lastCaps = [];
  var MAX_FLAKES = 64, MAX_LEAVES = 40, CAP_MAX = 13, CAP_MS = 110000;
  var N_BUTTERFLIES = 3, N_BEES = 2;
  var land = {};
  var LEAF_COLORS = [
    { fill: '#C8561A', stroke: '#8A3A10' },
    { fill: '#D9962B', stroke: '#8A5A12' },
    { fill: '#A32A1C', stroke: '#6F140C' },
    { fill: '#E07A28', stroke: '#A34412' },
    { fill: '#C8861A', stroke: '#7A5510' },
    { fill: '#9A4A12', stroke: '#6F3209' }
  ];
  var WING = [
    { wing: '#E86AA0', wing2: '#F8C1D8', body: '#4A2A1A' },
    { wing: '#8A4EBF', wing2: '#D4B3F0', body: '#2E1A3A' },
    { wing: '#2C7A43', wing2: '#B7E0A8', body: '#1D3A22' },
    { wing: '#E07A28', wing2: '#FFD39A', body: '#4A2A10' },
    { wing: '#3A6FBF', wing2: '#BFD4F5', body: '#1A2A4A' }
  ];

  function reduced() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function theme() { return window.MATheme ? MATheme.get() : 'default'; }
  function fxOn() { return window.MATheme && MATheme.fxOn(); }
  function on() { var t = theme(); return fxOn() && (t === 'winter' || t === 'fall' || t === 'spring' || t === 'ocean' || t === 'western'); }
  function staticOnly() { return reduced(); }
  function px(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }

  function cards() {
    var list = [], nodes = document.querySelectorAll('#grid > .card:not(.card-header), .cdp-card, .clock');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i], r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      var cs = getComputedStyle(el);
      var k = el.classList.contains('clock') ? 'clock' : (el.getAttribute('data-id') || ('i' + i));
      var bl = Math.max(0, px(cs.borderLeftWidth)), br = Math.max(0, px(cs.borderRightWidth));
      list.push({
        x: r.left, y: r.top, w: r.width, h: r.height, k: k,
        radiusL: Math.max(0, px(cs.borderTopLeftRadius)),
        radiusR: Math.max(0, px(cs.borderTopRightRadius)),
        borderTop: Math.max(0, px(cs.borderTopWidth)),
        borderL: bl, borderR: br,
        clientW: el.clientWidth, offsetW: el.offsetWidth
      });
    }
    return list;
  }
  /* Conservative inset: the cap ends on the straight top edge, clearly inside
     the rounded corners (radius + a few pixels) so the feather fades before the curve.
     Same rule for the clock and every widget. */
  function capInset(c, side) {
    var r = side === 'R' ? c.radiusR : c.radiusL;
    return Math.min(Math.ceil(Math.max(r, 8) + 4), Math.max(8, Math.floor(c.w / 3)));
  }
  function capH(k) {
    var base = Math.min(CAP_MAX, (elapsed / CAP_MS) * CAP_MAX);
    if (staticOnly()) base = Math.min(7, Math.max(base, 5));
    return Math.min(CAP_MAX, base + (land[k] || 0));
  }

  function ensure() {
    if (cv && cv.parentNode) return;
    cv = document.createElement('canvas');
    cv.id = 'seasonFx';
    cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    ctx = cv.getContext('2d', { alpha: true });
    size();
  }
  function size() {
    if (!cv) return;
    var rect = cv.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = rect.width, h = rect.height;
    if (w < 2 || h < 2) { w = document.documentElement.clientWidth || innerWidth; h = document.documentElement.clientHeight || innerHeight; }
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(h * dpr));
    /* Leave CSS sizing to position:fixed; inset:0 so the drawing space matches the viewport
       (and getBoundingClientRect of the cards), including scrollbars and browser zoom. */
    cv.style.width = '';
    cv.style.height = '';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function remove() {
    stopLoop();
    if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
    cv = ctx = null; flakes = []; leaves = []; critters = []; gulls = []; bubbles = []; crab = null; tumble = null; motes = []; elapsed = 0; last = 0; land = {}; lastCaps = [];
  }

  function clipCapArea(c) {
    var x = c.x, y = c.y, w = c.w;
    var rl = Math.min(c.radiusL, w / 2), rr = Math.min(c.radiusR, w / 2);
    var overlap = Math.max(c.borderTop + 4, Math.max(rl, rr, 8) + 2);
    ctx.beginPath();
    ctx.rect(x, y - 80, w, 80);
    ctx.moveTo(x + rl, y);
    ctx.lineTo(x + w - rr, y);
    if (rr > 0) ctx.arcTo(x + w, y, x + w, y + rr, rr);
    else ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + overlap);
    ctx.lineTo(x, y + overlap);
    ctx.lineTo(x, y + rl);
    if (rl > 0) ctx.arcTo(x, y, x + rl, y, rl);
    else ctx.lineTo(x, y);
    ctx.closePath();
    ctx.clip();
  }

  function ridgePoints(c, h, seed) {
    var insetL = capInset(c, 'L'), insetR = capInset(c, 'R');
    var x = c.x + insetL, y = c.y, w = Math.max(8, c.w - insetL - insetR);
    var top = y + Math.min(2, Math.max(1, c.borderTop * 0.35)), ridge = 0, pts = [];
    var n = Math.max(5, Math.round(w / 16));
    for (var j = 0; j <= n; j++) {
      var tt = j / n;
      var bump = Math.pow(Math.sin(tt * Math.PI), 1.15) * h;
      var lump = Math.sin(tt * 7.2 + seed) * h * 0.3 + Math.sin(tt * 15.5 + seed * 0.7) * h * 0.14;
      var py = top - bump - lump;
      pts.push({ x: x + tt * w, y: py, t: tt });
      if (top - py > ridge) ridge = top - py;
    }
    return { x: x, y: y, w: w, top: top, ridge: ridge, pts: pts, insetL: insetL, insetR: insetR };
  }
  function capPath(g) {
    ctx.beginPath();
    ctx.moveTo(g.x, g.top);
    for (var j = 0; j < g.pts.length; j++) ctx.lineTo(g.pts[j].x, g.pts[j].y);
    ctx.lineTo(g.x + g.w, g.top);
    ctx.closePath();
  }

  function drawSnowCap(c, g) {
    ctx.save();
    capPath(g);
    ctx.shadowColor = 'rgba(15, 30, 55, 0.35)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
    ctx.restore();
    capPath(g);
    var grad = ctx.createLinearGradient(0, g.top - g.ridge, 0, g.top + 1);
    grad.addColorStop(0, 'rgba(255,255,255,0.98)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.88)');
    grad.addColorStop(0.82, 'rgba(255,255,255,0.4)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fill();
  }

  function drawLeafCap(c, g, seed) {
    ctx.save();
    capPath(g);
    ctx.shadowColor = 'rgba(80, 30, 10, 0.28)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = 'rgba(200, 90, 30, 0.22)';
    ctx.fill();
    ctx.restore();
    capPath(g);
    var grad = ctx.createLinearGradient(0, g.top - g.ridge, 0, g.top + 1);
    grad.addColorStop(0, 'rgba(224,122,40,0.95)');
    grad.addColorStop(0.35, 'rgba(200,86,26,0.88)');
    grad.addColorStop(0.7, 'rgba(163,42,28,0.5)');
    grad.addColorStop(1, 'rgba(163,42,28,0)');
    ctx.fillStyle = grad;
    ctx.fill();
    var count = Math.max(3, Math.round(g.w / 22));
    for (var i = 0; i < count; i++) {
      var tt = (i + 0.55) / (count + 0.2);
      var ix = Math.min(g.pts.length - 1, Math.round(tt * (g.pts.length - 1)));
      var p = g.pts[ix];
      var col = LEAF_COLORS[(seed + i * 3) % LEAF_COLORS.length];
      var s = 5 + ((seed + i * 17) % 5);
      var rot = ((seed + i * 13) % 100) / 100 * Math.PI * 1.4 - 0.7;
      drawLeaf(p.x, p.y + 2, s, rot, col, 0.95);
    }
  }

  function drawCaps(list) {
    lastCaps = [];
    var kindNow = theme();
    if (kindNow !== 'winter' && kindNow !== 'fall') return;
    for (var i = 0; i < list.length; i++) {
      var c = list[i], h = capH(c.k); if (h < 0.8) continue;
      var seed = 0;
      for (var s = 0; s < c.k.length; s++) seed = (seed * 33 + c.k.charCodeAt(s)) % 1000;
      var g = ridgePoints(c, h, seed);
      lastCaps.push({
        k: c.k, x: g.x, y: g.top - g.ridge, w: g.w,
        boxX: c.x, boxY: c.y, boxW: c.w, boxH: c.h,
        insetL: g.insetL, insetR: g.insetR,
        radiusL: c.radiusL, radiusR: c.radiusR,
        borderL: c.borderL, borderR: c.borderR,
        clientW: c.clientW, offsetW: c.offsetW,
        kind: kindNow
      });
      ctx.save();
      clipCapArea(c);
      if (kindNow === 'fall') drawLeafCap(c, g, seed);
      else drawSnowCap(c, g);
      ctx.restore();
    }
  }

  function overCard(list, x, y) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return c;
    }
    return null;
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
  function seedFlakes(n) {
    flakes = [];
    for (var i = 0; i < n; i++) flakes.push(makeFlake(true));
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
      if (hit) continue;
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

  function makeLeaf(anywhere) {
    return {
      x: Math.random() * innerWidth,
      y: anywhere ? Math.random() * innerHeight : -16 - Math.random() * 60,
      s: 7 + Math.random() * 7,
      v: 18 + Math.random() * 22,
      drift: (Math.random() - 0.5) * 28,
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 1.8,
      ph: Math.random() * Math.PI * 2,
      freq: 0.4 + Math.random() * 0.9,
      color: LEAF_COLORS[(Math.random() * LEAF_COLORS.length) | 0],
      a: 0.88 + Math.random() * 0.12
    };
  }
  function seedLeaves(n) {
    leaves = [];
    for (var i = 0; i < n; i++) leaves.push(makeLeaf(true));
  }
  function drawLeaf(x, y, s, rot, color, a) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s * 0.9, -s * 0.15, s * 0.38, s * 0.12);
    ctx.quadraticCurveTo(s * 0.5, s * 0.62, 0, s);
    ctx.quadraticCurveTo(-s * 0.5, s * 0.62, -s * 0.38, s * 0.12);
    ctx.quadraticCurveTo(-s * 0.9, -s * 0.15, 0, -s);
    ctx.closePath();
    ctx.fillStyle = color.fill;
    ctx.fill();
    ctx.strokeStyle = color.stroke;
    ctx.lineWidth = Math.max(0.55, s * 0.08);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.72);
    ctx.lineTo(0, s * 0.72);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.restore();
  }
  function drawLeaves(list, dt) {
    var tsec = elapsed / 1000;
    for (var i = leaves.length - 1; i >= 0; i--) {
      var L = leaves[i];
      L.x += (L.drift + Math.sin(tsec * L.freq + L.ph) * 22) * dt;
      L.y += L.v * dt;
      L.rot += L.spin * dt;
      if (L.x < -20) L.x = innerWidth + 12; else if (L.x > innerWidth + 20) L.x = -12;
      var hit = overCard(list, L.x, L.y);
      if (hit && L.y >= hit.y - 4) {
        if (L.y <= hit.y + 12) { land[hit.k] = Math.min(4, (land[hit.k] || 0) + 0.16); }
        leaves[i] = makeLeaf(false);
        continue;
      }
      if (L.y > innerHeight + 16) { leaves[i] = makeLeaf(false); continue; }
      if (hit) continue;
      drawLeaf(L.x, L.y, L.s, L.rot, L.color, L.a);
    }
  }

  function vw() { return document.documentElement.clientWidth || innerWidth; }
  function vh() { return document.documentElement.clientHeight || innerHeight; }

  function pickTarget(c) {
    var w = vw(), h = vh();
    c.tx = 40 + Math.random() * Math.max(40, w - 80);
    c.ty = 40 + Math.random() * Math.max(40, h - 80);
  }
  function makeButterfly(i, placed) {
    var pal = WING[i % WING.length];
    var c = {
      kind: 'butterfly', i: i, pal: pal,
      s: 15 + (i % 3) * 3,
      x: 80 + Math.random() * Math.max(40, vw() - 160),
      y: 80 + Math.random() * Math.max(40, vh() - 160),
      vx: 0, vy: 0, tx: 0, ty: 0,
      ph: Math.random() * Math.PI * 2,
      flap: 9 + Math.random() * 4,
      ang: 0,
      state: 'fly', landT: 0, nextLand: 4000 + Math.random() * 9000
    };
    if (placed) perch(c, placed);
    else pickTarget(c);
    return c;
  }
  function makeBee(i, placed) {
    var c = {
      kind: 'bee', i: i,
      s: 8 + (i % 2) * 2,
      x: 60 + Math.random() * Math.max(40, vw() - 120),
      y: 60 + Math.random() * Math.max(40, vh() - 120),
      vx: 0, vy: 0, tx: 0, ty: 0,
      ph: Math.random() * Math.PI * 2,
      ang: 0,
      state: 'fly', landT: 0, nextLand: 5000 + Math.random() * 10000,
      trail: []
    };
    if (placed) perch(c, placed);
    else pickTarget(c);
    return c;
  }
  function perch(c, list) {
    var box = list[(c.i + list.length) % list.length];
    if (!box) return;
    var inset = capInset(box, 'L');
    c.x = box.x + inset + 8 + ((c.i * 37) % Math.max(8, box.w - inset * 2 - 16));
    c.y = box.y - 6;
    c.vx = c.vy = 0;
    c.state = 'land';
    c.ang = 0;
  }
  function seedCritters(list) {
    critters = [];
    var i;
    for (i = 0; i < N_BUTTERFLIES; i++) critters.push(makeButterfly(i, staticOnly() ? list : null));
    for (i = 0; i < N_BEES; i++) critters.push(makeBee(i, staticOnly() ? list : null));
  }
  function maybeLand(c, list, dt) {
    if (!list.length) return;
    if (c.state === 'land') {
      c.landT -= dt * 1000;
      if (c.landT <= 0) {
        c.state = 'fly';
        pickTarget(c);
        c.nextLand = 6000 + Math.random() * 10000;
      }
      return;
    }
    c.nextLand -= dt * 1000;
    if (c.nextLand <= 0) {
      var box = list[(Math.random() * list.length) | 0];
      var inset = capInset(box, 'L');
      c.tx = box.x + inset + Math.random() * Math.max(8, box.w - inset - capInset(box, 'R') - 8);
      c.ty = box.y - 5;
      c.state = 'approach';
      c.landBox = box.k;
    }
  }
  function stepCritters(list, dt) {
    var tsec = elapsed / 1000;
    for (var i = 0; i < critters.length; i++) {
      var c = critters[i];
      if (staticOnly()) continue;
      maybeLand(c, list, dt);
      if (c.state === 'land') {
        c.x += Math.sin(tsec * 3 + c.ph) * 0.15;
        continue;
      }
      var dx = c.tx - c.x, dy = c.ty - c.y, dist = Math.sqrt(dx * dx + dy * dy) || 1;
      if (c.state === 'approach' && dist < 8) {
        c.state = 'land';
        c.landT = 1200 + Math.random() * 1600;
        c.vx = c.vy = 0;
        c.ang = 0;
        continue;
      }
      if (c.state !== 'approach' && dist < 28) pickTarget(c);
      var sp = c.kind === 'bee' ? 110 : 70;
      var ax = (dx / dist) * sp, ay = (dy / dist) * sp;
      c.vx += (ax - c.vx) * Math.min(1, dt * 2.2);
      c.vy += (ay - c.vy) * Math.min(1, dt * 2.2);
      if (c.kind === 'bee') {
        c.vx += Math.sin(tsec * 1.9 + c.ph) * 55 * dt;   // slow, smooth weave (scaled by dt, so no jitter)
        c.vy += Math.cos(tsec * 1.5 + c.ph * 1.3) * 55 * dt;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.kind === 'bee') {
        if (Math.sqrt(c.vx * c.vx + c.vy * c.vy) > 14) {   // turn gently toward the direction of travel
          var da = Math.atan2(c.vy, c.vx) - c.ang;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          c.ang += da * Math.min(1, dt * 5);
        }
      } else c.ang = Math.atan2(c.vy, c.vx);
      if (c.kind === 'bee') {
        c.trail.push({ x: c.x, y: c.y });
        if (c.trail.length > 10) c.trail.shift();
      }
      if (c.x < -30) c.x = vw() + 20; else if (c.x > vw() + 30) c.x = -20;
      if (c.y < -30) c.y = vh() + 20; else if (c.y > vh() + 30) c.y = -20;
    }
  }
  function drawWing(s, pal, flap) {
    ctx.beginPath();
    ctx.ellipse(s * 0.55 * flap, -s * 0.15, s * 0.7 * flap, s * 0.85, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = pal.wing;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(s * 0.4 * flap, s * 0.35, s * 0.48 * flap, s * 0.5, 0.35, 0, Math.PI * 2);
    ctx.fillStyle = pal.wing2;
    ctx.fill();
  }
  function drawButterfly(c, tsec) {
    var flap = staticOnly() ? 0.75 : (0.5 + 0.5 * Math.sin(tsec * c.flap + c.ph));
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.state === 'land' ? 0 : c.ang + Math.PI / 2);
    ctx.save(); ctx.scale(-1, 1); drawWing(c.s, c.pal, flap); ctx.restore();
    drawWing(c.s, c.pal, flap);
    ctx.fillStyle = c.pal.body;
    ctx.beginPath();
    ctx.ellipse(0, 0, c.s * 0.12, c.s * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = c.pal.body;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -c.s * 0.5);
    ctx.quadraticCurveTo(-c.s * 0.35, -c.s * 0.9, -c.s * 0.45, -c.s * 1.05);
    ctx.moveTo(0, -c.s * 0.5);
    ctx.quadraticCurveTo(c.s * 0.35, -c.s * 0.9, c.s * 0.45, -c.s * 1.05);
    ctx.stroke();
    ctx.restore();
  }
  function drawBee(c, tsec) {
    var flap = staticOnly() ? 0.7 : (0.55 + 0.45 * Math.abs(Math.sin(tsec * 15 + c.ph)));
    ctx.save();
    if (c.trail && c.trail.length > 1 && !staticOnly()) {
      for (var i = 0; i < c.trail.length; i++) {
        var p = c.trail[i], a = (i + 1) / c.trail.length * 0.35;
        ctx.beginPath();
        ctx.fillStyle = 'rgba(60,40,10,' + a + ')';
        ctx.arc(p.x, p.y, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.translate(c.x, c.y);
    ctx.rotate(c.state === 'land' ? 0 : c.ang);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.ellipse(-1, -c.s * 0.7, Math.max(0.4, c.s * 0.45 * flap), Math.max(0.4, c.s * 0.35), -0.5, 0, Math.PI * 2);
    ctx.ellipse(-1, -c.s * 0.7, Math.max(0.4, c.s * 0.45 * flap), Math.max(0.4, c.s * 0.35), 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F2B705';
    ctx.beginPath();
    ctx.ellipse(0, 0, c.s, c.s * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2A1A0A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-c.s * 0.25, -c.s * 0.55); ctx.lineTo(-c.s * 0.25, c.s * 0.55);
    ctx.moveTo(c.s * 0.15, -c.s * 0.55); ctx.lineTo(c.s * 0.15, c.s * 0.55);
    ctx.stroke();
    ctx.fillStyle = '#2A1A0A';
    ctx.beginPath();
    ctx.arc(-c.s * 0.7, 0, c.s * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function overInterior(list, x, y) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (x >= c.x + 2 && x <= c.x + c.w - 2 && y >= c.y + 14 && y <= c.y + c.h - 2) return c;
    }
    return null;
  }
  function drawCritters() {
    var tsec = elapsed / 1000;
    var list = cards();
    for (var i = 0; i < critters.length; i++) {
      var c = critters[i];
      if (c.state !== 'land' && overInterior(list, c.x, c.y)) continue;  // keep the page text clear; they fly in the gaps and land on top edges
      if (c.kind === 'bee') drawBee(c, tsec);
      else drawButterfly(c, tsec);
    }
    return list;
  }

  /* ---------- Ocean: gentle waves along the bottom, seagulls, bubbles and a little crab ---------- */
  function seedOcean() {
    var w = vw(), h = vh(), i;
    gulls = []; for (i = 0; i < 3; i++) gulls.push({ x: w * (0.12 + 0.33 * i), y: 80 + i * 46, s: 13 + i * 2, v: 20 + i * 7, ph: i * 2.1, flap: 1.5 + i * 0.3, dir: i === 1 ? -1 : 1 });
    bubbles = []; for (i = 0; i < 9; i++) bubbles.push({ x: w * ((i * 0.618) % 1), y: h * ((i * 0.37 + 0.1) % 1), r: 3 + (i % 3) * 1.6, v: 14 + (i % 4) * 5, ph: i * 1.3 });
    crab = { x: w * 0.3, dir: 1, ph: 0 };
  }
  function stepOcean(dt) {
    var w = vw(), h = vh(), i;
    for (i = 0; i < gulls.length; i++) { var g = gulls[i]; g.x += g.dir * g.v * dt; if (g.x > w + 40) g.x = -40; else if (g.x < -40) g.x = w + 40; }
    for (i = 0; i < bubbles.length; i++) { var b = bubbles[i]; b.y -= b.v * dt; b.x += Math.sin(elapsed / 1000 + b.ph) * 6 * dt; if (b.y < -12) { b.y = h + 12; b.x = Math.random() * w; } }
    if (crab) { crab.x += crab.dir * 16 * dt; crab.ph += dt * 7; if (crab.x < 40) crab.dir = 1; else if (crab.x > w - 40) crab.dir = -1; }
  }
  function drawWaves(tsec) {
    var w = vw(), h = vh(), x, k;
    var layers = [[26, 5, ['rgba(127,211,227,0.30)', 'rgba(43,155,195,0.34)'], 0.9, 0, 70], [15, 4, ['rgba(43,155,195,0.34)', 'rgba(10,104,128,0.40)'], 1.3, 2, 58]];
    for (k = 0; k < layers.length; k++) {
      var L = layers[k], top = h - L[0] - L[1] - 2, gr = ctx.createLinearGradient(0, top, 0, h);
      gr.addColorStop(0, L[2][0]); gr.addColorStop(1, L[2][1]);
      ctx.beginPath(); ctx.moveTo(0, h);
      for (x = 0; x <= w + 8; x += 6) ctx.lineTo(x, h - L[0] - L[1] * Math.sin(x / L[5] + tsec * L[3] + L[4]));
      ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = gr; ctx.fill();
      /* soft foam line along the crest */
      ctx.beginPath();
      for (x = 0; x <= w + 8; x += 6) { var yy = h - L[0] - L[1] * Math.sin(x / L[5] + tsec * L[3] + L[4]); if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
      ctx.strokeStyle = k ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.40)'; ctx.lineWidth = k ? 2 : 1.5; ctx.lineJoin = 'round'; ctx.stroke();
    }
  }
  function drawGull(g, tsec) {
    var f = staticOnly() ? 0.15 : Math.sin(tsec * g.flap + g.ph), y = g.y + (staticOnly() ? 0 : Math.sin(tsec * 0.5 + g.ph) * 8), s = g.s;
    var lift = s * (0.75 + f * 0.45), tipY = s * 0.1 - f * s * 0.2, side;
    ctx.save(); ctx.translate(g.x, y); ctx.scale(g.dir, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      ctx.moveTo(side * s * 0.12, -s * 0.02);
      ctx.quadraticCurveTo(side * s * 0.62, -lift, side * s * 1.55, tipY);
      ctx.quadraticCurveTo(side * s * 0.78, -s * (0.18 + f * 0.3), side * s * 0.16, s * 0.24);
      ctx.closePath();
      var wg = ctx.createLinearGradient(0, -lift, 0, s * 0.3); wg.addColorStop(0, '#C9D4DB'); wg.addColorStop(1, '#F4F8FA');
      ctx.fillStyle = wg; ctx.fill();
      ctx.save(); ctx.clip();                                   // dark wing tip
      ctx.fillStyle = '#34424C'; ctx.fillRect(side > 0 ? s * 1.12 : -s * 2, -s * 2, s * 0.9, s * 4);
      ctx.restore();
      ctx.strokeStyle = '#5E7380'; ctx.lineWidth = 1.3; ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#5E7380'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.ellipse(0, s * 0.13, s * 0.62, s * 0.25, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();                                            // body
    ctx.beginPath(); ctx.arc(s * 0.55, -s * 0.02, s * 0.24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();                                                   // head
    ctx.fillStyle = '#F2B33A'; ctx.strokeStyle = '#C47F12'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(s * 0.74, -s * 0.06); ctx.lineTo(s * 1.08, s * 0.03); ctx.lineTo(s * 0.74, s * 0.08); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#E2573A'; ctx.beginPath(); ctx.arc(s * 0.92, s * 0.04, s * 0.04, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#26243A'; ctx.beginPath(); ctx.arc(s * 0.6, -s * 0.07, Math.max(1, s * 0.055), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function drawCrab(c, tsec) {
    var s = 11, bob = staticOnly() ? 0 : Math.abs(Math.sin(c.ph)) * 1.5, y = vh() - 30 - bob, side, j;
    ctx.save(); ctx.translate(c.x, y);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    /* legs: two-segment, gently wiggling */
    ctx.strokeStyle = '#B33A22'; ctx.lineWidth = 2;
    for (side = -1; side <= 1; side += 2) for (j = 0; j < 3; j++) {
      var wig = staticOnly() ? 0 : Math.sin(c.ph * 2 + j + (side > 0 ? 1.5 : 0)) * 2.2;
      var hx = side * s * 0.72, hy = s * 0.12 + j * 2.6, kx = side * (s * 1.22 + j * 0.8), ky = hy - 1.5 + wig * 0.4;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(kx + side * (2 + j * 0.4), ky + s * 0.62 + wig); ctx.stroke();
    }
    /* arms + claws */
    for (side = -1; side <= 1; side += 2) {
      ctx.strokeStyle = '#B33A22'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(side * s * 0.62, -s * 0.22); ctx.quadraticCurveTo(side * s * 1.25, -s * 0.35, side * s * 1.3, -s * 0.78); ctx.stroke();
      ctx.save(); ctx.translate(side * s * 1.38, -s * 1.08); ctx.rotate(side * -0.35);
      var cg = ctx.createLinearGradient(0, -s * 0.45, 0, s * 0.45); cg.addColorStop(0, '#F47E5E'); cg.addColorStop(1, '#D9472C');
      ctx.fillStyle = cg; ctx.strokeStyle = '#A8321C'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(0, s * 0.42);                                                       // big pincer with a notch
      ctx.bezierCurveTo(-s * 0.55, s * 0.4, -s * 0.6, -s * 0.42, -s * 0.05, -s * 0.5);
      ctx.quadraticCurveTo(s * 0.18, -s * 0.5, s * 0.22, -s * 0.28);
      ctx.lineTo(-s * 0.02, -s * 0.06);
      ctx.lineTo(s * 0.34, -s * 0.02);
      ctx.bezierCurveTo(s * 0.45, s * 0.2, s * 0.3, s * 0.42, 0, s * 0.42);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    /* eye stalks */
    for (side = -1; side <= 1; side += 2) {
      ctx.strokeStyle = '#B33A22'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(side * s * 0.3, -s * 0.45); ctx.lineTo(side * s * 0.36, -s * 0.78); ctx.stroke();
    }
    /* shell */
    var bg = ctx.createRadialGradient(-s * 0.3, -s * 0.35, s * 0.1, 0, 0, s * 1.1);
    bg.addColorStop(0, '#FF9A7A'); bg.addColorStop(0.55, '#E9603F'); bg.addColorStop(1, '#C8442A');
    ctx.fillStyle = bg; ctx.strokeStyle = '#A8321C'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-s, s * 0.05);
    ctx.bezierCurveTo(-s * 1.02, -s * 0.62, s * 1.02, -s * 0.62, s, s * 0.05);
    ctx.bezierCurveTo(s * 0.9, s * 0.62, -s * 0.9, s * 0.62, -s, s * 0.05);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(-s * 0.38, -s * 0.2, s * 0.26, s * 0.1, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(168,50,28,0.55)'; ctx.beginPath(); ctx.arc(s * 0.42, s * 0.05, 1, 0, Math.PI * 2); ctx.arc(s * 0.6, -s * 0.12, 0.8, 0, Math.PI * 2); ctx.fill();
    /* smile */
    ctx.strokeStyle = '#7A2414'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(0, s * 0.02, s * 0.2, 0.35, Math.PI - 0.35); ctx.stroke();
    /* eyes */
    for (side = -1; side <= 1; side += 2) {
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#A8321C'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.arc(side * s * 0.36, -s * 0.86, 2.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#26243A'; ctx.beginPath(); ctx.arc(side * s * 0.36 + 0.5, -s * 0.84, 1.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(side * s * 0.36 + 0.9, -s * 0.9, 0.45, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  function drawBubble(b) {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(190,238,248,0.32)'; ctx.fill();
    ctx.strokeStyle = 'rgba(79,182,204,0.75)'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.62, Math.PI * 1.05, Math.PI * 1.45);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.stroke();
  }
  function drawOcean(list) {
    var tsec = staticOnly() ? 0 : elapsed / 1000, i;
    drawWaves(tsec);
    for (i = 0; i < bubbles.length; i++) { var b = bubbles[i]; if (overInterior(list, b.x, b.y)) continue; drawBubble(b); }
    for (i = 0; i < gulls.length; i++) { var g = gulls[i]; if (overInterior(list, g.x, g.y)) continue; drawGull(g, tsec); }
    if (crab && !overInterior(list, crab.x, vh() - 30)) drawCrab(crab, tsec);
  }

  /* ---------- Western: dunes along the bottom, a tumbleweed rolling by, drifting dust ---------- */
  function seedWestern() {
    var w = vw(), i;
    tumble = { x: w * 0.25, rot: 0 };
    motes = []; for (i = 0; i < 9; i++) motes.push({ x: w * ((i * 0.618) % 1), y: vh() * ((i * 0.41 + 0.15) % 0.8), r: 1.5 + (i % 3) * 0.7, v: 9 + (i % 4) * 4, ph: i * 1.7 });
  }
  function stepWestern(dt) {
    var w = vw(), i;
    if (tumble) { tumble.x += 42 * dt; tumble.rot += 42 / 17 * dt; if (tumble.x > w + 40) tumble.x = -40 - Math.random() * w * 0.5; }
    for (i = 0; i < motes.length; i++) { var m = motes[i]; m.x += m.v * dt; m.y += Math.sin(elapsed / 1000 * 0.8 + m.ph) * 5 * dt; if (m.x > w + 10) m.x = -10; }
  }
  var TW_STRANDS = null;   // tumbleweed strands, built once (deterministic, no per-frame randomness)
  function drawDunes() {
    var w = vw(), h = vh(), x, k;
    var hills = [[26, 9, ['rgba(239,203,148,0.42)', 'rgba(226,170,98,0.40)'], 260, 0.7], [14, 6, ['rgba(214,160,92,0.40)', 'rgba(176,118,58,0.42)'], 190, 2.2]];
    for (k = 0; k < hills.length; k++) {
      var L = hills[k], gr = ctx.createLinearGradient(0, h - L[0] - L[1], 0, h);
      gr.addColorStop(0, L[2][0]); gr.addColorStop(1, L[2][1]);
      ctx.beginPath(); ctx.moveTo(0, h);
      for (x = 0; x <= w + 8; x += 8) ctx.lineTo(x, h - L[0] - L[1] * Math.sin(x / L[3] * 3 + L[4]));
      ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = gr; ctx.fill();
      ctx.beginPath();
      for (x = 0; x <= w + 8; x += 8) { var yy = h - L[0] - L[1] * Math.sin(x / L[3] * 3 + L[4]); if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
      ctx.strokeStyle = k ? 'rgba(255,240,214,0.45)' : 'rgba(255,244,224,0.40)'; ctx.lineWidth = 1.5; ctx.lineJoin = 'round'; ctx.stroke();
    }
  }
  function drawTumbleweed(t) {
    var r = 17, hop = staticOnly() ? 0 : Math.abs(Math.sin(elapsed / 1000 * 2.4)) * 7, k;
    if (!TW_STRANDS) {
      TW_STRANDS = []; var seed = 7;
      var rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
      for (k = 0; k < 16; k++) {
        var a0 = rnd() * Math.PI * 2, a1 = a0 + 1.6 + rnd() * 2.2, rr = r * (0.55 + rnd() * 0.45);
        TW_STRANDS.push({ a0: a0, a1: a1, r: rr, cx: (rnd() - 0.5) * r * 0.5, cy: (rnd() - 0.5) * r * 0.5, light: k % 3 === 0 });
      }
    }
    /* soft ground shadow (does not rotate) */
    ctx.save(); ctx.translate(t.x, vh() - 36 + r - 1);
    ctx.fillStyle = 'rgba(120,72,30,' + (0.18 - hop * 0.012).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(0, 0, r * (0.9 - hop * 0.02), 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(t.x, vh() - 36 - hop); ctx.rotate(t.rot);
    var fg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
    fg.addColorStop(0, 'rgba(232,196,132,0.30)'); fg.addColorStop(1, 'rgba(176,124,62,0.22)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineCap = 'round';
    for (k = 0; k < TW_STRANDS.length; k++) {
      var S = TW_STRANDS[k];
      ctx.strokeStyle = S.light ? '#C49A5A' : '#8A5A22'; ctx.lineWidth = S.light ? 1.1 : 1.4;
      ctx.beginPath(); ctx.arc(S.cx, S.cy, S.r, S.a0, S.a1); ctx.stroke();
    }
    ctx.strokeStyle = '#7A4C1A'; ctx.lineWidth = 1.6;
    var rim = [[0.3, 1.5], [-1.35, -0.4], [2.9, 3.9]];
    for (k = 0; k < rim.length; k++) { ctx.beginPath(); ctx.arc(0, 0, r - 0.8, rim[k][0], rim[k][1]); ctx.stroke(); }
    ctx.restore();
  }
  function drawWestern(list) {
    drawDunes();
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i]; if (overInterior(list, m.x, m.y)) continue;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 2.2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(214,160,92,0.16)'; ctx.fill();
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(168,112,48,0.55)'; ctx.fill();
    }
    if (tumble && !overInterior(list, tumble.x, vh() - 36)) drawTumbleweed(tumble);
  }

  function frame(now) {
    if (!looping) return;
    var dt = last ? Math.min(0.048, (now - last) / 1000) : 0.016;
    if (last) elapsed += Math.min(48, now - last);
    last = now;
    if (!ctx) { looping = false; return; }
    ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,cv.width,cv.height); ctx.restore();
    var t = theme();
    var list = cards();
    if (t === 'winter') {
      drawCaps(list);
      if (!staticOnly()) drawFlakes(list, dt);
    } else if (t === 'fall') {
      drawCaps(list);
      if (!staticOnly()) drawLeaves(list, dt);
    } else if (t === 'spring') {
      if (!staticOnly()) stepCritters(list, dt);
      drawCritters();
    } else if (t === 'ocean') {
      if (!staticOnly()) stepOcean(dt);
      drawOcean(list);
    } else if (t === 'western') {
      if (!staticOnly()) stepWestern(dt);
      drawWestern(list);
    }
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

  function modeName() {
    if (!cv) return 'off';
    var t = theme();
    if (t === 'winter') return staticOnly() ? 'static' : 'falling';
    if (t === 'fall') return staticOnly() ? 'leaves-static' : 'leaves';
    if (t === 'spring') return staticOnly() ? 'critters-static' : 'critters';
    if (t === 'ocean') return staticOnly() ? 'ocean-static' : 'ocean';
    if (t === 'western') return staticOnly() ? 'western-static' : 'western';
    return 'off';
  }

  function sync() {
    if (!on()) { remove(); return; }
    ensure();
    var t = theme();
    cv.setAttribute('data-fx', modeName());
    cv.setAttribute('data-snow', t === 'winter' ? (staticOnly() ? 'static' : 'falling') : 'off');
    if (t !== 'winter') flakes = [];
    if (t !== 'fall') leaves = [];
    if (t !== 'spring') critters = [];
    if (t !== 'ocean') { gulls = []; bubbles = []; crab = null; }
    if (t !== 'western') { tumble = null; motes = []; }
    if (staticOnly()) {
      stopLoop();
      if (!elapsed) elapsed = CAP_MS;
      size();
      ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,cv.width,cv.height); ctx.restore();
      var list = cards();
      if (t === 'winter' || t === 'fall') drawCaps(list);
      if (t === 'spring') { if (!critters.length) seedCritters(list); drawCritters(); }
      if (t === 'ocean') { if (!gulls.length) seedOcean(); drawOcean(list); }
      if (t === 'western') { if (!tumble) seedWestern(); drawWestern(list); }
    } else {
      if (t === 'winter') {
        var n = Math.min(MAX_FLAKES, 22 + Math.round(innerWidth / 32));
        if (flakes.length !== n) seedFlakes(n);
      } else if (t === 'fall') {
        var nl = Math.min(MAX_LEAVES, 14 + Math.round(innerWidth / 80));
        if (leaves.length !== nl) seedLeaves(nl);
      } else if (t === 'spring') {
        if (critters.length !== N_BUTTERFLIES + N_BEES) seedCritters(cards());
      } else if (t === 'ocean') {
        if (!gulls.length) seedOcean();
      } else if (t === 'western') {
        if (!tumble) seedWestern();
      }
      startLoop();
    }
  }

  function onResize() {
    if (!cv) return;
    size();
    if (staticOnly() && ctx) {
      ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,cv.width,cv.height); ctx.restore();
      var t = theme(), list = cards();
      if (t === 'winter' || t === 'fall') drawCaps(list);
      if (t === 'spring') drawCritters();
      if (t === 'ocean') { if (!gulls.length) seedOcean(); drawOcean(list); }
      if (t === 'western') { if (!tumble) seedWestern(); drawWestern(list); }
    }
  }

  document.addEventListener('ma:theme', sync);
  document.addEventListener('visibilitychange', function () {
    if (!on()) return;
    if (document.hidden) stopLoop(); else sync();
  });
  window.addEventListener('resize', onResize);
  if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
  if (document.body) {
    new MutationObserver(function () { if (on()) sync(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync);
  else sync();

  var api = {
    setElapsed: function (ms) { elapsed = Math.max(0, ms); if (cv && ctx && !looping) { ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,cv.width,cv.height); ctx.restore(); var t = theme(), list = cards(); if (t === 'winter' || t === 'fall') drawCaps(list); if (t === 'spring') drawCritters(); } },
    elapsed: function () { return elapsed; },
    flakeCount: function () { return flakes.length; },
    leafCount: function () { return leaves.length; },
    critterCount: function () { return critters.length; },
    positions: function () {
      if (theme() === 'fall') return leaves.map(function (L) { return { x: L.x, y: L.y, r: L.s }; });
      if (theme() === 'spring') return critters.map(function (c) { return { x: c.x, y: c.y, kind: c.kind, state: c.state }; });
      if (theme() === 'ocean') return gulls.map(function (g) { return { x: g.x, y: g.y, kind: 'gull' }; }).concat(bubbles.map(function (b) { return { x: b.x, y: b.y, kind: 'bubble' }; }), crab ? [{ x: crab.x, y: vh() - 30, kind: 'crab' }] : []);
      if (theme() === 'western') return (tumble ? [{ x: tumble.x, y: vh() - 36, kind: 'tumbleweed' }] : []).concat(motes.map(function (m) { return { x: m.x, y: m.y, kind: 'dust' }; }));
      return flakes.map(function (f) { return { x: f.x, y: f.y, r: f.r }; });
    },
    targets: function () { return cards().map(function (c) { return c.k; }); },
    mode: function () { return cv ? modeName() : 'off'; },
    kind: function () { return on() ? theme() : 'off'; },
    refresh: sync,
    capHeight: function (k) { return capH(k || ''); },
    capLayout: function () { return lastCaps.slice(); },
    paintCapsOnly: function (ms) {
      if (ms != null) elapsed = Math.max(0, ms);
      if (!cv || !ctx) return lastCaps.slice();
      ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,cv.width,cv.height); ctx.restore();
      drawCaps(cards());
      return lastCaps.slice();
    }
  };
  window.MASeason = api;
  window.MASnow = api;
})();

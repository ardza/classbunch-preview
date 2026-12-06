/* Seasonal page effects: winter snow, fall leaves, spring butterflies and bees, ocean waves with seagulls, bubbles and a crab, western tumbleweed and dust.
   Runs only for the matching theme when Seasonal effects is on. */
(function () {
  'use strict';
  var gulls = [], bubbles = [], crab = null, tumble = null, motes = [];
  var cv, ctx, twCv, twCtx, raf = 0, flakes = [], leaves = [], critters = [], elapsed = 0, last = 0, looping = false, lastCaps = [];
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
  function sizeCanvas(el, c) {
    if (!el || !c) return;
    var rect = el.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = rect.width, h = rect.height;
    if (w < 2 || h < 2) { w = document.documentElement.clientWidth || innerWidth; h = document.documentElement.clientHeight || innerHeight; }
    el.width = Math.max(1, Math.round(w * dpr));
    el.height = Math.max(1, Math.round(h * dpr));
    /* Leave CSS sizing to position:fixed; inset:0 so the drawing space matches the viewport
       (and getBoundingClientRect of the cards), including scrollbars and browser zoom. */
    el.style.width = '';
    el.style.height = '';
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function size() {
    sizeCanvas(cv, ctx);
    sizeCanvas(twCv, twCtx);
  }
  function ensureTw() {
    if (twCv && twCv.parentNode) { sizeCanvas(twCv, twCtx); return; }
    twCv = document.createElement('canvas');
    twCv.id = 'tumbleweedFx';
    twCv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(twCv);
    twCtx = twCv.getContext('2d', { alpha: true });
    sizeCanvas(twCv, twCtx);
  }
  function clearCanvas(el, c) {
    if (!el || !c) return;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, el.width, el.height); c.restore();
  }
  function paintTumbleweed() {
    clearCanvas(twCv, twCtx);
    if (tumble && twCtx) drawTumbleweed(tumble, twCtx);
  }
  function removeTw() {
    if (twCv && twCv.parentNode) twCv.parentNode.removeChild(twCv);
    twCv = twCtx = null;
  }
  function remove() {
    stopLoop();
    if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
    cv = ctx = null;
    removeTw();
    flakes = []; leaves = []; critters = []; gulls = []; bubbles = []; crab = null; tumble = null; motes = []; elapsed = 0; last = 0; land = {}; lastCaps = [];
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
  /* Wings can reach 1.2*s above the draw point, which also bobs by 8px. Keep every visible
     gull fully below the nav strip, and (at 1151px+) inside the hero, without flying across
     the greeting: the band is capped above #greeting, and a gull that cannot fit is hidden. */
  function oceanGullExtent(s) { s = s || 13; return { up: 8 + 1.2 * s, down: 8 + 0.4 * s }; }
  function oceanGullClearance(s) { return oceanGullExtent(s).up + 6; }
  function oceanGullFloor() {
    var header = document.querySelector('.site-header');
    var hero = document.querySelector('.card-header .hero');
    var floor = 0;
    if (header) floor = Math.max(floor, header.getBoundingClientRect().bottom);
    /* Only use the hero top at 1151px and up, where padding leaves a sky band above the greeting.
       Below that, the greeting sits just under the hero top, so that floor would push gulls onto the text. */
    if (hero && vw() >= 1151) floor = Math.max(floor, hero.getBoundingClientRect().top);
    return floor;
  }
  function oceanGullCeiling() {
    var greet = document.getElementById('greeting');
    if (!greet) return Infinity;
    return greet.getBoundingClientRect().top;
  }
  function placeOceanGulls() {
    if (!gulls.length) return;
    var floor = oceanGullFloor(), ceil = oceanGullCeiling();
    var base = Math.max(80, floor + oceanGullClearance(gulls[0].s));
    for (var i = 0; i < gulls.length; i++) {
      var g = gulls[i], ext = oceanGullExtent(g.s);
      g.y = base + i * 46;
      /* Hide if the bobbing sprite would be clipped by the header/strip or would cross the greeting. */
      g.hide = (g.y - ext.up < floor - 0.5) || (g.y + ext.down > ceil - 2);
    }
  }
  function seedOcean() {
    var w = vw(), h = vh(), i;
    gulls = []; for (i = 0; i < 3; i++) gulls.push({ x: w * (0.12 + 0.33 * i), y: 80 + i * 46, s: 13 + i * 2, v: 20 + i * 7, ph: i * 2.1, flap: 1.5 + i * 0.3, dir: i === 1 ? -1 : 1 });
    placeOceanGulls();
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
    placeOceanGulls();
    drawWaves(tsec);
    for (i = 0; i < bubbles.length; i++) { var b = bubbles[i]; if (overInterior(list, b.x, b.y)) continue; drawBubble(b); }
    for (i = 0; i < gulls.length; i++) { var g = gulls[i]; if (g.hide || overInterior(list, g.x, g.y)) continue; drawGull(g, tsec); }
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
  var TW_PATHS = {"1":[{"s":"#5C3E22","w":0.025,"d":"M-0.33-0.69C-0.27-0.58 -0.17-0.35 -0.09-0.2M-0.45,0.24C-0.37,0.32 -0.21,0.37 -0.1,0.37"},{"s":"#5C3E22","w":0.03,"d":"M-0.43-0.03C-0.32,0.04 -0.12,0.12 0.02,0.16"},{"s":"#5C3E22","w":0.035,"d":"M0,0.33C-0.11,0.28 -0.32,0.24 -0.45,0.24M0,0.33C-0.14,0.29 -0.33,0.16 -0.42,0.03"},{"s":"#5C3E22","w":0.04,"d":"M0.25,0.44C0.16,0.44 0.02,0.41 -0.06,0.38M-0.3-0.9C-0.31-0.74 -0.23-0.42 -0.14-0.19M-0.4-0.73C-0.44-0.65 -0.44-0.47 -0.4-0.33M-0.44-0.42C-0.44-0.48 -0.45-0.56 -0.47-0.61"},{"s":"#5C3E22","w":0.045,"d":"M-0.3-0.9C-0.36-0.76 -0.47-0.45 -0.55-0.24"},{"s":"#5C3E22","w":0.05,"d":"M-0.4-0.73C-0.4-0.62 -0.48-0.46 -0.58-0.39"},{"s":"#5C3E22","w":0.06,"d":"M-0.5-0.03C-0.37,0.07 -0.14,0.23 0,0.33"},{"s":"#5C3E22","w":0.065,"d":"M-0.47-0.16C-0.47-0.32 -0.44-0.57 -0.4-0.73"},{"s":"#5C3E22","w":0.08,"d":"M0.33-0.6C0.16-0.65 -0.12-0.68 -0.28-0.65"},{"s":"#7A5530","w":0.02,"d":"M-0.54-0.23C-0.45-0.13 -0.35,0.08 -0.32,0.24M-0.62-0.48C-0.63-0.32 -0.61-0.03 -0.59,0.14M-0.62-0.48C-0.65-0.4 -0.66-0.21 -0.66-0.08"},{"s":"#7A5530","w":0.025,"d":"M-0.42,0.03C-0.51-0.08 -0.64-0.28 -0.69-0.41M0.18,0.87C0,0.81 -0.23,0.66 -0.35,0.53M-0.19,0.12C-0.11,0.15 0.03,0.19 0.12,0.2M-0.21-0.68C-0.13-0.64 0.01-0.59 0.11-0.57"},{"s":"#7A5530","w":0.03,"d":"M0.26-0.48C0.12-0.49 -0.09-0.57 -0.22-0.65M-0.31,0.1C-0.39-0.01 -0.49-0.16 -0.54-0.23M-0.71,0.35C-0.76,0.18 -0.83-0.11 -0.86-0.28M0.55,0.45C0.47,0.49 0.32,0.57 0.2,0.63M-0.1,0.19C-0.18,0.15 -0.29,0.08 -0.35,0.03"},{"s":"#7A5530","w":0.035,"d":"M0.01,0.5C-0.05,0.4 -0.2,0.27 -0.32,0.22M0.81-0.16C0.87-0.26 0.93-0.43 0.9-0.5M0.26-0.48C0.37-0.38 0.54-0.25 0.65-0.19M-0.71,0.35C-0.68,0.55 -0.53,0.84 -0.37,0.98M0.01,0.5C-0.13,0.48 -0.35,0.4 -0.48,0.33M-0.73-0.43C-0.63-0.43 -0.48-0.47 -0.38-0.51"},{"s":"#7A5530","w":0.04,"d":"M0.11,0.51C0.21,0.58 0.34,0.69 0.4,0.76M0.11,0.51C0.27,0.48 0.51,0.53 0.64,0.62M-0.37,0.76C-0.2,0.77 0.04,0.82 0.18,0.87M-0.38-0.06C-0.35,0.03 -0.27,0.11 -0.19,0.12"},{"s":"#7A5530","w":0.045,"d":"M-0.41-0.03C-0.32-0.03 -0.18,0.01 -0.09,0.05M-0.41-0.03C-0.33-0.02 -0.19,0.01 -0.11,0.04M-0.38-0.06C-0.34,0.06 -0.21,0.17 -0.1,0.19"},{"s":"#7A5530","w":0.05,"d":"M-0.37,0.76C-0.49,0.66 -0.64,0.47 -0.71,0.35M-0.28-0.65C-0.43-0.61 -0.63-0.51 -0.73-0.43M-0.73-0.17C-0.71-0.08 -0.61,0.07 -0.52,0.18M-0.58-0.05C-0.55-0.07 -0.48-0.06 -0.43-0.03M-0.44,1.05C-0.32,1.02 -0.07,0.98 0.13,0.97"},{"s":"#7A5530","w":0.055,"d":"M-0.28-0.65C-0.14-0.58 0.11-0.5 0.26-0.48M0.48,0.56C0.37,0.63 0.21,0.61 0.11,0.51M0.71-0.68C0.75-0.55 0.82-0.3 0.87-0.14M0.48,0.56C0.33,0.59 0.13,0.56 0.01,0.5"},{"s":"#7A5530","w":0.06,"d":"M-0.73-0.17C-0.67-0.13 -0.56-0.11 -0.51-0.12M0.3,0.49C0.48,0.38 0.7,0.2 0.79,0.09M0.71-0.68C0.62-0.79 0.43-0.92 0.29-0.96"},{"s":"#7A5530","w":0.065,"d":"M-0.11,0.36C-0.2,0.25 -0.33,0.06 -0.38-0.06M-0.33-0.91C-0.4-0.83 -0.45-0.7 -0.44-0.62"},{"s":"#7A5530","w":0.07,"d":"M-0.08-0.05C-0.24-0.04 -0.46-0.03 -0.58-0.05"},{"s":"#7A5530","w":0.075,"d":"M0.06,0.52C0.2,0.54 0.38,0.55 0.48,0.56M0.08-0.05C-0.05-0.09 -0.27-0.08 -0.41-0.03"},{"s":"#7A5530","w":0.085,"d":"M0.86,0.16C0.89-0.08 0.82-0.45 0.71-0.68"},{"s":"#A87C45","w":0.02,"d":"M-0.54-0.23C-0.6-0.36 -0.64-0.52 -0.63-0.6"},{"s":"#A87C45","w":0.025,"d":"M0.18,0.87C0.27,0.85 0.39,0.8 0.44,0.76M0.71-0.2C0.7-0.13 0.68-0.03 0.68,0.02M-0.5-0.86C-0.39-0.87 -0.22-0.86 -0.13-0.84M0.3,0.22C0.3,0.17 0.3,0.11 0.31,0.09M0.31,0.26C0.36,0.29 0.42,0.27 0.45,0.22"},{"s":"#A87C45","w":0.03,"d":"M-0.72-0.6C-0.77-0.46 -0.87-0.2 -0.92-0.02M0.55,0.45C0.64,0.33 0.77,0.22 0.84,0.19M-1.11-0.06C-1.13-0.21 -1.09-0.43 -1.02-0.54M-0.42-0.89C-0.57-0.81 -0.76-0.64 -0.86-0.52M-0.5-0.86C-0.63-0.74 -0.85-0.54 -0.98-0.42M0.23-0.14C0.23-0.11 0.23-0.06 0.24-0.02M-0.42,0.19C-0.41,0.19 -0.38,0.14 -0.36,0.1M-0.56-0.78C-0.46-0.8 -0.3-0.82 -0.2-0.82M0.5-0.45C0.58-0.4 0.61-0.37 0.59-0.37M-0.06,0.34C-0.09,0.4 -0.1,0.42 -0.08,0.39"},{"s":"#A87C45","w":0.035,"d":"M-0.18-0.9C-0.24-0.87 -0.32-0.82 -0.35-0.8M-0.19,0.25C-0.21,0.19 -0.2,0.13 -0.15,0.11M0.54,0.88C0.53,0.96 0.49,1.03 0.42,0.98M-0.39-0.83C-0.52-0.74 -0.63-0.58 -0.62-0.48M-0.44-0.55C-0.4-0.55 -0.3-0.61 -0.21-0.68M-0.15,0.13C-0.12,0.17 -0.12,0.22 -0.16,0.23M-0.66-0.02C-0.63-0.03 -0.59,0 -0.56,0.06M0.73-0.51C0.7-0.52 0.63-0.56 0.58-0.61M-0.18-1.04C-0.11-1.09 0.06-1.13 0.19-1.11M0.29,0.18C0.31,0.2 0.32,0.21 0.3,0.22M0.73-0.54C0.65-0.6 0.54-0.69 0.49-0.76"},{"s":"#A87C45","w":0.04,"d":"M-0.16-1C-0.19-0.96 -0.24-0.97 -0.28-1.01M0.79,0.09C0.77,0.23 0.66,0.39 0.55,0.45M0.58,0.13C0.55,0.21 0.45,0.35 0.34,0.44M-0.31-0.01C-0.31,0.05 -0.27,0.07 -0.23,0.04M-0.88-0.25C-0.84-0.42 -0.69-0.66 -0.56-0.78M-0.39-0.83C-0.48-0.79 -0.63-0.69 -0.72-0.6M0.26-0.06C0.26-0.06 0.23-0.09 0.21-0.13M-0.31-0.01C-0.32-0.08 -0.33-0.12 -0.35-0.1M0.23-0.14C0.21-0.15 0.17-0.16 0.13-0.18M-0.19,0.25C-0.18,0.27 -0.14,0.31 -0.12,0.32M-0.65-0.02C-0.64-0.13 -0.56-0.28 -0.47-0.35M0.36,0.78C0.45,0.74 0.63,0.66 0.78,0.6M0.26-0.06C0.24-0.08 0.22-0.06 0.21-0.01M-0.42,0.19C-0.43,0.18 -0.44,0.13 -0.43,0.09M-0.44-0.55C-0.47-0.51 -0.5-0.41 -0.51-0.34M-0.05,0.27C0,0.31 0.04,0.37 0.04,0.4M-0.05,0.27C-0.04,0.31 0.02,0.35 0.08,0.35M-0.44,1.05C-0.58,1.03 -0.7,0.89 -0.73,0.76M0.43,0.21C0.38,0.25 0.29,0.29 0.21,0.31M-0.63,0.81C-0.52,0.97 -0.3,1.13 -0.14,1.15"},{"s":"#A87C45","w":0.045,"d":"M-0.84-0.58C-0.74-0.69 -0.55-0.83 -0.42-0.89M-0.04,0.1C-0.09,0.06 -0.15,0.06 -0.18,0.09M-0.84-0.58C-0.75-0.65 -0.6-0.77 -0.5-0.86M0.79,0.09C0.79-0.04 0.76-0.17 0.71-0.2M0.58,0.13C0.63,0.04 0.64-0.09 0.62-0.16M-0.65-0.02C-0.62,0.06 -0.57,0.18 -0.53,0.24M-0.46-0.52C-0.45-0.6 -0.34-0.74 -0.24-0.83M-0.28-0.35C-0.2-0.39 -0.06-0.41 0.03-0.38M0.43,0.21C0.42,0.23 0.37,0.26 0.31,0.26"},{"s":"#A87C45","w":0.05,"d":"M-0.44-0.62C-0.38-0.75 -0.26-0.88 -0.18-0.9M-0.44-0.62C-0.44-0.77 -0.33-0.96 -0.18-1.04M-0.04,0.26C0.01,0.25 0.09,0.23 0.13,0.23M-0.04,0.1C0.01,0.06 0.07,0.07 0.1,0.12M-0.04,0.26C0,0.29 0.07,0.32 0.13,0.32M-0.58-0.05C-0.63,0 -0.66,0.01 -0.66-0.02M-0.33,0.11C-0.35,0.13 -0.4,0.17 -0.42,0.19M0.64-0.34C0.58-0.41 0.51-0.46 0.5-0.45M0.64-0.34C0.65-0.32 0.64-0.29 0.62-0.28M-0.28-0.35C-0.2-0.36 -0.09-0.36 -0.03-0.35M-0.04,0.42C-0.11,0.37 -0.13,0.28 -0.09,0.22"},{"s":"#A87C45","w":0.055,"d":"M-0.13,0.05C-0.16,0.11 -0.18,0.2 -0.19,0.25M0.18,0.02C0.21,0.04 0.25,0 0.26-0.06M0.14,0.05C0.15-0.02 0.19-0.11 0.23-0.14"},{"s":"#A87C45","w":0.06,"d":"M-0.56-0.34C-0.56-0.38 -0.51-0.47 -0.44-0.55"},{"s":"#A87C45","w":0.065,"d":"M0.07,0.94C-0.06,1.04 -0.29,1.08 -0.44,1.05M0-1.08C-0.05-1.1 -0.19-1.03 -0.3-0.9M-0.27,0.01C-0.21,0.05 -0.11,0.17 -0.04,0.26M-0.13,0.1C-0.19,0.04 -0.27,0 -0.31-0.01M0.75,0.34C0.67,0.49 0.5,0.69 0.36,0.78M0.45-0.21C0.53-0.16 0.59-0.01 0.58,0.13M-0.51,0.3C-0.55,0.21 -0.62,0.06 -0.65-0.02"},{"s":"#A87C45","w":0.07,"d":"M0.35,0.85C0.19,0.87 -0.13,0.83 -0.37,0.76M-0.94,0.31C-1,0.06 -0.96-0.34 -0.84-0.58M0.47-0.39C0.55-0.37 0.63-0.35 0.64-0.34"},{"s":"#A87C45","w":0.075,"d":"M-0.19,0.02C-0.16,0.07 -0.09,0.11 -0.04,0.1M-0.44,0.12C-0.43,0.06 -0.38,0.05 -0.33,0.11M0.07-0.33C-0.02-0.34 -0.18-0.35 -0.28-0.35"},{"s":"#A87C45","w":0.085,"d":"M-0.73-0.41C-0.76-0.34 -0.76-0.23 -0.73-0.17"},{"s":"#C9A46A","w":0.025,"d":"M0.79-0.44C0.76-0.53 0.68-0.68 0.62-0.79M0.21,0.31C0.13,0.32 0,0.29 -0.08,0.25M0.18,0.04C0.2,0.13 0.24,0.21 0.28,0.22M0.79-0.44C0.8-0.26 0.8,0.02 0.78,0.18M0.91-0.19C0.85-0.1 0.76,0.04 0.71,0.11"},{"s":"#C9A46A","w":0.03,"d":"M0.71-0.2C0.62-0.31 0.5-0.4 0.44-0.41M-0.09,0.22C-0.15,0.16 -0.16,0.05 -0.11-0.02M0.31,0.26C0.25,0.2 0.16,0.2 0.09,0.25M0.49,0.69C0.61,0.59 0.8,0.38 0.9,0.21M0.28,0.06C0.28-0.03 0.2-0.12 0.11-0.15M0.62-0.28C0.55-0.24 0.43-0.11 0.35,0.01M0.67,0.04C0.68,0.05 0.67,0.05 0.66,0.04M0.5,0.55C0.27,0.61 -0.08,0.73 -0.26,0.84M-0.3,0.27C-0.32,0.33 -0.36,0.44 -0.39,0.52M0.47,0.21C0.34,0.38 0.06,0.63 -0.11,0.73M-0.23,0.12C-0.2,0 -0.2-0.19 -0.22-0.31"},{"s":"#C9A46A","w":0.035,"d":"M0.34-1.08C0.46-1.06 0.62-0.97 0.69-0.88M-0.09,0.22C-0.05,0.3 -0.05,0.4 -0.1,0.45M-0.66-0.02C-0.63-0.04 -0.52-0.06 -0.43-0.08M0.86,0.06C0.86,0 0.88-0.11 0.91-0.19M0.05-0.12C0.09-0.07 0.15,0 0.18,0.04M-0.24,0.28C-0.23,0.22 -0.23,0.12 -0.24,0.06M0.38-0.25C0.33-0.2 0.3-0.06 0.32,0.06M0.5,0.55C0.59,0.39 0.73,0.13 0.83,0M0.47,0.21C0.61,0.02 0.77-0.29 0.81-0.46M-0.23,0.12C-0.35,0.28 -0.47,0.56 -0.48,0.71"},{"s":"#C9A46A","w":0.04,"d":"M0.36,0.78C0.25,0.77 0.07,0.75 -0.03,0.74M0.38-0.25C0.4-0.27 0.41-0.36 0.41-0.45M0.72-0.12C0.85-0.08 1,0.01 1.03,0.06M-0.22,0.32C-0.24,0.31 -0.28,0.34 -0.31,0.39M-0.08-0.03C-0.13,0.05 -0.22,0.13 -0.27,0.15M0.75,0.06C0.82-0.01 0.91-0.07 0.96-0.06M0.78,0.39C0.75,0.36 0.75,0.39 0.79,0.46M0.05-0.12C0.14-0.11 0.25-0.03 0.28,0.06M0.81,0.29C0.83,0.07 0.82-0.26 0.79-0.44M0.76,0.22C0.76,0.37 0.78,0.5 0.81,0.52M0.81,0.29C0.74,0.41 0.59,0.59 0.49,0.69M-0.57,0.68C-0.42,0.74 -0.17,0.86 -0.01,0.94M0.68,0.15C0.64,0.11 0.64,0.06 0.67,0.04M0.75,0.06C0.63,0.13 0.45,0.16 0.36,0.13M0.74,0.15C0.69,0.25 0.58,0.38 0.5,0.45"},{"s":"#C9A46A","w":0.045,"d":"M0.72-0.12C0.76-0.04 0.83,0 0.87-0.02M0.89-0.06C0.93-0.08 0.89-0.1 0.8-0.11M-0.24,0.28C-0.23,0.19 -0.16,0.08 -0.09,0.02M-0.57,0.68C-0.42,0.71 -0.16,0.72 0,0.7M0.03,0.77C0.18,0.76 0.4,0.66 0.5,0.55M0.76,0.22C0.6,0.14 0.34-0.05 0.19-0.2"},{"s":"#C9A46A","w":0.05,"d":"M-0.42,0.54C-0.37,0.47 -0.32,0.35 -0.3,0.27M-0.47,0.81C-0.37,0.68 -0.25,0.35 -0.23,0.12M-0.47,0.81C-0.44,0.65 -0.39,0.32 -0.37,0.1M0.03,0.77C0.12,0.62 0.33,0.36 0.47,0.21"},{"s":"#C9A46A","w":0.055,"d":"M-0.33,0.11C-0.25,0.1 -0.14,0.04 -0.08-0.03"},{"s":"#C9A46A","w":0.06,"d":"M-0.46-0.52C-0.38-0.61 -0.23-0.72 -0.13-0.76M-0.19,0.4C-0.25,0.37 -0.27,0.31 -0.24,0.28M0.18,0.11C0.27,0.04 0.36-0.12 0.38-0.25"},{"s":"#C9A46A","w":0.065,"d":"M0.14,0.16C0.22,0.23 0.35,0.25 0.43,0.21M0.99-0.14C0.91-0.14 0.8-0.05 0.75,0.06M-1.05,0.15C-0.95,0.33 -0.73,0.56 -0.57,0.68M0.95-0.33C0.96-0.14 0.9,0.13 0.81,0.29M0.82,0.71C0.86,0.59 0.83,0.37 0.76,0.22M0.33-0.22C0.47-0.26 0.64-0.22 0.72-0.12"},{"s":"#C9A46A","w":0.07,"d":"M-0.15-0.05C-0.12,0.03 -0.08,0.17 -0.05,0.27M0.58,0.5C0.65,0.34 0.73,0.06 0.75-0.11"},{"s":"#C9A46A","w":0.075,"d":"M-0.29,0C-0.35,0.26 -0.44,0.64 -0.47,0.81"},{"s":"#C9A46A","w":0.08,"d":"M-0.55,0.89C-0.41,0.9 -0.15,0.84 0.03,0.77"},{"s":"#D4B57A","w":0.025,"d":"M-0.51-0.34C-0.48-0.21 -0.38-0.09 -0.3-0.07M-0.51-0.34C-0.54-0.26 -0.51-0.15 -0.45-0.11M0.91-0.19C0.91-0.26 0.85-0.35 0.78-0.39"},{"s":"#D4B57A","w":0.03,"d":"M0.12-0.28C0.21-0.33 0.25-0.45 0.22-0.54M-0.37,0.1C-0.33-0.14 -0.23-0.54 -0.16-0.73M-0.13-0.46C-0.19-0.35 -0.28-0.12 -0.32,0.01"},{"s":"#D4B57A","w":0.035,"d":"M0.12-0.28C0.15-0.36 0.21-0.49 0.25-0.56M0.17-0.36C0.17-0.29 0.1-0.19 0.01-0.13"},{"s":"#D4B57A","w":0.04,"d":"M0.73-0.51C0.7-0.39 0.6-0.26 0.5-0.21"},{"s":"#D4B57A","w":0.05,"d":"M-0.54-0.21C-0.49-0.29 -0.38-0.42 -0.28-0.51M0.75-0.11C0.75-0.24 0.74-0.44 0.73-0.54"},{"s":"#D4B57A","w":0.055,"d":"M0.22-0.43C0.15-0.42 0.1-0.35 0.12-0.28M0.75-0.11C0.77-0.23 0.76-0.41 0.73-0.51"},{"s":"#D4B57A","w":0.06,"d":"M0.19-0.78C0.02-0.87 -0.24-0.89 -0.39-0.83M-0.26-0.25C-0.2-0.17 -0.06-0.11 0.05-0.12"},{"s":"#D4B57A","w":0.085,"d":"M-0.59,0.02C-0.6-0.15 -0.54-0.39 -0.46-0.52"}],"2":[{"s":"#5C3E22","w":0.025,"d":"M0.31,0.27C0.32,0.14 0.28-0.09 0.22-0.22"},{"s":"#5C3E22","w":0.03,"d":"M0.15,0.68C0.15,0.52 0.12,0.21 0.09,0M-0.81-0.02C-0.67-0.13 -0.4-0.24 -0.2-0.26"},{"s":"#5C3E22","w":0.035,"d":"M0.27,0.28C0.38,0.22 0.47,0.06 0.47-0.06M0.13,0.48C0.15,0.39 0.19,0.22 0.23,0.11M-0.69-0.04C-0.57-0.08 -0.37-0.1 -0.23-0.1"},{"s":"#5C3E22","w":0.04,"d":"M-0.47-0.79C-0.45-0.62 -0.37-0.34 -0.28-0.16M-0.58-0.24C-0.75-0.09 -0.89,0.17 -0.92,0.32"},{"s":"#5C3E22","w":0.045,"d":"M0.01,0.78C0.11,0.82 0.25,0.84 0.33,0.84M0.48,0.47C0.5,0.33 0.49,0.08 0.47-0.07M-0.47-0.79C-0.46-0.66 -0.51-0.44 -0.58-0.31M0.32-0.31C0.32-0.15 0.31,0.11 0.31,0.27"},{"s":"#5C3E22","w":0.05,"d":"M-0.21-0.12C-0.36-0.12 -0.57-0.09 -0.69-0.04"},{"s":"#5C3E22","w":0.055,"d":"M0.08,0.03C-0.01-0.05 -0.16-0.14 -0.26-0.16M-0.21-0.12C-0.4-0.03 -0.66,0.02 -0.81-0.02M0.37-0.07C0.3,0.02 0.25,0.18 0.27,0.28M0.37-0.07C0.32,0.1 0.21,0.35 0.13,0.48M-0.2,1.09C-0.09,1.06 0.08,0.86 0.15,0.68"},{"s":"#5C3E22","w":0.065,"d":"M0.08,0.03C0.19,0.02 0.36,0.05 0.45,0.1"},{"s":"#5C3E22","w":0.075,"d":"M0.32-0.18C0.39-0.01 0.47,0.28 0.48,0.47"},{"s":"#5C3E22","w":0.085,"d":"M-0.35-0.14C-0.25-0.05 -0.06,0.03 0.08,0.03M-0.81,0.2C-0.67,0.16 -0.4,0.01 -0.21-0.12"},{"s":"#7A5530","w":0.03,"d":"M-0.34-0.33C-0.44-0.22 -0.52-0.05 -0.53,0.06"},{"s":"#7A5530","w":0.035,"d":"M0.13,0.48C0.05,0.57 -0.1,0.69 -0.19,0.73M-0.42-0.51C-0.31-0.6 -0.11-0.71 0.02-0.75M-0.42-0.43C-0.27-0.53 -0.07-0.67 0.03-0.75M-0.42-0.51C-0.52-0.36 -0.69-0.17 -0.79-0.07"},{"s":"#7A5530","w":0.04,"d":"M0.41-0.1C0.34-0.19 0.19-0.28 0.07-0.29M0.41-0.1C0.3-0.05 0.12-0.06 0.01-0.12"},{"s":"#7A5530","w":0.045,"d":"M0.26-0.85C0.41-0.84 0.63-0.74 0.72-0.64M0.95,0.32C1.02,0.26 1.09,0.13 1.09,0.06M0.19-0.7C0.25-0.57 0.4-0.37 0.53-0.25"},{"s":"#7A5530","w":0.05,"d":"M1.06,0.38C1.06,0.24 0.9,0.02 0.71-0.08M-0.06-0.55C-0.13-0.49 -0.26-0.39 -0.34-0.33M-0.8-0.26C-0.69-0.37 -0.52-0.48 -0.42-0.51"},{"s":"#7A5530","w":0.055,"d":"M0.48,0.47C0.45,0.56 0.45,0.68 0.49,0.73M-0.03-0.28C-0.12-0.24 -0.25-0.14 -0.32-0.07"},{"s":"#7A5530","w":0.06,"d":"M-0.3-0.14C-0.13-0.2 0.19-0.18 0.41-0.1M-0.06-0.55C-0.15-0.52 -0.31-0.47 -0.42-0.43"},{"s":"#7A5530","w":0.07,"d":"M-0.29-1.02C-0.3-0.99 -0.38-0.88 -0.47-0.79"},{"s":"#7A5530","w":0.08,"d":"M-0.62-0.15C-0.48-0.3 -0.23-0.48 -0.06-0.55M-0.38,0.05C-0.31-0.07 -0.15-0.22 -0.03-0.28"},{"s":"#7A5530","w":0.085,"d":"M0.27-0.55C0.26-0.44 0.31-0.22 0.37-0.07M-0.1,0.59C-0.23,0.49 -0.45,0.32 -0.59,0.21"},{"s":"#7A5530","w":0.09,"d":"M0.11,0.72C0.05,0.89 -0.1,1.06 -0.2,1.09"},{"s":"#A87C45","w":0.02,"d":"M0.6,0.01C0.57-0.01 0.5-0.01 0.45,0.01"},{"s":"#A87C45","w":0.025,"d":"M0.63-0.06C0.61-0.08 0.63-0.03 0.67,0.06M0.5,0.9C0.43,0.91 0.26,0.91 0.12,0.91"},{"s":"#A87C45","w":0.03,"d":"M-0.18-0.08C-0.14-0.07 -0.09-0.08 -0.06-0.11M-0.18-0.08C-0.17-0.05 -0.18-0.03 -0.21-0.04M-0.65,0.03C-0.63,0.12 -0.57,0.24 -0.51,0.29M-0.77,0.27C-0.78,0.17 -0.75,0.01 -0.7-0.09M-0.8,0.06C-0.79,0.15 -0.77,0.28 -0.76,0.36M-0.69,0.03C-0.71-0.04 -0.71-0.1 -0.7-0.09M-0.25,0.44C-0.18,0.48 -0.05,0.49 0.03,0.48"},{"s":"#A87C45","w":0.035,"d":"M-0.32-0.07C-0.38-0.04 -0.42,0.04 -0.42,0.11M-0.01,0.62C0.11,0.59 0.29,0.61 0.39,0.65M0.17-0.96C0.11-0.97 0.02-0.92 -0.04-0.84M-0.77,0.27C-0.75,0.16 -0.74-0.03 -0.74-0.13M0.23,0.19C0.19,0.19 0.13,0.18 0.1,0.19M0.22-0.28C0.22-0.28 0.28-0.25 0.34-0.21M0.6,0.76C0.62,0.76 0.61,0.72 0.59,0.67M-0.61-0.08C-0.62-0.15 -0.59-0.17 -0.54-0.13M0.22,0.54C0.28,0.5 0.35,0.45 0.37,0.41M0.14-0.95C0.15-1.03 0.16-1.16 0.15-1.15"},{"s":"#A87C45","w":0.04,"d":"M-0.81-0.02C-0.91,0.12 -0.97,0.23 -0.95,0.24M-0.61-0.55C-0.64-0.61 -0.61-0.63 -0.55-0.61M0.23,0.19C0.23,0.17 0.18,0.17 0.14,0.2M-0.84-0.04C-0.84-0.01 -0.82,0.03 -0.8,0.06M0.17-0.96C0.12-0.95 0.03-0.88 -0.03-0.8M0.6,0.99C0.44,1.1 0.16,1.17 -0.01,1.16M-0.12,0.57C-0.2,0.59 -0.27,0.55 -0.28,0.48M1,0.58C1.03,0.53 1.03,0.42 1.01,0.36M-0.16,0.29C-0.21,0.29 -0.27,0.22 -0.3,0.14M-0.07,0.29C-0.12,0.28 -0.19,0.22 -0.21,0.15M0.05-0.4C0.1-0.4 0.16-0.4 0.18-0.39M0.11-0.22C0.08-0.26 0.04-0.29 0.02-0.29M0.59,0.04C0.59,0.09 0.6,0.07 0.6,0.01M-0.05-0.46C0.03-0.45 0.18-0.41 0.28-0.37M0.87-0.28C0.74-0.44 0.55-0.67 0.45-0.78M0.21,0.88C0.3,0.89 0.43,0.9 0.5,0.9"},{"s":"#A87C45","w":0.045,"d":"M1,0.37C0.96,0.37 0.89,0.3 0.84,0.21M-0.16-0.16C-0.13-0.1 -0.14-0.06 -0.18-0.08M-0.03-0.28C0.03-0.31 0.14-0.31 0.22-0.28M0.19-0.7C0.07-0.67 -0.09-0.68 -0.17-0.71M-0.47-0.74C-0.66-0.63 -0.88-0.37 -0.97-0.16M-0.65-0.18C-0.67-0.07 -0.65,0.1 -0.61,0.19M0.53-0.18C0.55-0.11 0.56,0 0.56,0.07M-1.02,0.4C-1.01,0.56 -0.88,0.76 -0.77,0.85M0.05-0.4C0.02-0.38 -0.01-0.34 -0.02-0.32M0.47,0.03C0.48,0.12 0.47,0.24 0.44,0.3M0.77,0.57C0.67,0.69 0.49,0.87 0.37,0.97M-0.31-0.13C-0.34-0.07 -0.37-0.02 -0.36-0.01M-0.22,0.67C-0.15,0.69 -0.07,0.68 -0.04,0.64M-0.16,0.29C-0.18,0.27 -0.24,0.2 -0.27,0.14M1.06,0.38C1.07,0.49 0.99,0.59 0.89,0.59M0.59,0.04C0.6-0.05 0.62-0.09 0.63-0.06M0.87-0.28C0.92-0.32 0.89-0.41 0.8-0.48M0.15,0.16C0.22,0.13 0.28,0.13 0.29,0.16M1,0.37C0.98,0.43 0.86,0.5 0.74,0.52M0.15,0.16C0.18,0.17 0.21,0.17 0.23,0.16M-0.05-0.46C-0.04-0.42 0.05-0.38 0.15-0.39M-0.22,0.32C-0.27,0.27 -0.33,0.21 -0.35,0.19M-0.22,0.67C-0.25,0.61 -0.26,0.51 -0.26,0.45M-0.69-0.24C-0.68-0.37 -0.61-0.5 -0.53-0.53M-0.69-0.66C-0.89-0.55 -1.12-0.27 -1.13-0.07M0.95-0.43C0.95-0.48 0.87-0.59 0.78-0.67"},{"s":"#A87C45","w":0.05,"d":"M-0.4,0.36C-0.33,0.48 -0.15,0.59 -0.01,0.62M-0.8-0.26C-0.81-0.1 -0.8,0.14 -0.77,0.27M0.53-0.18C0.57-0.09 0.59,0.06 0.56,0.15M0.77,0.57C0.81,0.46 0.85,0.27 0.87,0.15M-0.47-0.74C-0.32-0.8 -0.05-0.87 0.13-0.91M-0.01,0.57C-0.08,0.53 -0.19,0.47 -0.25,0.44"},{"s":"#A87C45","w":0.055,"d":"M-0.59,0.21C-0.62,0.21 -0.65,0.12 -0.65,0.03M-0.31-0.13C-0.27-0.17 -0.19-0.2 -0.12-0.2M0.22,0.3C0.25,0.28 0.29,0.24 0.31,0.2M0.22,0.3C0.24,0.28 0.28,0.23 0.31,0.18M-0.69-0.13C-0.73-0.04 -0.73,0.03 -0.69,0.03M-0.01,0.57C0.05,0.54 0.16,0.52 0.22,0.54M-0.65-0.29C-0.71-0.19 -0.75,0.01 -0.75,0.16"},{"s":"#A87C45","w":0.06,"d":"M-0.2,1.09C-0.3,1.12 -0.37,1.12 -0.36,1.1M-0.69-0.13C-0.64-0.17 -0.6-0.15 -0.61-0.08"},{"s":"#A87C45","w":0.065,"d":"M0.92,0.16C0.98,0.26 1.01,0.35 1,0.37M-0.59,0.21C-0.64,0.11 -0.67-0.07 -0.65-0.18M-0.03,0.48C-0.14,0.52 -0.22,0.61 -0.22,0.67M-0.25-0.14C-0.21-0.24 -0.12-0.39 -0.05-0.46M0.25,0.13C0.27,0.11 0.26,0.14 0.23,0.19M0.42,0.97C0.52,0.86 0.68,0.68 0.77,0.57M0.01,0.29C-0.03,0.27 -0.11,0.27 -0.16,0.29"},{"s":"#A87C45","w":0.07,"d":"M-0.8-0.31C-0.74-0.44 -0.59-0.63 -0.47-0.74M-0.46-0.68C-0.25-0.74 0.04-0.74 0.19-0.7M0.39,0.37C0.47,0.23 0.54-0.01 0.53-0.18M0.55-0.73C0.69-0.59 0.83-0.38 0.87-0.28M0.81,0.74C0.96,0.65 1.08,0.48 1.06,0.38M0.15-0.11C0.1-0.21 0.05-0.34 0.05-0.4M-0.06,0.16C-0.01,0.11 0.09,0.11 0.15,0.16M-0.39,0.18C-0.34,0.2 -0.27,0.26 -0.22,0.32"},{"s":"#A87C45","w":0.075,"d":"M0.01-0.25C-0.09-0.25 -0.23-0.2 -0.31-0.13M-0.03,0.34C0.05,0.34 0.17,0.32 0.22,0.3"},{"s":"#A87C45","w":0.08,"d":"M-0.91,0.32C-0.95,0.14 -0.9-0.12 -0.8-0.26"},{"s":"#A87C45","w":0.085,"d":"M-0.41-0.03C-0.53-0.07 -0.66-0.11 -0.69-0.13"},{"s":"#A87C45","w":0.09,"d":"M0.34,0.48C0.25,0.55 0.09,0.59 -0.01,0.57"},{"s":"#C9A46A","w":0.025,"d":"M-0.1,0.09C-0.24,0.08 -0.42,0.08 -0.5,0.08M0.25,0.01C0.16,0.03 0.02,0.02 -0.08,0M-0.39,0.15C-0.4,0.04 -0.4-0.12 -0.41-0.22M-0.06,0.68C-0.26,0.56 -0.5,0.29 -0.61,0.08M-0.39,0.15C-0.31,0.28 -0.14,0.48 -0.01,0.58"},{"s":"#C9A46A","w":0.03,"d":"M-0.45,0.36C-0.36,0.39 -0.32,0.49 -0.36,0.58M-0.1,0.09C-0.22,0.14 -0.36,0.25 -0.43,0.33M0.25,0.01C0.18,0.01 0.08,0.07 0.02,0.12M0.16,0.26C0.14,0.36 0.06,0.5 -0.02,0.56M-0.38,0.91C-0.33,0.89 -0.22,0.82 -0.15,0.75M0.18,0.06C0.12,0.18 0.04,0.38 0,0.5M-0.42,0.37C-0.39,0.26 -0.3,0.07 -0.22-0.05"},{"s":"#C9A46A","w":0.035,"d":"M-0.36,1.1C-0.39,1.1 -0.44,1.02 -0.47,0.95M0.76-0.07C0.8,0 0.86,0.16 0.9,0.3M0.63-0.08C0.65,0.03 0.72,0.15 0.79,0.19M-0.23,0.6C-0.38,0.53 -0.54,0.35 -0.59,0.2M-0.23,0.6C-0.36,0.51 -0.49,0.31 -0.51,0.16M-0.45,0.36C-0.44,0.44 -0.37,0.54 -0.3,0.57M-0.28-0.15C-0.43,0.01 -0.54,0.3 -0.53,0.51M-0.03,0.74C-0.14,0.58 -0.3,0.31 -0.39,0.15M-0.06,0.68C-0.11,0.52 -0.15,0.24 -0.16,0.05M0.29,0.17C0.33,0.01 0.33-0.24 0.29-0.39"},{"s":"#C9A46A","w":0.04,"d":"M-0.22,0.32C-0.16,0.36 -0.06,0.41 0.01,0.42M-0.33,0.57C-0.29,0.65 -0.29,0.76 -0.34,0.8M-0.36,1.1C-0.45,1.07 -0.49,0.96 -0.45,0.85M-0.33,0.57C-0.35,0.48 -0.38,0.34 -0.4,0.27M0.53-0.11C0.44-0.12 0.31-0.07 0.25,0.01M0.42-0.03C0.27-0.03 0.03,0.02 -0.1,0.09M-0.04-0.18C-0.15-0.05 -0.33,0.15 -0.42,0.26M0.61,0.65C0.49,0.63 0.25,0.56 0.09,0.5"},{"s":"#C9A46A","w":0.045,"d":"M0.95-0.43C0.96-0.54 0.93-0.69 0.86-0.76M0.21,0.88C0.1,0.85 -0.02,0.76 -0.06,0.68M0.42-0.03C0.37,0.06 0.25,0.19 0.16,0.26M-0.04-0.18C-0.04-0.06 -0.08,0.14 -0.13,0.26"},{"s":"#C9A46A","w":0.05,"d":"M-0.55,0.13C-0.47,0.25 -0.33,0.46 -0.23,0.6M-0.38,0.47C-0.36,0.42 -0.4,0.37 -0.45,0.36M-0.4,0.25C-0.34,0.16 -0.28-0.02 -0.28-0.15M-0.15-0.25C-0.23-0.06 -0.35,0.22 -0.42,0.37"},{"s":"#C9A46A","w":0.055,"d":"M-0.4,0.25C-0.39,0.36 -0.36,0.5 -0.33,0.57"},{"s":"#C9A46A","w":0.06,"d":"M0.34-0.34C0.28-0.37 0.19-0.34 0.15-0.27M-0.55,0.13C-0.65,0.06 -0.71-0.11 -0.69-0.24"},{"s":"#C9A46A","w":0.065,"d":"M0.43,0.07C0.47,0.07 0.55,0.05 0.59,0.04M-0.21,0.65C-0.08,0.71 0.11,0.81 0.21,0.88"},{"s":"#C9A46A","w":0.075,"d":"M-0.37,0.69C-0.33,0.6 -0.35,0.41 -0.4,0.25M0.64,0.53C0.75,0.25 0.88-0.18 0.95-0.43"},{"s":"#D4B57A","w":0.025,"d":"M0.18-0.34C0.23-0.43 0.29-0.58 0.31-0.67"},{"s":"#D4B57A","w":0.03,"d":"M-0.28-0.15C-0.18-0.27 -0.02-0.46 0.06-0.58M0.18-0.34C0.23-0.47 0.36-0.68 0.43-0.76M-0.1-0.01C-0.19-0.15 -0.3-0.39 -0.36-0.51"},{"s":"#D4B57A","w":0.035,"d":"M-0.04-0.71C-0.04-0.57 -0.05-0.34 -0.06-0.19"},{"s":"#D4B57A","w":0.04,"d":"M0.15-0.27C0.11-0.21 0.04-0.1 0.01-0.02M1.01-0.35C0.93-0.42 0.73-0.49 0.58-0.5M-0.04-0.71C-0.05-0.58 -0.14-0.38 -0.24-0.27"},{"s":"#D4B57A","w":0.045,"d":"M-0.65-0.29C-0.54-0.4 -0.32-0.5 -0.16-0.53M0.08-0.53C0.2-0.61 0.3-0.73 0.31-0.79M0.15-0.27C0.12-0.18 0.03-0.09 -0.06-0.07M0.26-0.29C0.41-0.29 0.63-0.19 0.76-0.07M0.34-0.48C0.3-0.33 0.23-0.09 0.18,0.06M0.47-0.61C0.39-0.56 0.26-0.44 0.18-0.34"},{"s":"#D4B57A","w":0.05,"d":"M0.26-0.29C0.34-0.19 0.5-0.09 0.63-0.08M0.08-0.53C0.02-0.39 -0.01-0.12 0,0.06M0.34-0.48C0.3-0.33 0.29-0.03 0.29,0.17"},{"s":"#D4B57A","w":0.055,"d":"M-0.15-0.25C-0.08-0.37 -0.03-0.58 -0.04-0.71"},{"s":"#D4B57A","w":0.06,"d":"M0.05-0.73C0.05-0.82 0.1-0.92 0.17-0.96M0.76-0.28C0.7-0.18 0.55-0.07 0.42-0.03M0.47-0.61C0.32-0.51 0.09-0.32 -0.04-0.18"},{"s":"#D4B57A","w":0.07,"d":"M0.28-0.78C0.28-0.73 0.19-0.62 0.08-0.53M-0.41-0.53C-0.23-0.5 0.07-0.39 0.26-0.29"},{"s":"#D4B57A","w":0.075,"d":"M-0.05-0.44C-0.21-0.43 -0.49-0.37 -0.65-0.29"},{"s":"#D4B57A","w":0.08,"d":"M0.4-0.78C0.42-0.7 0.39-0.57 0.34-0.48"},{"s":"#D4B57A","w":0.085,"d":"M-0.61-0.43C-0.65-0.28 -0.62-0.03 -0.55,0.13M-0.23-0.01C-0.04-0.21 0.28-0.48 0.47-0.61"},{"s":"#D4B57A","w":0.09,"d":"M0.17-1.02C0.04-0.84 -0.1-0.49 -0.15-0.25"}],"3":[{"s":"#5C3E22","w":0.025,"d":"M0.3,0.48C0.32,0.3 0.25-0.02 0.16-0.23M-0.38-0.17C-0.37,0.04 -0.26,0.34 -0.13,0.49M0.23,0.69C0.19,0.57 0.12,0.41 0.06,0.33M-0.38-0.17C-0.44-0.33 -0.44-0.6 -0.39-0.77M0.12-0.49C0.02-0.58 -0.17-0.66 -0.31-0.67"},{"s":"#5C3E22","w":0.03,"d":"M-0.54,0.17C-0.4,0.38 -0.09,0.64 0.13,0.73M0.12-0.49C0.02-0.57 -0.14-0.66 -0.22-0.71"},{"s":"#5C3E22","w":0.035,"d":"M-0.54,0.17C-0.65-0.04 -0.74-0.4 -0.76-0.61"},{"s":"#5C3E22","w":0.04,"d":"M0.14,0.47C0.28,0.62 0.49,0.79 0.58,0.85M-0.23,0.32C-0.31,0.2 -0.37-0.02 -0.38-0.17M-0.38,0.01C-0.47-0.03 -0.6-0.18 -0.66-0.31M-0.1-1C0.02-1 0.21-0.94 0.31-0.87M-0.38,0.01C-0.43-0.11 -0.48-0.29 -0.5-0.39"},{"s":"#5C3E22","w":0.045,"d":"M0.52,0.34C0.41,0.34 0.2,0.34 0.06,0.32M0.2-0.25C0.22-0.33 0.22-0.47 0.2-0.56M0.46-0.21C0.35-0.26 0.2-0.38 0.12-0.49"},{"s":"#5C3E22","w":0.05,"d":"M-0.66-0.38C-0.67-0.23 -0.62,0.03 -0.54,0.17"},{"s":"#5C3E22","w":0.055,"d":"M0.15,0.12C0.06,0.27 -0.03,0.54 -0.05,0.71M0.15,0.12C0.07,0.24 -0.01,0.43 -0.03,0.54M-0.63-0.57C-0.61-0.38 -0.49-0.12 -0.38,0.01"},{"s":"#5C3E22","w":0.06,"d":"M-0.2,0.41C-0.03,0.36 0.25,0.29 0.41,0.26"},{"s":"#5C3E22","w":0.065,"d":"M-0.26-0.46C-0.33-0.25 -0.32,0.1 -0.23,0.32"},{"s":"#5C3E22","w":0.085,"d":"M0.24-0.48C0.22-0.32 0.18-0.05 0.15,0.12"},{"s":"#7A5530","w":0.02,"d":"M0.66,0.2C0.67,0.06 0.61-0.1 0.51-0.16"},{"s":"#7A5530","w":0.025,"d":"M0.3,0.48C0.29,0.6 0.27,0.74 0.24,0.81M0.01-0.62C0.11-0.5 0.28-0.34 0.41-0.27M0.91-0.5C1.04-0.34 1.15-0.04 1.14,0.14"},{"s":"#7A5530","w":0.03,"d":"M0.5-0.35C0.39-0.4 0.28-0.5 0.26-0.57M-0.02-0.68C0.11-0.66 0.32-0.6 0.44-0.56M0.2,0.55C0.26,0.44 0.33,0.28 0.36,0.19"},{"s":"#7A5530","w":0.035,"d":"M-0.4-0.09C-0.43-0.11 -0.5-0.14 -0.55-0.15M0.17,0.92C0.25,0.82 0.31,0.62 0.3,0.48M-0.01,0.66C-0.01,0.63 -0.01,0.61 0,0.62M-0.59-0.88C-0.64-0.79 -0.68-0.6 -0.68-0.46M0.17,0.92C0.16,0.84 0.19,0.74 0.23,0.69M-0.5,0.41C-0.39,0.44 -0.22,0.47 -0.12,0.46M0.6,0.44C0.64,0.3 0.63,0.11 0.58,0.02"},{"s":"#7A5530","w":0.04,"d":"M0.31,0.19C0.36,0.07 0.46-0.09 0.53-0.16M-0.23,0.32C-0.2,0.4 -0.19,0.53 -0.21,0.59M0.41,0.26C0.49,0.2 0.62,0.13 0.7,0.1M-0.02-0.68C-0.14-0.71 -0.33-0.67 -0.43-0.6M0.54-0.11C0.61-0.01 0.66,0.13 0.66,0.2M-0.16,0.05C-0.15,0.11 -0.12,0.23 -0.11,0.3M-0.18-0.23C-0.16-0.16 -0.11-0.09 -0.06-0.09M0.59-0.26C0.52-0.31 0.42-0.37 0.35-0.39M0.26-0.18C0.31-0.07 0.4,0.03 0.46,0.05M0.45-0.31C0.52-0.36 0.57-0.4 0.56-0.39"},{"s":"#7A5530","w":0.045,"d":"M0.46-0.21C0.33-0.32 0.12-0.51 0.01-0.62M0.31,0.19C0.28,0.29 0.18,0.39 0.08,0.42M0.41,0.26C0.29,0.25 0.11,0.31 0.03,0.4M-0.42,0.65C-0.43,0.58 -0.46,0.41 -0.47,0.26M0.74,0.18C0.68,0.03 0.57-0.21 0.5-0.35M-0.33,0.06C-0.27,0.19 -0.16,0.39 -0.1,0.49M0.38,0.71C0.37,0.65 0.33,0.6 0.29,0.62M0.26-0.18C0.15-0.18 -0.02-0.19 -0.11-0.21M-0.09,0.65C0,0.64 0.12,0.59 0.2,0.55M0.01-0.65C-0.08-0.65 -0.17-0.59 -0.19-0.53M-0.11,0.17C-0.09,0.22 -0.05,0.28 -0.01,0.29"},{"s":"#7A5530","w":0.05,"d":"M0.52,0.34C0.64,0.27 0.79,0.2 0.85,0.18M-0.51-0.28C-0.45-0.23 -0.41-0.15 -0.4-0.09M-0.2,0.41C-0.31,0.36 -0.44,0.36 -0.5,0.41M-0.16,0.05C-0.07,0.11 0.04,0.22 0.08,0.29"},{"s":"#7A5530","w":0.055,"d":"M-0.66-0.38C-0.59-0.54 -0.56-0.76 -0.59-0.88M-0.33,0.06C-0.29,0.16 -0.26,0.29 -0.27,0.35M0.45-0.57C0.34-0.59 0.13-0.64 -0.02-0.68"},{"s":"#7A5530","w":0.06,"d":"M0.17-0.4C0.3-0.35 0.49-0.28 0.59-0.26"},{"s":"#7A5530","w":0.065,"d":"M0.89,0.31C0.82,0.38 0.65,0.39 0.52,0.34M0.44-0.29C0.48-0.14 0.42,0.08 0.31,0.19M0.21,0.61C0.09,0.63 -0.11,0.68 -0.23,0.71M0.11,0.54C0.18,0.65 0.21,0.82 0.17,0.92M0.48,0.34C0.36,0.48 0.1,0.62 -0.09,0.65"},{"s":"#7A5530","w":0.07,"d":"M0.72,0.1C0.69,0.01 0.57-0.13 0.46-0.21M-0.04,0.31C-0.09,0.25 -0.15,0.13 -0.16,0.05M0.25-0.23C0.22-0.12 0.25,0.02 0.3,0.1"},{"s":"#7A5530","w":0.075,"d":"M-0.06-0.46C-0.14-0.35 -0.26-0.12 -0.33,0.06M0.38,0.61C0.33,0.71 0.34,0.84 0.39,0.88"},{"s":"#7A5530","w":0.08,"d":"M0.33-0.47C0.46-0.3 0.64-0.01 0.74,0.18M-0.8,0.25C-0.67,0.27 -0.41,0.34 -0.2,0.41"},{"s":"#7A5530","w":0.085,"d":"M-0.55-0.94C-0.62-0.81 -0.67-0.56 -0.66-0.38M-0.37-0.14C-0.51-0.22 -0.67-0.39 -0.73-0.52"},{"s":"#A87C45","w":0.02,"d":"M-0.69,0.28C-0.75,0.22 -0.83,0.09 -0.88-0.01"},{"s":"#A87C45","w":0.025,"d":"M0.27,0.08C0.3,0 0.29-0.13 0.25-0.2M0.32-0.17C0.39-0.23 0.38-0.34 0.3-0.4M-0.68-0.39C-0.64-0.54 -0.53-0.73 -0.44-0.81"},{"s":"#A87C45","w":0.03,"d":"M-0.23,0.6C-0.15,0.61 -0.02,0.66 0.07,0.7M-0.21,0.59C-0.09,0.69 0.02,0.75 0.04,0.74M0.32-0.17C0.32-0.24 0.26-0.33 0.18-0.37M-0.59-0.88C-0.61-0.93 -0.64-0.98 -0.64-0.96M-0.11,0.37C-0.18,0.32 -0.27,0.23 -0.31,0.18M0.35,0.62C0.25,0.63 0.1,0.67 0,0.72M1.12-0.28C1.1-0.35 1.02-0.46 0.96-0.53M0.34-0.01C0.34,0.02 0.33,0.08 0.32,0.1M-0.56,0.17C-0.6,0.18 -0.64,0.24 -0.64,0.3M-0.38,0.69C-0.44,0.66 -0.51,0.61 -0.55,0.56M0.32-0.18C0.32-0.19 0.32-0.22 0.3-0.24"},{"s":"#A87C45","w":0.035,"d":"M-0.23,0.6C-0.33,0.53 -0.48,0.41 -0.57,0.33M0.68-0.34C0.6-0.39 0.47-0.43 0.39-0.42M0.69,0.56C0.61,0.57 0.46,0.65 0.36,0.74M0.6,0.44C0.48,0.54 0.26,0.65 0.13,0.69M-0.66-0.52C-0.65-0.49 -0.66-0.52 -0.66-0.58M-0.66-0.52C-0.69-0.51 -0.72-0.45 -0.72-0.38M0.31,0.32C0.26,0.33 0.25,0.3 0.3,0.26M-0.8-0.05C-0.82,0.06 -0.77,0.21 -0.69,0.28M0.47,0.86C0.31,0.99 -0.01,1.14 -0.21,1.12M-0.8-0.05C-0.77,0.01 -0.69,0.18 -0.62,0.31M-0.38-0.61C-0.44-0.53 -0.53-0.4 -0.57-0.31M-0.48-0.35C-0.54-0.26 -0.57-0.1 -0.56,0M0.02,0.31C0.08,0.42 0.09,0.53 0.05,0.56M-0.6-0.01C-0.53-0.08 -0.43-0.15 -0.37-0.17"},{"s":"#A87C45","w":0.04,"d":"M0.39,0.88C0.37,0.84 0.38,0.74 0.41,0.67M-0.14-0.45C-0.14-0.36 -0.19-0.26 -0.25-0.23M0.59-0.26C0.64-0.24 0.68-0.15 0.68-0.07M-0.23,0.71C-0.3,0.73 -0.46,0.73 -0.59,0.73M-0.11,0.37C-0.03,0.36 0.11,0.34 0.21,0.32M-0.6-0.64C-0.47-0.74 -0.25-0.83 -0.09-0.83M1.04,0.03C1.03-0.13 0.93-0.37 0.83-0.5M0.01-0.65C0.06-0.64 0.13-0.63 0.18-0.62M0.1-0.43C0.12-0.42 0.16-0.41 0.18-0.4M-0.42,0.65C-0.43,0.66 -0.36,0.65 -0.28,0.63M0.68-0.34C0.7-0.26 0.7-0.09 0.67,0.04M-0.6,0.48C-0.65,0.5 -0.66,0.53 -0.62,0.55M0.45-0.1C0.44-0.16 0.4-0.26 0.37-0.34M-0.98-0.15C-1.06-0.18 -1.14-0.22 -1.06-0.22M0.11-0.73C0.24-0.73 0.42-0.66 0.51-0.58M0.78-0.7C0.75-0.71 0.77-0.67 0.84-0.62M0.45-0.1C0.43,0 0.37,0.1 0.31,0.13M-0.76-0.73C-0.7-0.77 -0.56-0.86 -0.45-0.93M-0.38-0.61C-0.49-0.54 -0.61-0.38 -0.65-0.25M-0.72-0.12C-0.74-0.16 -0.72-0.28 -0.68-0.39"},{"s":"#A87C45","w":0.045,"d":"M0.3,0.1C0.29,0.02 0.3-0.1 0.32-0.17M0.27-0.09C0.28-0.04 0.28,0.03 0.27,0.08M0.14-0.42C0.15-0.36 0.18-0.25 0.21-0.17M0.3,0.1C0.28,0.18 0.28,0.28 0.31,0.32M-0.09,0.65C-0.21,0.66 -0.34,0.67 -0.38,0.69M0.11-0.73C0.04-0.74 -0.07-0.72 -0.15-0.68M0.14-0.42C0.07-0.42 0.02-0.43 0.02-0.45M-0.85-0.01C-0.89-0.12 -0.9-0.36 -0.87-0.55M0.58-1C0.44-1.1 0.14-1.16 -0.06-1.14M0.82-0.69C0.93-0.56 1.08-0.37 1.12-0.28M0.37-0.54C0.45-0.48 0.51-0.4 0.52-0.35M0.25,1.09C0.12,1.06 -0.13,0.99 -0.3,0.93M0.37-0.54C0.42-0.43 0.43-0.33 0.4-0.31"},{"s":"#A87C45","w":0.05,"d":"M-0.23,0.71C-0.32,0.73 -0.46,0.71 -0.54,0.67M0.74,0.18C0.74,0.25 0.68,0.36 0.6,0.44M1.04,0.03C1.05,0.19 0.96,0.42 0.86,0.53M0.23,0.72C0.09,0.7 -0.12,0.64 -0.23,0.6M-0.6-0.64C-0.68-0.5 -0.8-0.26 -0.87-0.11M-0.54,0.34C-0.6,0.23 -0.63,0.07 -0.6-0.01M-0.73-0.52C-0.73-0.59 -0.7-0.59 -0.66-0.52M-0.54,0.34C-0.6,0.26 -0.61,0.19 -0.56,0.17M-0.73-0.52C-0.71-0.5 -0.65-0.46 -0.6-0.44M0.39,0.88C0.35,0.93 0.29,0.91 0.25,0.84"},{"s":"#A87C45","w":0.055,"d":"M0.45-0.57C0.55-0.54 0.65-0.44 0.68-0.34M-0.13,0.7C0.01,0.63 0.22,0.59 0.35,0.62M0.22,0.09C0.28,0.04 0.38-0.05 0.45-0.1M-0.22-1.14C-0.42-1.08 -0.66-0.87 -0.76-0.73M0.08,0.4C0.08,0.42 0.05,0.38 0.02,0.31M0.4-0.15C0.38-0.21 0.32-0.23 0.27-0.19M-0.59-0.06C-0.55-0.2 -0.45-0.44 -0.38-0.61"},{"s":"#A87C45","w":0.06,"d":"M-0.28,0.17C-0.25,0.23 -0.18,0.32 -0.11,0.37M0.23,0.72C0.36,0.7 0.57,0.63 0.69,0.56M-0.42,0.71C-0.5,0.71 -0.5,0.68 -0.42,0.65M0.42-0.05C0.46-0.18 0.44-0.4 0.37-0.54"},{"s":"#A87C45","w":0.065,"d":"M-0.27-0.27C-0.22-0.38 -0.1-0.55 0.01-0.65M0.4,0.08C0.39,0.05 0.33-0.07 0.26-0.18M0.77,0.56C0.87,0.43 1,0.2 1.04,0.03M-0.85,0.06C-0.85-0.16 -0.74-0.48 -0.6-0.64M0.04-0.45C0.07-0.45 0.12-0.44 0.14-0.42M-0.22-1.14C0.01-1.15 0.39-1.1 0.58-1M-0.81,0.31C-0.84,0.18 -0.84,0.01 -0.8-0.05M0.29-0.51C0.25-0.58 0.17-0.69 0.11-0.73M-0.85-0.48C-0.87-0.34 -0.87-0.13 -0.85-0.01"},{"s":"#A87C45","w":0.075,"d":"M-0.68-0.01C-0.65,0.14 -0.59,0.29 -0.54,0.34"},{"s":"#A87C45","w":0.08,"d":"M0.84-0.12C0.78-0.29 0.61-0.49 0.45-0.57M-0.35,0.7C-0.19,0.74 0.07,0.75 0.23,0.72"},{"s":"#A87C45","w":0.085,"d":"M0.43-1.07C0.27-1.15 -0.02-1.18 -0.22-1.14"},{"s":"#C9A46A","w":0.02,"d":"M-0.69,0.28C-0.63,0.33 -0.51,0.42 -0.41,0.47"},{"s":"#C9A46A","w":0.025,"d":"M-0.62,0.31C-0.57,0.38 -0.44,0.5 -0.33,0.58M0.04,0.86C0.03,0.81 -0.03,0.7 -0.08,0.61M-0.04-0.13C-0.14-0.17 -0.27-0.27 -0.34-0.34M-0.04-0.13C0.08-0.11 0.22-0.02 0.28,0.08"},{"s":"#C9A46A","w":0.03,"d":"M0.04,0.86C0.04,0.92 0,0.94 -0.04,0.9M0.27,1.09C0.09,1.1 -0.17,1.02 -0.3,0.92M0.38,0.37C0.25,0.47 0.07,0.58 -0.03,0.61M0.53,0.33C0.49,0.42 0.41,0.55 0.35,0.61M-0.42,0.42C-0.3,0.51 -0.14,0.62 -0.06,0.67M-0.42,0.42C-0.29,0.44 -0.13,0.53 -0.06,0.61M0.78,0.28C0.68,0.33 0.48,0.39 0.33,0.41M0.93-0.07C0.86-0.07 0.74-0.12 0.67-0.18"},{"s":"#C9A46A","w":0.035,"d":"M0.27-0.19C0.31-0.21 0.37-0.22 0.4-0.2M-0.12,0.03C-0.2,0.04 -0.3,0.01 -0.35-0.03M-0.24,0.82C-0.41,0.67 -0.59,0.37 -0.65,0.16M-0.84,0.31C-0.97,0.16 -1.08-0.12 -1.06-0.29M-0.55,0.57C-0.53,0.72 -0.43,0.92 -0.34,0.96M0.93-0.07C0.85-0.14 0.66-0.23 0.5-0.28"},{"s":"#C9A46A","w":0.04,"d":"M-0.12,0.03C-0.16,0.09 -0.25,0.1 -0.33,0.07M0.27-0.19C0.22-0.18 0.14-0.13 0.09-0.09M0.02,0.31C-0.03,0.27 -0.08,0.16 -0.08,0.08M0.44,0.25C0.32,0.15 0.1-0.02 -0.04-0.13"},{"s":"#C9A46A","w":0.045,"d":"M-0.72-0.12C-0.69,0.06 -0.56,0.31 -0.42,0.42M-0.52,0.42C-0.66,0.4 -0.82,0.42 -0.87,0.45M0.12,0.97C0.09,0.96 0.06,0.9 0.04,0.86M0.53-0.28C0.63-0.25 0.81-0.15 0.93-0.07M0.52-0.17C0.57-0.03 0.58,0.19 0.53,0.33M-0.52,0.42C-0.42,0.32 -0.28,0.11 -0.21-0.06M0.76-0.01C0.71-0.1 0.59-0.23 0.5-0.3"},{"s":"#C9A46A","w":0.05,"d":"M0.25,1.09C0.09,1.04 -0.14,0.89 -0.27,0.77M-0.85-0.01C-0.8,0.14 -0.68,0.34 -0.58,0.45M0.52-0.17C0.5,0 0.44,0.24 0.38,0.37M0.44,0.25C0.54,0.3 0.69,0.31 0.78,0.28M-0.17,0.92C-0.39,0.79 -0.7,0.51 -0.84,0.31"},{"s":"#C9A46A","w":0.055,"d":"M-0.17,0.92C-0.07,1 0.13,1.07 0.27,1.09"},{"s":"#C9A46A","w":0.06,"d":"M-0.36,0.01C-0.3,0.06 -0.19,0.08 -0.12,0.03M-0.38,0.31C-0.49,0.17 -0.64-0.03 -0.72-0.12"},{"s":"#C9A46A","w":0.065,"d":"M-0.72,0.59C-0.69,0.57 -0.6,0.49 -0.52,0.42"},{"s":"#C9A46A","w":0.07,"d":"M-0.61,0.62C-0.36,0.77 0.03,0.99 0.25,1.09M0.48,1.02C0.35,1.06 0.06,1.01 -0.17,0.92M-0.17-0.01C0,0.06 0.28,0.18 0.44,0.25"},{"s":"#C9A46A","w":0.08,"d":"M0.87,0.17C0.85,0.01 0.7-0.19 0.53-0.28M0.49,0.35C0.54,0.21 0.55-0.02 0.52-0.17"},{"s":"#D4B57A","w":0.02,"d":"M-0.06-0.51C-0.17-0.5 -0.35-0.5 -0.46-0.5"},{"s":"#D4B57A","w":0.025,"d":"M0.48-0.49C0.3-0.51 0.03-0.48 -0.14-0.41"},{"s":"#D4B57A","w":0.03,"d":"M-0.57-0.49C-0.5-0.49 -0.37-0.53 -0.28-0.57M-0.6-0.44C-0.5-0.42 -0.32-0.33 -0.22-0.24"},{"s":"#D4B57A","w":0.035,"d":"M-0.38-0.45C-0.28-0.43 -0.14-0.46 -0.06-0.51M0.25-0.68C0.41-0.64 0.66-0.58 0.82-0.55M-0.07-0.54C0.07-0.49 0.32-0.47 0.48-0.49M-0.6-0.44C-0.54-0.39 -0.37-0.32 -0.21-0.3M-0.06-0.66C0.09-0.6 0.32-0.5 0.45-0.44"},{"s":"#D4B57A","w":0.04,"d":"M0.1-0.4C0.03-0.42 -0.08-0.39 -0.14-0.34M0.1-0.4C0-0.37 -0.14-0.32 -0.22-0.3M0.78-0.7C0.75-0.59 0.64-0.47 0.55-0.42M0.4-0.7C0.51-0.61 0.68-0.53 0.78-0.51M-0.06-0.66C-0.17-0.7 -0.36-0.7 -0.48-0.65M-0.31-0.81C-0.3-0.73 -0.26-0.54 -0.23-0.41"},{"s":"#D4B57A","w":0.045,"d":"M-0.07-0.54C-0.21-0.55 -0.43-0.52 -0.57-0.49M0.82-0.69C0.68-0.68 0.43-0.68 0.25-0.68M0.4-0.7C0.27-0.74 0.05-0.77 -0.09-0.75M0.62-0.6C0.5-0.58 0.28-0.49 0.13-0.4"},{"s":"#D4B57A","w":0.06,"d":"M-0.36-0.2C-0.27-0.27 -0.06-0.36 0.1-0.4M0.53-0.28C0.41-0.44 0.14-0.61 -0.06-0.66"},{"s":"#D4B57A","w":0.065,"d":"M-0.66-0.36C-0.53-0.44 -0.26-0.52 -0.07-0.54M0.28-0.73C0.45-0.69 0.7-0.68 0.82-0.69"},{"s":"#D4B57A","w":0.07,"d":"M0.95-0.28C0.85-0.39 0.6-0.57 0.4-0.7M0.38-0.45C0.48-0.55 0.66-0.66 0.78-0.7"}],"small":[{"s":"#5C3E22","w":0.035,"d":"M-0.33-0.69C-0.27-0.58 -0.17-0.35 -0.09-0.2"},{"s":"#5C3E22","w":0.04,"d":"M-0.43-0.03C-0.32,0.04 -0.12,0.12 0.02,0.16"},{"s":"#5C3E22","w":0.05,"d":"M0,0.33C-0.11,0.28 -0.32,0.24 -0.45,0.24M0,0.33C-0.14,0.29 -0.33,0.16 -0.42,0.03"},{"s":"#5C3E22","w":0.055,"d":"M0.25,0.44C0.16,0.44 0.02,0.41 -0.06,0.38M-0.3-0.9C-0.31-0.74 -0.23-0.42 -0.14-0.19M-0.4-0.73C-0.44-0.65 -0.44-0.47 -0.4-0.33M-0.3-0.9C-0.36-0.76 -0.47-0.45 -0.55-0.24"},{"s":"#5C3E22","w":0.065,"d":"M-0.4-0.73C-0.4-0.62 -0.48-0.46 -0.58-0.39"},{"s":"#5C3E22","w":0.08,"d":"M-0.5-0.03C-0.37,0.07 -0.14,0.23 0,0.33"},{"s":"#5C3E22","w":0.09,"d":"M-0.47-0.16C-0.47-0.32 -0.44-0.57 -0.4-0.73"},{"s":"#5C3E22","w":0.11,"d":"M0.33-0.6C0.16-0.65 -0.12-0.68 -0.28-0.65"},{"s":"#7A5530","w":0.025,"d":"M-0.62-0.48C-0.63-0.32 -0.61-0.03 -0.59,0.14"},{"s":"#7A5530","w":0.03,"d":"M-0.42,0.03C-0.51-0.08 -0.64-0.28 -0.69-0.41"},{"s":"#7A5530","w":0.035,"d":"M0.18,0.87C0,0.81 -0.23,0.66 -0.35,0.53"},{"s":"#7A5530","w":0.04,"d":"M0.26-0.48C0.12-0.49 -0.09-0.57 -0.22-0.65M-0.71,0.35C-0.76,0.18 -0.83-0.11 -0.86-0.28M0.55,0.45C0.47,0.49 0.32,0.57 0.2,0.63"},{"s":"#7A5530","w":0.045,"d":"M-0.31,0.1C-0.39-0.01 -0.49-0.16 -0.54-0.23M0.81-0.16C0.87-0.26 0.93-0.43 0.9-0.5M-0.71,0.35C-0.68,0.55 -0.53,0.84 -0.37,0.98M0.01,0.5C-0.13,0.48 -0.35,0.4 -0.48,0.33M-0.73-0.43C-0.63-0.43 -0.48-0.47 -0.38-0.51"},{"s":"#7A5530","w":0.05,"d":"M0.01,0.5C-0.05,0.4 -0.2,0.27 -0.32,0.22M0.26-0.48C0.37-0.38 0.54-0.25 0.65-0.19"},{"s":"#7A5530","w":0.055,"d":"M0.11,0.51C0.21,0.58 0.34,0.69 0.4,0.76M0.11,0.51C0.27,0.48 0.51,0.53 0.64,0.62M-0.37,0.76C-0.2,0.77 0.04,0.82 0.18,0.87"},{"s":"#7A5530","w":0.06,"d":"M-0.41-0.03C-0.32-0.03 -0.18,0.01 -0.09,0.05M-0.38-0.06C-0.34,0.06 -0.21,0.17 -0.1,0.19"},{"s":"#7A5530","w":0.065,"d":"M-0.37,0.76C-0.49,0.66 -0.64,0.47 -0.71,0.35M-0.28-0.65C-0.43-0.61 -0.63-0.51 -0.73-0.43M-0.73-0.17C-0.71-0.08 -0.61,0.07 -0.52,0.18M-0.41-0.03C-0.33-0.02 -0.19,0.01 -0.11,0.04M-0.44,1.05C-0.32,1.02 -0.07,0.98 0.13,0.97"},{"s":"#7A5530","w":0.07,"d":"M-0.28-0.65C-0.14-0.58 0.11-0.5 0.26-0.48M0.48,0.56C0.33,0.59 0.13,0.56 0.01,0.5M-0.58-0.05C-0.55-0.07 -0.48-0.06 -0.43-0.03"},{"s":"#7A5530","w":0.075,"d":"M0.48,0.56C0.37,0.63 0.21,0.61 0.11,0.51M0.71-0.68C0.75-0.55 0.82-0.3 0.87-0.14"},{"s":"#7A5530","w":0.08,"d":"M-0.73-0.17C-0.67-0.13 -0.56-0.11 -0.51-0.12M0.3,0.49C0.48,0.38 0.7,0.2 0.79,0.09"},{"s":"#7A5530","w":0.085,"d":"M0.71-0.68C0.62-0.79 0.43-0.92 0.29-0.96"},{"s":"#7A5530","w":0.09,"d":"M-0.11,0.36C-0.2,0.25 -0.33,0.06 -0.38-0.06M-0.33-0.91C-0.4-0.83 -0.45-0.7 -0.44-0.62"},{"s":"#7A5530","w":0.095,"d":"M-0.08-0.05C-0.24-0.04 -0.46-0.03 -0.58-0.05"},{"s":"#7A5530","w":0.1,"d":"M0.06,0.52C0.2,0.54 0.38,0.55 0.48,0.56M0.08-0.05C-0.05-0.09 -0.27-0.08 -0.41-0.03"},{"s":"#7A5530","w":0.115,"d":"M0.86,0.16C0.89-0.08 0.82-0.45 0.71-0.68"},{"s":"#A87C45","w":0.025,"d":"M-0.54-0.23C-0.6-0.36 -0.64-0.52 -0.63-0.6"},{"s":"#A87C45","w":0.035,"d":"M-0.5-0.86C-0.63-0.74 -0.85-0.54 -0.98-0.42M-0.5-0.86C-0.39-0.87 -0.22-0.86 -0.13-0.84"},{"s":"#A87C45","w":0.04,"d":"M-0.72-0.6C-0.77-0.46 -0.87-0.2 -0.92-0.02M0.55,0.45C0.64,0.33 0.77,0.22 0.84,0.19M-0.42-0.89C-0.57-0.81 -0.76-0.64 -0.86-0.52M-0.56-0.78C-0.46-0.8 -0.3-0.82 -0.2-0.82M0.5-0.45C0.58-0.4 0.61-0.37 0.59-0.37"},{"s":"#A87C45","w":0.045,"d":"M-0.18-0.9C-0.24-0.87 -0.32-0.82 -0.35-0.8M-1.11-0.06C-1.13-0.21 -1.09-0.43 -1.02-0.54M0.54,0.88C0.53,0.96 0.49,1.03 0.42,0.98M-0.39-0.83C-0.52-0.74 -0.63-0.58 -0.62-0.48M-0.44-0.55C-0.4-0.55 -0.3-0.61 -0.21-0.68M-0.66-0.02C-0.63-0.03 -0.59,0 -0.56,0.06M-0.18-1.04C-0.11-1.09 0.06-1.13 0.19-1.11M0.73-0.54C0.65-0.6 0.54-0.69 0.49-0.76"},{"s":"#A87C45","w":0.05,"d":"M0.58,0.13C0.55,0.21 0.45,0.35 0.34,0.44M0.73-0.51C0.7-0.52 0.63-0.56 0.58-0.61"},{"s":"#A87C45","w":0.055,"d":"M0.79,0.09C0.77,0.23 0.66,0.39 0.55,0.45M-0.88-0.25C-0.84-0.42 -0.69-0.66 -0.56-0.78M-0.39-0.83C-0.48-0.79 -0.63-0.69 -0.72-0.6M-0.65-0.02C-0.64-0.13 -0.56-0.28 -0.47-0.35M0.36,0.78C0.45,0.74 0.63,0.66 0.78,0.6M-0.44-0.55C-0.47-0.51 -0.5-0.41 -0.51-0.34M-0.05,0.27C0,0.31 0.04,0.37 0.04,0.4M-0.44,1.05C-0.58,1.03 -0.7,0.89 -0.73,0.76M0.43,0.21C0.38,0.25 0.29,0.29 0.21,0.31M-0.63,0.81C-0.52,0.97 -0.3,1.13 -0.14,1.15"},{"s":"#A87C45","w":0.06,"d":"M-0.84-0.58C-0.74-0.69 -0.55-0.83 -0.42-0.89M-0.84-0.58C-0.75-0.65 -0.6-0.77 -0.5-0.86M0.79,0.09C0.79-0.04 0.76-0.17 0.71-0.2M0.58,0.13C0.63,0.04 0.64-0.09 0.62-0.16M-0.28-0.35C-0.2-0.39 -0.06-0.41 0.03-0.38"},{"s":"#A87C45","w":0.065,"d":"M-0.44-0.62C-0.38-0.75 -0.26-0.88 -0.18-0.9M-0.44-0.62C-0.44-0.77 -0.33-0.96 -0.18-1.04M-0.65-0.02C-0.62,0.06 -0.57,0.18 -0.53,0.24M0.64-0.34C0.58-0.41 0.51-0.46 0.5-0.45M-0.46-0.52C-0.45-0.6 -0.34-0.74 -0.24-0.83M-0.28-0.35C-0.2-0.36 -0.09-0.36 -0.03-0.35M0.43,0.21C0.42,0.23 0.37,0.26 0.31,0.26"},{"s":"#A87C45","w":0.07,"d":"M-0.13,0.05C-0.16,0.11 -0.18,0.2 -0.19,0.25M-0.58-0.05C-0.63,0 -0.66,0.01 -0.66-0.02M0.14,0.05C0.15-0.02 0.19-0.11 0.23-0.14M-0.33,0.11C-0.35,0.13 -0.4,0.17 -0.42,0.19M0.64-0.34C0.65-0.32 0.64-0.29 0.62-0.28M-0.04,0.42C-0.11,0.37 -0.13,0.28 -0.09,0.22"},{"s":"#A87C45","w":0.08,"d":"M-0.56-0.34C-0.56-0.38 -0.51-0.47 -0.44-0.55"},{"s":"#A87C45","w":0.085,"d":"M-0.13,0.1C-0.19,0.04 -0.27,0 -0.31-0.01M0.45-0.21C0.53-0.16 0.59-0.01 0.58,0.13M-0.51,0.3C-0.55,0.21 -0.62,0.06 -0.65-0.02"},{"s":"#A87C45","w":0.09,"d":"M0.07,0.94C-0.06,1.04 -0.29,1.08 -0.44,1.05M0-1.08C-0.05-1.1 -0.19-1.03 -0.3-0.9M-0.27,0.01C-0.21,0.05 -0.11,0.17 -0.04,0.26M0.75,0.34C0.67,0.49 0.5,0.69 0.36,0.78"},{"s":"#A87C45","w":0.095,"d":"M0.35,0.85C0.19,0.87 -0.13,0.83 -0.37,0.76M-0.94,0.31C-1,0.06 -0.96-0.34 -0.84-0.58M0.47-0.39C0.55-0.37 0.63-0.35 0.64-0.34"},{"s":"#A87C45","w":0.1,"d":"M-0.19,0.02C-0.16,0.07 -0.09,0.11 -0.04,0.1M0.07-0.33C-0.02-0.34 -0.18-0.35 -0.28-0.35"},{"s":"#A87C45","w":0.105,"d":"M-0.44,0.12C-0.43,0.06 -0.38,0.05 -0.33,0.11"},{"s":"#A87C45","w":0.115,"d":"M-0.73-0.41C-0.76-0.34 -0.76-0.23 -0.73-0.17"},{"s":"#C9A46A","w":0.035,"d":"M0.79-0.44C0.8-0.26 0.8,0.02 0.78,0.18M0.91-0.19C0.85-0.1 0.76,0.04 0.71,0.11"},{"s":"#C9A46A","w":0.04,"d":"M0.71-0.2C0.62-0.31 0.5-0.4 0.44-0.41M0.49,0.69C0.61,0.59 0.8,0.38 0.9,0.21M0.62-0.28C0.55-0.24 0.43-0.11 0.35,0.01M0.5,0.55C0.27,0.61 -0.08,0.73 -0.26,0.84"},{"s":"#C9A46A","w":0.045,"d":"M0.5,0.55C0.59,0.39 0.73,0.13 0.83,0M0.47,0.21C0.61,0.02 0.77-0.29 0.81-0.46M-0.23,0.12C-0.35,0.28 -0.47,0.56 -0.48,0.71M0.47,0.21C0.34,0.38 0.06,0.63 -0.11,0.73M-0.23,0.12C-0.2,0 -0.2-0.19 -0.22-0.31"},{"s":"#C9A46A","w":0.05,"d":"M0.34-1.08C0.46-1.06 0.62-0.97 0.69-0.88M-0.09,0.22C-0.05,0.3 -0.05,0.4 -0.1,0.45M0.72-0.12C0.85-0.08 1,0.01 1.03,0.06M-0.66-0.02C-0.63-0.04 -0.52-0.06 -0.43-0.08M0.75,0.06C0.82-0.01 0.91-0.07 0.96-0.06M0.38-0.25C0.33-0.2 0.3-0.06 0.32,0.06M0.81,0.29C0.74,0.41 0.59,0.59 0.49,0.69M-0.57,0.68C-0.42,0.74 -0.17,0.86 -0.01,0.94"},{"s":"#C9A46A","w":0.055,"d":"M0.36,0.78C0.25,0.77 0.07,0.75 -0.03,0.74M0.38-0.25C0.4-0.27 0.41-0.36 0.41-0.45M-0.08-0.03C-0.13,0.05 -0.22,0.13 -0.27,0.15M0.05-0.12C0.14-0.11 0.25-0.03 0.28,0.06M0.81,0.29C0.83,0.07 0.82-0.26 0.79-0.44M0.76,0.22C0.76,0.37 0.78,0.5 0.81,0.52M0.75,0.06C0.63,0.13 0.45,0.16 0.36,0.13M0.74,0.15C0.69,0.25 0.58,0.38 0.5,0.45"},{"s":"#C9A46A","w":0.06,"d":"M-0.24,0.28C-0.23,0.19 -0.16,0.08 -0.09,0.02M-0.57,0.68C-0.42,0.71 -0.16,0.72 0,0.7"},{"s":"#C9A46A","w":0.065,"d":"M0.72-0.12C0.76-0.04 0.83,0 0.87-0.02M-0.42,0.54C-0.37,0.47 -0.32,0.35 -0.3,0.27M-0.47,0.81C-0.37,0.68 -0.25,0.35 -0.23,0.12M0.03,0.77C0.18,0.76 0.4,0.66 0.5,0.55M0.76,0.22C0.6,0.14 0.34-0.05 0.19-0.2M0.03,0.77C0.12,0.62 0.33,0.36 0.47,0.21"},{"s":"#C9A46A","w":0.07,"d":"M-0.47,0.81C-0.44,0.65 -0.39,0.32 -0.37,0.1"},{"s":"#C9A46A","w":0.075,"d":"M-0.33,0.11C-0.25,0.1 -0.14,0.04 -0.08-0.03"},{"s":"#C9A46A","w":0.08,"d":"M0.18,0.11C0.27,0.04 0.36-0.12 0.38-0.25"},{"s":"#C9A46A","w":0.085,"d":"M-0.46-0.52C-0.38-0.61 -0.23-0.72 -0.13-0.76M-0.19,0.4C-0.25,0.37 -0.27,0.31 -0.24,0.28M0.33-0.22C0.47-0.26 0.64-0.22 0.72-0.12"},{"s":"#C9A46A","w":0.09,"d":"M0.14,0.16C0.22,0.23 0.35,0.25 0.43,0.21M0.99-0.14C0.91-0.14 0.8-0.05 0.75,0.06M-1.05,0.15C-0.95,0.33 -0.73,0.56 -0.57,0.68M0.95-0.33C0.96-0.14 0.9,0.13 0.81,0.29M0.82,0.71C0.86,0.59 0.83,0.37 0.76,0.22"},{"s":"#C9A46A","w":0.095,"d":"M-0.15-0.05C-0.12,0.03 -0.08,0.17 -0.05,0.27"},{"s":"#C9A46A","w":0.1,"d":"M0.58,0.5C0.65,0.34 0.73,0.06 0.75-0.11M-0.29,0C-0.35,0.26 -0.44,0.64 -0.47,0.81"},{"s":"#C9A46A","w":0.105,"d":"M-0.55,0.89C-0.41,0.9 -0.15,0.84 0.03,0.77"},{"s":"#D4B57A","w":0.04,"d":"M0.12-0.28C0.21-0.33 0.25-0.45 0.22-0.54M-0.13-0.46C-0.19-0.35 -0.28-0.12 -0.32,0.01"},{"s":"#D4B57A","w":0.045,"d":"M0.17-0.36C0.17-0.29 0.1-0.19 0.01-0.13M-0.37,0.1C-0.33-0.14 -0.23-0.54 -0.16-0.73"},{"s":"#D4B57A","w":0.05,"d":"M0.73-0.51C0.7-0.39 0.6-0.26 0.5-0.21M0.12-0.28C0.15-0.36 0.21-0.49 0.25-0.56"},{"s":"#D4B57A","w":0.065,"d":"M-0.54-0.21C-0.49-0.29 -0.38-0.42 -0.28-0.51M0.75-0.11C0.75-0.24 0.74-0.44 0.73-0.54"},{"s":"#D4B57A","w":0.07,"d":"M0.22-0.43C0.15-0.42 0.1-0.35 0.12-0.28M0.75-0.11C0.77-0.23 0.76-0.41 0.73-0.51"},{"s":"#D4B57A","w":0.08,"d":"M0.19-0.78C0.02-0.87 -0.24-0.89 -0.39-0.83M-0.26-0.25C-0.2-0.17 -0.06-0.11 0.05-0.12"},{"s":"#D4B57A","w":0.115,"d":"M-0.59,0.02C-0.6-0.15 -0.54-0.39 -0.46-0.52"}]};
  var TW_RADIUS = 17;
  /* Twigs poke ~16% past the body so the silhouette is not a perfect circle.
     The dense body still reads as the same 17px radius. */
  var TW_EXTENT = 1.16;
  var TW_SPRITES = {};
  var TW_SPRITE_SIZE = 512;

  function twPaths(name) {
    return TW_PATHS[name] || TW_PATHS["1"];
  }

  function twStrokePaths(c, paths, r) {
    c.save();
    c.scale(r, r);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.miterLimit = 2;
    for (var i = 0; i < paths.length; i++) {
      var L = paths[i];
      c.strokeStyle = L.s;
      c.lineWidth = L.w;
      c.stroke(new Path2D(L.d));
    }
    c.restore();
  }

  function twMakeSprite(name) {
    if (TW_SPRITES[name]) return TW_SPRITES[name];
    var S = TW_SPRITE_SIZE;
    var cv = (typeof document !== "undefined") ? document.createElement("canvas") : null;
    if (!cv) return null;
    cv.width = S;
    cv.height = S;
    var c = cv.getContext("2d");
    if (!c) return null;
    c.translate(S / 2, S / 2);
    twStrokePaths(c, twPaths(name), (S / 2) / TW_EXTENT);
    TW_SPRITES[name] = cv;
    return cv;
  }

  function twPickVariant(r, variantName) {
    if (variantName && TW_PATHS[variantName]) return variantName;
    /* Site animation is 34px across — use the simplified small drawing so
       thin twigs don't turn to gray dust. Games / mockups can pass "1"|"2"|"3". */
    return r <= 24 ? "small" : "1";
  }

  function twGroundY() {
    if (typeof vh === "function") return vh() - 36;
    return 0;
  }

  function twHop() {
    var still = false;
    try { still = (typeof staticOnly === "function") && staticOnly(); } catch (e) { still = false; }
    if (still) return 0;
    var t = (typeof elapsed === "number") ? elapsed : 0;
    return Math.abs(Math.sin(t / 1000 * 2.4)) * 7;
  }

  function twDefaultCtx(c) {
    if (c) return c;
    if (typeof twCtx !== "undefined" && twCtx) return twCtx;
    if (typeof ctx !== "undefined" && ctx) return ctx;
    return null;
  }

  /* Drop-in: same arguments and behavior as js/season.js (tumbleweed-front). */
  function drawTumbleweed(t, c, rOverride, variantName) {
    c = twDefaultCtx(c);
    if (!c || !t) return;
    var r = (typeof rOverride === "number" && rOverride > 0) ? rOverride : TW_RADIUS;
    var hop = twHop();
    var k;
    var ground = twGroundY();

    /* Soft drop shadow under the tumbleweed (does not rotate) so it reads as
       in front of the widgets. Same size / alpha as the current overlay. */
    c.save();
    c.translate(t.x, ground - hop + r * 0.72);
    var shAlpha = Math.max(0.12, 0.42 - hop * 0.02);
    var sh = c.createRadialGradient(0, 0, 1, 0, 2, r * 1.25);
    sh.addColorStop(0, "rgba(70,40,15," + shAlpha.toFixed(3) + ")");
    sh.addColorStop(0.55, "rgba(70,40,15," + (shAlpha * 0.4).toFixed(3) + ")");
    sh.addColorStop(1, "rgba(70,40,15,0)");
    c.fillStyle = sh;
    c.beginPath();
    c.ellipse(0, 0, r * 1.15, r * 0.42, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    var name = twPickVariant(r, variantName);
    var extent = r * TW_EXTENT;
    c.save();
    c.translate(t.x, ground - hop);
    c.rotate(t.rot || 0);
    /* Pre-rendered sprite stays sharp for the 34px site weed and other
       small sizes. Draw the path set directly when the weed is large
       (games, mockups, close-ups) so twigs stay crisp. */
    if (r <= 40) {
      var sprite = twMakeSprite(name);
      if (sprite) {
        c.drawImage(sprite, -extent, -extent, extent * 2, extent * 2);
      } else {
        twStrokePaths(c, twPaths(name), r);
      }
    } else {
      twStrokePaths(c, twPaths(name), r);
    }
    c.restore();
  }

  function drawWestern(list) {
    drawDunes();
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i]; if (overInterior(list, m.x, m.y)) continue;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 2.2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(214,160,92,0.16)'; ctx.fill();
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(168,112,48,0.55)'; ctx.fill();
    }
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
      paintTumbleweed();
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
    if (t !== 'western') { tumble = null; motes = []; removeTw(); } else { ensureTw(); }
    if (staticOnly()) {
      stopLoop();
      if (!elapsed) elapsed = CAP_MS;
      size();
      ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,cv.width,cv.height); ctx.restore();
      var list = cards();
      if (t === 'winter' || t === 'fall') drawCaps(list);
      if (t === 'spring') { if (!critters.length) seedCritters(list); drawCritters(); }
      if (t === 'ocean') { if (!gulls.length) seedOcean(); drawOcean(list); }
      if (t === 'western') { if (!tumble) seedWestern(); drawWestern(list); paintTumbleweed(); }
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
      if (t === 'western') { if (!tumble) seedWestern(); drawWestern(list); paintTumbleweed(); }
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
      if (theme() === 'ocean') return gulls.filter(function (g) { return !g.hide; }).map(function (g) { return { x: g.x, y: g.y, s: g.s, kind: 'gull' }; }).concat(bubbles.map(function (b) { return { x: b.x, y: b.y, kind: 'bubble' }; }), crab ? [{ x: crab.x, y: vh() - 30, kind: 'crab' }] : []);
      if (theme() === 'western') return (tumble ? [{ x: tumble.x, y: vh() - 36, kind: 'tumbleweed' }] : []).concat(motes.map(function (m) { return { x: m.x, y: m.y, kind: 'dust' }; }));
      return flakes.map(function (f) { return { x: f.x, y: f.y, r: f.r }; });
    },
    /* Test/screenshot helper: place the tumbleweed (optionally freeze the roll) and paint the overlay. */
    setTumbleweedX: function (x, freeze) {
      if (theme() !== 'western' || !on()) return null;
      ensureTw();
      if (!tumble) seedWestern();
      if (typeof x === 'number') tumble.x = x;
      if (freeze) stopLoop();
      paintTumbleweed();
      return tumble ? { x: tumble.x, y: vh() - 36, kind: 'tumbleweed' } : null;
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

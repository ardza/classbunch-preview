/* Shared spinning wheel (canvas): bright slices, readable labels, pegs on the rim and a needle at the top that flicks as the pegs go by.
   Used by the Spinning wheel tool (js/tool-spinner.js) and the games' student picker (js/game-picker.js).
   Fair by design: the caller picks the winner FIRST (MASpinWheel.randomInt uses crypto.getRandomValues with rejection sampling, so every
   index is equally likely), then spin(winner) animates so the needle stops on that winner. The suspense at the end (the needle catching on
   a peg, or barely ticking over to the next name) is only how the wheel moves; plan() always ends on the winner's slice.
   Rotation: the needle points straight up (-PI/2); slice i covers angles [i*a, (i+1)*a) turned by the wheel's rotation, the same as the
   older spinner, so saved rotations and tests still line up. Pure parts for tests: plan(), timeline(), indexAt(), randomInt(). */
(function (root) {
  'use strict';
  if (root.MASpinWheel) return;
  var TAU = Math.PI * 2, UP = -Math.PI / 2;
  var COLORS = ['#D92B1B', '#2F6BDC', '#F2B600', '#25803A', '#7B4FC9', '#E8731A', '#0B7A83', '#C42A80', '#5B6578', '#8B5A2B'];
  var INK = '#26243A';
  /* the needle art (Chalkboard's red pin, pointing down). Swap the file or pass create(canvas, { needleSrc }) / --sw-needle-img.
     Until it loads (or if it cannot), a drawn needle in the same spot is used. */
  var DEFAULT_NEEDLE = (function () { try { var s = document.currentScript && document.currentScript.src; return s ? new URL('../images/wheel/wheel-needle.svg', s).href : ''; } catch (e) { return ''; } })();

  function lum(hex) { var c = [1, 3, 5].map(function (k) { var v = parseInt(hex.substr(k, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
  function textOn(hex) { var l = lum(hex); return (1.05 / (l + .05)) >= (l + .05) / (lum(INK) + .05) ? '#FFFFFF' : INK; }
  /* neighbours never share a colour, including the last slice next to the first */
  function colorOf(i, n) { var c = i % COLORS.length; if (i === n - 1 && n > 1 && c === 0) c = 5 % COLORS.length === 0 ? 1 : 5; return COLORS[c]; }
  function twoPi(x) { return ((x % TAU) + TAU) % TAU; }
  function indexAt(rot, n) { if (!n) return -1; return Math.floor(twoPi(UP - rot) / (TAU / n)) % n; }
  /* where the needle sits inside its slice: 0 = at the peg it is about to pass, 1 = just past the peg it came over */
  function offsetIn(rot, n) { var f = twoPi(UP - rot) / (TAU / n); return f - Math.floor(f); }

  /* ---------- fair random ---------- */
  function cryptoInt(n) {
    var c = root.crypto || root.msCrypto;
    if (!c || !c.getRandomValues) return Math.floor(Math.random() * n);
    var lim = 4294967296 - (4294967296 % n), a = new Uint32Array(1);
    do { c.getRandomValues(a); } while (a[0] >= lim);   // rejection sampling: no index is more likely than another
    return a[0] % n;
  }
  /* an index 0..n-1, every one equally likely. rng (a seeded 0..1 function) is only for repeatable tests. */
  function randomInt(n, rng) { n = Math.floor(n); if (!(n > 0)) return -1; if (typeof rng === 'function') return Math.min(n - 1, Math.floor(rng() * n)); return cryptoInt(n); }
  function seeded(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---------- the landing plan (no page needed) ----------
     plan(n, winner, opts) -> { winner, kind, from, mid, target, d1, hold, d2, total }
       kind 'none'  : the wheel eases out and stops inside the winner's slice.
       kind 'tick'  : it slows to a stop against the peg just BEFORE the winner (the needle bends), waits, then barely ticks over onto the winner.
       kind 'catch' : it runs right up to the peg at the far side of the winner's slice, catches there, and rocks back into the winner.
     opts: from (current rotation), rng (visual randomness only), suspense ('auto' | 'none' | 'tick' | 'catch'), reduced, fast, turns. */
  function plan(n, w, opts) {
    opts = opts || {}; var r = typeof opts.rng === 'function' ? opts.rng : Math.random, a = TAU / n, from = +opts.from || 0;
    var kind = opts.suspense && opts.suspense !== 'auto' ? opts.suspense : (function () { var x = r(); return x < .22 ? 'tick' : x < .42 ? 'catch' : 'none'; })();
    if (opts.reduced || n < 2) kind = 'none';
    var off = kind === 'tick' ? .9 + r() * .05 : kind === 'catch' ? .1 + r() * .06 : .2 + r() * .6;
    var midOff = kind === 'tick' ? 1.035 : kind === 'catch' ? .025 : off;   // tick: still on the slice before (pressed on the peg); catch: still on the winner
    var turns = opts.turns != null ? opts.turns : opts.reduced ? 1 : 5 + Math.floor(r() * 3);
    var mid = UP - (w + midOff) * a;
    while (mid < from + TAU * turns) mid += TAU;   // always spins forward
    var target = mid + (midOff - off) * a;          // tick: forward over the peg; catch: a small rock back
    var fast = !!opts.fast, d1 = opts.reduced ? 900 : fast ? 600 : (opts.duration || 4600), hold = kind === 'none' || opts.reduced ? 0 : fast ? 120 : 520, d2 = kind === 'none' || opts.reduced ? 0 : fast ? 120 : 560;
    if (kind !== 'none' && !fast && !opts.duration) d1 = 3600;
    return { winner: w, n: n, kind: kind, from: from, mid: mid, target: target, d1: d1, hold: hold, d2: d2, total: d1 + hold + d2, reduced: !!opts.reduced };
  }
  /* timeline(p).at(ms) -> { rot, phase } for any time; at(total) is exactly p.target */
  function timeline(p) {
    return { total: p.total, at: function (t) {
      if (t <= 0) return { rot: p.from, phase: 'spin' };
      if (t < p.d1) { var u = t / p.d1, e = p.reduced ? 1 - Math.pow(1 - u, 2) : 1 - Math.pow(1 - u, 4); return { rot: p.from + (p.mid - p.from) * e, phase: 'spin' }; }
      if (t < p.d1 + p.hold) return { rot: p.mid, phase: 'hold' };
      if (t < p.total) { var v = (t - p.d1 - p.hold) / p.d2, s = v < .5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2; return { rot: p.mid + (p.target - p.mid) * s, phase: 'settle' }; }
      return { rot: p.target, phase: 'done' };
    } };
  }

  /* ---------- the drawing ---------- */
  /* Easy to restyle or swap (e.g. for Chalkboard's wheel face / needle art): every colour comes from CSS variables read off the
     canvas, and the needle is ONE drawing step that can be an image instead.
       --sw-colors: #a,#b,...   slice colours       --sw-ink: rim, outlines     --sw-peg: peg fill
       --sw-needle: needle fill  --sw-hub: hub fill   --sw-needle-img: url(...) or create(canvas, { needleSrc: '...svg' })
     A needle image is drawn pointing down, its top centre at the pivot, sized by the needle box (width ~7.5%, height ~13% of the wheel). */
  function readTheme(canvas, o) {
    var t = { colors: COLORS, ink: INK, peg: '#FFF9E8', needle: '#C62828', hub: '#FFF9E8', needleSrc: o.needleSrc || '' };
    var dflt = o.needleSrc === false ? '' : DEFAULT_NEEDLE;
    try {
      var cs = getComputedStyle(canvas), v = function (k) { return (cs.getPropertyValue(k) || '').trim(); };
      var cl = v('--sw-colors'); if (cl) { var arr = cl.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return /^#[0-9a-f]{6}$/i.test(x); }); if (arr.length >= 2) t.colors = arr; }
      ['ink', 'peg', 'needle', 'hub'].forEach(function (k) { var x = v('--sw-' + k); if (/^#[0-9a-f]{6}$/i.test(x)) t[k] = x; });
      var img = /url\(["']?([^"')]+)["']?\)/.exec(v('--sw-needle-img')); if (img && !t.needleSrc) t.needleSrc = img[1];
    } catch (e) {}
    if (!t.needleSrc) t.needleSrc = dflt;
    return t;
  }
  function fontFamily() { try { return getComputedStyle(document.body).fontFamily || 'sans-serif'; } catch (e) { return 'sans-serif'; } }
  function create(canvas, o) {
    o = o || {};
    var ctx = canvas.getContext('2d'), W = { entries: [], rot: UP, glow: -1, size: 300, dpr: 1, spinning: false, bend: 0, hub: o.hub == null ? .27 : o.hub, empty: o.empty || 'Add some entries' };
    var raf = 0, cur = null, lastIdx = -1, ff = fontFamily(), th = readTheme(canvas, o), needleImg = null;
    function loadNeedle() { if (!th.needleSrc) { needleImg = null; return; } if (needleImg && needleImg._src === th.needleSrc) return; needleImg = new Image(); needleImg._src = th.needleSrc; needleImg.onload = function () { draw(); }; needleImg.src = th.needleSrc; }
    function col(i, n) { var C = th.colors, c = i % C.length; if (i === n - 1 && n > 1 && c === 0) c = C.length > 5 ? 5 : 1; return C[c]; }
    loadNeedle();
    function geom() { var s = W.size, pad = Math.max(10, s * .075); return { R: s / 2 - pad * .55, cx: s / 2, cy: s / 2 + pad * .3, pad: pad }; }
    function fitText(txt, maxW, maxFs, minFs) {
      var fs = maxFs; ctx.font = '900 ' + fs + 'px ' + ff;
      var w = ctx.measureText(txt).width; if (w > maxW) { fs = Math.max(minFs, Math.floor(fs * maxW / w)); ctx.font = '900 ' + fs + 'px ' + ff; }
      return fs;
    }
    function draw() {
      var n = W.entries.length, s = W.size, g = geom(), rad = g.R, i;
      ctx.setTransform(W.dpr, 0, 0, W.dpr, 0, 0); ctx.clearRect(0, 0, s, s);
      ctx.save(); ctx.translate(g.cx, g.cy);
      if (n < 1) {
        ctx.beginPath(); ctx.arc(0, 0, rad, 0, TAU); ctx.fillStyle = '#F4EEDF'; ctx.fill(); ctx.lineWidth = Math.max(5, s * .016); ctx.strokeStyle = th.ink; ctx.stroke();
        ctx.fillStyle = '#575570'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 ' + Math.max(16, Math.round(s * .05)) + 'px ' + ff; ctx.fillText(W.empty, 0, -rad * .5);
        ctx.restore(); drawNeedle(g, 0); return;
      }
      var a = TAU / n;
      ctx.rotate(W.rot);
      for (i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, rad, i * a, (i + 1) * a); ctx.closePath(); ctx.fillStyle = col(i, n); ctx.fill(); if (n > 1) { ctx.lineWidth = Math.max(2, s * .006); ctx.strokeStyle = '#ffffffd9'; ctx.stroke(); } }
      var hub = rad * W.hub, mid = (rad + hub) / 2, sliceH = a * mid;
      for (i = 0; i < n && sliceH >= 17; i++) {   // slices too thin for a 16px label get none (the name is shown big next to the wheel)
        var sc = col(i, n), maxFs = Math.max(16, Math.min(s * .075, Math.max(16, sliceH * .64))), len = rad - hub - rad * .1;
        ctx.save(); ctx.rotate((i + .5) * a); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = textOn(sc);
        var txt = W.entries[i]; fitText(txt, len, maxFs, 16);
        if (ctx.measureText(txt).width > len) { while (txt.length > 2 && ctx.measureText(txt + '\u2026').width > len) txt = txt.slice(0, -1); txt += '\u2026'; }
        ctx.fillText(txt, rad - rad * .08, 0); ctx.restore();
      }
      if (W.glow >= 0 && W.glow < n) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, rad, W.glow * a, (W.glow + 1) * a); ctx.closePath(); ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(6, s * .022); ctx.strokeStyle = th.ink; ctx.stroke(); ctx.lineWidth = Math.max(3, s * .01); ctx.strokeStyle = '#fff'; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, TAU); ctx.lineWidth = Math.max(5, s * .018); ctx.strokeStyle = th.ink; ctx.stroke();
      /* pegs: one on the rim at every slice line (skipped when there are too many to see) */
      if (n > 1 && n <= 48) { var pr = Math.max(3, Math.min(s * .014, a * rad * .12)); for (i = 0; i < n; i++) { var ang = i * a; ctx.beginPath(); ctx.arc(Math.cos(ang) * (rad - pr * 1.6), Math.sin(ang) * (rad - pr * 1.6), pr, 0, TAU); ctx.fillStyle = th.peg; ctx.fill(); ctx.lineWidth = Math.max(1.5, pr * .45); ctx.strokeStyle = th.ink; ctx.stroke(); } }
      ctx.restore();
      /* the hub (a plain centre disc; the tool puts its SPIN button over it) */
      if (o.drawHub !== false) { ctx.save(); ctx.translate(g.cx, g.cy); ctx.beginPath(); ctx.arc(0, 0, rad * W.hub * .62, 0, TAU); ctx.fillStyle = th.hub; ctx.fill(); ctx.lineWidth = Math.max(4, s * .014); ctx.strokeStyle = th.ink; ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, rad * W.hub * .2, 0, TAU); ctx.fillStyle = '#F2B600'; ctx.fill(); ctx.restore(); }
      drawNeedle(g, W.bend);
    }
    function drawNeedle(g, bend) {
      var s = W.size, h = Math.max(26, s * .13), w = Math.max(18, s * .075), top = g.cy - g.R - g.pad * .55 + 2;
      ctx.save(); ctx.translate(g.cx, top); ctx.rotate(bend);
      if (needleImg && needleImg.complete && needleImg.naturalWidth) { var nw = Math.max(24, s * .095), nh = nw * needleImg.naturalHeight / needleImg.naturalWidth; ctx.drawImage(needleImg, -nw / 2, h - nh * .95, nw, nh); ctx.restore(); return; }   // the needle art (tip ends where the drawn needle's tip would)
      ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.quadraticCurveTo(0, -w * .35, w / 2, 0); ctx.lineTo(0, h); ctx.closePath();
      ctx.fillStyle = th.needle; ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, s * .009); ctx.strokeStyle = th.ink; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, w * .1, w * .17, 0, TAU); ctx.fillStyle = '#FFF9E8'; ctx.fill();
      ctx.restore();
    }
    /* the needle leans against a peg that is about to pass it, then flicks back once the peg goes by */
    function bendFor(rot, n, kind) {
      if (n < 2) return 0; var f = offsetIn(rot, n), zone = Math.min(.22, 2.2 / n + .06), max = .42;
      if (f < zone) return -max * (1 - f / zone);       // peg pushing the needle (wheel turns clockwise)
      if (f > 1 - zone * .25) return max * .25 * ((f - (1 - zone * .25)) / (zone * .25));   // a little recoil just after a peg goes by
      return 0;
    }
    function setRot(r) { W.rot = r; W.bend = bendFor(r, W.entries.length); }
    W.setEntries = function (list) { W.entries = (list || []).slice(); if (W.glow >= W.entries.length) W.glow = -1; setRot(W.rot); draw(); };
    W.fit = function (size) { var sz = Math.max(120, Math.floor(size)); W.dpr = Math.min(2.5, root.devicePixelRatio || 1); W.size = sz; canvas.style.width = sz + 'px'; canvas.style.height = sz + 'px'; canvas.width = Math.round(sz * W.dpr); canvas.height = Math.round(sz * W.dpr); ff = fontFamily(); th = readTheme(canvas, o); loadNeedle(); draw(); };
    W.draw = draw;
    W.colorOf = function (i, n) { return col(i, n == null ? W.entries.length : n); };
    W.indexAt = function () { return indexAt(W.rot, W.entries.length); };
    W.highlight = function (i) { W.glow = i; draw(); };
    W.setRotation = function (r) { setRot(r); draw(); };
    /* spin to winner w. opts: rng, suspense, reduced, fast, onTick(index), onFrame(rot, index), onDone(w, plan). Returns the plan. */
    W.spin = function (w, opts) {
      opts = opts || {}; var n = W.entries.length; if (n < 1 || w < 0 || w >= n) return null;
      W.stop(true); W.glow = -1;
      var p = plan(n, w, { from: W.rot, rng: opts.rng, suspense: opts.suspense, reduced: opts.reduced, fast: opts.fast, turns: opts.turns, duration: opts.duration }), tl = timeline(p), t0 = null;
      W.spinning = true; lastIdx = indexAt(W.rot, n); cur = { p: p, opts: opts, tl: tl };
      function frame(ts) {
        if (!cur) return; if (t0 === null) t0 = ts; var st = tl.at(ts - t0);
        setRot(st.rot); if (st.phase === 'hold') W.bend = -.42 * (p.kind === 'tick' ? .9 : .75) + Math.sin((ts - t0) / 55) * .05;
        var idx = indexAt(W.rot, n); if (idx !== lastIdx) { lastIdx = idx; if (opts.onTick) opts.onTick(idx); }
        draw(); if (opts.onFrame) opts.onFrame(W.rot, idx, st.phase);
        if (st.phase !== 'done') raf = root.requestAnimationFrame(frame); else end();
      }
      raf = root.requestAnimationFrame(frame);
      return p;
    };
    function end() { if (!cur) return; var c = cur; cur = null; root.cancelAnimationFrame(raf); setRot(c.p.target); W.bend = 0; W.spinning = false; W.glow = c.p.winner; draw(); if (c.opts.onDone) c.opts.onDone(c.p.winner, c.p); }
    /* jump to the end of a spin (Enter / Esc while it turns); quiet: drop it without calling onDone */
    W.stop = function (quiet) { if (!cur) return; if (quiet) { root.cancelAnimationFrame(raf); cur = null; W.spinning = false; W.bend = 0; return; } end(); };
    W.finish = function () { W.stop(false); };
    Object.defineProperty(W, 'plan', { get: function () { return cur ? cur.p : null; } });
    return W;
  }

  root.MASpinWheel = { COLORS: COLORS, create: create, plan: plan, timeline: timeline, indexAt: indexAt, offsetIn: offsetIn, randomInt: randomInt, seeded: seeded, colorOf: colorOf, textOn: textOn };
})(window);

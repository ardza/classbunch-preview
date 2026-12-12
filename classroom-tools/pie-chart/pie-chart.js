// Judge, 2026-12-12: Present / Exit Present wording.
/* Pie chart (Classroom tools). Two modes:
   1. Fraction circle: 1 to 16 equal slices, tap a slice to shade it, show the shaded amount as a fraction / percent / decimal,
      hide the labels for a quiz, and put up to 3 pies side by side to compare.
   2. Data pie chart: type categories and counts, tally votes with - and +, the pie and legend update live.
   Everything is drawn as SVG at real pixel size (so text is always 16px or more). The state is kept in localStorage
   (ma:pie-chart:v1) saved on this device. Nothing is loaded from outside the site.
   For tests: window.MAPieChart exposes the state and the math helpers. */
(function () {
  'use strict';
  var $ = MATools.$, KEY = 'ma:pie-chart:v1', NS = 'http://www.w3.org/2000/svg';
  var MIN_SLICES = 1, MAX_SLICES = 16, MAX_PIES = 3, MAX_ROWS = 8, MAX_COUNT = 999;
  var QUICK = [2, 3, 4, 5, 6, 8, 10, 12];
  /* every color keeps white text at 4.5:1 or better */
  var SHADES = [
    { id: 'blue', name: 'Blue', c: '#1D5FBF' }, { id: 'red', name: 'Red', c: '#C62828' }, { id: 'green', name: 'Green', c: '#1B7F4B' },
    { id: 'purple', name: 'Purple', c: '#5B3FA8' }, { id: 'orange', name: 'Orange', c: '#B45309' }
  ];
  var PALETTE = ['#C62828', '#1D5FBF', '#1B7F4B', '#B45309', '#5B3FA8', '#0E6F78', '#A3267A', '#455A64'];
  var PIE_NAMES = ['A', 'B', 'C'];
  var PIE_COLORS = ['#1D5FBF', '#B45309', '#1B7F4B'];

  /* ---------- math ---------- */
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a; }
  function simplify(k, n) { if (k === 0) return { k: 0, n: 1 }; var g = gcd(k, n); return { k: k / g, n: n / g }; }
  /* trims trailing zeros: 25 -> "25", 37.5 -> "37.5", 33.3333 -> "33.3" */
  function trim(x, places) { return String(parseFloat(x.toFixed(places))); }
  function exact(k, n, places, scale) { return Math.abs(k / n * scale - parseFloat((k / n * scale).toFixed(places))) < 1e-9; }
  function fmtPercent(k, n) { return (exact(k, n, 1, 100) ? '' : '≈ ') + trim(k / n * 100, 1) + '%'; }
  function fmtDecimal(k, n) { return (exact(k, n, 3, 1) ? '' : '≈ ') + trim(k / n, 3); }
  function fmtFraction(k, n) { return k + '/' + n; }
  function fmtValue(fmt, k, n) { return fmt === 'percent' ? fmtPercent(k, n) : fmt === 'decimal' ? fmtDecimal(k, n) : fmtFraction(k, n); }
  /* Whole-number percents: largest-remainder rounding, done by groups of equal counts.
       - Categories with the same count form one group, so equal counts always show the same percent.
       - Every group starts at the floor of its exact percent. A group may be rounded up by 1 (never more).
       - Among all the ways to round groups up that keep "a bigger count never shows a smaller percent", pick the way
         whose total is closest to 100. The total may go over 100; if a total over 100 and a total under 100 are equally
         close to 100, the one under 100 is used.
       - If several ways reach that total, keep the largest-remainder order: the rounded-up groups are compared
         by remainder (largest first); remainder ties are decided in count order, the bigger count first.
     Counts of 0 are 0%. With at most 8 categories there are at most 2^8 ways, so every way is tried. */
  function percents(counts) {
    var total = counts.reduce(function (a, b) { return a + b; }, 0);
    if (!total) return counts.map(function () { return 0; });
    var vals = [];
    counts.forEach(function (c) { if (c > 0 && vals.indexOf(c) < 0) vals.push(c); });
    vals.sort(function (a, b) { return a - b; });            // groups from the smallest count to the biggest
    var G = vals.map(function (v) {
      var raw = v / total * 100, fl = Math.floor(raw + 1e-9);
      return { v: v, fl: fl, frac: raw - fl, m: counts.filter(function (c) { return c === v; }).length, canUp: Math.ceil(raw - 1e-9) > fl };
    });
    var n = G.length, best = null;
    function lrBefore(a, b) {   // is the set of rounded-up groups a ahead of b in largest-remainder order?
      var key = function (list) { return list.slice().sort(function (x, y) { return G[y].frac - G[x].frac || G[y].v - G[x].v; }); };
      var ka = key(a), kb = key(b);
      for (var k = 0; k < Math.max(ka.length, kb.length); k++) {
        if (k >= ka.length) return false;
        if (k >= kb.length) return true;
        if (Math.abs(G[ka[k]].frac - G[kb[k]].frac) > 1e-12) return G[ka[k]].frac > G[kb[k]].frac;
        if (G[ka[k]].v !== G[kb[k]].v) return G[ka[k]].v > G[kb[k]].v;
      }
      return false;
    }
    for (var mask = 0; mask < (1 << n); mask++) {
      var shown = [], ups = [], ok = true, sum = 0;
      for (var i = 0; i < n; i++) {
        var up = (mask >> i) & 1;
        if (up && !G[i].canUp) { ok = false; break; }
        shown.push(G[i].fl + up); if (up) ups.push(i);
      }
      if (!ok) continue;
      for (i = 0; i + 1 < n; i++) if (shown[i] > shown[i + 1]) { ok = false; break; }   // bigger count, smaller percent
      if (!ok) continue;
      for (i = 0; i < n; i++) sum += shown[i] * G[i].m;
      var dist = Math.abs(sum - 100), better = false;
      if (!best) better = true;
      else if (dist !== best.dist) better = dist < best.dist;
      else if (sum !== best.sum) better = sum < best.sum;           // equally close: the total under 100 wins
      else better = lrBefore(ups, best.ups);
      if (better) best = { sum: sum, dist: dist, ups: ups, shown: shown };
    }
    return counts.map(function (c) { return c > 0 ? best.shown[vals.indexOf(c)] : 0; });
  }
  /* How a whole-number percent is shown (the numbers from percents() stay numbers):
       a count of 0 shows "0%"; a count above 0 that rounds to 0 shows "<1%"; otherwise "n%". */
  function pctText(pc, count) { return !count ? '0%' : pc === 0 ? '<1%' : pc + '%'; }
  function pctWords(pc, count) { return !count ? '0 percent' : pc === 0 ? 'less than 1 percent' : pc + ' percent'; }

  /* compare any number of pies: "1/3 < 1/2 = 2/4" */
  function compareText(fmt, items) {
    var s = items.slice().sort(function (a, b) { return a.k * b.n - b.k * a.n; });
    var out = fmtValue(fmt, s[0].k, s[0].n);
    for (var i = 1; i < s.length; i++) out += (s[i].k * s[i - 1].n === s[i - 1].k * s[i].n ? ' = ' : ' < ') + fmtValue(fmt, s[i].k, s[i].n);
    return out;
  }

  /* ---------- state ---------- */
  function newPie(i) { return { n: 8, shaded: [], color: PIE_COLORS[i] || PIE_COLORS[0] }; }
  function starterRows() {
    return [{ id: 1, label: 'Apples', count: 5, color: PALETTE[0] }, { id: 2, label: 'Bananas', count: 4, color: PALETTE[1] },
      { id: 3, label: 'Grapes', count: 3, color: PALETTE[2] }, { id: 4, label: 'Strawberries', count: 6, color: PALETTE[3] },
      { id: 5, label: 'Oranges', count: 2, color: PALETTE[4] }];
  }
  function fracDefaults() { return { count: 1, active: 0, fmt: 'fraction', labels: true, pies: [newPie(0), newPie(1), newPie(2)] }; }
  function dataDefaults() { return { title: 'Favorite fruit', pct: true, next: 6, rows: starterRows() }; }
  var S = { mode: 'frac', frac: fracDefaults(), data: dataDefaults() };

  function int(v, a, b, d) { v = parseInt(v, 10); return isFinite(v) ? Math.max(a, Math.min(b, v)) : d; }
  function load() {
    var raw = null; try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object') return;
    if (raw.mode === 'data') S.mode = 'data';
    var f = raw.frac;
    if (f && typeof f === 'object') {
      S.frac.count = int(f.count, 1, MAX_PIES, 1); S.frac.active = int(f.active, 0, S.frac.count - 1, 0);
      if (f.fmt === 'percent' || f.fmt === 'decimal') S.frac.fmt = f.fmt;
      S.frac.labels = f.labels !== false;
      (Array.isArray(f.pies) ? f.pies : []).slice(0, MAX_PIES).forEach(function (p, i) {
        if (!p || typeof p !== 'object') return;
        var n = int(p.n, MIN_SLICES, MAX_SLICES, 8), keep = [];
        (Array.isArray(p.shaded) ? p.shaded : []).forEach(function (x) { x = int(x, 0, n - 1, -1); if (x >= 0 && keep.indexOf(x) < 0) keep.push(x); });
        S.frac.pies[i] = { n: n, shaded: keep.sort(function (a, b) { return a - b; }), color: SHADES.some(function (s) { return s.c === p.color; }) ? p.color : PIE_COLORS[i] };
      });
    }
    var d = raw.data;
    if (d && typeof d === 'object') {
      S.data.title = typeof d.title === 'string' ? d.title.slice(0, 40) : S.data.title; S.data.pct = d.pct !== false;
      if (Array.isArray(d.rows) && d.rows.length) {
        var seen = {}, rows = [];
        d.rows.slice(0, MAX_ROWS).forEach(function (r) {
          if (!r || typeof r !== 'object') return;
          var id = int(r.id, 1, 1e6, rows.length + 1); while (seen[id]) id++; seen[id] = 1;
          rows.push({ id: id, label: String(r.label == null ? '' : r.label).slice(0, 24), count: int(r.count, 0, MAX_COUNT, 0), color: PALETTE.indexOf(r.color) >= 0 ? r.color : PALETTE[rows.length % PALETTE.length] });
        });
        if (rows.length) { S.data.rows = rows; S.data.next = rows.reduce(function (m, r) { return Math.max(m, r.id); }, 0) + 1; }
      }
    }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage blocked: keep working */ } }

  /* ---------- small helpers ---------- */
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text; return e;
  }
  function sv(tag, attrs, text) {
    var e = document.createElementNS(NS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text; return e;
  }
  function r2(x) { return Math.round(x * 100) / 100; }
  function pt(cx, cy, r, a) { return [r2(cx + r * Math.cos(a)), r2(cy + r * Math.sin(a))]; }
  /* wedge from angle a0 to a1 (radians, 0 = three o'clock). A full circle is drawn as two half arcs. */
  function wedge(cx, cy, r, a0, a1) {
    if (a1 - a0 >= Math.PI * 2 - 1e-6) { var top = pt(cx, cy, r, -Math.PI / 2), bot = pt(cx, cy, r, Math.PI / 2); return 'M' + top + 'A' + r + ' ' + r + ' 0 1 1 ' + bot + 'A' + r + ' ' + r + ' 0 1 1 ' + top + 'Z'; }
    var p0 = pt(cx, cy, r, a0), p1 = pt(cx, cy, r, a1);
    return 'M' + cx + ' ' + cy + 'L' + p0 + 'A' + r + ' ' + r + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + p1 + 'Z';
  }
  /* the pie is drawn at the size of its box; in Present on a small screen the box can be tiny, so never go below 8px */
  function pxSize(box) {
    var size = Math.floor(Math.min(box.clientWidth, box.clientHeight));
    return document.body.classList.contains('pc-present') ? Math.max(8, size) : size;
  }
  function activeIn(host) { var a = document.activeElement; return a && host.contains(a) ? a : null; }

  /* keyboard for a set of focusable slices: arrows move, Home/End jump, Space/Enter act */
  function sliceKeys(slices, act) {
    slices.forEach(function (s, i) {
      s.setAttribute('tabindex', i === 0 ? '0' : '-1');
      s.addEventListener('focus', function () { slices.forEach(function (o) { o.setAttribute('tabindex', o === s ? '0' : '-1'); }); });
      s.addEventListener('keydown', function (e) {
        var to = -1, k = e.key;
        if (k === 'ArrowRight' || k === 'ArrowDown') to = (i + 1) % slices.length;
        else if (k === 'ArrowLeft' || k === 'ArrowUp') to = (i - 1 + slices.length) % slices.length;
        else if (k === 'Home') to = 0; else if (k === 'End') to = slices.length - 1;
        else if (k === ' ' || k === 'Enter' || k === 'Spacebar') { e.preventDefault(); act(i); return; }
        if (to >= 0) { e.preventDefault(); slices[to].focus(); }
      });
      s.addEventListener('click', function () { act(i); });
    });
  }
  function focusRing(svg) { return svg.appendChild(sv('path', { class: 'pc-ring', fill: 'none', 'pointer-events': 'none' })); }
  function ringTo(ring, d) { if (d) { ring.setAttribute('d', d); ring.style.display = ''; } else ring.style.display = 'none'; }

  /* ---------- fraction circle ---------- */
  var piesHost = $('#pies');
  var cards = [];
  function pieName(i) { return 'Pie ' + PIE_NAMES[i]; }
  function activePie() { return S.frac.pies[S.frac.active]; }

  function words(p) {
    var k = p.shaded.length; return k + ' of ' + p.n + ' equal ' + (p.n === 1 ? 'part' : 'parts') + ' shaded';
  }
  function readoutText(p) {
    var k = p.shaded.length, n = p.n, t = fmtValue(S.frac.fmt, k, n), sub = '';
    if (S.frac.fmt === 'fraction') {
      var s = simplify(k, n);
      if (k > 0 && (s.k !== k || s.n !== n)) sub = 'Simplest form: ' + (s.n === 1 ? s.k : fmtFraction(s.k, s.n));
    }
    return { big: t, words: words(p), sub: sub };
  }

  function buildCards() {
    piesHost.textContent = ''; cards = [];
    piesHost.setAttribute('data-n', S.frac.count);
    for (var i = 0; i < S.frac.count; i++) {
      (function (i) {
        var card = el('section', { class: 'pc-card', 'aria-label': pieName(i) });
        var head = el('h2', { class: 'pc-pname' }, pieName(i));
        var box = el('div', { class: 'pc-svgbox' });
        var read = el('div', { class: 'pc-read' });
        var big = el('span', { class: 'pc-big' }), wd = el('span', { class: 'pc-words' }), sub = el('span', { class: 'pc-sub' });
        read.append(big, wd, sub);
        var step = el('div', { class: 'pc-step', role: 'group', 'aria-label': pieName(i) + ' slices' });
        var minus = el('button', { type: 'button', class: 'tbtn pc-sbtn', 'aria-label': 'Fewer slices in ' + pieName(i) }, '−');
        var num = el('span', { class: 'pc-num', 'aria-live': 'polite' });
        var plus = el('button', { type: 'button', class: 'tbtn pc-sbtn', 'aria-label': 'More slices in ' + pieName(i) }, '+');
        step.append(minus, num, plus);
        card.append(head, box, read, step); piesHost.appendChild(card);
        var c = { card: card, box: box, big: big, wd: wd, sub: sub, num: num, minus: minus, plus: plus, size: 0, drawnKey: '' };
        cards.push(c);
        function setN(n) {
          var p = S.frac.pies[i]; n = int(n, MIN_SLICES, MAX_SLICES, p.n); if (n === p.n) return;
          p.n = n; p.shaded = p.shaded.filter(function (x) { return x < n; }); S.frac.active = i; save(); renderFrac(); MATools.announce(pieName(i) + ' now has ' + n + ' slices');
        }
        minus.addEventListener('click', function () { setN(S.frac.pies[i].n - 1); });
        plus.addEventListener('click', function () { setN(S.frac.pies[i].n + 1); });
        card.addEventListener('pointerdown', function () { setActive(i); });
        card.addEventListener('focusin', function () { setActive(i); });
        if (window.ResizeObserver) new ResizeObserver(function () { if (pxSize(box) !== c.size) drawPie(i, true); }).observe(box);
      })(i);
    }
  }
  function setActive(i) {
    if (S.frac.active === i) return;
    S.frac.active = i; save(); paintChrome();
  }

  function drawPie(i, resize) {
    var c = cards[i], p = S.frac.pies[i]; if (!c) return;
    var size = pxSize(c.box); if (size < 8) return; c.size = size;
    var had = activeIn(c.box), had_i = had ? +had.getAttribute('data-i') : -1;
    c.box.textContent = '';
    var cx = size / 2, cy = size / 2, R = size / 2 - 6, n = p.n;
    var svg = sv('svg', { width: size, height: size, viewBox: '0 0 ' + size + ' ' + size, role: 'group', class: 'pc-svg', focusable: 'false' });
    svg.setAttribute('aria-label', pieName(i) + ': ' + words(p));
    var slices = [], showText = S.frac.labels && n <= 12, fs = 16 + (R > 170 ? 4 : 0) + (R > 240 ? 4 : 0);
    var step = Math.PI * 2 / n, texts = [];
    for (var k = 0; k < n; k++) {
      var a0 = -Math.PI / 2 + k * step, a1 = a0 + step, on = p.shaded.indexOf(k) >= 0;
      var path = sv('path', { d: wedge(cx, cy, R, a0, a1), class: 'pc-slice' + (on ? ' on' : ''), role: 'button', 'data-i': k, 'aria-pressed': on ? 'true' : 'false' });
      path.setAttribute('aria-label', pieName(i) + ', slice ' + (k + 1) + ' of ' + n + (on ? ', shaded' : ', not shaded'));
      if (on) path.style.fill = p.color;
      path.setAttribute('data-d', wedge(cx, cy, R, a0, a1));
      svg.appendChild(path); slices.push(path);
      if (showText) {
        var m = pt(cx, cy, R * (n === 1 ? 0.5 : 0.7), (a0 + a1) / 2);
        texts.push(sv('text', { x: m[0], y: m[1], class: 'pc-st' + (on ? ' on' : ''), 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': fs, 'pointer-events': 'none', 'aria-hidden': 'true' }, '1/' + n));
      }
    }
    texts.forEach(function (t) { svg.appendChild(t); });
    var ring = focusRing(svg); ringTo(ring, '');
    slices.forEach(function (s) {
      s.addEventListener('focus', function () { if (s.matches(':focus-visible')) ringTo(ring, s.getAttribute('data-d')); });
      s.addEventListener('blur', function () { ringTo(ring, ''); });
    });
    sliceKeys(slices, function (k) {
      S.frac.active = i; var at = p.shaded.indexOf(k);
      if (at >= 0) p.shaded.splice(at, 1); else { p.shaded.push(k); p.shaded.sort(function (a, b) { return a - b; }); }
      save(); renderFrac(k);
      MATools.announce(pieName(i) + ', slice ' + (k + 1) + (at >= 0 ? ' not shaded. ' : ' shaded. ') + words(p));
    });
    c.box.appendChild(svg);
    if (had_i >= 0 && slices[had_i]) slices[had_i].focus();
  }

  function paintChrome() {
    var f = S.frac;
    cards.forEach(function (c, i) {
      var p = f.pies[i], r = readoutText(p);
      c.card.setAttribute('data-active', f.count > 1 && i === f.active ? 'true' : 'false');
      c.num.textContent = p.n + (p.n === 1 ? ' slice' : ' slices');
      c.minus.disabled = p.n <= MIN_SLICES; c.plus.disabled = p.n >= MAX_SLICES;
      c.big.textContent = f.labels ? r.big : '?'; c.wd.textContent = f.labels ? r.words : 'Labels are hidden';
      c.sub.textContent = f.labels ? r.sub : ''; c.sub.hidden = !(f.labels && r.sub);
    });
    /* panel */
    var ap = activePie(), nm = f.count > 1 ? ' for ' + pieName(f.active) : '';
    $('#qLab').textContent = 'Slices' + nm; $('#cLab').textContent = 'Shade color' + nm;
    Array.prototype.forEach.call($('#quick').children, function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-n') === ap.n ? 'true' : 'false'); });
    Array.prototype.forEach.call($('#colors').children, function (b) { var on = b.getAttribute('data-c') === ap.color; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.textContent = on ? '✓' : ''; });
    Array.prototype.forEach.call($('#formats').children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-fmt') === f.fmt ? 'true' : 'false'); });
    Array.prototype.forEach.call($('#pieCount').children, function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-count') === f.count ? 'true' : 'false'); });
    var lb = $('#labelsBtn'); lb.setAttribute('aria-pressed', f.labels ? 'true' : 'false'); lb.textContent = 'Labels: ' + (f.labels ? 'on' : 'off');
    var cm = $('#compare');
    if (f.count > 1 && f.labels) {
      cm.textContent = 'Compare: ' + compareText(f.fmt, f.pies.slice(0, f.count).map(function (p) { return { k: p.shaded.length, n: p.n }; })); cm.hidden = false;
    } else if (f.count > 1) { cm.textContent = 'Labels are hidden. Turn labels on to compare.'; cm.hidden = false; }
    else { cm.textContent = ''; cm.hidden = true; }
  }

  function renderFrac(focusSlice) {
    if (cards.length !== S.frac.count) buildCards();
    paintChrome();
    var i0 = S.frac.active;
    cards.forEach(function (c, i) { drawPie(i); });
    if (typeof focusSlice === 'number') { var s = cards[i0] && cards[i0].box.querySelector('.pc-slice[data-i="' + focusSlice + '"]'); if (s) { s.focus(); } }
  }

  function buildFracPanel() {
    var q = $('#quick'); QUICK.forEach(function (n) {
      var b = el('button', { type: 'button', class: 'tbtn pc-q', 'data-n': n, 'aria-pressed': 'false', 'aria-label': n + ' slices' }, String(n)); q.appendChild(b);
      b.addEventListener('click', function () { var p = activePie(); p.n = n; p.shaded = p.shaded.filter(function (x) { return x < n; }); save(); renderFrac(); MATools.announce(pieName(S.frac.active) + ' now has ' + n + ' slices'); });
    });
    var cs = $('#colors'); SHADES.forEach(function (s) {
      var b = el('button', { type: 'button', class: 'tbtn pc-sw', 'data-c': s.c, 'aria-pressed': 'false', 'aria-label': s.name + ' shade' }); b.style.background = s.c; cs.appendChild(b);
      b.addEventListener('click', function () { activePie().color = s.c; save(); renderFrac(); MATools.announce(s.name + ' shade'); });
    });
    Array.prototype.forEach.call($('#formats').children, function (b) { b.addEventListener('click', function () { S.frac.fmt = b.getAttribute('data-fmt'); save(); renderFrac(); }); });
    Array.prototype.forEach.call($('#pieCount').children, function (b) {
      b.addEventListener('click', function () {
        S.frac.count = +b.getAttribute('data-count'); if (S.frac.active >= S.frac.count) S.frac.active = S.frac.count - 1;
        save(); renderFrac(); MATools.announce(S.frac.count + (S.frac.count === 1 ? ' pie' : ' pies'));
      });
    });
    $('#labelsBtn').addEventListener('click', function () { S.frac.labels = !S.frac.labels; save(); renderFrac(); MATools.announce('Labels ' + (S.frac.labels ? 'on' : 'off')); });
  }

  /* ---------- data pie chart ---------- */
  var dataBox = $('#dataBox'), rowsHost = $('#rows'), legendHost = $('#legend');
  var selectedRow = 0, dataSize = 0;
  function total() { return S.data.rows.reduce(function (a, r) { return a + r.count; }, 0); }
  function rowName(r, i) { return r.label.trim() || 'Category ' + (i + 1); }

  function drawData(keepFocus) {
    var size = pxSize(dataBox); if (size < 8) return; dataSize = size;
    var had = keepFocus ? activeIn(dataBox) : null, had_i = had ? +had.getAttribute('data-i') : -1;
    dataBox.textContent = '';
    var rows = S.data.rows, tot = total(), pc = percents(rows.map(function (r) { return r.count; }));
    var cx = size / 2, cy = size / 2, R = size / 2 - 10;
    var svg = sv('svg', { width: size, height: size, viewBox: '0 0 ' + size + ' ' + size, role: 'group', class: 'pc-svg', focusable: 'false' });
    svg.setAttribute('aria-label', (S.data.title || 'Pie chart') + ': ' + (tot ? rows.map(function (r, i) { return rowName(r, i) + ' ' + r.count; }).join(', ') : 'no votes yet'));
    var slices = [], idx = [];
    if (!tot) {
      svg.appendChild(sv('circle', { cx: cx, cy: cy, r: R, class: 'pc-empty' }));
      svg.appendChild(sv('text', { x: cx, y: cy - 12, class: 'pc-et', 'text-anchor': 'middle', 'font-size': 20 }, 'No votes yet'));
      svg.appendChild(sv('text', { x: cx, y: cy + 16, class: 'pc-et', 'text-anchor': 'middle', 'font-size': 16 }, 'Tap + on a row'));
    } else {
      var a = -Math.PI / 2, texts = [], ring = null;
      rows.forEach(function (r, i) {
        if (!r.count) return;
        var ang = r.count / tot * Math.PI * 2, a0 = a, a1 = a + ang, mid = (a0 + a1) / 2, sel = i === selectedRow;
        var dx = sel && rows.filter(function (x) { return x.count; }).length > 1 ? Math.cos(mid) * 8 : 0, dy = sel && dx ? Math.sin(mid) * 8 : 0;
        var d = wedge(cx, cy, R - (dx ? 6 : 0), a0, a1);
        var g = sv('path', { d: d, class: 'pc-slice data' + (sel ? ' sel' : ''), role: 'button', 'data-i': i, 'aria-pressed': sel ? 'true' : 'false', transform: 'translate(' + r2(dx) + ' ' + r2(dy) + ')' });
        g.style.fill = r.color; g.setAttribute('data-d', d); g.setAttribute('data-t', 'translate(' + r2(dx) + ' ' + r2(dy) + ')');
        g.setAttribute('aria-label', rowName(r, i) + ': ' + r.count + (r.count === 1 ? ' vote, ' : ' votes, ') + pctWords(pc[i], r.count));
        svg.appendChild(g); slices.push(g); idx.push(i);
        /* inside label: count on top, percent below. It goes where it fits. */
        var line1 = String(r.count), line2 = S.data.pct ? pctText(pc[i], r.count) : '', fsC = Math.round(Math.max(20, R * 0.11)), fsP = Math.round(Math.max(16, R * 0.08)), w = Math.max(line1.length * fsC * 0.58, line2.length * fsP * 0.62) + 8, rad = 0;
        [0.62, 0.74].some(function (f) { if (R * f * ang >= w) { rad = f; return true; } return false; });
        if (rad && r.count) {
          var m = pt(cx + dx, cy + dy, R * rad, mid);
          var t = sv('text', { x: m[0], y: m[1], class: 'pc-dt', 'text-anchor': 'middle', 'pointer-events': 'none', 'aria-hidden': 'true' });
          t.appendChild(sv('tspan', { x: m[0], dy: line2 ? '-0.2em' : '0.35em', 'font-size': fsC, 'font-weight': 900 }, line1));
          t.setAttribute('data-i', i);
          if (line2) t.appendChild(sv('tspan', { x: m[0], dy: '1.25em', 'font-size': fsP, 'font-weight': 800 }, line2));
          texts.push(t);
        }
        a = a1;
      });
      texts.forEach(function (t) { svg.appendChild(t); });
      ring = focusRing(svg); ringTo(ring, '');
      slices.forEach(function (s) {
        s.addEventListener('focus', function () { if (s.matches(':focus-visible')) { ring.setAttribute('transform', s.getAttribute('data-t')); ringTo(ring, s.getAttribute('data-d')); } });
        s.addEventListener('blur', function () { ringTo(ring, ''); });
      });
      sliceKeys(slices, function (k) { selectRow(idx[k], true); });
    }
    dataBox.appendChild(svg);
    /* A label that runs past the edge of the pie, or that overlaps another label, is hidden: the legend still shows its count and percent.
       (Measured only once the pie is on the page.) */
    if (tot) {
      /* Biggest slice first, so when two labels overlap the one on the smaller slice is hidden (equal slices: the earlier one stays). */
      var labs = Array.prototype.slice.call(svg.querySelectorAll('text.pc-dt'));
      labs.sort(function (x, y) { var ix = +x.getAttribute('data-i'), iy = +y.getAttribute('data-i'); return (rows[iy].count - rows[ix].count) || (ix - iy); });
      var kept = [];
      labs.forEach(function (t) {
        var b = t.getBBox(), pad = 2, bad = !b.width || !b.height, outside = bad;
        [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].forEach(function (c) {
          if (Math.sqrt((c[0] - cx) * (c[0] - cx) + (c[1] - cy) * (c[1] - cy)) > R - 1) { bad = true; outside = true; }
        });
        kept.forEach(function (k) {
          if (b.x < k.x + k.width + pad && b.x + b.width + pad > k.x && b.y < k.y + k.height + pad && b.y + b.height + pad > k.y) bad = true;
        });
        if (bad) { t.setAttribute('visibility', 'hidden'); t.setAttribute('data-why', outside ? 'edge' : 'overlap'); } else kept.push(b);
      });
    }
    if (had_i >= 0) { var again = dataBox.querySelector('.pc-slice[data-i="' + had_i + '"]'); if (again) again.focus(); }
  }

  function selectRow(i, focusRow) {
    selectedRow = i; var r = S.data.rows[i], pc = percents(S.data.rows.map(function (x) { return x.count; }));
    renderDataChrome(); drawData(true);
    MATools.announce(rowName(r, i) + ': ' + r.count + (r.count === 1 ? ' vote, ' : ' votes, ') + pctWords(pc[i], r.count));
    var li = rowsHost.children[i]; if (li && focusRow) { var inp = li.querySelector('.pc-count'); if (inp) inp.focus(); }
    legendShowSelected();
  }

  function renderDataChrome() {
    var rows = S.data.rows, pc = percents(rows.map(function (r) { return r.count; })), tot = total();
    $('#dTitle').textContent = S.data.title.trim() || 'Pie chart';
    legendHost.textContent = '';
    rows.forEach(function (r, i) {
      var li = el('li', { class: 'pc-leg' + (i === selectedRow ? ' sel' : '') });
      var sw = el('span', { class: 'pc-dot', 'aria-hidden': 'true' }); sw.style.background = r.color;
      li.append(sw, el('span', { class: 'pc-legname' }, rowName(r, i)), el('span', { class: 'pc-legnum' }, ' ' + r.count + (S.data.pct && tot ? ' (' + pctText(pc[i], r.count) + ')' : '')));
      legendHost.appendChild(li);
    });
    Array.prototype.forEach.call(rowsHost.children, function (li, i) {
      var r = rows[i]; if (!r) return;
      li.classList.toggle('sel', i === selectedRow);
      li.querySelector('.pc-count').value = r.count;
    });
    $('#addRow').disabled = rows.length >= MAX_ROWS;
    $('#addRow').textContent = rows.length >= MAX_ROWS ? 'Most categories (' + MAX_ROWS + ')' : 'Add a category';
    var pb = $('#pctBtn'); pb.setAttribute('aria-pressed', S.data.pct ? 'true' : 'false'); pb.textContent = 'Percents: ' + (S.data.pct ? 'on' : 'off');
    $('#dTitleIn').value = S.data.title;
    legendCue();
  }

  function buildRows() {
    rowsHost.textContent = '';
    S.data.rows.forEach(function (r, i) {
      var li = el('li', { class: 'pc-row' });
      li.style.setProperty('--rc', r.color);
      var lab = el('input', { class: 'pc-in pc-label', type: 'text', maxlength: '24', autocomplete: 'off', 'aria-label': 'Category ' + (i + 1) + ' name', placeholder: 'Category ' + (i + 1) });
      lab.value = r.label;
      var tally = el('span', { class: 'pc-tally', role: 'group', 'aria-label': 'Tally for ' + rowName(r, i) });
      var minus = el('button', { type: 'button', class: 'tbtn pc-sbtn pc-minus', 'aria-label': 'Take one vote away from ' + rowName(r, i) }, '−');
      var cnt = el('input', { class: 'pc-in pc-count', type: 'number', min: '0', max: String(MAX_COUNT), step: '1', inputmode: 'numeric', 'aria-label': 'Votes for ' + rowName(r, i) });
      cnt.value = r.count;
      var plus = el('button', { type: 'button', class: 'tbtn pc-sbtn pc-plus', 'aria-label': 'Add one vote for ' + rowName(r, i) }, '+');
      tally.append(minus, cnt, plus);
      var del = el('button', { type: 'button', class: 'tbtn pc-sbtn pc-del warn', 'aria-label': 'Remove category ' + rowName(r, i) }, '×');
      li.append(lab, tally, del); rowsHost.appendChild(li);
      function changed(announce) { save(); selectedRow = S.data.rows.indexOf(r); renderDataChrome(); drawData(false); if (announce) MATools.announce(rowName(r, selectedRow) + ': ' + r.count); }
      function relabel() { var nm = rowName(r, S.data.rows.indexOf(r)); minus.setAttribute('aria-label', 'Take one vote away from ' + nm); plus.setAttribute('aria-label', 'Add one vote for ' + nm); cnt.setAttribute('aria-label', 'Votes for ' + nm); del.setAttribute('aria-label', 'Remove category ' + nm); tally.setAttribute('aria-label', 'Tally for ' + nm); }
      lab.addEventListener('input', function () { r.label = lab.value.slice(0, 24); relabel(); save(); renderDataChrome(); drawData(false); });
      minus.addEventListener('click', function () { r.count = Math.max(0, r.count - 1); changed(true); });
      plus.addEventListener('click', function () { r.count = Math.min(MAX_COUNT, r.count + 1); changed(true); });
      cnt.addEventListener('input', function () { r.count = int(cnt.value, 0, MAX_COUNT, 0); if (cnt.value !== '') { if (String(r.count) !== cnt.value) cnt.value = r.count; save(); selectedRow = S.data.rows.indexOf(r); renderDataChromeKeep(cnt); drawData(false); } });
      cnt.addEventListener('blur', function () { cnt.value = r.count; });
      del.addEventListener('click', function () {
        if (S.data.rows.length <= 1) return;
        var at = S.data.rows.indexOf(r), nm = rowName(r, at); S.data.rows.splice(at, 1); selectedRow = Math.min(selectedRow, S.data.rows.length - 1); save(); renderData();
        var nf = rowsHost.children[Math.min(at, S.data.rows.length - 1)]; if (nf) { var b = nf.querySelector('.pc-label'); if (b) b.focus(); }
        MATools.announce('Removed ' + nm);
      });
      li.addEventListener('focusin', function () { var at = S.data.rows.indexOf(r); if (at !== selectedRow) { selectedRow = at; renderDataChromeKeep(document.activeElement); drawData(false); } });
    });
    Array.prototype.forEach.call(rowsHost.querySelectorAll('.pc-del'), function (b) { b.disabled = S.data.rows.length <= 1; });
  }
  /* repaint everything except the box the teacher is typing in */
  function renderDataChromeKeep(keep) {
    var v = keep && keep.value; renderDataChrome(); if (keep && keep.value !== v && keep.tagName === 'INPUT') keep.value = v;
  }
  function renderData() { buildRows(); renderDataChrome(); drawData(false); }

  $('#addRow').addEventListener('click', function () {
    if (S.data.rows.length >= MAX_ROWS) return;
    var used = S.data.rows.map(function (r) { return r.color; }), color = PALETTE.filter(function (c) { return used.indexOf(c) < 0; })[0] || PALETTE[0];
    S.data.rows.push({ id: S.data.next++, label: '', count: 0, color: color }); selectedRow = S.data.rows.length - 1; save(); renderData();
    var inp = rowsHost.lastElementChild.querySelector('.pc-label'); if (inp) inp.focus();
    MATools.announce('Added category ' + S.data.rows.length);
  });
  $('#pctBtn').addEventListener('click', function () { S.data.pct = !S.data.pct; save(); renderDataChrome(); drawData(false); MATools.announce('Percents ' + (S.data.pct ? 'on' : 'off')); });
  $('#dTitleIn').addEventListener('input', function () { S.data.title = this.value.slice(0, 40); save(); $('#dTitle').textContent = S.data.title.trim() || 'Pie chart'; });
  if (window.ResizeObserver) new ResizeObserver(function () { if (S.mode === 'data' && pxSize(dataBox) !== dataSize) drawData(true); }).observe(dataBox);
  /* Legend scroll cue: when the legend has more entries below the visible part, mark its wrapper "more" (a fade and a "More below" hint). */
  var legWrap = $('#legWrap');
  /* Scroll the legend's own scroll area so the selected entry is fully visible. Only the legend scrolls: the page itself never moves. */
  function legendShowSelected() {
    var li = legendHost.children[selectedRow]; if (!li) return;
    var lr = legendHost.getBoundingClientRect(), ir = li.getBoundingClientRect();
    if (legendHost.scrollHeight <= legendHost.clientHeight + 1) return;
    if (ir.top < lr.top) legendHost.scrollTop -= (lr.top - ir.top);
    else if (ir.bottom > lr.bottom) legendHost.scrollTop += (ir.bottom - lr.bottom + 2);
    legendCue();
  }
  function legendCue() {
    if (!legWrap) return;
    var more = legendHost.scrollHeight - legendHost.clientHeight - legendHost.scrollTop > 2;
    legWrap.classList.toggle('more', more);
  }
  legendHost.addEventListener('scroll', legendCue);
  if (window.ResizeObserver) new ResizeObserver(legendCue).observe(legendHost);
  window.addEventListener('resize', legendCue);

  /* ---------- mode, clear, reset, confirm ---------- */
  function setMode(m, quiet) {
    S.mode = m === 'data' ? 'data' : 'frac';
    var data = S.mode === 'data';
    $('#stage').setAttribute('data-mode', S.mode);
    $('#fracView').hidden = data; $('#fracPanel').hidden = data; $('#dataView').hidden = !data; $('#dataPanel').hidden = !data;
    $('#modeFrac').setAttribute('aria-pressed', data ? 'false' : 'true'); $('#modeData').setAttribute('aria-pressed', data ? 'true' : 'false');
    if (data) { renderData(); } else renderFrac();
    if (!quiet) { save(); MATools.announce(data ? 'Data pie chart' : 'Fraction circle'); }
  }
  $('#modeFrac').addEventListener('click', function () { setMode('frac'); });
  $('#modeData').addEventListener('click', function () { setMode('data'); });

  var modal = $('#modal'), modalFrom = null, modalAct = null;
  function ask(title, text, yes, act) {
    modalFrom = document.activeElement; modalAct = act; $('#modalTitle').textContent = title; $('#modalText').textContent = text; $('#modalYes').textContent = yes;
    modal.hidden = false; $('#modalNo').focus();
  }
  function closeModal() { modal.hidden = true; modalAct = null; if (modalFrom && modalFrom.isConnected) modalFrom.focus(); modalFrom = null; }
  $('#modalNo').addEventListener('click', closeModal);
  $('#modalYes').addEventListener('click', function () { var a = modalAct; closeModal(); if (a) a(); });
  modal.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') { var b = [$('#modalNo'), $('#modalYes')]; var i = b.indexOf(document.activeElement); e.preventDefault(); b[(i + (e.shiftKey ? -1 : 1) + 2) % 2].focus(); }
  });

  function doClear() {
    if (S.mode === 'frac') { S.frac.pies.forEach(function (p) { p.shaded = []; }); save(); renderFrac(); MATools.announce('Cleared. No slices are shaded.'); }
    else { S.data.rows.forEach(function (r) { r.count = 0; }); save(); renderData(); MATools.announce('Cleared. All counts are 0.'); }
  }
  function doReset() {
    if (S.mode === 'frac') { S.frac = fracDefaults(); save(); cards = []; renderFrac(); }
    else { S.data = dataDefaults(); selectedRow = 0; save(); renderData(); }
    MATools.announce('Reset');
  }
  $('#clearBtn').addEventListener('click', function () {
    if (S.mode === 'data' && total() > 0) ask('Clear all the counts?', 'Every category keeps its name, but all the counts go back to 0.', 'Yes, clear', doClear);
    else doClear();
  });
  $('#resetBtn').addEventListener('click', function () {
    ask('Start over?', S.mode === 'frac' ? 'This goes back to one pie with 8 slices and nothing shaded.' : 'This goes back to the Favorite fruit example and replaces your list.', 'Yes, start over', doReset);
  });

  /* ---------- Present ---------- */
  var pres = false, fsSeen = false, presFrom = null;
  function inFs() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function paintPresent() {
    document.body.classList.toggle('pc-present', pres);
    var b = $('#presentBtn'); b.setAttribute('aria-pressed', pres ? 'true' : 'false'); b.textContent = pres ? 'Exit Present' : 'Present';
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }
  function enterPresent() {
    if (pres) return; pres = true; fsSeen = false; paintPresent();
    var d = document.documentElement, rq = d.requestFullscreen || d.webkitRequestFullscreen;
    if (rq) { try { var p = rq.call(d); if (p && p.then) p.then(function () { setTimeout(function () { if (pres && inFs()) fsSeen = true; }, 80); }, function () {}); } catch (e) {} }
    MATools.announce('Present mode. Press Escape or Exit Present to leave.');
  }
  function exitPresent() {
    if (!pres) return; pres = false; fsSeen = false; paintPresent();
    if (inFs()) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} }
    $('#presentBtn').focus();
  }
  $('#presentBtn').addEventListener('click', function () { if (pres) exitPresent(); else enterPresent(); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!modal.hidden) { closeModal(); return; }
    if (pres) exitPresent();
  });
  document.addEventListener('fullscreenchange', function () { if (pres && fsSeen && !inFs()) { pres = false; fsSeen = false; paintPresent(); } });

  /* ---------- start ---------- */
  load();
  buildFracPanel();
  window.MAPieChart = {
    state: S, key: KEY, gcd: gcd, simplify: simplify, percents: percents, pctText: pctText, pctWords: pctWords, fmtValue: fmtValue, compareText: compareText,
    limits: { minSlices: MIN_SLICES, maxSlices: MAX_SLICES, maxPies: MAX_PIES, maxRows: MAX_ROWS, maxCount: MAX_COUNT }
  };
  setMode(S.mode, true);
})();

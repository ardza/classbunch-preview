/* Number line: drag the dot or tap hop buttons; every jump is drawn as an arc. */
(function () {
  'use strict';
  var $ = MATools.$, svg = $('#nl'), NS = 'http://www.w3.org/2000/svg', max = 20, pos = 0, hops = [], dragging = false;
  var COLORS = ['#B83A25', '#0E6F78', '#5B3FA8', '#C26A00', '#1B7F4B', '#1D5FBF'];
  var W = 800, H = 300, PAD = 48, LY = 0;
  function el(n, a, t) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; }
  function X(v) { return PAD + (W - 2 * PAD) * v / max; }
  function sub(n) { return n < 0 ? '\u2212' + (-n) : '+' + n; }

  function draw() {
    var r = svg.getBoundingClientRect(); W = Math.max(300, r.width); H = Math.max(200, r.height); LY = H * 0.66;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.replaceChildren();
    svg.appendChild(el('line', { x1: X(0) - 14, y1: LY, x2: X(max) + 14, y2: LY, stroke: '#26243A', 'stroke-width': 5, 'stroke-linecap': 'round' }));
    var lab = max === 100 ? 10 : 1, mid = max === 100 ? 5 : 0, fs = max === 100 ? 22 : 26;
    for (var i = 0; i <= max; i++) {
      var big = i % lab === 0, half = mid && i % mid === 0, h = big ? 22 : half ? 16 : 10;
      svg.appendChild(el('line', { x1: X(i), y1: LY - h, x2: X(i), y2: LY + h, stroke: '#26243A', 'stroke-width': big ? 4 : 2.5 }));
      if (big) svg.appendChild(el('text', { x: X(i), y: LY + 28 + fs, 'text-anchor': 'middle', 'font-size': fs, 'font-weight': 800 }, i));
    }
    // landing dots + hop arcs
    var seen = {}; hops.forEach(function (h) { seen[h.from] = 1; seen[h.to] = 1; });
    Object.keys(seen).forEach(function (v) { svg.appendChild(el('circle', { cx: X(+v), cy: LY, r: 7, fill: '#26243A' })); });
    hops.forEach(function (h, i) {
      var x1 = X(h.from), x2 = X(h.to), top = LY - 30 - Math.min(LY - 60, 28 + Math.abs(x2 - x1) * 0.28), c = COLORS[i % COLORS.length], mx = (x1 + x2) / 2;
      svg.appendChild(el('path', { d: 'M' + x1 + ' ' + (LY - 12) + ' Q' + mx + ' ' + top + ' ' + x2 + ' ' + (LY - 12), fill: 'none', stroke: c, 'stroke-width': 5, 'stroke-linecap': 'round' }));
      var tx = sub(h.to - h.from), ty = (LY - 12 + top) / 2 - 10 + (LY - 12 - top) * 0.0;
      var wd = tx.length * 18 + 22;
      svg.appendChild(el('rect', { x: mx - wd / 2, y: ty - 26, width: wd, height: 36, rx: 18, fill: c }));
      svg.appendChild(el('text', { x: mx, y: ty, 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 900, style: 'fill:#fff' }, tx));
      // arrow head at landing
      var dir = h.to >= h.from ? -1 : 1; svg.appendChild(el('path', { d: 'M' + (x2 + dir * 14) + ' ' + (LY - 34) + ' L' + x2 + ' ' + (LY - 12) + ' L' + (x2 - dir * 4) + ' ' + (LY - 38), fill: 'none', stroke: c, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    });
    // the dot
    var g = el('g', { id: 'tok', style: 'cursor:grab', tabindex: 0, role: 'slider', 'aria-label': 'Dot on the number line', 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': pos });
    g.appendChild(el('circle', { cx: X(pos), cy: LY, r: 30, fill: '#0E6F78', stroke: '#0A545B', 'stroke-width': 4 }));
    g.appendChild(el('text', { x: X(pos), y: LY + 9, 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 900, style: 'fill:#fff;pointer-events:none' }, pos));
    svg.appendChild(g);
    g.addEventListener('keydown', function (e) { var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); hop(d); $('#tok').focus(); } });
    g.addEventListener('pointerdown', function (e) { e.preventDefault(); dragging = { from: pos }; try { g.setPointerCapture(e.pointerId); } catch (x) { } g.style.cursor = 'grabbing'; });
    g.addEventListener('pointermove', function (e) { if (!dragging) return; var v = valAt(e.clientX); if (v !== pos) { pos = v; moveTok(); } });
    function stop(e, cancel) {
      if (!dragging) return; var d = dragging; dragging = false; if (cancel) pos = d.from;
      if (pos !== d.from) hops.push({ from: d.from, to: pos }); update(); draw();
    }
    g.addEventListener('pointerup', function (e) { stop(e, false); }); g.addEventListener('pointercancel', function (e) { stop(e, true); });
  }
  function valAt(cx) { var r = svg.getBoundingClientRect(); return MATools.clamp(Math.round((cx - r.left - PAD) / (W - 2 * PAD) * max), 0, max); }
  function moveTok() { var g = $('#tok'); if (!g) return; g.firstChild.setAttribute('cx', X(pos)); g.lastChild.setAttribute('x', X(pos)); g.lastChild.textContent = pos; $('#pos').textContent = pos; }
  function eqText() {
    if (!hops.length) return 'Start at 0';
    var s = '0'; hops.forEach(function (h) { if (h.from !== 0 && hops.indexOf(h) === 0) s = '' + h.from; var d = h.to - h.from; s += ' ' + (d < 0 ? '\u2212 ' + (-d) : '+ ' + d); });
    return s + ' = ' + pos;
  }
  function update() {
    $('#pos').textContent = pos; $('#eq').textContent = eqText(); $('#undoBtn').disabled = !hops.length;
    document.querySelectorAll('#hops .tbtn').forEach(function (b) { var s = +b.dataset.d; b.disabled = pos + s < 0 || pos + s > max; });
    MATools.announce('At ' + pos);
  }
  function hop(d) { if (pos + d < 0 || pos + d > max) return; hops.push({ from: pos, to: pos + d }); pos += d; update(); draw(); }
  function buildHops() {
    var box = $('#hops'); box.replaceChildren();
    [-10, -5, -2, -1, 1, 2, 5, 10].forEach(function (d) { var b = document.createElement('button'); b.type = 'button'; b.className = 'tbtn'; b.dataset.d = d; b.textContent = (d < 0 ? '\u2212' : '+') + Math.abs(d); b.setAttribute('aria-label', 'Hop ' + (d < 0 ? 'back ' : 'forward ') + Math.abs(d)); b.addEventListener('click', function () { hop(d); }); box.appendChild(b); });
  }
  document.querySelectorAll('[data-max]').forEach(function (b) { b.addEventListener('click', function () {
    max = +b.dataset.max; pos = 0; hops = []; document.querySelectorAll('[data-max]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); update(); draw();
  }); });
  $('#undoBtn').addEventListener('click', function () { var h = hops.pop(); if (!h) return; pos = h.from; update(); draw(); });
  $('#clearBtn').addEventListener('click', function () { pos = 0; hops = []; update(); draw(); });
  if (window.ResizeObserver) new ResizeObserver(function () { if (!dragging) draw(); }).observe(svg); else window.addEventListener('resize', draw);
  window.MANumberLine = { get pos() { return pos; }, get hops() { return hops.slice(); }, get max() { return max; } };
  buildHops(); update(); draw();
})();

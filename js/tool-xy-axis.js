/* X-Y axis: tap to plot points on a coordinate grid. Four quadrants or first quadrant, adjustable range, optional connecting lines. */
(function () {
  'use strict';
  var $ = MATools.$, svg = $('#xy'), NS = 'http://www.w3.org/2000/svg', RANGES = [5, 6, 8, 10, 12, 15, 20], MAXP = 40;
  var R = 10, quad4 = true, connect = false, closeShape = false, pts = [], hover = null;
  var COLORS = ['#B83A25', '#1D5FBF', '#1B7F4B', '#5B3FA8', '#C26A00', '#A3267A', '#007C89', '#8A4B14'];
  var G = { x0: 0, y0: 0, u: 20, left: 0, top: 0, w: 0, h: 0, xmin: -10, ymin: -10, xmax: 10, ymax: 10 };
  function el(n, a, t) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; }
  function f(n) { return n < 0 ? '\u2212' + (-n) : String(n); }
  function co(p) { return '(' + f(p.x) + ', ' + f(p.y) + ')'; }
  function px(x) { return G.left + (x - G.xmin) * G.u; }
  function py(y) { return G.top + (G.ymax - y) * G.u; }

  function layout() {
    var r = svg.getBoundingClientRect(), W = Math.max(300, r.width), H = Math.max(240, r.height), padL = 52, padR = 30, padT = 24, padB = 52;
    G.xmin = quad4 ? -R : 0; G.ymin = quad4 ? -R : 0; G.xmax = R; G.ymax = R;
    var nx = G.xmax - G.xmin, ny = G.ymax - G.ymin;
    G.u = Math.max(8, Math.min((W - padL - padR) / nx, (H - padT - padB) / ny));
    G.w = nx * G.u; G.h = ny * G.u; G.left = padL + (W - padL - padR - G.w) / 2; G.top = padT + (H - padT - padB - G.h) / 2;
    return [W, H];
  }
  function draw() {
    var wh = layout(); svg.setAttribute('viewBox', '0 0 ' + wh[0] + ' ' + wh[1]); svg.replaceChildren();
    var u = G.u, step = u >= 40 ? 1 : u >= 22 ? 2 : u >= 14 ? 5 : 10;
    if (R <= 10 && u >= 30) step = 1; else if (u * 1 < 36 && step === 1) step = 2;
    var fs = Math.max(18, Math.min(30, u * .55)); if (fs < 20) fs = 20;
    svg.appendChild(el('rect', { x: G.left, y: G.top, width: G.w, height: G.h, fill: '#fff', stroke: '#B9A57F', 'stroke-width': 2 }));
    var i;
    for (i = G.xmin; i <= G.xmax; i++) svg.appendChild(el('line', { x1: px(i), y1: G.top, x2: px(i), y2: G.top + G.h, stroke: i % step === 0 ? '#C9B994' : '#E8DEC8', 'stroke-width': 1.5 }));
    for (i = G.ymin; i <= G.ymax; i++) svg.appendChild(el('line', { x1: G.left, y1: py(i), x2: G.left + G.w, y2: py(i), stroke: i % step === 0 ? '#C9B994' : '#E8DEC8', 'stroke-width': 1.5 }));
    var ax = px(0), ay = py(0), ink = '#26243A';
    svg.appendChild(el('line', { x1: G.left - 8, y1: ay, x2: G.left + G.w + 14, y2: ay, stroke: ink, 'stroke-width': 4, 'stroke-linecap': 'round' }));
    svg.appendChild(el('line', { x1: ax, y1: G.top + G.h + 8, x2: ax, y2: G.top - 14, stroke: ink, 'stroke-width': 4, 'stroke-linecap': 'round' }));
    svg.appendChild(el('path', { d: 'M' + (G.left + G.w + 4) + ' ' + (ay - 9) + ' L' + (G.left + G.w + 16) + ' ' + ay + ' L' + (G.left + G.w + 4) + ' ' + (ay + 9) + ' Z', fill: ink }));
    svg.appendChild(el('path', { d: 'M' + (ax - 9) + ' ' + (G.top - 4) + ' L' + ax + ' ' + (G.top - 16) + ' L' + (ax + 9) + ' ' + (G.top - 4) + ' Z', fill: ink }));
    svg.appendChild(el('text', { x: G.left + G.w + 4, y: ay + 30, 'font-size': fs, 'font-weight': 900, 'text-anchor': 'end', style: 'fill:' + ink }, 'x'));
    svg.appendChild(el('text', { x: ax + 14, y: G.top + fs * .5, 'font-size': fs, 'font-weight': 900, style: 'fill:' + ink }, 'y'));
    for (i = G.xmin; i <= G.xmax; i++) {
      if (i === 0 || i % step) continue;
      svg.appendChild(el('line', { x1: px(i), y1: ay - 6, x2: px(i), y2: ay + 6, stroke: ink, 'stroke-width': 3 }));
      svg.appendChild(el('text', { x: px(i), y: Math.min(ay + 10 + fs, G.top + G.h + fs + 6), 'text-anchor': 'middle', 'font-size': fs, 'font-weight': 800, style: 'fill:' + ink }, f(i)));
    }
    for (i = G.ymin; i <= G.ymax; i++) {
      if (i === 0 || i % step) continue;
      svg.appendChild(el('line', { x1: ax - 6, y1: py(i), x2: ax + 6, y2: py(i), stroke: ink, 'stroke-width': 3 }));
      svg.appendChild(el('text', { x: Math.max(ax - 12, G.left - 8), y: py(i) + fs * .35, 'text-anchor': 'end', 'font-size': fs, 'font-weight': 800, style: 'fill:' + ink }, f(i)));
    }
    svg.appendChild(el('text', { x: ax - 12, y: ay + 10 + fs, 'text-anchor': 'end', 'font-size': fs, 'font-weight': 800, style: 'fill:' + ink }, '0'));
    if (connect && pts.length > 1) {
      var d = pts.map(function (p, k) { return (k ? 'L' : 'M') + px(p.x) + ' ' + py(p.y); }).join(' ') + (closeShape && pts.length > 2 ? ' Z' : '');
      svg.appendChild(el('path', { d: d, fill: closeShape && pts.length > 2 ? '#0E6F7822' : 'none', stroke: '#0E6F78', 'stroke-width': 5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    }
    if (hover && !pts.some(function (p) { return p.x === hover.x && p.y === hover.y; })) svg.appendChild(el('circle', { cx: px(hover.x), cy: py(hover.y), r: Math.max(9, Math.min(15, u * .3)), fill: 'none', stroke: '#26243A', 'stroke-width': 3, 'stroke-dasharray': '5 4' }));
    var rad = Math.max(9, Math.min(15, u * .3)), lf = Math.max(18, Math.min(26, u * .5));
    pts.forEach(function (p, k) {
      var c = COLORS[k % COLORS.length], x = px(p.x), y = py(p.y), t = co(p), tw = t.length * lf * .56 + 12;
      var onRight = x + 14 + tw < G.left + G.w + 20, tx = onRight ? x + rad + 6 : x - rad - 6 - tw, ty = y - rad - 8;
      if (ty < G.top + lf) ty = y + rad + lf + 4;
      var g = el('g', {}); g.appendChild(el('circle', { cx: x, cy: y, r: rad, fill: c, stroke: '#fff', 'stroke-width': 3 }));
      g.appendChild(el('rect', { x: tx - 3, y: ty - lf + 2, width: tw, height: lf + 6, rx: 6, fill: '#ffffffd9' }));
      g.appendChild(el('text', { x: tx + 3, y: ty + 3, 'font-size': lf, 'font-weight': 900, style: 'fill:' + c })); g.lastChild.textContent = t;
      svg.appendChild(g);
    });
    document.querySelectorAll('#rOut').forEach(function (o) { o.textContent = R; });
  }
  function cell(e) {
    var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, sx = vb.width / r.width, sy = vb.height / r.height;
    var x = Math.round(((e.clientX - r.left) * sx - G.left) / G.u) + G.xmin, y = G.ymax - Math.round(((e.clientY - r.top) * sy - G.top) / G.u);
    if (x < G.xmin - .5 || x > G.xmax + .5 || y < G.ymin - .5 || y > G.ymax + .5) return null;
    return { x: MATools.clamp(x, G.xmin, G.xmax), y: MATools.clamp(y, G.ymin, G.ymax) };
  }
  function show() {
    var last = pts[pts.length - 1];
    $('#coord').textContent = hover ? co(hover) : last ? co(last) : '( , )';
    $('#cwords').textContent = !pts.length ? 'Tap the grid to plot a point' : pts.length + (pts.length === 1 ? ' point' : ' points') + (hover ? '' : ' · last: ' + co(last));
    $('#undoBtn').disabled = !pts.length; $('#rDown').disabled = R <= RANGES[0]; $('#rUp').disabled = R >= RANGES[RANGES.length - 1];
    $('#quad4').setAttribute('aria-pressed', quad4); $('#quad1').setAttribute('aria-pressed', !quad4);
    $('#connBtn').setAttribute('aria-pressed', connect); $('#closeBtn').hidden = !connect; $('#closeBtn').setAttribute('aria-pressed', closeShape);
  }
  var down = null;
  svg.addEventListener('pointerdown', function (e) { if (e.button > 0) return; e.preventDefault(); down = { x: e.clientX, y: e.clientY }; hover = cell(e); show(); draw(); });
  svg.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch' && !down) return; var c = cell(e); if (!hover || !c || c.x !== hover.x || c.y !== hover.y) { hover = c; show(); draw(); } });
  svg.addEventListener('pointerleave', function () { if (!down) { hover = null; show(); draw(); } });
  svg.addEventListener('pointercancel', function () { down = null; hover = null; show(); draw(); });
  svg.addEventListener('pointerup', function (e) {
    if (!down) return; down = null; var c = cell(e); hover = null; if (!c) { show(); draw(); return; }
    var i = -1; pts.forEach(function (p, k) { if (p.x === c.x && p.y === c.y) i = k; });
    if (i >= 0) { pts.splice(i, 1); MATools.announce('Removed ' + co(c)); }
    else if (pts.length >= MAXP) { MATools.announce('That is plenty of points. Clear some first.'); }
    else { pts.push(c); MATools.announce('Plotted ' + co(c)); }
    show(); draw();
  });
  svg.tabIndex = 0;
  function setRange(i) { R = RANGES[MATools.clamp(i, 0, RANGES.length - 1)]; pts = pts.filter(function (p) { return Math.abs(p.x) <= R && Math.abs(p.y) <= R; }); hover = null; show(); draw(); }
  $('#rDown').addEventListener('click', function () { setRange(RANGES.indexOf(R) - 1); });
  $('#rUp').addEventListener('click', function () { setRange(RANGES.indexOf(R) + 1); });
  $('#quad4').addEventListener('click', function () { quad4 = true; hover = null; show(); draw(); });
  $('#quad1').addEventListener('click', function () { quad4 = false; pts = pts.filter(function (p) { return p.x >= 0 && p.y >= 0; }); hover = null; show(); draw(); });
  $('#connBtn').addEventListener('click', function () { connect = !connect; if (!connect) closeShape = false; show(); draw(); });
  $('#closeBtn').addEventListener('click', function () { closeShape = !closeShape; show(); draw(); });
  $('#undoBtn').addEventListener('click', function () { pts.pop(); show(); draw(); });
  $('#clearBtn').addEventListener('click', function () { pts = []; hover = null; show(); draw(); MATools.announce('Cleared'); });
  if (window.ResizeObserver) new ResizeObserver(draw).observe(svg); else window.addEventListener('resize', draw);
  window.MAXY = { get points() { return pts.map(function (p) { return [p.x, p.y]; }); }, get range() { return R; }, get quadrants() { return quad4 ? 4 : 1; }, get connect() { return connect; }, get unit() { return G.u; } };
  show(); draw();
})();

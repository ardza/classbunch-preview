/* Number line: drag the dot or tap hop buttons; every jump is drawn as an arc.
   Presets (0 to 10/20/100) or a custom line: any start and end, any count-by step, or fractions (halves ... twelfths) labelled as fractions, mixed numbers or decimals. */
(function () {
  'use strict';
  var $ = MATools.$, svg = $('#nl'), NS = 'http://www.w3.org/2000/svg', pos = 0, hops = [], dragging = false;
  var cfg = { start: 0, end: 20, step: 1, kind: 'whole', den: 4, lab: 'mixed' }, N = 20;   // positions are tick numbers 0..N
  var COLORS = ['#B83A25', '#0E6F78', '#5B3FA8', '#C26A00', '#1B7F4B', '#1D5FBF'];
  var W = 800, H = 300, PAD = 56, LY = 0;
  function el(n, a, t) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; }
  function X(k) { return PAD + (W - 2 * PAD) * k / N; }
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); return b ? gcd(b, a % b) : a || 1; }
  function neg(s) { return '\u2212' + s; }

  /* ---- numbers and labels ---- */
  function decStr(v) { var s = (Math.round(v * 1e6) / 1e6).toString(); return v < 0 ? neg(s.replace('-', '')) : s; }
  /* value at tick k as parts {sign, whole, num, den} for fractions; for whole/decimal it is a plain number */
  function fracParts(k) {   // numerator over den, in fraction kind; start is an integer
    var tn = cfg.start * cfg.den + k, g = gcd(tn, cfg.den), sign = tn < 0 ? -1 : 1, a = Math.abs(tn) / g, d = cfg.den / g;
    return { sign: sign, a: a, d: d, whole: d === 1 ? a : Math.floor(a / d), rem: d === 1 ? 0 : a % d, tn: tn };
  }
  function labelParts(k) {   // what to draw: {neg, whole|null, num|null, den|null, text}
    if (cfg.kind === 'whole') return { text: decStr(cfg.start + k * cfg.step) };
    var f = fracParts(k);
    if (f.d === 1) return { text: (f.sign < 0 && f.a ? '\u2212' : '') + f.a };
    if (cfg.lab === 'dec') return { text: decStr(cfg.start + k / cfg.den) };
    if (cfg.lab === 'mixed' && f.a > f.d) return { neg: f.sign < 0, whole: f.whole, num: f.rem, den: f.d };
    return { neg: f.sign < 0, whole: null, num: f.a, den: f.d };
  }
  function plain(k) {   // plain text for speech / equations
    var p = labelParts(k);
    if (p.text != null) return p.text;
    return (p.neg ? '\u2212' : '') + (p.whole != null ? p.whole + ' ' : '') + p.num + '/' + p.den;
  }
  function html(k) {    // readout: stacked fraction
    var p = labelParts(k);
    if (p.text != null) return p.text;
    return (p.neg ? '\u2212' : '') + (p.whole != null ? '<span class="nl-w">' + p.whole + '</span>' : '') + '<span class="nl-fr"><span>' + p.num + '</span><span>' + p.den + '</span></span>';
  }
  function deltaText(dk) {   // size of a hop, as +3/4 or −2
    var a = Math.abs(dk), v;
    if (cfg.kind === 'whole') v = decStr(a * cfg.step);
    else { var g = gcd(a, cfg.den), nn = a / g, dd = cfg.den / g; if (dd === 1) v = String(nn); else if (cfg.lab === 'dec') v = decStr(a / cfg.den); else if (cfg.lab === 'mixed' && nn > dd) v = Math.floor(nn / dd) + ' ' + (nn % dd) + '/' + dd; else v = nn + '/' + dd; }
    return (dk < 0 ? '\u2212' : '+') + v;
  }

  /* ---- drawing ---- */
  function drawLabel(x, y, k, fs, bold) {
    var p = labelParts(k), g = el('g', {});
    if (p.text != null) { g.appendChild(el('text', { x: x, y: y + fs * 0.35, 'text-anchor': 'middle', 'font-size': fs, 'font-weight': bold ? 900 : 700 }, p.text)); return g; }
    var fw = fs * 0.62, wNum = Math.max(String(p.num).length, String(p.den).length) * fw + 6, ww = p.whole != null ? String(p.whole).length * fs * 0.66 + 4 : 0, sg = p.neg ? fs * 0.5 : 0;
    var total = sg + ww + wNum, x0 = x - total / 2, fy = y;
    if (p.neg) g.appendChild(el('text', { x: x0, y: fy + fs * 0.35, 'font-size': fs, 'font-weight': 800 }, '\u2212'));
    if (p.whole != null) g.appendChild(el('text', { x: x0 + sg, y: fy + fs * 0.35, 'font-size': fs, 'font-weight': 900 }, p.whole));
    var cx = x0 + sg + ww + wNum / 2, f2 = fs * 0.86;
    g.appendChild(el('text', { x: cx, y: fy - f2 * 0.12, 'text-anchor': 'middle', 'font-size': f2, 'font-weight': 800 }, p.num));
    g.appendChild(el('line', { x1: cx - wNum / 2 + 1, y1: fy + f2 * 0.08, x2: cx + wNum / 2 - 1, y2: fy + f2 * 0.08, stroke: '#26243A', 'stroke-width': 2.4 }));
    g.appendChild(el('text', { x: cx, y: fy + f2 * 0.98, 'text-anchor': 'middle', 'font-size': f2, 'font-weight': 800 }, p.den));
    return g;
  }
  function labelEvery() {   // pick which ticks get a label so that they never crowd each other
    var px = (W - 2 * PAD) / N, need = cfg.kind === 'frac' ? (cfg.lab === 'dec' ? 62 : 74) : 44, unit = cfg.kind === 'frac' ? cfg.den : 1;
    if (px >= need) return { m: 1, big: unit };
    if (cfg.kind === 'frac' && cfg.den % 2 === 0 && px * cfg.den / 2 >= need) return { m: cfg.den / 2, big: unit };
    var base = cfg.kind === 'frac' ? cfg.den : 1, per = px * base, m = 1, nice = [1, 2, 5, 10, 20, 50, 100, 200];
    for (var i = 0; i < nice.length; i++) { m = nice[i]; if (per * m >= need) break; }
    return { m: m * base, big: base * m };
  }
  function draw() {
    var r = svg.getBoundingClientRect(); W = Math.max(300, r.width); H = Math.max(200, r.height); LY = H * 0.62;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.replaceChildren();
    svg.appendChild(el('line', { x1: X(0) - 18, y1: LY, x2: X(N) + 18, y2: LY, stroke: '#26243A', 'stroke-width': 5, 'stroke-linecap': 'round' }));
    var le = labelEvery(), fs = W > 1500 ? 30 : 26, unit = cfg.kind === 'frac' ? cfg.den : 0;
    for (var i = 0; i <= N; i++) {
      var lab = i % le.m === 0, whole = unit ? i % unit === 0 : lab, half = unit && cfg.den % 2 === 0 && i % (cfg.den / 2) === 0;
      var h = whole ? 24 : half ? 18 : 12;
      if (cfg.kind === 'whole' && !lab) h = (W - 2 * PAD) / N < 8 ? 7 : 10;
      svg.appendChild(el('line', { x1: X(i), y1: LY - h, x2: X(i), y2: LY + h, stroke: '#26243A', 'stroke-width': whole || lab ? 4 : 2.5 }));
      if (lab) svg.appendChild(drawLabel(X(i), LY + 34 + fs * 0.9, i, fs, whole));
    }
    var seen = {}; hops.forEach(function (h) { seen[h.from] = 1; seen[h.to] = 1; });
    Object.keys(seen).forEach(function (v) { svg.appendChild(el('circle', { cx: X(+v), cy: LY, r: 7, fill: '#26243A' })); });
    hops.forEach(function (h, i) {
      var x1 = X(h.from), x2 = X(h.to), top = LY - 30 - Math.min(LY - 70, 28 + Math.abs(x2 - x1) * 0.28), c = COLORS[i % COLORS.length], mx = (x1 + x2) / 2;
      svg.appendChild(el('path', { d: 'M' + x1 + ' ' + (LY - 12) + ' Q' + mx + ' ' + top + ' ' + x2 + ' ' + (LY - 12), fill: 'none', stroke: c, 'stroke-width': 5, 'stroke-linecap': 'round' }));
      var tx = deltaText(h.to - h.from), ty = (LY - 12 + top) / 2 - 10, wd = tx.length * 17 + 24;
      svg.appendChild(el('rect', { x: mx - wd / 2, y: ty - 26, width: wd, height: 36, rx: 18, fill: c }));
      svg.appendChild(el('text', { x: mx, y: ty, 'text-anchor': 'middle', 'font-size': 24, 'font-weight': 900, style: 'fill:#fff' }, tx));
      var dir = h.to >= h.from ? -1 : 1; svg.appendChild(el('path', { d: 'M' + (x2 + dir * 14) + ' ' + (LY - 34) + ' L' + x2 + ' ' + (LY - 12) + ' L' + (x2 - dir * 4) + ' ' + (LY - 38), fill: 'none', stroke: c, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    });
    var g = el('g', { id: 'tok', style: 'cursor:grab', tabindex: 0, role: 'slider', 'aria-label': 'Dot on the number line', 'aria-valuemin': 0, 'aria-valuemax': N, 'aria-valuenow': pos, 'aria-valuetext': plain(pos) });
    var short = labelParts(pos).text != null && labelParts(pos).text.length <= 3;
    g.appendChild(el('circle', { cx: X(pos), cy: LY, r: short ? 30 : 20, fill: '#0E6F78', stroke: '#0A545B', 'stroke-width': 4 }));
    g.appendChild(el('text', { x: X(pos), y: LY + 9, 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 900, style: 'fill:#fff;pointer-events:none' }, short ? labelParts(pos).text : ''));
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
  function valAt(cx) { var r = svg.getBoundingClientRect(); return MATools.clamp(Math.round((cx - r.left - PAD) / (W - 2 * PAD) * N), 0, N); }
  function moveTok() {
    var g = $('#tok'); if (!g) return; var short = labelParts(pos).text != null && labelParts(pos).text.length <= 3;
    g.firstChild.setAttribute('cx', X(pos)); g.firstChild.setAttribute('r', short ? 30 : 20); g.lastChild.setAttribute('x', X(pos)); g.lastChild.textContent = short ? labelParts(pos).text : ''; $('#pos').innerHTML = html(pos);
  }
  function eqText() {
    if (!hops.length) return 'Start at ' + plain(0);
    var s = plain(hops[0].from); hops.forEach(function (h) { var d = deltaText(h.to - h.from); s += ' ' + d.charAt(0) + ' ' + d.slice(1); });
    return s + ' = ' + plain(pos);
  }
  function update() {
    $('#pos').innerHTML = html(pos); $('#eq').textContent = eqText(); $('#undoBtn').disabled = !hops.length;
    document.querySelectorAll('#hops .tbtn').forEach(function (b) { var s = +b.dataset.d; b.disabled = pos + s < 0 || pos + s > N; });
    MATools.announce('At ' + plain(pos));
  }
  function hop(d) { if (pos + d < 0 || pos + d > N) return; hops.push({ from: pos, to: pos + d }); pos += d; update(); draw(); }
  function hopList() {
    if (cfg.kind === 'frac') { var d = cfg.den, l = [-d, -1, 1, d]; if (d % 2 === 0) l = [-d, -d / 2, -1, 1, d / 2, d]; return l; }
    return [-10, -5, -2, -1, 1, 2, 5, 10];
  }
  function buildHops() {
    var box = $('#hops'); box.replaceChildren();
    hopList().forEach(function (d) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'tbtn'; b.dataset.d = d; b.textContent = deltaText(d);
      b.setAttribute('aria-label', 'Hop ' + (d < 0 ? 'back ' : 'forward ') + deltaText(Math.abs(d)).slice(1)); b.addEventListener('click', function () { hop(d); }); box.appendChild(b);
    });
  }

  /* ---- configuring the line ---- */
  function num(v, d) { v = parseFloat(v); return isFinite(v) ? v : d; }
  function apply(keepPos) {
    cfg.start = MATools.clamp(num(cfg.start, 0), -1000, 1000); cfg.end = MATools.clamp(num(cfg.end, 20), -1000, 1000);
    if (cfg.kind === 'frac') { cfg.start = Math.round(cfg.start); cfg.end = Math.round(cfg.end); }
    if (cfg.end <= cfg.start) cfg.end = cfg.start + (cfg.kind === 'frac' ? 1 : 1);
    if (cfg.kind === 'frac') {
      while ((cfg.end - cfg.start) * cfg.den > 200) cfg.end--;   // keep the line readable
      cfg.step = 1 / cfg.den; N = (cfg.end - cfg.start) * cfg.den;
    } else {
      cfg.step = Math.max(0.01, Math.min(num(cfg.step, 1), cfg.end - cfg.start));
      N = Math.max(1, Math.round((cfg.end - cfg.start) / cfg.step)); if (N > 200) { N = 200; cfg.step = (cfg.end - cfg.start) / 200; }
      cfg.end = cfg.start + N * cfg.step; cfg.end = Math.round(cfg.end * 1e6) / 1e6;
    }
    if (!keepPos) { pos = 0; hops = []; } else { pos = Math.min(pos, N); hops = hops.filter(function (h) { return h.from <= N && h.to <= N; }); }
    $('#cStart').value = cfg.start; $('#cEnd').value = cfg.end; $('#cStep').value = Math.round(cfg.step * 1e4) / 1e4; $('#cDen').value = cfg.den;
    $('#kWhole').setAttribute('aria-pressed', cfg.kind === 'whole'); $('#kFrac').setAttribute('aria-pressed', cfg.kind === 'frac');
    $('#stepWrap').hidden = cfg.kind === 'frac'; $('#denWrap').hidden = cfg.kind !== 'frac'; $('#labWrap').hidden = cfg.kind !== 'frac';
    ['Frac', 'Mixed', 'Dec'].forEach(function (n) { $('#l' + n).setAttribute('aria-pressed', cfg.lab === n.toLowerCase()); });
    var preset = cfg.kind === 'whole' && cfg.start === 0 && cfg.step === 1 && [10, 20, 100].indexOf(cfg.end) >= 0;
    document.querySelectorAll('[data-max]').forEach(function (x) { x.setAttribute('aria-pressed', preset && +x.dataset.max === cfg.end); });
    $('#fracBtn').setAttribute('aria-pressed', cfg.kind === 'frac');
    buildHops(); update(); draw();
  }
  function showCustom(on) { $('#custom').hidden = !on; $('#customBtn').setAttribute('aria-expanded', on); setTimeout(draw, 0); }
  document.querySelectorAll('[data-max]').forEach(function (b) { b.addEventListener('click', function () { cfg = { start: 0, end: +b.dataset.max, step: 1, kind: 'whole', den: cfg.den, lab: cfg.lab }; apply(false); }); });
  $('#customBtn').addEventListener('click', function () { showCustom($('#custom').hidden); });
  $('#fracBtn').addEventListener('click', function () { cfg = { start: 0, end: 2, step: 1, kind: 'frac', den: 4, lab: 'mixed' }; showCustom(true); apply(false); });
  $('#kWhole').addEventListener('click', function () { if (cfg.kind === 'whole') return; cfg.kind = 'whole'; cfg.step = 1; apply(false); });
  $('#kFrac').addEventListener('click', function () { if (cfg.kind === 'frac') return; cfg.kind = 'frac'; if (cfg.end - cfg.start > 20) cfg.end = cfg.start + 2; apply(false); });
  function readCustom() { cfg.start = $('#cStart').value; cfg.end = $('#cEnd').value; cfg.step = $('#cStep').value; apply(false); }
  ['cStart', 'cEnd', 'cStep'].forEach(function (id) {
    $('#' + id).addEventListener('change', readCustom);
    $('#' + id).addEventListener('keydown', function (e) { if (e.key === 'Enter') readCustom(); });
  });
  $('#cDen').addEventListener('change', function () { cfg.den = +this.value; apply(false); });
  [['Frac', 'frac'], ['Mixed', 'mixed'], ['Dec', 'dec']].forEach(function (a) { $('#l' + a[0]).addEventListener('click', function () { cfg.lab = a[1]; apply(true); }); });
  $('#undoBtn').addEventListener('click', function () { var h = hops.pop(); if (!h) return; pos = h.from; update(); draw(); });
  $('#clearBtn').addEventListener('click', function () { pos = 0; hops = []; update(); draw(); });
  if (window.ResizeObserver) new ResizeObserver(function () { if (!dragging) draw(); }).observe(svg); else window.addEventListener('resize', draw);
  window.MANumberLine = {
    get pos() { return pos; }, get hops() { return hops.slice(); }, get max() { return cfg.end; }, get cfg() { return JSON.parse(JSON.stringify(cfg)); }, get ticks() { return N; },
    get value() { return cfg.kind === 'frac' ? cfg.start + pos / cfg.den : cfg.start + pos * cfg.step; }, get label() { return plain(pos); }
  };
  apply(false);
})();

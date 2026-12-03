/* Fraction bars: tap the pieces of each bar to color them; a draggable line compares the rows. The Mat view is a workspace for placing, moving and removing fraction pieces. */
(function () {
  'use strict';
  var $ = MATools.$, host = $('#fr');
  var ROWS = [[1, 'Whole', '#0E6F78'], [2, 'Halves', '#B83A25'], [3, 'Thirds', '#5B3FA8'], [4, 'Fourths', '#1B7F4B'], [5, 'Fifths', '#C26A00'], [6, 'Sixths', '#1D5FBF'], [8, 'Eighths', '#A3267A'], [10, 'Tenths', '#007C89'], [12, 'Twelfths', '#8A4B14']];
  var rows = [], labels = false, line = null, lineFrac = 0.5;

  function build() {
    ROWS.forEach(function (r) {
      var n = r[0], row = document.createElement('div'); row.className = 'fr-row'; row.style.setProperty('--tc', r[2]);
      var nm = document.createElement('div'); nm.className = 'fr-name'; nm.textContent = r[1]; nm.style.color = r[2];
      var bar = document.createElement('div'); bar.className = 'fr-bar'; var val = document.createElement('div'); val.className = 'fr-val'; val.style.color = r[2];
      var tiles = [];
      for (var i = 0; i < n; i++) {
        var t = document.createElement('button'); t.type = 'button'; t.className = 'fr-tile'; t.setAttribute('aria-pressed', 'false');
        t.setAttribute('aria-label', r[1] + ' piece ' + (i + 1) + ' of ' + n); t.style.setProperty('--tc', r[2]);
        (function (t) { t.addEventListener('click', function () { t.setAttribute('aria-pressed', t.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); upd(); }); })(t);
        bar.appendChild(t); tiles.push(t);
      }
      row.append(nm, bar, val); host.appendChild(row); rows.push({ n: n, tiles: tiles, val: val, bar: bar });
    });
    upd(); setLabels();
  }
  function upd() {
    rows.forEach(function (r) {
      var k = r.tiles.filter(function (t) { return t.getAttribute('aria-pressed') === 'true'; }).length;
      r.val.textContent = k === 0 ? '0' : r.n === 1 ? '1' : k + '/' + r.n; r.k = k;
    });
  }
  function setLabels() { rows.forEach(function (r) { r.tiles.forEach(function (t) { t.textContent = labels ? (r.n === 1 ? '1' : '1/' + r.n) : ''; }); }); }
  $('#labelsBtn').addEventListener('click', function () { labels = !labels; this.setAttribute('aria-pressed', labels); this.textContent = labels ? 'Hide labels' : 'Show labels'; setLabels(); });

  /* compare line: spans all rows over the bar area */
  function barBox() { var a = rows[0].bar.getBoundingClientRect(), h = host.getBoundingClientRect(); return { left: a.left - h.left, width: a.width }; }
  function placeLine() { if (!line) return; var b = barBox(); line.style.left = (b.left + lineFrac * b.width) + 'px'; }
  $('#lineBtn').addEventListener('click', function () {
    var on = this.getAttribute('aria-pressed') !== 'true'; this.setAttribute('aria-pressed', on);
    if (on) {
      line = document.createElement('div'); line.className = 'fr-line'; line.setAttribute('role', 'slider'); line.setAttribute('tabindex', '0'); line.setAttribute('aria-label', 'Compare line');
      host.appendChild(line); placeLine();
      line.addEventListener('pointerdown', function (e) { e.preventDefault(); line.setPointerCapture(e.pointerId); line._d = true; });
      line.addEventListener('pointermove', function (e) {
        if (!line._d) return; var b = barBox(), h = host.getBoundingClientRect();
        lineFrac = MATools.clamp((e.clientX - h.left - b.left) / b.width, 0, 1); placeLine();
      });
      line.addEventListener('pointerup', function () { line._d = false; });
      line.addEventListener('pointercancel', function () { line._d = false; });
      line.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') lineFrac = Math.max(0, lineFrac - 0.01); else if (e.key === 'ArrowRight') lineFrac = Math.min(1, lineFrac + 0.01); else return; e.preventDefault(); placeLine(); });
    } else if (line) { line.remove(); line = null; }
  });
  $('#clearBtn').addEventListener('click', function () {
    if (mode === 'mat') { MatView.clear(); return; }
    rows.forEach(function (r) { r.tiles.forEach(function (t) { t.setAttribute('aria-pressed', 'false'); }); }); upd(); lineFrac = 0.5; placeLine();
    MATools.announce('Cleared');
  });
  window.addEventListener('resize', placeLine);
  /* ---------- Mat view ---------- */
  var mode = 'bars';
  var MatView = (function () {
    var SCALE = 0.65;   /* mat pieces are about two thirds of their old size so many more fit */
    var pal = $('#fmPal'), mat = $('#fmMat'), pcs = [], sel = null, zTop = 1, id = 1, L = 400, built = false, empty = null;
    var DEN = ROWS.map(function (r) { return r[0]; }), COL = {}, NAMES = {}; ROWS.forEach(function (r) { COL[r[0]] = r[2]; NAMES[r[0]] = r[1]; });
    function gcd(a, b) { return b ? gcd(b, a % b) : a; }
    function hp() { return Math.max(30, L * 0.075); }
    function wOf(n) { return L / n; }
    function lab(n) { return n === 1 ? '1' : '1/' + n; }
    function fit() {
      var r = mat.getBoundingClientRect(); if (!r.width) return;
      var nl = Math.max(220, Math.min(r.width * 0.82 * SCALE, 1100 * SCALE));
      if (Math.abs(nl - L) < 1 && built) return; L = nl; mat.style.setProperty('--rh', hp() + 'px');
      pcs.forEach(function (p) { apply(p); });
    }
    function apply(p) {
      p.x = p.ux * L; p.y = p.uy * L; var e = p.el; e.style.width = wOf(p.n) + 'px'; e.style.height = hp() + 'px'; e.style.left = p.x + 'px'; e.style.top = p.y + 'px';
      e.style.fontSize = Math.max(15, Math.min(hp() * .5, wOf(p.n) * .34)) + 'px'; e.textContent = lab(p.n);
    }
    function put(p, x, y) {
      var r = mat.getBoundingClientRect(), w = wOf(p.n), h = hp();
      p.x = MATools.clamp(x, 0, Math.max(0, r.width - w - 2)); p.y = MATools.clamp(y, 0, Math.max(0, r.height - h - 2)); p.ux = p.x / L; p.uy = p.y / L;
      p.el.style.left = p.x + 'px'; p.el.style.top = p.y + 'px';
    }
    function snap(p) {
      var w = wOf(p.n), h = hp(), best = null, T = Math.max(14, h * .3);
      pcs.forEach(function (q) {
        if (q === p) return; var qw = wOf(q.n), near = Math.abs(p.y - q.y) < h * .9;
        if (near && Math.abs(p.x - (q.x + qw)) < T) { var c = { x: q.x + qw, y: q.y, d: Math.abs(p.x - (q.x + qw)) }; if (!best || c.d < best.d) best = c; }
        if (near && Math.abs(p.x + w - q.x) < T) { var c2 = { x: q.x - w, y: q.y, d: Math.abs(p.x + w - q.x) }; if (!best || c2.d < best.d) best = c2; }
      });
      if (!best) { pcs.forEach(function (q) { if (q !== p && Math.abs(p.y - q.y) < T && Math.abs(p.x - q.x) < T && !best) best = { x: q.x, y: q.y }; }); }
      if (!best && p.x < T) best = { x: 0, y: p.y }; if (best) put(p, best.x, best.y);
    }
    function total() {
      var s = 0; pcs.forEach(function (p) { s += 120 / p.n; });
      var big = $('#fmTotal'), words = $('#fmWords');
      if (!s) { big.textContent = '0'; words.textContent = 'Add some pieces to the mat'; }
      else {
        var g = gcd(s, 120), num = s / g, den = 120 / g;
        if (den === 1) { big.textContent = num; words.textContent = num + (num === 1 ? ' whole' : ' wholes') + ' · ' + pcs.length + (pcs.length === 1 ? ' piece' : ' pieces'); }
        else { big.textContent = num + '/' + den; words.textContent = (num > den ? '= ' + Math.floor(num / den) + ' ' + (num % den) + '/' + den + ' · ' : '') + pcs.length + (pcs.length === 1 ? ' piece' : ' pieces'); }
      }
      if (empty) empty.style.display = pcs.length ? 'none' : '';
      $('#removeBtn').disabled = !sel; MATools.announce('Total ' + big.textContent);
    }
    function select(p) { if (sel) sel.el.classList.remove('sel'); sel = p; if (p) p.el.classList.add('sel'); $('#removeBtn').disabled = !p; }
    function overlap(x, y, w, h) { return pcs.some(function (q) { return x < q.x + wOf(q.n) - 1 && x + w > q.x + 1 && y < q.y + h - 1 && y + h > q.y + 1; }); }
    function freeSpot(n) {
      var r = mat.getBoundingClientRect(), w = wOf(n), h = hp(), gap = h * .15;
      for (var y = gap; y + h <= r.height; y += h + gap) {
        var x = 0; pcs.forEach(function (q) { if (Math.abs(q.y - y) < h * .5) x = Math.max(x, q.x + wOf(q.n)); });
        if (x + w <= r.width - 2 && !overlap(x, y, w, h)) return [x, y];
      }
      return [Math.random() * 30, Math.random() * 30];
    }
    function make(n, x, y) {
      if (pcs.length >= 200) return null;
      var e = document.createElement('div'); e.className = 'fm-piece'; e.style.setProperty('--tc', COL[n]); e.style.zIndex = ++zTop;
      e.setAttribute('role', 'img'); e.setAttribute('aria-label', (n === 1 ? 'Whole' : 'One ' + NAMES[n].toLowerCase().replace(/s$/, '')) + ' piece');
      var p = { id: id++, n: n, el: e, x: 0, y: 0, ux: 0, uy: 0 }; mat.appendChild(e); pcs.push(p); apply(p); put(p, x, y); wire(p); return p;
    }
    function remove(p) { var i = pcs.indexOf(p); if (i < 0) return; pcs.splice(i, 1); p.el.remove(); if (sel === p) select(null); }
    function overPal(e) { var r = pal.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }
    function wire(p) {
      var el = p.el, d = null;
      el.addEventListener('pointerdown', function (e) {
        if (e.button > 0) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { }
        var r = mat.getBoundingClientRect(); d = { sx: e.clientX, sy: e.clientY, ox: e.clientX - r.left - p.x, oy: e.clientY - r.top - p.y, moved: false }; el.style.zIndex = ++zTop;
      });
      el.addEventListener('pointermove', function (e) {
        if (!d) return; if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return; d.moved = true; el.classList.add('moving');
        var r = mat.getBoundingClientRect(); put(p, e.clientX - r.left - d.ox, e.clientY - r.top - d.oy); mat.classList.toggle('over-pal', overPal(e));
      });
      function end(e, cancel) {
        if (!d) return; var dd = d; d = null; el.classList.remove('moving'); mat.classList.remove('over-pal'); try { el.releasePointerCapture(e.pointerId); } catch (x) { }
        if (cancel) return; if (!dd.moved) { select(sel === p ? null : p); return; }
        if (overPal(e)) { remove(p); total(); return; } snap(p); total();
      }
      el.addEventListener('pointerup', function (e) { end(e, false); }); el.addEventListener('pointercancel', function (e) { end(e, true); });
      el.tabIndex = 0; el.addEventListener('keydown', function (e) { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(p); total(); } });
    }
    function build() {
      DEN.forEach(function (n) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'fm-chip'; b.style.setProperty('--tc', COL[n]); b.dataset.n = n;
        b.setAttribute('aria-label', 'Add ' + (n === 1 ? 'a whole' : 'one ' + NAMES[n].toLowerCase().replace(/s$/, '')) + ' piece');
        b.innerHTML = lab(n) + '<small>' + (n === 1 ? 'Whole' : NAMES[n]) + '</small>'; pal.appendChild(b);
        var q = null, sx = 0, sy = 0, d = null;
        b.addEventListener('pointerdown', function (e) {
          if (e.button > 0) return; e.preventDefault(); sx = e.clientX; sy = e.clientY; try { b.setPointerCapture(e.pointerId); } catch (x) { }
          var r = mat.getBoundingClientRect(); q = make(n, e.clientX - r.left - wOf(n) / 2, e.clientY - r.top - hp() / 2);
          if (q) { q.el.classList.add('moving'); q.el.style.pointerEvents = 'none'; d = { moved: false }; }
        });
        b.addEventListener('pointermove', function (e) {
          if (!q || !d) return; if (!d.moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 6) return; d.moved = true;
          var r = mat.getBoundingClientRect(); put(q, e.clientX - r.left - wOf(n) / 2, e.clientY - r.top - hp() / 2); mat.classList.toggle('over-pal', overPal(e));
        });
        function up(e, cancel) {
          if (!q) return; var p = q, dd = d; q = null; d = null; p.el.classList.remove('moving'); p.el.style.pointerEvents = ''; mat.classList.remove('over-pal'); try { b.releasePointerCapture(e.pointerId); } catch (x) { }
          if (cancel || !dd.moved || overPal(e)) { remove(p); if (!cancel && !dd.moved) add(n); total(); return; }
          snap(p); select(p); total();
        }
        b.addEventListener('pointerup', function (e) { up(e, false); }); b.addEventListener('pointercancel', function (e) { up(e, true); });
        b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); add(n); } });
      });
      empty = document.createElement('div'); empty.className = 'fm-empty'; empty.textContent = 'Drag a piece here, or tap one on the left.'; mat.appendChild(empty); built = true;
    }
    function add(n) { var f = freeSpot(n), p = make(n, f[0], f[1]); if (p) { select(p); total(); } return p; }
    function clear() { pcs.slice().forEach(remove); select(null); total(); MATools.announce('Mat cleared'); }
    $('#removeBtn').addEventListener('click', function () { if (sel) { remove(sel); total(); } });
    if (window.ResizeObserver) new ResizeObserver(fit).observe(mat); else window.addEventListener('resize', fit);
    build();
    return { fit: fit, clear: clear, add: add, count: function () { return pcs.length; }, total: total, pieces: function () { return pcs.map(function (p) { return { n: p.n, x: p.x, y: p.y, w: wOf(p.n) }; }); } };
  })();
  function setMode(m) {
    mode = m; var mat = m === 'mat';
    $('#fr').hidden = mat; $('#fm').hidden = !mat; $('#labelsBtn').hidden = mat; $('#lineBtn').hidden = mat; $('#removeBtn').hidden = !mat;
    $('#modeBars').setAttribute('aria-pressed', !mat); $('#modeMat').setAttribute('aria-pressed', mat);
    $('#clearBtn').textContent = mat ? 'Clear mat' : 'Clear';
    if (mat) { MatView.fit(); MatView.total(); } else placeLine();
    MATools.announce(mat ? 'Mat view' : 'Bars view');
  }
  $('#modeBars').addEventListener('click', function () { setMode('bars'); });
  $('#modeMat').addEventListener('click', function () { setMode('mat'); });
  window.MAFractions = { mat: MatView, get mode() { return mode; }, rows: function () { return rows.map(function (r) { return { n: r.n, k: r.k, text: r.val.textContent }; }); } };
  build();
})();

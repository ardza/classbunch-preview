/* Fraction bars: tap the pieces of each bar to color them; a draggable line compares the rows. */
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
    rows.forEach(function (r) { r.tiles.forEach(function (t) { t.setAttribute('aria-pressed', 'false'); }); }); upd(); lineFrac = 0.5; placeLine();
    MATools.announce('Cleared');
  });
  window.addEventListener('resize', placeLine);
  window.MAFractions = { rows: function () { return rows.map(function (r) { return { n: r.n, k: r.k, text: r.val.textContent }; }); } };
  build();
})();

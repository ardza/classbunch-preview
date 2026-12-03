/* Ten-frame with red and yellow counters. Drag a counter from a bin into a box, drag counters between boxes, or tap a box. */
(function () {
  'use strict';
  var $ = MATools.$, host = $('#frames'), nf = 1, color = 'red', cells = [];   // cells[i] = null | 'red' | 'yellow'
  var N = 40, MAXF = 4;
  for (var i = 0; i < N; i++) cells.push(null);

  function build() {
    host.replaceChildren(); host.dataset.n = nf;
    $('#fOut').textContent = nf + (nf === 1 ? ' frame' : ' frames'); $('#fDown').disabled = nf <= 1; $('#fUp').disabled = nf >= MAXF;
    for (var f = 0; f < nf; f++) {
      var fr = document.createElement('div'); fr.className = 'tf-frame'; fr.setAttribute('role', 'group'); fr.setAttribute('aria-label', 'Frame ' + (f + 1));
      for (var j = 0; j < 10; j++) {
        var c = document.createElement('div'); c.className = 'tf-cell'; c.dataset.i = f * 10 + j; fr.appendChild(c);
      }
      host.appendChild(fr);
    }
    render();
  }
  function render() {
    var lim = nf * 10;
    host.querySelectorAll('.tf-cell').forEach(function (c) {
      var i = +c.dataset.i, v = cells[i]; c.replaceChildren();
      if (v) { var k = document.createElement('div'); k.className = 'tf-counter ' + v; k.dataset.i = i; c.appendChild(k); }
    });
    var red = 0, yel = 0; for (var i = 0; i < lim; i++) { if (cells[i] === 'red') red++; else if (cells[i] === 'yellow') yel++; }
    var tot = red + yel; $('#count').textContent = tot;
    var parts = []; if (red) parts.push(red + ' red'); if (yel) parts.push(yel + ' yellow');
    var more = lim - tot, w = parts.length ? parts.join(' + ') : 'Place some counters';
    if (tot && more > 0) w += ' · ' + more + ' more to make ' + lim; else if (tot && more === 0) w += ' · Full!';
    $('#words').textContent = w; MATools.announce(tot + ' counters');
  }
  function cellAt(x, y) { var e = document.elementFromPoint(x, y); return e && e.closest ? e.closest('.tf-cell') : null; }
  function ghostFor(col, size) { var g = document.createElement('div'); g.className = 'tf-ghost ' + col; g.style.width = g.style.height = size + 'px'; document.body.appendChild(g); return g; }
  function moveGhost(g, e) { g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px'; }

  /* tapping or dragging inside the frames */
  host.addEventListener('pointerdown', function (e) {
    var cell = e.target.closest('.tf-cell'); if (!cell || e.button > 0) return; e.preventDefault();
    var i = +cell.dataset.i, had = cells[i], sx = e.clientX, sy = e.clientY, g = null, moved = false;
    var sz = (cell.querySelector('.tf-counter') || cell).getBoundingClientRect().width;
    function mv(ev) {
      if (!had) return; if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
      if (!moved) { moved = true; g = ghostFor(had, sz); var k = cell.querySelector('.tf-counter'); if (k) k.style.opacity = '.25'; }
      moveGhost(g, ev);
    }
    function up(ev) {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel);
      if (g) g.remove();
      if (!had) { cells[i] = color; render(); return; }
      if (!moved) { cells[i] = null; render(); return; }
      var t = cellAt(ev.clientX, ev.clientY);
      if (t) { var j = +t.dataset.i; if (j !== i && !cells[j]) { cells[j] = had; cells[i] = null; } }
      else cells[i] = null;   // dragged out of the frame: put it back in the bin
      render();
    }
    function cancel() { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); if (g) g.remove(); render(); }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
  });

  /* the two bins: tap = choose the color (and add one), drag = carry a counter into a box */
  function choose(c) { color = c; document.querySelectorAll('.tf-bin').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.c === c); }); }
  document.querySelectorAll('.tf-bin').forEach(function (b) {
    b.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return; e.preventDefault(); var c = b.dataset.c, sx = e.clientX, sy = e.clientY, g = null, moved = false, sz = b.querySelector('.tf-counter').getBoundingClientRect().width;
      choose(c);
      function mv(ev) { if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return; if (!moved) { moved = true; g = ghostFor(c, sz); } moveGhost(g, ev); }
      function done() { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', done); if (g) g.remove(); }
      function up(ev) {
        done();
        if (!moved) { var lim = nf * 10, k = -1; for (var i = 0; i < lim; i++) if (!cells[i]) { k = i; break; } if (k >= 0) { cells[k] = c; render(); } return; }
        var t = cellAt(ev.clientX, ev.clientY); if (t && !cells[+t.dataset.i]) { cells[+t.dataset.i] = c; render(); }
      }
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', done);
    });
    b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(b.dataset.c); var lim = nf * 10; for (var i = 0; i < lim; i++) if (!cells[i]) { cells[i] = b.dataset.c; render(); break; } } });
  });
  function setFrames(n) {
    n = Math.max(1, Math.min(MAXF, n)); if (n === nf) return;
    if (n < nf) for (var i = n * 10; i < N; i++) cells[i] = null;
    nf = n; build(); MATools.announce(nf + (nf === 1 ? ' frame' : ' frames'));
  }
  $('#fUp').addEventListener('click', function () { setFrames(nf + 1); });
  $('#fDown').addEventListener('click', function () { setFrames(nf - 1); });
  $('#clearBtn').addEventListener('click', function () { for (var i = 0; i < N; i++) cells[i] = null; render(); });
  window.MATenFrame = { get cells() { return cells.slice(); }, get frames() { return nf; } };
  build();
})();

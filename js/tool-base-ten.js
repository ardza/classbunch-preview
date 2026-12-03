/* Base-ten blocks: ones, tens and hundreds you can drag, stack, trade and break apart. Mouse, pen and touch (pointer events). */
(function () {
  'use strict';
  var $ = MATools.$, mat = $('#mat'), tray = $('#tray'), pieces = [], sel = null, MAX = 150, nextId = 1, zTop = 1;
  var VAL = { one: 1, ten: 10, hundred: 100 }, ORDER = ['hundred', 'ten', 'one'];
  var NAME = { one: ['one', 'ones'], ten: ['ten', 'tens'], hundred: ['hundred', 'hundreds'] };

  function u() { return $('#probe').getBoundingClientRect().width || 24; }
  function size(k) { var s = u(); return k === 'one' ? [s, s] : k === 'ten' ? [s, s * 10] : [s * 10, s * 10]; }
  function matRect() { return mat.getBoundingClientRect(); }
  function status(t) { $('#status').textContent = t || ''; }
  function counts() { var c = { one: 0, ten: 0, hundred: 0 }; pieces.forEach(function (p) { c[p.k]++; }); return c; }

  function refresh() {
    var c = counts(), total = c.one + c.ten * 10 + c.hundred * 100;
    $('#total').textContent = total;
    var parts = ORDER.filter(function (k) { return c[k]; }).map(function (k) { return c[k] + ' ' + NAME[k][c[k] === 1 ? 0 : 1]; });
    $('#words').textContent = parts.length ? parts.join(', ') : 'Add some blocks';
    $('#trade1').disabled = c.one < 10; $('#trade2').disabled = c.ten < 10;
    $('#breakBtn').disabled = !sel || sel.k === 'one'; $('#removeBtn').disabled = !sel;
    MATools.announce(total + (parts.length ? ': ' + parts.join(', ') : ''));
  }
  function place(p, x, y) {
    var s = size(p.k), r = matRect();
    p.x = MATools.clamp(x, 0, Math.max(0, r.width - s[0] - 4)); p.y = MATools.clamp(y, 0, Math.max(0, r.height - s[1] - 4));
    p.el.style.left = p.x + 'px'; p.el.style.top = p.y + 'px';
  }
  function select(p) {
    if (sel) sel.el.classList.remove('sel'); sel = p; if (p) p.el.classList.add('sel'); refresh();
  }
  function make(k, x, y, glide) {
    if (pieces.length >= MAX) { status('That is a lot of blocks! Try trading ones for a ten.'); return null; }
    var el = document.createElement('div'); el.className = 'bt-piece' + (glide ? ' glide' : ''); el.dataset.k = k;
    var p = { id: nextId++, k: k, el: el, x: 0, y: 0 }; el.style.zIndex = ++zTop;
    mat.appendChild(el); pieces.push(p); place(p, x, y); wire(p); return p;
  }
  function remove(p) {
    var i = pieces.indexOf(p); if (i < 0) return; pieces.splice(i, 1); p.el.remove(); if (sel === p) sel = null;
  }
  function overlaps(x, y, w, h) {
    return pieces.some(function (q) { var s = size(q.k); return x < q.x + s[0] + 4 && x + w + 4 > q.x && y < q.y + s[1] + 4 && y + h + 4 > q.y; });
  }
  function freeSpot(k) {
    var s = size(k), r = matRect(), g = Math.max(8, s[0] * 0.25), step = Math.max(8, s[0] / 2);
    for (var y = 8; y + s[1] <= r.height; y += step) for (var x = 8; x + s[0] <= r.width; x += step) if (!overlaps(x, y, s[0], s[1])) return [x, y];
    return [10 + Math.random() * 40, 10 + Math.random() * 40];
  }
  function addAtFreeSpot(k) { var f = freeSpot(k); var p = make(k, f[0], f[1], false); if (p) { status(''); refresh(); } return p; }

  /* dragging */
  function wire(p) {
    var el = p.el, d = null;
    el.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return; e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (x) { }
      var r = matRect(); d = { sx: e.clientX, sy: e.clientY, ox: e.clientX - r.left - p.x, oy: e.clientY - r.top - p.y, moved: false, t: Date.now() };
      el.style.zIndex = ++zTop; el.classList.remove('glide');
    });
    el.addEventListener('pointermove', function (e) {
      if (!d) return;
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
      d.moved = true; el.classList.add('moving');
      var r = matRect(); p.x = e.clientX - r.left - d.ox; p.y = e.clientY - r.top - d.oy;
      el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
      mat.classList.toggle('over-tray', overTray(e));
    });
    function end(e, cancel) {
      if (!d) return; var dd = d; d = null; el.classList.remove('moving'); mat.classList.remove('over-tray');
      try { el.releasePointerCapture(e.pointerId); } catch (x) { }
      if (cancel) { place(p, p.x, p.y); return; }
      if (!dd.moved) { select(sel === p ? null : p); return; }
      if (overTray(e)) { remove(p); status('Block put back.'); refresh(); return; }
      place(p, p.x, p.y); status(''); refresh();
    }
    el.addEventListener('pointerup', function (e) { end(e, false); });
    el.addEventListener('pointercancel', function (e) { end(e, true); });
  }
  function overTray(e) { var r = tray.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }

  /* the three supply buttons: drag a copy out, or tap to add one */
  document.querySelectorAll('.bt-src').forEach(function (b) {
    var k = b.dataset.k, p = null, sx = 0, sy = 0, d = null;
    b.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return; e.preventDefault(); sx = e.clientX; sy = e.clientY;
      try { b.setPointerCapture(e.pointerId); } catch (x) { }
      var s = size(k), r = matRect(); p = make(k, e.clientX - r.left - s[0] / 2, e.clientY - r.top - s[1] / 2, false);
      if (p) { p.el.classList.add('moving'); p.el.style.pointerEvents = 'none'; d = { ox: s[0] / 2, oy: s[1] / 2, moved: false }; }
    });
    b.addEventListener('pointermove', function (e) {
      if (!p || !d) return; if (!d.moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 6) return; d.moved = true;
      var r = matRect(); p.x = e.clientX - r.left - d.ox; p.y = e.clientY - r.top - d.oy; p.el.style.left = p.x + 'px'; p.el.style.top = p.y + 'px';
      mat.classList.toggle('over-tray', overTray(e));
    });
    function up(e, cancel) {
      if (!p) return; var q = p, dd = d; p = null; d = null; q.el.classList.remove('moving'); q.el.style.pointerEvents = ''; mat.classList.remove('over-tray');
      try { b.releasePointerCapture(e.pointerId); } catch (x) { }
      if (cancel || !dd.moved || overTray(e)) { remove(q); if (!cancel && !dd.moved) addAtFreeSpot(k); else refresh(); return; }
      place(q, q.x, q.y); status(''); refresh();
    }
    b.addEventListener('pointerup', function (e) { up(e, false); });
    b.addEventListener('pointercancel', function (e) { up(e, true); });
    b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addAtFreeSpot(k); } });
  });

  /* trading and breaking apart */
  function trade(from, to, n) {
    var list = pieces.filter(function (p) { return p.k === from; }).slice(0, n); if (list.length < n) return;
    var cx = 0, cy = 0; list.forEach(function (p) { cx += p.x; cy += p.y; remove(p); }); cx /= n; cy /= n;
    var q = make(to, cx, cy, true); if (q) select(q); status('Traded ' + n + ' ' + NAME[from][1] + ' for 1 ' + NAME[to][0] + '.'); refresh();
  }
  $('#trade1').addEventListener('click', function () { trade('one', 'ten', 10); });
  $('#trade2').addEventListener('click', function () { trade('ten', 'hundred', 10); });
  $('#breakBtn').addEventListener('click', function () {
    var p = sel; if (!p || p.k === 'one') return;
    if (pieces.length - 1 + 10 > MAX) { status('There are too many blocks to break this apart.'); return; }
    var x = p.x, y = p.y, s = u(), k = p.k; remove(p);
    for (var i = 0; i < 10; i++) { if (k === 'ten') make('one', x, y + i * s, true); else make('ten', x + i * s, y, true); }
    select(null); status('Broke 1 ' + NAME[k][0] + ' into 10 ' + (k === 'ten' ? 'ones' : 'tens') + '.'); refresh();
  });
  $('#removeBtn').addEventListener('click', function () { if (sel) { remove(sel); select(null); status(''); refresh(); } });

  /* tidy up: hundreds, then tens, then ones, in neat shelves */
  $('#tidyBtn').addEventListener('click', function () {
    var r = matRect(), g = Math.max(8, u() * 0.4), x = g, y = g, rowH = 0;
    ORDER.forEach(function (k) {
      pieces.filter(function (p) { return p.k === k; }).forEach(function (p) {
        var s = size(k); if (x + s[0] > r.width - g && x > g) { x = g; y += rowH + g; rowH = 0; }
        p.el.classList.add('glide'); place(p, x, y); x += s[0] + g * 0.6; rowH = Math.max(rowH, s[1]);
      });
      if (x > g) x += g;
    });
    status('Tidied up.'); refresh();
  });
  $('#clearBtn').addEventListener('click', function () { pieces.slice().forEach(remove); select(null); status(''); refresh(); });
  mat.addEventListener('pointerdown', function (e) { if (e.target === mat && sel) select(null); });
  window.addEventListener('resize', function () { pieces.forEach(function (p) { place(p, p.x, p.y); }); });
  window.MABaseTen = { pieces: function () { return pieces.map(function (p) { return { k: p.k, x: p.x, y: p.y }; }); } };
  refresh(); status('Drag a block from the left onto the mat, or tap one to add it.');
})();

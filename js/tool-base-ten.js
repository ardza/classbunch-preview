/* Base-ten blocks: ones, tens and hundreds you can drag, stack, trade and break apart. Mouse, pen and touch (pointer events). */
(function () {
  'use strict';
  var $ = MATools.$, mat = $('#mat'), tray = $('#tray'), pieces = [], sel = null, MAX = 400, U = 20, SCALE = 0.65, toastT = 0, nextId = 1, zTop = 1;
  var VAL = { one: 1, ten: 10, hundred: 100 }, ORDER = ['hundred', 'ten', 'one'];
  var NAME = { one: ['one', 'ones'], ten: ['ten', 'tens'], hundred: ['hundred', 'hundreds'] };

  var bt = $('#bt'), ZONE = { hundred: [0, .42], ten: [.42, .72], one: [.72, 1] };
  function u() { return U; }
  function size(k) { var s = U; return k === 'one' ? [s, s] : k === 'ten' ? [s, s * 10] : [s * 10, s * 10]; }
  function matRect() { return mat.getBoundingClientRect(); }
  function status(t) { var e = $('#status'); e.textContent = t || ''; clearTimeout(toastT); if (t) toastT = setTimeout(function () { e.textContent = ''; }, 4500); }
  /* the mat sets the block size: two columns of hundreds must fit in their zone and two rows must fit the height */
  function fit() {
    var r = matRect(), rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    var full = Math.floor(Math.max(8, Math.min((r.height - 3.2 * rem - 10) / 21.8, r.width * ZONE.hundred[1] / 21.8, 40)));
    /* blocks on the mat are about two thirds of the size that just fits; the tray buttons keep the full-size look (--T) so they stay easy to hit */
    var nu = Math.max(6, Math.floor(full * SCALE));
    if (nu === U && bt.style.getPropertyValue('--U')) return;
    U = nu; bt.style.setProperty('--U', U + 'px'); bt.style.setProperty('--T', full + 'px');
    pieces.forEach(function (p) { p.x = p.ux * U; p.y = p.uy * U; p.el.style.left = p.x + 'px'; p.el.style.top = p.y + 'px'; });
  }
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
    p.ux = p.x / U; p.uy = p.y / U; p.el.style.left = p.x + 'px'; p.el.style.top = p.y + 'px';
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
    var m = U * .2;
    return pieces.some(function (q) { if (q.pend) return false; var s = size(q.k); return x < q.x + s[0] + m && x + w + m > q.x && y < q.y + s[1] + m && y + h + m > q.y; });
  }
  /* slot grid inside each zone: hundreds in 2 columns, tens in columns, ones in a tight grid */
  function slot(k, n, total) {
    var r = matRect(), s = size(k), z = ZONE[k], rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    function grid(g, gOne) {
      var x0 = z[0] * r.width + g, x1 = z[1] * r.width - g * .5, y0 = g, y1 = r.height - 2.6 * rem;
      var cw = s[0] + (k === 'one' ? gOne : g), ch = s[1] + (k === 'one' ? gOne : g);
      return { x0: x0, y0: y0, cw: cw, ch: ch, cols: Math.max(1, Math.floor((x1 - x0 + (cw - s[0])) / cw)), rows: Math.max(1, Math.floor((y1 - y0 + (ch - s[1])) / ch)) };
    }
    var G = grid(U * .7, U * .35);
    if (total && G.cols * G.rows < total) G = grid(U * .25, U * .12);   /* crowded: pack the grid tighter */
    if (n >= G.cols * G.rows) return null;
    return [G.x0 + (n % G.cols) * G.cw, G.y0 + Math.floor(n / G.cols) * G.ch];
  }
  function freeSpot(k) {
    var s = size(k), r = matRect();
    for (var n = 0; n < 400; n++) { var sp = slot(k, n); if (!sp) break; if (!overlaps(sp[0], sp[1], s[0], s[1])) return sp; }
    var step = Math.max(6, U);
    for (var y = 6; y + s[1] <= r.height - 4; y += step) for (var x = 6; x + s[0] <= r.width - 4; x += step) if (!overlaps(x, y, s[0], s[1])) return [x, y];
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
    list.forEach(remove);
    var f = freeSpot(to), q = make(to, f[0], f[1], true); if (q) select(q); status('Traded ' + n + ' ' + NAME[from][1] + ' for 1 ' + NAME[to][0] + '.'); refresh();
  }
  $('#trade1').addEventListener('click', function () { trade('one', 'ten', 10); });
  $('#trade2').addEventListener('click', function () { trade('ten', 'hundred', 10); });
  $('#breakBtn').addEventListener('click', function () {
    var p = sel; if (!p || p.k === 'one') return;
    if (pieces.length - 1 + 10 > MAX) { status('There are too many blocks to break this apart.'); return; }
    var x = p.x, y = p.y, s = U, k = p.k; remove(p);
    for (var i = 0; i < 10; i++) { if (k === 'ten') make('one', x, y + i * s, true); else make('ten', x + i * s, y, true); }
    select(null); status('Broke 1 ' + NAME[k][0] + ' into 10 ' + (k === 'ten' ? 'ones' : 'tens') + '.'); refresh();
  });
  $('#removeBtn').addEventListener('click', function () { if (sel) { remove(sel); select(null); status(''); refresh(); } });

  /* tidy up: every kind goes into the slots of its own zone */
  $('#tidyBtn').addEventListener('click', function () {
    pieces.forEach(function (p) { p.pend = true; });
    ORDER.forEach(function (k) {
      var list = pieces.filter(function (p) { return p.k === k; });
      list.forEach(function (p, n) {
        var sp = slot(k, n, list.length) || freeSpot(k);
        p.el.classList.add('glide'); place(p, sp[0], sp[1]); p.pend = false;
      });
    });
    status('Tidied up.'); refresh();
  });
  $('#clearBtn').addEventListener('click', function () { pieces.slice().forEach(remove); select(null); status(''); refresh(); });
  mat.addEventListener('pointerdown', function (e) { if (e.target === mat && sel) select(null); });
  if (window.ResizeObserver) new ResizeObserver(function () { fit(); pieces.forEach(function (p) { place(p, p.x, p.y); }); }).observe(mat); else window.addEventListener('resize', function () { fit(); pieces.forEach(function (p) { place(p, p.x, p.y); }); });
  window.MABaseTen = { get unit() { return U; }, pieces: function () { return pieces.map(function (p) { return { k: p.k, x: p.x, y: p.y }; }); } };
  fit(); refresh();
})();

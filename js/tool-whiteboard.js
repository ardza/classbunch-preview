// Judge, 2026-12-12: fit-to-window with no gray margin (paper-coloured backdrop, no padding, shadow only when zoomed or moved).
/* Whiteboard: draw, highlight, erase, shapes, text boxes and pictures on boards you can page through, show in Present mode, and download as PNG.
   Plain JavaScript and canvas, no libraries. Pointer events (touch, mouse and pen). Everything is kept in this browser:
   boards in IndexedDB (database "ma-whiteboard": store "kv" holds the boards, store "img" holds the pictures), tool choices in localStorage (ma:whiteboard:v1).
   The board is a fixed 1920 x 1080 sheet that you can zoom and move around. Test hook: window.MAWB. */
(function () {
  'use strict';
  var BW = 1920, BH = 1080, PAD = 8, MAXBOARDS = 30, MAXOBJS = 4000, MAXIMG = 1920, HIST = 100, MAXFILE = 40 * 1024 * 1024;
  var LINED_STEP = 72, LINED_FIRST = 120, LINED_MARGIN = 170, LINED_LIFT = 6, GRID_STEP = 60;
  var HOLES = [[72, 180], [72, 540], [72, 900]], HOLE_R = 28;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function h(tag, attrs) {
    var e = document.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) { var v = attrs[k]; if (v === false || v == null) return; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null || c === false) continue; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
    return e;
  }
  var stage = $('#wbStage'), host = $('#wbBoard'), cv = $('#wbCanvas'), ctx = cv.getContext('2d'), edit = $('#wbEdit');
  var msgEl = $('#wbMsg'), saveEl = $('#wbSave'), dropEl = $('#wbDrop'), bgPanel = $('#wbBgPanel'), confirmEl = $('#wbConfirm');

  var COLORS = [['Black', '#111111'], ['White', '#FFFFFF'], ['Red', '#D92B1B'], ['Orange', '#E8730C'], ['Yellow', '#F2C200'], ['Green', '#2E9E5E'], ['Blue', '#1B4FD8'], ['Purple', '#7B3FA8'], ['Pink', '#E0489A'], ['Brown', '#7A4A21']];
  var SIZES = { pen: [['Thin', 3], ['Medium', 6], ['Thick', 12], ['Huge', 22]], hl: [['Thin', 16], ['Medium', 28], ['Thick', 44], ['Huge', 70]], er: [['Small', 28], ['Medium', 56], ['Large', 110], ['Huge', 200]], text: [['Small', 32], ['Medium', 48], ['Large', 72], ['Big', 110], ['Huge', 160]] };
  var BGS = [['white', 'White'], ['grid', 'Grid'], ['lined', 'Lined'], ['chalk', 'Chalkboard']];
  var FIT = [['fit', 'Fit'], ['fill', 'Fill'], ['center', 'Center']];
  var ICON = {
    select: '<path d="M6 3l13 8-6 2 3 7-3 1-3-7-4 4z" fill="currentColor"/>',
    hand: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
    pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M14 6l4 4"/>',
    hl: '<path d="M9 13l7-9 4 3-7 9z"/><path d="M9 13l-3 4 1 3 4-1"/><path d="M3 22h9" stroke="#F2C200" stroke-width="3.5"/>',
    erase: '<path d="M15 4l5 5-9 11H6l-3-3z"/><path d="M9 10l5 5"/>',
    text: '<path d="M5 7V4h14v3M12 4v16M9 20h6"/>',
    line: '<path d="M4 20L20 4"/>',
    arrow: '<path d="M4 20L20 5M10 5h10v10"/>',
    rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
    ellipse: '<ellipse cx="12" cy="12" rx="9" ry="6.5"/>',
    picture: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.7"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
    undo: '<path d="M9 6L4 11l5 5"/><path d="M4 11h10a5 5 0 010 10h-4"/>',
    redo: '<path d="M15 6l5 5-5 5"/><path d="M20 11H10a5 5 0 000 10h4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>',
    bg: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    hide: '<path d="M6 9l6 6 6-6"/>'
  };
  function ico(n) { return '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + ICON[n] + '</svg>'; }

  var S = { boards: [], cur: 0, tool: 'pen', color: '#111111', idx: { pen: 1, hl: 1, er: 1, text: 1 }, eraser: 'stroke', view: { s: 1, ox: 0, oy: 0 }, fitMode: true, sel: null, present: false, barHidden: false, ready: false };
  var W = 800, H = 500, dpr = 1, raf = 0, cur = null, drag = null, editing = null, pend = null, ptrs = {}, pinch = null, lastPen = 0, space = false, bgWait = false, saveT = 0, idbOk = true;
  var imgs = {}, loading = {}, nextN = 1;
  function uid() { return 'o' + Date.now().toString(36) + (nextN++).toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function say(t, bad) { msgEl.textContent = t || ''; msgEl.classList.toggle('bad', !!bad); if (t) { var a = $('#announce'); if (a) { a.textContent = ''; setTimeout(function () { a.textContent = t; }, 20); } } }
  var board = function () { return S.boards[S.cur]; };

  /* ---------- tool choices (localStorage) ---------- */
  var PKEY = 'ma:whiteboard:v1';
  (function () { try { var p = JSON.parse(localStorage.getItem(PKEY) || 'null'); if (p && typeof p === 'object') { if (typeof p.color === 'string' && /^#[0-9a-f]{6}$/i.test(p.color)) S.color = p.color; if (p.idx && typeof p.idx === 'object') ['pen', 'hl', 'er', 'text'].forEach(function (k) { var v = p.idx[k]; if (v >= 0 && v < SIZES[k].length) S.idx[k] = v | 0; }); if (p.eraser === 'pixel') S.eraser = 'pixel'; } } catch (e) { } })();
  function savePrefs() { try { localStorage.setItem(PKEY, JSON.stringify({ v: 1, color: S.color, idx: S.idx, eraser: S.eraser })); } catch (e) { } }

  /* ---------- IndexedDB: boards in "kv", pictures in "img" ---------- */
  var DB = 'ma-whiteboard', dbp = null;
  function idb() { if (dbp) return dbp; dbp = new Promise(function (res, rej) { try { var r = indexedDB.open(DB, 1); r.onupgradeneeded = function () { r.result.createObjectStore('kv'); r.result.createObjectStore('img'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; } catch (e) { rej(e); } }); return dbp; }
  function kv(store, mode, fn) { return idb().then(function (db) { return new Promise(function (res, rej) { var tx = db.transaction(store, mode), st = tx.objectStore(store), rq = fn(st); tx.oncomplete = function () { res(rq && rq.result); }; tx.onerror = tx.onabort = function () { rej(tx.error); }; }); }); }
  function queueSave() { saveEl.textContent = 'Saving…'; clearTimeout(saveT); saveT = setTimeout(saveNow, 700); }
  function saveNow() {
    saveT = 0; if (!S.ready) return Promise.resolve();
    var rec = { v: 1, cur: S.cur, boards: S.boards.map(function (b) { var r = { id: b.id, bg: b.bg, bgImg: b.bgImg, objs: b.objs }; if (b.live) r.live = true; return r; }) };
    return kv('kv', 'readwrite', function (st) { return st.put(rec, 'state'); }).then(function () { idbOk = true; saveEl.textContent = 'Saved on this computer ✓'; MAWB.lastSave = Date.now(); }, function () { idbOk = false; saveEl.textContent = 'Could not save here (private window or full disk).'; });
  }
  window.addEventListener('pagehide', function () { if (saveT) saveNow(); });

  /* ---------- pictures ---------- */
  function decode(src) {   // File or Blob -> drawable
    var viaImg = function () { return new Promise(function (res, rej) { var u = URL.createObjectURL(src), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); if (!im.naturalWidth) { im.width = 800; im.height = 600; } res(im); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('decode')); }; im.src = u; }); };
    if (window.createImageBitmap) return createImageBitmap(src).catch(viaImg);
    return viaImg();
  }
  function dimsOf(d) { return { w: d.naturalWidth || d.width, h: d.naturalHeight || d.height }; }
  function prepImage(file) {   // shrink big pictures, keep a Blob to store
    if (!file || !/^image\//.test(file.type || '')) return Promise.reject(new Error('type'));
    if (file.size > MAXFILE) return Promise.reject(new Error('big'));
    return decode(file).then(function (d) {
      var dm = dimsOf(d), k = Math.min(1, MAXIMG / Math.max(dm.w, dm.h)), w = Math.max(1, Math.round(dm.w * k)), hh = Math.max(1, Math.round(dm.h * k));
      var c = document.createElement('canvas'); c.width = w; c.height = hh; c.getContext('2d').drawImage(d, 0, 0, w, hh);
      var png = !/jpe?g/i.test(file.type);
      return new Promise(function (res, rej) { c.toBlob(function (b) { b ? res({ canvas: c, blob: b, w: w, h: hh }) : rej(new Error('encode')); }, png ? 'image/png' : 'image/jpeg', 0.9); });
    });
  }
  function storeImage(p) {
    var key = 'i' + Date.now().toString(36) + (nextN++).toString(36) + Math.floor(Math.random() * 1e4).toString(36);
    imgs[key] = { img: p.canvas, w: p.w, h: p.h };
    kv('img', 'readwrite', function (st) { return st.put(p.blob, key); }).then(function () { idbOk = true; }, function () { idbOk = false; saveEl.textContent = 'Could not save pictures here.'; });
    return key;
  }
  function needImg(key) {
    if (imgs[key] || loading[key]) return imgs[key] || null; loading[key] = true;
    kv('img', 'readonly', function (st) { return st.get(key); }).then(function (blob) { if (!blob) throw new Error('none'); return decode(blob); }).then(function (d) { var dm = dimsOf(d); imgs[key] = { img: d, w: dm.w, h: dm.h }; delete loading[key]; draw(); }, function () { delete loading[key]; if (!(imgs[key] && imgs[key].img)) imgs[key] = { img: null, w: 0, h: 0, missing: true }; draw(); });
    return null;
  }

  /* ---------- boards and history ---------- */
  function newBoard() { var b = { id: uid(), bg: 'white', bgImg: null, objs: [], hist: [], hi: -1 }; pushHist(b, true); return b; }
  function snapOf(b) { return { objs: b.objs.slice(), bg: b.bg, bgImg: b.bgImg }; }
  function pushHist(b, first) { if (!first) { b.hist.length = b.hi + 1; } b.hist.push(snapOf(b)); if (b.hist.length > HIST) b.hist.shift(); b.hi = b.hist.length - 1; if (!first && !quietHist && MAWB && MAWB.onChange) MAWB.onChange(b); }
  var quietHist = false;   // true while the Live whiteboard applies changes from another device (they must not be sent back)
  function changed() { pushHist(board()); queueSave(); paintBars(); draw(); }
  function restore(b) { var s = b.hist[b.hi]; b.objs = s.objs.slice(); b.bg = s.bg; b.bgImg = s.bgImg; if (S.sel && !b.objs.some(function (o) { return o.id === S.sel; })) S.sel = null; }
  function undo() { commitEdit(); var b = board(); if (b.hi <= 0) return; b.hi--; restore(b); queueSave(); paintBars(); draw(); say('Undone.'); if (MAWB && MAWB.onChange) MAWB.onChange(b); }
  function redo() { commitEdit(); var b = board(); if (b.hi >= b.hist.length - 1) return; b.hi++; restore(b); queueSave(); paintBars(); draw(); say('Redone.'); if (MAWB && MAWB.onChange) MAWB.onChange(b); }
  function findObj(id) { var o = board().objs; for (var i = 0; i < o.length; i++) if (o[i].id === id) return i; return -1; }
  function selObj() { if (!S.sel) return null; var i = findObj(S.sel); return i < 0 ? null : board().objs[i]; }
  function replaceObj(o) { var i = findObj(o.id); if (i >= 0) board().objs[i] = o; }
  function clone(o) { return Object.assign({}, o); }

  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function cleanObj(o) {
    if (!o || typeof o !== 'object') return null; var id = typeof o.id === 'string' ? o.id.slice(0, 40) : uid();
    if (o.t === 'stroke') { if (!Array.isArray(o.pts) || !o.pts.length) return null; var pts = o.pts.slice(0, 20000).filter(function (p) { return Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]); }).map(function (p) { return (p.length > 2 && isFinite(p[2])) ? [p[0], p[1], Math.max(0, Math.min(1, p[2]))] : [p[0], p[1]]; }); if (!pts.length) return null; return { t: 'stroke', id: id, kind: o.kind === 'hl' || o.kind === 'erase' ? o.kind : 'pen', color: typeof o.color === 'string' ? o.color.slice(0, 9) : '#111111', w: Math.max(1, Math.min(400, num(o.w, 6))), pts: pts }; }
    if (o.t === 'shape') return { t: 'shape', id: id, kind: ['line', 'arrow', 'rect', 'ellipse'].indexOf(o.kind) >= 0 ? o.kind : 'line', color: typeof o.color === 'string' ? o.color.slice(0, 9) : '#111111', w: Math.max(1, Math.min(100, num(o.w, 6))), x1: num(o.x1, 0), y1: num(o.y1, 0), x2: num(o.x2, 0), y2: num(o.y2, 0) };
    if (o.t === 'text') return { t: 'text', id: id, x: num(o.x, 0), y: num(o.y, 0), w: Math.max(60, Math.min(4000, num(o.w, 500))), text: String(o.text || '').slice(0, 5000), fs: Math.max(16, Math.min(400, num(o.fs, 48))), color: typeof o.color === 'string' ? o.color.slice(0, 9) : '#111111' };
    if (o.t === 'image' && typeof o.key === 'string') return { t: 'image', id: id, key: o.key.slice(0, 60), x: num(o.x, 0), y: num(o.y, 0), w: Math.max(10, num(o.w, 300)), h: Math.max(10, num(o.h, 200)) };
    return null;
  }
  function cleanBoard(r) {
    var b = { id: typeof r.id === 'string' ? r.id : uid(), bg: BGS.some(function (x) { return x[0] === r.bg; }) ? r.bg : 'white', bgImg: null, objs: [], hist: [], hi: -1 };
    if (r.live === true) b.live = true;   // the Live whiteboard page
    if (r.bgImg && typeof r.bgImg.key === 'string') b.bgImg = { key: r.bgImg.key.slice(0, 60), fit: ['fit', 'fill', 'center'].indexOf(r.bgImg.fit) >= 0 ? r.bgImg.fit : 'fit' };
    (Array.isArray(r.objs) ? r.objs : []).slice(0, MAXOBJS).forEach(function (o) { var c = cleanObj(o); if (c) b.objs.push(c); });
    pushHist(b, true); return b;
  }

  /* ---------- text layout ---------- */
  var FONT = 'system-ui,"Segoe UI",Arial,sans-serif', mctx = document.createElement('canvas').getContext('2d'), lcache = {};
  function paperStep(bg) { return bg === 'lined' ? LINED_STEP : bg === 'grid' ? GRID_STEP : 0; }
  function textLineHeight(bg, fs) {
    var step = paperStep(bg);
    if (!step) return fs * 1.25;
    return Math.max(step, Math.ceil(fs / step) * step);
  }
  function linedRule(y) {
    var maxI = Math.floor((BH - 1 - LINED_FIRST) / LINED_STEP), i = Math.round((y - LINED_FIRST) / LINED_STEP);
    if (i < 0) i = 0; if (i > maxI) i = maxI;
    return LINED_FIRST + i * LINED_STEP;
  }
  function gridSnap(n, max) {
    var v = Math.round(n / GRID_STEP) * GRID_STEP;
    if (v < 0) v = 0; if (max != null && v > max) v = Math.floor(max / GRID_STEP) * GRID_STEP;
    return v;
  }
  function fontMetrics(fs) {
    mctx.font = '600 ' + fs + 'px ' + FONT;
    var m = mctx.measureText('Hg');
    return {
      up: m.fontBoundingBoxAscent != null ? m.fontBoundingBoxAscent : (m.actualBoundingBoxAscent || fs * 0.8),
      dn: m.fontBoundingBoxDescent != null ? m.fontBoundingBoxDescent : (m.actualBoundingBoxDescent || fs * 0.2)
    };
  }
  function layout(o, bg) {
    var lh = textLineHeight(bg || (board() && board().bg), o.fs);
    var key = o.fs + '|' + o.w + '|' + o.text + '|' + lh; if (lcache[key]) return lcache[key];
    mctx.font = '600 ' + o.fs + 'px ' + FONT; var maxw = Math.max(20, o.w - PAD * 2), lines = [];
    String(o.text).split('\n').forEach(function (para) {
      var words = para.split(' '), line = '';
      words.forEach(function (wd) {
        var t = line ? line + ' ' + wd : wd;
        if (mctx.measureText(t).width <= maxw || !line) { line = t; if (mctx.measureText(line).width > maxw) { var chunk = ''; for (var i = 0; i < line.length; i++) { if (mctx.measureText(chunk + line[i]).width > maxw && chunk) { lines.push(chunk); chunk = ''; } chunk += line[i]; } line = chunk; } }
        else { lines.push(line); line = wd; }
      });
      lines.push(line);
    });
    var paper = !!paperStep(bg || (board() && board().bg)), r = { lines: lines, lh: lh, h: paper ? lines.length * lh : lines.length * lh + PAD * 2 };
    if (Object.keys(lcache).length > 300) lcache = {}; lcache[key] = r; return r;
  }
  function textMetrics(o, bg) {
    bg = bg || (board() && board().bg);
    var L = layout(o, bg), paper = !!paperStep(bg), n = Math.max(1, L.lines.length), baselines = [], i;
    if (paper) for (i = 0; i < n; i++) baselines.push(o.y + L.lh - LINED_LIFT + i * L.lh);
    return { lines: L.lines, lh: L.lh, h: L.h, paper: paper, x: o.x + PAD, boxX: o.x, boxY: o.y, baselines: baselines };
  }
  function snapText(o, bg) {
    bg = bg || (board() && board().bg);
    if (!o || o.t !== 'text' || !paperStep(bg)) return o;
    var lh = textLineHeight(bg, o.fs);
    if (bg === 'lined') {
      o.x = Math.max(LINED_MARGIN, o.x);
      var rule = linedRule(o.y + lh), ny = rule - lh;
      if (ny < 0) { rule = linedRule(Math.max(lh, LINED_FIRST)); if (rule < lh) rule += LINED_STEP; ny = rule - lh; }
      if (ny < 0) ny = 0;
      o.y = ny;
    } else {
      o.x = gridSnap(o.x, BW - 80);
      o.y = gridSnap(o.y, BH - lh);
      if (o.x < 0) o.x = 0; if (o.y < 0) o.y = 0;
    }
    if (o.w > BW - o.x - 8) o.w = Math.max(80, BW - o.x - 8);
    return o;
  }
  function snapBoardText(b) {
    if (!b || !paperStep(b.bg)) return;
    b.objs.forEach(function (o) { if (o.t === 'text') snapText(o, b.bg); });
  }

  /* ---------- geometry ---------- */
  function bounds(o) {
    if (o.t === 'image') return { x: o.x, y: o.y, w: o.w, h: o.h };
    if (o.t === 'text') {
      var bgb = board() && board().bg, Lb = layout(o, bgb);
      return { x: o.x, y: o.y, w: o.w, h: o.text ? Lb.h : (paperStep(bgb) ? Lb.lh : o.fs * 1.25 + PAD * 2) };
    }
    var x1, y1, x2, y2, i, pad = o.w / 2 + (o.kind === 'arrow' ? Math.max(18, o.w * 4) / 2 : 0);
    if (o.t === 'shape') { x1 = Math.min(o.x1, o.x2); x2 = Math.max(o.x1, o.x2); y1 = Math.min(o.y1, o.y2); y2 = Math.max(o.y1, o.y2); }
    else { x1 = y1 = Infinity; x2 = y2 = -Infinity; for (i = 0; i < o.pts.length; i++) { var p = o.pts[i]; if (p[0] < x1) x1 = p[0]; if (p[0] > x2) x2 = p[0]; if (p[1] < y1) y1 = p[1]; if (p[1] > y2) y2 = p[1]; } }
    return { x: x1 - pad, y: y1 - pad, w: x2 - x1 + pad * 2, h: y2 - y1 + pad * 2 };
  }
  function dSeg(px, py, x1, y1, x2, y2) { var dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l)) : 0; return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)); }
  function hit(o, x, y, tol) {
    if (o.t === 'image' || o.t === 'text') { var b = bounds(o); return x >= b.x - tol && x <= b.x + b.w + tol && y >= b.y - tol && y <= b.y + b.h + tol; }
    if (o.t === 'stroke') { if (o.kind === 'erase') return false; var r = o.w / 2 + tol, p = o.pts; if (p.length === 1) return Math.hypot(x - p[0][0], y - p[0][1]) <= r; for (var i = 1; i < p.length; i++) if (dSeg(x, y, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]) <= r) return true; return false; }
    if (o.t === 'shape') {
      var rr = o.w / 2 + tol;
      if (o.kind === 'line' || o.kind === 'arrow') return dSeg(x, y, o.x1, o.y1, o.x2, o.y2) <= rr;
      var l = Math.min(o.x1, o.x2), rg = Math.max(o.x1, o.x2), t = Math.min(o.y1, o.y2), bt = Math.max(o.y1, o.y2);
      if (o.kind === 'rect') return dSeg(x, y, l, t, rg, t) <= rr || dSeg(x, y, rg, t, rg, bt) <= rr || dSeg(x, y, rg, bt, l, bt) <= rr || dSeg(x, y, l, bt, l, t) <= rr;
      var cx = (l + rg) / 2, cy = (t + bt) / 2, rx = Math.max(1, (rg - l) / 2), ry = Math.max(1, (bt - t) / 2);
      return Math.abs(Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry) <= rr;
    }
    return false;
  }
  function moved(o, dx, dy) {
    var c = clone(o);
    if (o.t === 'stroke') c.pts = o.pts.map(function (p) { return p.length > 2 ? [p[0] + dx, p[1] + dy, p[2]] : [p[0] + dx, p[1] + dy]; });
    else if (o.t === 'shape') { c.x1 += dx; c.x2 += dx; c.y1 += dy; c.y2 += dy; }
    else { c.x += dx; c.y += dy; }
    return c;
  }

  /* ---------- drawing ---------- */
  function smoothPath(c, pts) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    if (pts.length === 1) { c.lineTo(pts[0][0] + 0.01, pts[0][1]); return; }
    for (var i = 1; i < pts.length - 1; i++) { var mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; c.quadraticCurveTo(pts[i][0], pts[i][1], mx, my); }
    c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  }
  function drawObj(c, o, bg) {
    c.save();
    if (o.t === 'stroke') {
      c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = o.w; c.strokeStyle = o.color;
      if (o.kind === 'erase') { c.globalCompositeOperation = 'destination-out'; c.strokeStyle = '#000'; }
      else if (o.kind === 'hl') { c.globalAlpha = 0.38; c.lineCap = 'butt'; }
      if (o.kind !== 'erase' && o.pts.some(function (p) { return p.length > 2; })) {
        var pts = o.pts;
        for (var si = 1; si < pts.length; si++) {
          var pr = pts[si].length > 2 ? pts[si][2] : (pts[si - 1].length > 2 ? pts[si - 1][2] : 0.5);
          c.beginPath(); c.lineWidth = o.w * (0.35 + 0.65 * Math.max(0.15, Math.min(1, pr)));
          c.moveTo(pts[si - 1][0], pts[si - 1][1]); c.lineTo(pts[si][0], pts[si][1]); c.stroke();
        }
      } else { smoothPath(c, o.pts); c.stroke(); }
    } else if (o.t === 'shape') {
      c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = o.w; c.strokeStyle = o.color; c.fillStyle = o.color;
      if (o.kind === 'line' || o.kind === 'arrow') {
        var ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1), hl = Math.max(18, o.w * 4);
        var ex = o.x2, ey = o.y2; if (o.kind === 'arrow' && Math.hypot(o.x2 - o.x1, o.y2 - o.y1) > hl) { ex = o.x2 - Math.cos(ang) * hl * 0.6; ey = o.y2 - Math.sin(ang) * hl * 0.6; }
        c.beginPath(); c.moveTo(o.x1, o.y1); c.lineTo(ex, ey); c.stroke();
        if (o.kind === 'arrow') { c.beginPath(); c.moveTo(o.x2, o.y2); c.lineTo(o.x2 - hl * Math.cos(ang - 0.45), o.y2 - hl * Math.sin(ang - 0.45)); c.lineTo(o.x2 - hl * Math.cos(ang + 0.45), o.y2 - hl * Math.sin(ang + 0.45)); c.closePath(); c.fill(); }
      } else if (o.kind === 'rect') { c.strokeRect(Math.min(o.x1, o.x2), Math.min(o.y1, o.y2), Math.abs(o.x2 - o.x1), Math.abs(o.y2 - o.y1)); }
      else { c.beginPath(); c.ellipse((o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2, Math.max(0.5, Math.abs(o.x2 - o.x1) / 2), Math.max(0.5, Math.abs(o.y2 - o.y1) / 2), 0, 0, Math.PI * 2); c.stroke(); }
    } else if (o.t === 'text') {
      var L = layout(o, bg), paper = !!paperStep(bg); c.font = '600 ' + o.fs + 'px ' + FONT; c.fillStyle = o.color;
      c.textBaseline = paper ? 'alphabetic' : 'top';
      for (var i = 0; i < L.lines.length; i++) {
        var ty = paper ? (o.y + L.lh - LINED_LIFT + i * L.lh) : (o.y + PAD + i * L.lh + (L.lh - o.fs) / 2);
        c.fillText(L.lines[i], o.x + PAD, ty);
      }
    } else if (o.t === 'image') {
      var im = needImg(o.key);
      if (im && im.img) c.drawImage(im.img, o.x, o.y, o.w, o.h); else { c.fillStyle = '#E4E8EE'; c.fillRect(o.x, o.y, o.w, o.h); c.strokeStyle = '#9AA3B2'; c.lineWidth = 2; c.strokeRect(o.x, o.y, o.w, o.h); }
    }
    c.restore();
  }
  var scratch = null;
  function drawObjs(c, list, skip, bg) {
    var hasErase = false, i; for (i = 0; i < list.length; i++) if (list[i].t === 'stroke' && list[i].kind === 'erase') { hasErase = true; break; }
    if (!hasErase) { for (i = 0; i < list.length; i++) if (list[i].id !== skip) drawObj(c, list[i], bg); return; }
    var cw = c.canvas.width, ch = c.canvas.height; if (!scratch) scratch = document.createElement('canvas'); if (scratch.width !== cw || scratch.height !== ch) { scratch.width = cw; scratch.height = ch; }
    var lc = scratch.getContext('2d'); lc.setTransform(1, 0, 0, 1, 0, 0); lc.clearRect(0, 0, cw, ch); lc.setTransform(c.getTransform());
    for (i = 0; i < list.length; i++) if (list[i].id !== skip) drawObj(lc, list[i], bg);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(scratch, 0, 0); c.restore();
  }
  function drawBg(c, b) {
    c.fillStyle = b.bg === 'chalk' ? '#2B3F36' : '#FFFFFF'; c.fillRect(0, 0, BW, BH);
    var i;
    if (b.bg === 'grid') { c.strokeStyle = '#D3DCE8'; c.lineWidth = 2; c.beginPath(); for (i = 60; i < BW; i += 60) { c.moveTo(i, 0); c.lineTo(i, BH); } for (i = 60; i < BH; i += 60) { c.moveTo(0, i); c.lineTo(BW, i); } c.stroke(); }
    if (b.bg === 'lined') {
      c.strokeStyle = '#B5C9E2'; c.lineWidth = 2; c.beginPath(); for (i = LINED_FIRST; i < BH; i += LINED_STEP) { c.moveTo(0, i); c.lineTo(BW, i); } c.stroke();
      c.strokeStyle = '#E8A3A3'; c.beginPath(); c.moveTo(LINED_MARGIN, 0); c.lineTo(LINED_MARGIN, BH); c.stroke();
      drawLinedHoles(c);
    }
    if (b.bgImg) {
      var im = needImg(b.bgImg.key);
      if (im && im.img) {
        var iw = im.w, ih = im.h, k, dw, dh;
        if (b.bgImg.fit === 'fill') k = Math.max(BW / iw, BH / ih); else if (b.bgImg.fit === 'center') k = 1; else k = Math.min(BW / iw, BH / ih);
        dw = iw * k; dh = ih * k; c.drawImage(im.img, (BW - dw) / 2, (BH - dh) / 2, dw, dh);
      }
    }
  }
  function drawLinedHoles(c) {
    var i, x, y, g;
    for (i = 0; i < HOLES.length; i++) {
      x = HOLES[i][0]; y = HOLES[i][1];
      g = c.createRadialGradient(x, y - HOLE_R * 0.16, 0, x, y - HOLE_R * 0.16, HOLE_R * 1.1);
      g.addColorStop(0, '#BCC6D2'); g.addColorStop(0.75, '#DCE2E9'); g.addColorStop(1, '#AEB9C6');
      c.beginPath(); c.arc(x, y, HOLE_R, 0, Math.PI * 2); c.fillStyle = g; c.fill();
      c.lineWidth = 1.5; c.strokeStyle = '#9FABB9'; c.stroke();
    }
  }
  function drawBoardTo(c, b, extra, skip) { c.save(); c.beginPath(); c.rect(0, 0, BW, BH); c.clip(); drawBg(c, b); drawObjs(c, extra ? b.objs.concat([extra]) : b.objs, skip, b.bg); c.restore(); }

  function draw() { if (!raf) raf = requestAnimationFrame(render); }
  function render() {
    raf = 0; var v = S.view, b = board(); if (!b) return;
    /* the space around the board is the board's own paper colour (no gray margin); the edge shadow only shows after you zoom or move the view */
    var paperCol = b.bg === 'chalk' ? '#2B3F36' : '#FFFFFF';
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = paperCol; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr * v.s, 0, 0, dpr * v.s, dpr * v.ox, dpr * v.oy);
    if (!S.fitMode) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 18 * dpr; ctx.fillStyle = paperCol; ctx.fillRect(0, 0, BW, BH); ctx.restore(); }
    drawBoardTo(ctx, b, cur && cur.draw ? cur.draw : null, editing && editing.o.id);
    if (S.fitMode) { ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.strokeStyle = b.bg === 'chalk' ? '#4A6458' : '#D5DBE3'; ctx.lineWidth = 1; ctx.strokeRect(v.ox + 0.5, v.oy + 0.5, BW * v.s - 1, BH * v.s - 1); ctx.restore(); }   // thin edge so you can see where the board ends
    // selection overlay (screen space)
    var so = !editing && S.tool === 'select' ? selObj() : null;
    if (so) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); var bb = bounds(so), x = v.ox + bb.x * v.s, y = v.oy + bb.y * v.s, w = bb.w * v.s, hh = bb.h * v.s;
      ctx.strokeStyle = '#1B4FD8'; ctx.lineWidth = 2; ctx.setLineDash([7, 5]); ctx.strokeRect(x, y, w, hh); ctx.setLineDash([]);
      handles(so).forEach(function (p) { var sx = v.ox + p[0] * v.s, sy = v.oy + p[1] * v.s; ctx.beginPath(); ctx.arc(sx, sy, 11, 0, Math.PI * 2); ctx.fillStyle = '#1B4FD8'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); });
    }
  }
  function handles(o) {
    if (o.t === 'shape') return [[o.x1, o.y1, 'p1'], [o.x2, o.y2, 'p2']];
    if (o.t === 'image' || o.t === 'text') { var b = bounds(o); return [[b.x + b.w, b.y + b.h, 'rs']]; }
    return [];
  }

  /* ---------- view: fit, zoom, pan ---------- */
  function placeLegal() {
    var foot = $('#siteFooter');
    if (foot) {
      if (!S.present) { foot.style.bottom = ''; }
      else {
        var bottom = 8, gap = 8, hostEl = stage || host, hostR = hostEl.getBoundingClientRect();
        if (!S.barHidden) {
          var bars = $('#wbBars');
          if (bars && !bars.hidden) {
            var barR = bars.getBoundingClientRect();
            if (barR.height >= 8) bottom = Math.max(bottom, Math.round(hostR.bottom - barR.top + gap));
          }
        } else {
          var show = $('#wbBarShow');
          if (show && !show.hidden) {
            var showR = show.getBoundingClientRect();
            if (showR.height >= 8) bottom = Math.max(bottom, Math.round(hostR.bottom - showR.top + gap));
          }
        }
        foot.style.bottom = bottom + 'px';
      }
    }
    placePresentChrome();
  }
  /* Keep Live (including "Live: Reconnecting") and Exit present from overlapping on a narrow Present screen. */
  function placePresentChrome() {
    var live = $('#wbLiveBox'), exit = $('#wbExit');
    if (live) { live.style.maxWidth = ''; live.style.paddingBottom = ''; live.style.removeProperty('--wb-exit-shift'); }
    if (exit) exit.style.top = '';
    if (!S.present) return;
    if (exit && !exit.hidden) exit.style.top = '12px';
    if (!live || live.hidden || !exit || exit.hidden) return;
    var gap = 8;
    var lr = live.getBoundingClientRect(), er = exit.getBoundingClientRect();
    if (lr.width < 8 || er.width < 8) return;
    if (lr.right + gap <= er.left) return;
    /* Prefer dropping Exit under Live over squashing the Live pill mid-word. */
    live.style.maxWidth = 'calc(100vw - 24px)';
    lr = live.getBoundingClientRect();
    exit.style.top = Math.round(lr.bottom + gap) + 'px';
    er = exit.getBoundingClientRect();
    var shift = Math.max(0, Math.round(er.bottom - lr.bottom + gap));
    if (shift) live.style.setProperty('--wb-exit-shift', shift + 'px');
  }
  function presentReserve() {
    if (!S.present) return 0;
    var hostR = host.getBoundingClientRect(), bottom = 0;
    function bump(el) {
      if (!el || el.hidden) return;
      var cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      var r = el.getBoundingClientRect();
      if (r.height < 8) return;
      bottom = Math.max(bottom, Math.round(hostR.bottom - r.top + 8));
    }
    if (!S.barHidden) bump($('#wbBars'));
    else bump($('#wbBarShow'));
    bump($('#siteFooter'));
    return bottom;
  }
  /* Present, portrait phones (e.g. 360x640): the top-right "Exit present mode" button can sit on the board's top edge.
     When the fitted board would run under that button, reserve the space down to the button's bottom (+8px) at the top,
     so the board starts below it. If the button sits in the gray side margin (landscape/desktop), nothing changes. */
  function presentTopReserve(s, pad, bottom) {
    if (!S.present) return 0;
    var exit = $('#wbExit');
    if (!exit || exit.hidden) return 0;
    var er = exit.getBoundingClientRect();
    if (er.width < 8 || er.height < 8) return 0;
    var hr = host.getBoundingClientRect();
    var oy = pad + (H - pad * 2 - bottom - BH * s) / 2, ox = (W - BW * s) / 2, gap = 8;
    var need = er.bottom - hr.top + gap;
    if (oy >= need) return 0;
    var bLeft = hr.left + ox, bRight = bLeft + BW * s;
    if (er.right <= bLeft + 1 || er.left >= bRight - 1) return 0;
    return Math.max(0, Math.round(need));
  }
  function fit() {
    var pad = 0;   // fit-to-window: as big as the board area allows, no outer padding
    placeLegal();
    var bottom = presentReserve();
    var s = Math.min((W - pad * 2) / BW, (H - pad * 2 - bottom) / BH); s = Math.max(0.05, s);
    var top = presentTopReserve(s, pad, bottom);
    if (top) { s = Math.min((W - pad * 2) / BW, (H - pad * 2 - bottom - top) / BH); s = Math.max(0.05, s); }
    S.view.s = s; S.view.ox = (W - BW * s) / 2; S.view.oy = pad + top + (H - pad * 2 - bottom - top - BH * s) / 2; S.fitMode = true; placeEdit(); paintBars(); draw();
  }
  function zoomAt(f, cx, cy) {
    var v = S.view, ns = Math.max(0.1, Math.min(6, v.s * f)); if (ns === v.s) return; f = ns / v.s;
    v.ox = cx - (cx - v.ox) * f; v.oy = cy - (cy - v.oy) * f; v.s = ns; S.fitMode = false; placeEdit(); paintBars(); draw();
  }
  function resize() {
    var r = host.getBoundingClientRect(); W = Math.max(100, Math.round(r.width)); H = Math.max(100, Math.round(r.height)); dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    if (S.fitMode) fit(); else { placeEdit(); draw(); }
  }
  function toBoard(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - S.view.ox) / S.view.s, y: (e.clientY - r.top - S.view.oy) / S.view.s }; }
  function toScreen(x, y) { var r = cv.getBoundingClientRect(); return { x: r.left + S.view.ox + x * S.view.s, y: r.top + S.view.oy + y * S.view.s }; }

  /* ---------- toolbar ---------- */
  var TOOLS = [['select', 'Select', 'Select and move things (tap one, drag it; drag the round handle to resize)'], ['hand', 'Move view', 'Move the board around (or hold Space and drag)'], null,
    ['pen', 'Pen', 'Pen'], ['hl', 'Highlighter', 'Highlighter'], ['erase', 'Eraser', 'Eraser'], null,
    ['text', 'Text', 'Text box: click or drag to make one, then type'], ['line', 'Line', 'Draw a straight line'], ['arrow', 'Arrow', 'Draw an arrow'], ['rect', 'Rectangle', 'Draw a rectangle'], ['ellipse', 'Ellipse', 'Draw a circle or ellipse']];
  var toolsBar = $('#wbTools'), optsBar = $('#wbOpts'), boardBar = $('#wbBoardBar'), toolBtns = {}, undoBtn, redoBtn, navLab, zoomLab, delBoardBtn;
  function wbBtn(icon, label, title, fn, cls) { var b = h('button', { type: 'button', class: 'wb-btn' + (cls ? ' ' + cls : ''), title: title || label, 'aria-label': title || label, onclick: fn }); b.innerHTML = ico(icon) + '<span class="wb-lab">' + label + '</span>'; return b; }
  function sep(cls) { return h('span', { class: 'wb-sep' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' }); }
  function buildBars() {
    TOOLS.forEach(function (t) { if (!t) { toolsBar.appendChild(sep()); return; } var b = wbBtn(t[0], t[1], t[2], function () { setTool(t[0]); }); b.setAttribute('data-tool', t[0]); b.id = 'tool-' + t[0]; toolBtns[t[0]] = b; toolsBar.appendChild(b); });
    toolsBar.appendChild(sep());
    var pic = wbBtn('picture', 'Picture', 'Add a picture: choose a file, or paste (Ctrl+V) or drop one on the board', function () { $('#wbFile').click(); }); pic.id = 'picBtn'; toolsBar.appendChild(pic);
    toolsBar.appendChild(sep());
    undoBtn = wbBtn('undo', 'Undo', 'Undo (Ctrl+Z)', undo); undoBtn.id = 'undoBtn'; redoBtn = wbBtn('redo', 'Redo', 'Redo (Ctrl+Y)', redo); redoBtn.id = 'redoBtn';
    toolsBar.appendChild(undoBtn); toolsBar.appendChild(redoBtn);
    var clr = wbBtn('trash', 'Clear', 'Clear this board (asks first)', askClear, 'wb-np'); clr.id = 'clearBtn'; toolsBar.appendChild(sep('wb-np')); toolsBar.appendChild(clr);
    var prev = wbBtn('prev', 'Back', 'Previous board', function () { gotoBoard(S.cur - 1); }, 'wb-h'); prev.id = 'prevBoard';
    navLab = h('span', { class: 'wb-nav', id: 'boardLabel', 'aria-live': 'polite' });
    var next = wbBtn('next', 'Next', 'Next board', function () { gotoBoard(S.cur + 1); }, 'wb-h'); next.id = 'nextBoard';
    var add = wbBtn('plus', 'New board', 'Add a new blank board', addBoard, 'wb-h'); add.id = 'addBoard';
    delBoardBtn = wbBtn('trash', 'Delete board', 'Delete this board (asks first)', askDeleteBoard, 'wb-np wb-h'); delBoardBtn.id = 'delBoard';
    var bgb = wbBtn('bg', 'Background', 'Board background: white, grid, lined, chalkboard or a picture', toggleBgPanel, 'wb-h'); bgb.id = 'bgBtn'; bgb.setAttribute('aria-haspopup', 'dialog');
    var zo = wbBtn('minus', 'Zoom out', 'Zoom out', function () { zoomAt(1 / 1.25, W / 2, H / 2); }, 'wb-np wb-h'); zo.id = 'zoomOut';
    zoomLab = h('span', { class: 'wb-zoom wb-np', id: 'zoomLabel' });
    var zi = wbBtn('plus', 'Zoom in', 'Zoom in', function () { zoomAt(1.25, W / 2, H / 2); }, 'wb-np wb-h'); zi.id = 'zoomIn';
    var zf = wbBtn('fit', 'Fit', 'Fit the whole board on screen', fit, 'wb-np wb-h'); zf.id = 'zoomFit';
    var hb = wbBtn('hide', 'Hide', 'Hide the toolbar (show it again with the Tools button)', function () { setBarHidden(true); }, 'wb-pr'); hb.id = 'hideBar';
    [prev, navLab, next, add, delBoardBtn, sep('wb-np'), bgb, sep('wb-np'), zo, zoomLab, zi, zf, hb].forEach(function (x) { boardBar.appendChild(x); });
  }
  function setBarHidden(on) { S.barHidden = on; stage.classList.toggle('wb-bar-hidden', on && S.present); $('#wbBarShow').hidden = !(on && S.present); placeLegal(); setTimeout(resize, 0); }
  $('#wbBarShow').addEventListener('click', function () { setBarHidden(false); });

  function ctxKind() {
    var so = S.tool === 'select' ? selObj() : null;
    if (S.tool === 'text' || (so && so.t === 'text')) return 'text';
    if (S.tool === 'erase') return 'er';
    if (S.tool === 'hl' || (so && so.t === 'stroke' && so.kind === 'hl')) return 'hl';
    if (S.tool === 'pen' || ['line', 'arrow', 'rect', 'ellipse'].indexOf(S.tool) >= 0 || (so && (so.t === 'stroke' || so.t === 'shape'))) return 'pen';
    return '';
  }
  function colorSw(name, hex) { var b = h('button', { type: 'button', class: 'wb-sw', title: name, 'aria-label': name + ' color', 'aria-pressed': String(S.color.toLowerCase() === hex.toLowerCase()), 'data-color': hex, onclick: function () { setColor(hex); } }); b.style.background = hex; return b; }
  function paintOpts() {
    if (document.activeElement && document.activeElement.id === 'customColor') return;
    optsBar.textContent = ''; var k = ctxKind();
    if (!k) { optsBar.appendChild(h('span', { class: 'wb-hint', text: S.tool === 'hand' ? 'Drag the board to move it. Pinch or use + and − to zoom.' : 'Tap an item to select it. Drag to move it, drag the round handle to resize it.' })); addDel(); return; }
    if (k !== 'er') {
      optsBar.appendChild(h('span', { class: 'wb-lab2', text: 'Color' }));
      var g = h('span', { class: 'wb-colors', role: 'group', 'aria-label': 'Colors' }); COLORS.forEach(function (c) { g.appendChild(colorSw(c[0], c[1])); });
      var custom = h('label', { class: 'wb-sw wb-custom', title: 'Pick any color' }, h('input', { type: 'color', id: 'customColor', value: S.color, 'aria-label': 'Pick any color', oninput: function (e) { S.color = e.target.value; applyToSel('color'); savePrefs(); }, onchange: function () { paintOpts(); } })); custom.appendChild(h('span', { 'aria-hidden': 'true', text: '+' }));
      g.appendChild(custom); optsBar.appendChild(g); optsBar.appendChild(sep());
    } else {
      optsBar.appendChild(h('span', { class: 'wb-lab2', text: 'Eraser' }));
      [['stroke', 'Whole stroke', 'Erase a whole pen stroke or shape with one touch'], ['pixel', 'Rub out', 'Rub out just the part you touch']].forEach(function (m) { optsBar.appendChild(h('button', { type: 'button', class: 'tbtn wb-mode', id: 'er-' + m[0], title: m[2], 'aria-pressed': String(S.eraser === m[0]), text: m[1], onclick: function () { S.eraser = m[0]; savePrefs(); paintOpts(); } })); });
      optsBar.appendChild(sep());
    }
    optsBar.appendChild(h('span', { class: 'wb-lab2', text: k === 'text' ? 'Text size' : 'Size' }));
    var sg = h('span', { class: 'wb-sizes', role: 'group', 'aria-label': 'Sizes' });
    SIZES[k].forEach(function (s, i) { var b = h('button', { type: 'button', class: 'tbtn wb-size', title: s[0], 'aria-label': s[0] + ' size', 'aria-pressed': String(S.idx[k] === i), 'data-size': i, onclick: function () { S.idx[k] = i; savePrefs(); applyToSel('size'); paintOpts(); } }); if (k === 'text') { b.appendChild(h('span', { class: 'wb-tsz', text: 'A' })); b.firstChild.style.fontSize = (14 + i * 4) + 'px'; } else { var line = h('i'); line.style.height = Math.max(2, Math.min(18, (k === 'pen' ? s[1] : k === 'hl' ? s[1] / 3 : s[1] / 8))) + 'px'; b.appendChild(line); } sg.appendChild(b); });
    optsBar.appendChild(sg); addDel();
  }
  function addDel() { var so0 = S.tool === 'select' ? selObj() : null; if (so0) { optsBar.appendChild(sep()); var del = wbBtn('trash', 'Delete', 'Delete the selected item (Delete key)', deleteSel); del.id = 'delSel'; optsBar.appendChild(del); } }
  function paintBars() {
    Object.keys(toolBtns).forEach(function (t) { toolBtns[t].setAttribute('aria-pressed', String(S.tool === t)); });
    var b = board(); if (!b) return; undoBtn.disabled = b.hi <= 0; redoBtn.disabled = b.hi >= b.hist.length - 1;
    navLab.textContent = 'Board ' + (S.cur + 1) + ' of ' + S.boards.length + (b.live ? ' · Live' : ''); $('#prevBoard').disabled = S.cur === 0; $('#nextBoard').disabled = S.cur >= S.boards.length - 1; delBoardBtn.title = S.boards.length > 1 ? 'Delete this board (asks first)' : 'Clear this board (asks first)';
    zoomLab.textContent = Math.round(S.view.s * 100) + '%'; $('#bgBtn').setAttribute('aria-expanded', String(!bgPanel.hidden));
    paintOpts(); cv.style.cursor = S.tool === 'hand' || space ? 'grab' : S.tool === 'select' ? 'default' : S.tool === 'text' ? 'text' : S.tool === 'erase' ? 'cell' : 'crosshair';
  }
  function setTool(t) { commitEdit(); S.tool = t; if (t !== 'select') S.sel = null; paintBars(); draw(); }
  function setColor(hex) { S.color = hex; savePrefs(); applyToSel('color'); paintBars(); }
  function applyToSel(what) {
    var o = S.tool === 'select' ? selObj() : null; if (!o) return; var c = clone(o), k = ctxKind(), ok = false;
    if (what === 'color' && (o.t === 'stroke' || o.t === 'shape' || o.t === 'text')) { c.color = S.color; ok = true; }
    if (what === 'size') { if (o.t === 'text') { var bgS = board().bg, keep = o.y + textLineHeight(bgS, o.fs); c.fs = SIZES.text[S.idx.text][1]; c.y = keep - textLineHeight(bgS, c.fs); snapText(c, bgS); ok = true; } else if (o.t === 'stroke' && o.kind !== 'erase') { c.w = SIZES[o.kind === 'hl' ? 'hl' : 'pen'][S.idx[o.kind === 'hl' ? 'hl' : 'pen']][1]; ok = true; } else if (o.t === 'shape') { c.w = SIZES.pen[S.idx.pen][1]; ok = true; } }
    if (!ok) return; replaceObj(c); changed();
  }
  function deleteSel() { var i = S.sel ? findObj(S.sel) : -1; if (i < 0) return; board().objs.splice(i, 1); S.sel = null; changed(); say('Deleted.'); }

  /* ---------- boards ---------- */
  function gotoBoard(i) { commitEdit(); if (i < 0 || i >= S.boards.length) return; S.cur = i; S.sel = null; bgPanel.hidden = true; paintBars(); draw(); queueSave(); say('Board ' + (i + 1) + ' of ' + S.boards.length); }
  function addBoard() { commitEdit(); if (S.boards.length >= MAXBOARDS) { say('That is the most boards this page keeps (' + MAXBOARDS + ').', true); return; } var nb = newBoard(); nb.bg = board().bg; nb.hist = []; nb.hi = -1; pushHist(nb, true); S.boards.splice(S.cur + 1, 0, nb); S.cur++; S.sel = null; paintBars(); draw(); queueSave(); say('New board ' + (S.cur + 1) + ' of ' + S.boards.length); }
  var pendingAct = null;
  function ask(msg, yes, fn) { commitEdit(); pendingAct = fn; $('#wbConfirmMsg').textContent = msg; $('#wbConfirmYes').textContent = yes; confirmEl.hidden = false; $('#wbConfirmNo').focus(); }
  function closeAsk() { confirmEl.hidden = true; pendingAct = null; }
  function askClear() { ask('Clear everything drawn, typed or added on this board?', 'Yes, clear it', function () { var b = board(); b.objs = []; S.sel = null; changed(); say('Board cleared. Undo brings it back.'); }); }
  function askDeleteBoard() {
    if (S.boards.length < 2) { askClear(); return; }
    ask('Delete board ' + (S.cur + 1) + ' of ' + S.boards.length + '?', 'Yes, delete it', function () {
      var wasLive = !!(S.boards[S.cur] && S.boards[S.cur].live);
      var keepLive = S.boards.some(function (x) { return x.live; });
      S.boards.splice(S.cur, 1); S.cur = Math.min(S.cur, S.boards.length - 1); S.sel = null;
      if (keepLive) pinLiveToFirst(true);
      paintBars(); draw(); queueSave();
      if (wasLive && window.MAAccounts && window.MAAccounts.api) {
        window.MAAccounts.api('wb-live-board-del', { board: 'main' }).then(function (r) {
          if (r && r.ok === false) say((r && r.message) || 'The board was removed here. The saved copy could not be deleted.', true);
          else say('Board deleted.');
        }, function () { say('Board deleted on this screen. The saved copy could not be reached.'); });
      } else say('Board deleted.');
    });
  }
  $('#wbConfirmYes').addEventListener('click', function () { var f = pendingAct; closeAsk(); if (f) f(); });
  $('#wbConfirmNo').addEventListener('click', closeAsk);

  /* ---------- background panel ---------- */
  function toggleBgPanel() { if (!bgPanel.hidden) { closeBg(); return; } renderBgPanel(); bgPanel.hidden = false; bgWait = true; paintBars(); }
  function closeBg() { bgPanel.hidden = true; bgWait = false; paintBars(); }
  function renderBgPanel() {
    var b = board(); bgPanel.textContent = '';
    bgPanel.appendChild(h('div', { class: 'wb-bgh' }, h('strong', { text: 'Board background' }), h('button', { type: 'button', class: 'tbtn sq', id: 'bgClose', 'aria-label': 'Close', title: 'Close', text: '✕', onclick: closeBg })));
    var row = h('div', { class: 'wb-bgrow', role: 'group', 'aria-label': 'Plain backgrounds' });
    BGS.forEach(function (x) { var sw = h('button', { type: 'button', class: 'tbtn wb-bgsw', id: 'bg-' + x[0], 'aria-pressed': String(b.bg === x[0]), onclick: function () { setBg(x[0]); } }, h('i', { class: 'bgp bgp-' + x[0] }), x[1]); row.appendChild(sw); });
    bgPanel.appendChild(row);
    bgPanel.appendChild(h('p', { class: 'wb-bgnote', text: b.bgImg ? 'Picture background. Your drawing, text and pictures sit on top.' : 'Or use a picture: choose one, or drop it on the board, or paste it (Ctrl+V) while this box is open.' }));
    var pr = h('div', { class: 'wb-bgrow' }, h('button', { type: 'button', class: 'tbtn primary', id: 'bgChoose', text: '📂 Choose a picture', onclick: function () { $('#wbBgFile').click(); } }));
    bgPanel.appendChild(pr);
    if (b.bgImg) {
      var fr = h('div', { class: 'wb-bgrow', role: 'group', 'aria-label': 'How the picture fits' }); FIT.forEach(function (f) { fr.appendChild(h('button', { type: 'button', class: 'tbtn', id: 'bgfit-' + f[0], 'aria-pressed': String(b.bgImg.fit === f[0]), title: { fit: 'Show the whole picture', fill: 'Cover the whole board (may crop)', center: 'Original size in the middle' }[f[0]], text: f[1], onclick: function () { setBgFit(f[0]); } })); });
      fr.appendChild(h('button', { type: 'button', class: 'tbtn warn', id: 'bgRemove', text: 'Remove picture', onclick: removeBgImg }));
      bgPanel.appendChild(fr);
    }
  }
  function setBg(k) { var b = board(); if (b.bg === k) return; b.bg = k; if (k === 'chalk' && S.color.toLowerCase() === '#111111') { S.color = '#FFFFFF'; savePrefs(); } else if (k !== 'chalk' && S.color.toLowerCase() === '#ffffff') { S.color = '#111111'; savePrefs(); } snapBoardText(b); changed(); renderBgPanel(); say('Background: ' + BGS.filter(function (x) { return x[0] === k; })[0][1]); }
  function setBgFit(f) { var b = board(); if (!b.bgImg || b.bgImg.fit === f) return; b.bgImg = { key: b.bgImg.key, fit: f }; changed(); renderBgPanel(); }
  function removeBgImg() { var b = board(); if (!b.bgImg) return; b.bgImg = null; changed(); renderBgPanel(); say('Picture background removed.'); }
  function setBgFromFile(file) {
    return prepImage(file).then(function (p) { var key = storeImage(p), b = board(); b.bgImg = { key: key, fit: (b.bgImg && b.bgImg.fit) || 'fit' }; changed(); if (!bgPanel.hidden) renderBgPanel(); say('Picture set as the background.'); }, picErr);
  }
  function picErr(e) { say(e && e.message === 'big' ? 'That picture is too big (40 MB is the most).' : e && e.message === 'type' ? 'That file is not a picture.' : 'Could not open that picture.', true); }

  /* ---------- pictures ---------- */
  function insertFile(file) {
    return prepImage(file).then(function (p) {
      var key = storeImage(p), k = Math.min(1, (BW * 0.6) / p.w, (BH * 0.7) / p.h), w = p.w * k, hh = p.h * k;
      var cx = (W / 2 - S.view.ox) / S.view.s, cy = (H / 2 - S.view.oy) / S.view.s; cx = Math.max(w / 2, Math.min(BW - w / 2, cx)); cy = Math.max(hh / 2, Math.min(BH - hh / 2, cy));
      var o = { t: 'image', id: uid(), key: key, x: cx - w / 2, y: cy - hh / 2, w: w, h: hh };
      board().objs.push(o); S.tool = 'select'; S.sel = o.id; changed(); say('Picture added. Drag it to move it, drag the round handle to resize it.');
    }, picErr);
  }
  function takeFiles(files, asBg) {
    var list = Array.prototype.filter.call(files || [], function (f) { return /^image\//.test(f.type || ''); });
    if (!list.length) { if (files && files.length) say('That is not a picture. Try a PNG, JPG, GIF or WebP file.', true); return; }
    if (asBg) { setBgFromFile(list[0]); return; }
    list.slice(0, 10).reduce(function (p, f) { return p.then(function () { return insertFile(f); }); }, Promise.resolve());
  }
  $('#wbFile').addEventListener('change', function (e) { takeFiles(e.target.files, false); e.target.value = ''; });
  $('#wbBgFile').addEventListener('change', function (e) { takeFiles(e.target.files, true); e.target.value = ''; });
  document.addEventListener('paste', function (e) {
    var cd = e.clipboardData; if (!cd) return; var files = []; if (cd.files && cd.files.length) files = Array.prototype.slice.call(cd.files); else if (cd.items) Array.prototype.forEach.call(cd.items, function (it) { if (it.kind === 'file') { var f = it.getAsFile(); if (f) files.push(f); } });
    var imgsOnly = files.filter(function (f) { return /^image\//.test(f.type || ''); });
    if (!imgsOnly.length) return; if (document.activeElement === edit && !imgsOnly.length) return;
    e.preventDefault(); if (editing) commitEdit(); takeFiles(imgsOnly, bgWait && !bgPanel.hidden);
  });
  var dragN = 0;
  function hasFiles(e) { var t = e.dataTransfer && e.dataTransfer.types; return t && Array.prototype.indexOf.call(t, 'Files') >= 0; }
  host.addEventListener('dragenter', function (e) { if (!hasFiles(e)) return; e.preventDefault(); dragN++; $('#wbDropMsg').textContent = bgWait && !bgPanel.hidden ? 'Drop it to use as the background' : 'Drop a picture to add it'; dropEl.hidden = false; });
  host.addEventListener('dragover', function (e) { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  host.addEventListener('dragleave', function (e) { if (!hasFiles(e)) return; dragN = Math.max(0, dragN - 1); if (!dragN) dropEl.hidden = true; });
  host.addEventListener('drop', function (e) { if (!hasFiles(e)) return; e.preventDefault(); dragN = 0; dropEl.hidden = true; takeFiles(e.dataTransfer.files, bgWait && !bgPanel.hidden); });

  /* ---------- text boxes ---------- */
  function placeEdit() {
    if (!editing) return; var o = editing.o, v = S.view, bg = board() && board().bg, L = layout(o, bg), fm, padT, padB;
    edit.style.left = (v.ox + o.x * v.s) + 'px'; edit.style.top = (v.oy + o.y * v.s) + 'px'; edit.style.width = (o.w * v.s) + 'px'; edit.style.fontSize = (o.fs * v.s) + 'px'; edit.style.color = o.color;
    if (paperStep(bg)) {
      fm = fontMetrics(o.fs);
      padT = (L.lh - LINED_LIFT) - (L.lh + fm.up - fm.dn) / 2;
      if (padT < 0) padT = 0;
      padB = Math.max(0, LINED_LIFT - fm.dn);
      edit.style.lineHeight = (L.lh * v.s) + 'px';
      edit.style.padding = (padT * v.s) + 'px ' + (PAD * v.s) + 'px ' + (padB * v.s) + 'px';
      edit.style.height = 'auto'; edit.style.height = Math.max(edit.scrollHeight, (L.lh + padT + padB) * v.s) + 'px';
    } else {
      edit.style.lineHeight = '1.25'; edit.style.padding = (PAD * v.s) + 'px';
      edit.style.height = 'auto'; edit.style.height = Math.max(edit.scrollHeight, o.fs * 1.25 * v.s + PAD * 2 * v.s) + 'px';
    }
  }
  function startEdit(o, isNew) {
    commitEdit(); editing = { o: o, isNew: isNew, before: o.text }; S.sel = isNew ? null : o.id; edit.value = o.text; edit.hidden = false; placeEdit(); draw();
    setTimeout(function () { try { edit.focus(); edit.setSelectionRange(edit.value.length, edit.value.length); } catch (e) { } }, 0);
  }
  function commitEdit() {
    if (!editing) return; var e = editing; editing = null; edit.hidden = true; var text = edit.value.replace(/\s+$/, ''), o = e.o;
    if (e.isNew) { if (text) { var c = clone(o); c.text = text; board().objs.push(c); S.sel = c.id; changed(); } else draw(); return; }
    var i = findObj(o.id); if (i < 0) { draw(); return; }
    if (!text) { board().objs.splice(i, 1); S.sel = null; changed(); return; }
    if (text !== e.before) { var c2 = clone(o); c2.text = text; board().objs[i] = c2; changed(); } else draw();
  }
  edit.addEventListener('input', function () { if (editing) { editing.o = Object.assign({}, editing.o); placeEdit(); } });
  edit.addEventListener('blur', function () { commitEdit(); });
  edit.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); commitEdit(); } e.stopPropagation(); });

  /* ---------- pointer input ---------- */
  var DRAWTOOLS = { pen: 1, hl: 1, erase: 1, line: 1, arrow: 1, rect: 1, ellipse: 1, text: 1 };
  function hitSel(pt, touch) {
    var so = selObj(); if (!so) return null; var hs = handles(so), r = (touch ? 24 : 15) / S.view.s;
    for (var i = 0; i < hs.length; i++) if (Math.hypot(pt.x - hs[i][0], pt.y - hs[i][1]) <= r) return hs[i][2]; return null;
  }
  function topAt(pt, tol) { var o = board().objs; for (var i = o.length - 1; i >= 0; i--) if (hit(o[i], pt.x, pt.y, tol)) return o[i]; return null; }
  function strokeColor() { return S.color; }
  function onDown(e) {
    if (e.pointerType === 'pen') lastPen = Date.now();
    if (e.pointerType === 'touch' && Date.now() - lastPen < 1500 && DRAWTOOLS[S.tool]) return;   // palm rejection while a pen is in use
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY, type: e.pointerType };
    try { cv.setPointerCapture(e.pointerId); } catch (x) { }
    var ids = Object.keys(ptrs);
    if (ids.length === 2) { cur = null; drag = null; pend = null; var a = ptrs[ids[0]], b = ptrs[ids[1]], r = cv.getBoundingClientRect(); pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: S.view.s, cx: (a.x + b.x) / 2 - r.left, cy: (a.y + b.y) / 2 - r.top, ox: S.view.ox, oy: S.view.oy }; draw(); return; }
    if (ids.length > 2) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    e.preventDefault(); if (editing) commitEdit(); if (!bgPanel.hidden && !bgWait) closeBg();
    var pt = toBoard(e);
    if (S.tool === 'hand' || space || e.button === 1) { drag = { mode: 'pan', x: e.clientX, y: e.clientY, ox: S.view.ox, oy: S.view.oy }; cv.style.cursor = 'grabbing'; return; }
    var t = S.tool;
    if (t === 'pen' || t === 'hl' || (t === 'erase' && S.eraser === 'pixel')) {
      var kind = t === 'erase' ? 'erase' : t, w = t === 'erase' ? SIZES.er[S.idx.er][1] : SIZES[t][S.idx[t]][1];
      cur = { id: pointerId(e), draw: { t: 'stroke', id: uid(), kind: kind, color: strokeColor(), w: w, pts: [ptWithPress(e, pt)] } }; draw(); return;
    }
    if (t === 'erase') { cur = { id: pointerId(e), erase: true, removed: false }; eraseAt(pt); return; }
    if (t === 'line' || t === 'arrow' || t === 'rect' || t === 'ellipse') { cur = { id: pointerId(e), draw: { t: 'shape', id: uid(), kind: t, color: strokeColor(), w: SIZES.pen[S.idx.pen][1], x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y } }; return; }
    if (t === 'text') { var ex = topAt(pt, 4 / S.view.s); if (ex && ex.t === 'text') { startEdit(ex, false); return; } pend = { x: pt.x, y: pt.y, sx: e.clientX, sy: e.clientY, x2: pt.x, y2: pt.y, id: pointerId(e) }; return; }
    if (t === 'select') {
      var hd = hitSel(pt, e.pointerType === 'touch'), so = selObj();
      if (hd && so) { var c = clone(so); replaceObj(c); drag = { mode: hd, o: c, orig: so, start: pt, ratio: so.t === 'image' ? so.h / so.w : 0, moved: false }; return; }
      var o = topAt(pt, 8 / S.view.s);
      if (o) { var wasSel = S.sel === o.id; S.sel = o.id; var c2 = clone(o); replaceObj(c2); drag = { mode: 'move', o: c2, orig: o, start: pt, moved: false, wasSel: wasSel, t0: Date.now() }; paintBars(); draw(); }
      else { S.sel = null; paintBars(); draw(); }
    }
  }
  function pointerId(e) { return e.pointerId; }
  /* Apple Pencil: pointer events already drive the stroke; pressure (0..1) is kept when the pen reports it (fingers and the mouse stay a plain [x, y]). */
  function ptWithPress(e, pt) { return (e.pointerType === 'pen' && typeof e.pressure === 'number' && e.pressure > 0) ? [pt.x, pt.y, e.pressure] : [pt.x, pt.y]; }
  function eraseAt(pt) {
    var b = board(), r = SIZES.er[S.idx.er][1] / 2 / 1.0, keep = b.objs.filter(function (o) { return !((o.t === 'stroke' || o.t === 'shape') && hit(o, pt.x, pt.y, r * 0.5)); });
    if (keep.length !== b.objs.length) { b.objs = keep; if (S.sel && findObj(S.sel) < 0) S.sel = null; cur.removed = true; draw(); }
  }
  function onMove(e) {
    var p = ptrs[e.pointerId]; if (p) { p.x = e.clientX; p.y = e.clientY; }
    if (pinch) { var ids = Object.keys(ptrs); if (ids.length >= 2) { var a = ptrs[ids[0]], b = ptrs[ids[1]], r = cv.getBoundingClientRect(), d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top, ns = Math.max(0.1, Math.min(6, pinch.s * d / pinch.d)), k = ns / pinch.s; S.view.s = ns; S.view.ox = cx - (pinch.cx - pinch.ox) * k; S.view.oy = cy - (pinch.cy - pinch.oy) * k; S.fitMode = false; placeEdit(); draw(); } return; }
    if (!p) return;
    if (drag && drag.mode === 'pan') { S.view.ox = drag.ox + (e.clientX - drag.x); S.view.oy = drag.oy + (e.clientY - drag.y); S.fitMode = false; placeEdit(); draw(); return; }
    var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null; if (!evs || !evs.length) evs = [e];
    if (cur && cur.erase) { evs.forEach(function (ev) { eraseAt(toBoard(ev)); }); return; }
    if (cur && cur.draw) {
      var d0 = cur.draw;
      if (d0.t === 'stroke') { var minD = 1 / S.view.s; evs.forEach(function (ev) { var q = toBoard(ev), l = d0.pts[d0.pts.length - 1]; if (Math.hypot(q.x - l[0], q.y - l[1]) >= minD) d0.pts.push(ptWithPress(ev, q)); }); }
      else { var q2 = toBoard(e); if (e.shiftKey) { var dx = q2.x - d0.x1, dy = q2.y - d0.y1; if (d0.kind === 'line' || d0.kind === 'arrow') { var ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(dx, dy); q2 = { x: d0.x1 + Math.cos(ang) * len, y: d0.y1 + Math.sin(ang) * len }; } else { var m = Math.max(Math.abs(dx), Math.abs(dy)); q2 = { x: d0.x1 + Math.sign(dx || 1) * m, y: d0.y1 + Math.sign(dy || 1) * m }; } } d0.x2 = q2.x; d0.y2 = q2.y; }
      draw(); return;
    }
    if (pend) { var q3 = toBoard(e); pend.x2 = q3.x; pend.y2 = q3.y; return; }
    if (drag && drag.o) {
      var pt = toBoard(e), dx2 = pt.x - drag.start.x, dy2 = pt.y - drag.start.y, o = drag.orig;
      if (!drag.moved && Math.hypot(dx2, dy2) * S.view.s < 3) return; drag.moved = true; var c;
      if (drag.mode === 'move') { c = moved(o, dx2, dy2); if (c.t === 'text') snapText(c, board().bg); }
      else if (drag.mode === 'rs') { c = clone(o); if (o.t === 'image') { var nw = Math.max(40, o.w + dx2); c.w = nw; c.h = nw * drag.ratio; } else { c.w = Math.max(80, o.w + dx2); if (c.t === 'text' && board().bg === 'grid') c.w = Math.max(GRID_STEP, gridSnap(c.w, BW - c.x - 8)); if (c.t === 'text') snapText(c, board().bg); } }
      else { c = clone(o); if (drag.mode === 'p1') { c.x1 = pt.x; c.y1 = pt.y; } else { c.x2 = pt.x; c.y2 = pt.y; } }
      drag.o = c; replaceObj(c); draw();
    }
  }
  function onUp(e) {
    var had = ptrs[e.pointerId]; delete ptrs[e.pointerId]; try { cv.releasePointerCapture(e.pointerId); } catch (x) { }
    if (pinch) { if (Object.keys(ptrs).length < 2) pinch = null; return; }
    if (!had) return;
    if (drag && drag.mode === 'pan') { drag = null; paintBars(); return; }
    if (cur && cur.erase) { var rm = cur.removed; cur = null; if (rm) { pushHist(board()); queueSave(); paintBars(); } return; }
    if (cur && cur.draw) {
      var d0 = cur.draw; cur = null;
      if (d0.t === 'stroke') { if (d0.pts.length === 1) d0.pts.push([d0.pts[0][0] + 0.01, d0.pts[0][1]]); board().objs.push(d0); changed(); }
      else if (Math.hypot(d0.x2 - d0.x1, d0.y2 - d0.y1) * S.view.s >= 4) { board().objs.push(d0); changed(); } else draw();
      return;
    }
    if (pend) {
      var pe = pend; pend = null; var fs = SIZES.text[S.idx.text][1], bg = board().bg, lh0 = textLineHeight(bg, fs);
      var dragged = Math.hypot(e.clientX - pe.sx, e.clientY - pe.sy) > 30, x = dragged ? Math.min(pe.x, pe.x2) : pe.x, wd = dragged ? Math.abs(pe.x2 - pe.x) : Math.min(640, BW - pe.x - 20);
      var y = dragged ? Math.min(pe.y, pe.y2) : (bg === 'lined' ? linedRule(pe.y) - lh0 : bg === 'grid' ? pe.y : pe.y - fs * 0.6);
      var to = { t: 'text', id: uid(), x: Math.max(0, x), y: Math.max(0, y), w: Math.max(160, wd), text: '', fs: fs, color: S.color };
      snapText(to, bg);
      if (to.w > BW - to.x - 8) to.w = Math.max(160, BW - to.x - 8);
      startEdit(to, true); return;
    }
    if (drag && drag.o) {
      var dg = drag; drag = null;
      if (dg.moved) { changed(); }
      else { replaceObj(dg.orig); if (dg.mode === 'move' && dg.wasSel && dg.orig.t === 'text') startEdit(dg.orig, false); else draw(); }
    }
  }
  function onCancel(e) { delete ptrs[e.pointerId]; pinch = Object.keys(ptrs).length >= 2 ? pinch : null; if (cur) { cur = null; } if (pend) pend = null; if (drag && drag.o) { replaceObj(drag.orig); } drag = null; draw(); }
  cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onCancel);
  cv.addEventListener('lostpointercapture', function (e) { if (ptrs[e.pointerId] && (cur || drag || pend)) onUp(e); });
  cv.addEventListener('dblclick', function (e) { if (S.tool !== 'select') return; var o = topAt(toBoard(e), 6 / S.view.s); if (o && o.t === 'text') startEdit(o, false); });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  cv.addEventListener('wheel', function (e) { e.preventDefault(); var r = cv.getBoundingClientRect(); if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top); else { S.view.ox -= e.deltaX; S.view.oy -= e.deltaY; S.fitMode = false; placeEdit(); draw(); } }, { passive: false });

  /* ---------- keyboard ---------- */
  document.addEventListener('keydown', function (e) {
    var tag = (document.activeElement && document.activeElement.tagName) || ''; var typing = /INPUT|TEXTAREA|SELECT/.test(tag);
    if (e.key === 'Escape') {
      if (!confirmEl.hidden) { closeAsk(); return; } if (!bgPanel.hidden) { closeBg(); return; } if (S.present) { exitPresent(); return; } if (S.sel) { S.sel = null; paintBars(); draw(); } return;
    }
    if (typing) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) { var k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); } return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { if (S.sel) { e.preventDefault(); deleteSel(); } return; }
    if (e.key === ' ' && !space) { if (/BUTTON/.test(tag)) return; space = true; e.preventDefault(); cv.style.cursor = 'grab'; }
  });
  document.addEventListener('keyup', function (e) { if (e.key === ' ' && space) { space = false; paintBars(); } });

  /* ---------- download PNG ---------- */
  function exportCanvas() { var c = document.createElement('canvas'); c.width = BW; c.height = BH; var x = c.getContext('2d'); drawBoardTo(x, board(), null, null); return c; }
  function waitImgs() { var b = board(), keys = b.objs.filter(function (o) { return o.t === 'image'; }).map(function (o) { return o.key; }); if (b.bgImg) keys.push(b.bgImg.key); keys.forEach(needImg); return new Promise(function (res) { var n = 0; (function chk() { var pending = keys.some(function (k) { return !imgs[k]; }); if (!pending || n++ > 40) res(); else setTimeout(chk, 50); })(); }); }
  function downloadPng() {
    commitEdit(); waitImgs().then(function () {
      exportCanvas().toBlob(function (blob) {
        if (!blob) { say('Could not make the picture.', true); return; }
        var a = h('a', { href: URL.createObjectURL(blob), download: 'whiteboard-board-' + (S.cur + 1) + '.png' }); document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800); say('Board ' + (S.cur + 1) + ' downloaded as a picture.');
      }, 'image/png');
    });
  }
  $('#wbPng').addEventListener('click', downloadPng);

  /* ---------- present mode (same behavior as the dashboard's Present) ---------- */
  var wake;
  var liveHome = null;
  function placeLive(on) {
    var box = $('#wbLiveBox'); if (!box) return;
    if (on) {
      if (!liveHome) liveHome = box.parentNode;
      if (box.parentNode !== stage) stage.appendChild(box);
    } else if (liveHome && box.parentNode !== liveHome) {
      liveHome.insertBefore(box, liveHome.firstChild);
    }
  }
  function setPresent(on) {
    var was = S.present;
    S.present = on; document.body.classList.toggle('present', on); document.body.classList.toggle('wb-present', on); stage.classList.toggle('wb-bar-hidden', on && S.barHidden); $('#wbBarShow').hidden = !(on && S.barHidden);
    var pb = $('#wbPresent'); pb.setAttribute('aria-pressed', on ? 'true' : 'false'); pb.textContent = on ? 'Exit present' : '▶ Present'; $('#wbExit').hidden = !on;
    placeLive(on); placeLegal();
    if (was !== on) { closeAsk(); closeBg(); }
    try { if (on && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { wake = l; }).catch(function () { }); if (!on && wake) { wake.release(); wake = null; } } catch (e) { }
    setTimeout(function () { resize(); fit(); }, 30); setTimeout(function () { resize(); fit(); }, 400);
  }
  /* opts.silent: open Present without requesting full screen or moving focus (used when the page starts in Present). Esc and Exit still leave it; focus is not trapped. */
  function enterPresent(opts) {
    commitEdit(); setPresent(true);
    if (!(opts && opts.silent)) {
      var el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
      if (rq) { try { var p = rq.call(el); if (p && p.catch) p.catch(function () { }); } catch (e) { } }
      $('#wbExit').focus();
    }
  }
  function exitPresent() { commitEdit(); setPresent(false); if (document.fullscreenElement || document.webkitFullscreenElement) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { } } if ($('#wbPresent')) $('#wbPresent').focus(); }
  $('#wbPresent').addEventListener('click', function () { S.present ? exitPresent() : enterPresent(); });
  $('#wbExit').addEventListener('click', exitPresent);
  /* The browser's own Esc (or a swipe) can leave full screen without any keydown reaching the page: leave Present too and give focus back to the Present button. */
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && !document.webkitFullscreenElement && S.present) { setPresent(false); if ($('#wbPresent')) $('#wbPresent').focus(); } });
  window.addEventListener('resize', function () { resize(); });
  if (window.ResizeObserver) new ResizeObserver(function () { var r = host.getBoundingClientRect(); if (Math.round(r.width) !== W || Math.round(r.height) !== H) resize(); }).observe(host);

  /* ---------- start ---------- */
  var MAWB = window.MAWB = {
    state: function () { var b = board(); return { tool: S.tool, color: S.color, board: S.cur, boards: S.boards.length, bg: b.bg, bgImg: b.bgImg, sel: S.sel, present: S.present, scale: S.view.s, editing: !!editing, objs: b.objs.map(function (o) { return { t: o.t, kind: o.kind, id: o.id, text: o.text, x: o.x, y: o.y, w: o.w, h: o.h, fs: o.fs, color: o.color, n: o.pts ? o.pts.length : undefined, press: !!(o.pts && o.pts.some(function (pt) { return pt.length > 2; })), lw: o.t === 'stroke' || o.t === 'shape' ? o.w : undefined, x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2 }; }) }; },
    toScreen: toScreen, BW: BW, BH: BH, saveNow: saveNow, lastSave: 0, ready: false, enterPresent: enterPresent, exitPresent: exitPresent, placePresentChrome: placePresentChrome,
    paper: { stepLined: LINED_STEP, first: LINED_FIRST, margin: LINED_MARGIN, lift: LINED_LIFT, stepGrid: GRID_STEP, holes: HOLES, holeR: HOLE_R },
    textLayout: function (id) {
      var b = board(), o = null, i; if (!b) return null;
      for (i = 0; i < b.objs.length; i++) if (b.objs[i].id === id || (id == null && b.objs[i].t === 'text')) { if (b.objs[i].t === 'text') o = b.objs[i]; if (b.objs[i].id === id) break; }
      return o ? textMetrics(o, b.bg) : null;
    },
    exportCanvas: exportCanvas,
    pixel: function (x, y) { var c = exportCanvas(), d = c.getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data; return [d[0], d[1], d[2], d[3]]; },
    hist: function () { var b = board(); return { i: b.hi, n: b.hist.length }; }
  };
  /* Hooks for the Live whiteboard (js/tool-whiteboard-live.js, Premium, signed-in copies only). The Live board is always
     Board 1 (the first page, b.live): what is drawn there is sent to the other devices on the same account, and what they draw lands there. */
  /* If an older save marked a later page Live, that page becomes Board 1 so the drawings stay with the Live toggle. */
  function pinLiveToFirst(force) {
    var at = -1, i;
    for (i = 0; i < S.boards.length; i++) if (S.boards[i].live) { at = i; break; }
    if (at < 0 && force) at = 0;
    if (at > 0) {
      var lb = S.boards.splice(at, 1)[0];
      S.boards.unshift(lb);
      if (S.cur === at) S.cur = 0;
      else if (S.cur < at) S.cur++;
      at = 0;
    }
    for (i = 0; i < S.boards.length; i++) { if (i === at && at >= 0) S.boards[i].live = true; else if (S.boards[i].live) delete S.boards[i].live; }
    return at >= 0 ? S.boards[0] : null;
  }
  MAWB.liveApi = {
    idle: function () { return S.ready && !cur && !drag && !pend && !editing && !pinch; },
    liveBoard: function () { return S.boards[0] && S.boards[0].live ? S.boards[0] : null; },
    isCurrent: function (b) { return board() === b; },
    /* Live is always Board 1 (the first page), shown on screen, with the existing Live toggle. */
    ensure: function () {
      if (!S.ready) return null; commitEdit();
      var lb = pinLiveToFirst(true);
      if (S.cur !== 0) { S.cur = 0; S.sel = null; }
      paintBars(); draw(); queueSave(); return lb;
    },
    /* apply changes that came from another device: fn edits b.objs / b.bg; one undo step; never sent back */
    apply: function (b, fn) {
      fn(b); if (S.sel && b === board() && findObj(S.sel) < 0) S.sel = null;
      quietHist = true; try { pushHist(b); } finally { quietHist = false; }
      queueSave(); paintBars(); draw();
    },
    clean: function (o) { return cleanObj(o); },
    say: function (t, bad) { say(t, bad); },
    count: function (b) { return (b || board()).objs.length; },
    /* pictures: the stored Blob for a key (to send it), whether a key is drawable here, and adding one that came from another device */
    imageBlob: function (key) { return kv('img', 'readonly', function (st) { return st.get(key); }).then(function (b) { return b || null; }, function () { return null; }); },
    hasImage: function (key) { return !!(imgs[key] && imgs[key].img); },
    addImage: function (key, blob) {
      return decode(blob).then(function (d) {
        var dm = dimsOf(d); imgs[key] = { img: d, w: dm.w, h: dm.h }; delete loading[key];
        kv('img', 'readwrite', function (st) { return st.put(blob, key); }).catch(function () { });
        draw(); return true;
      });
    }
  };
  buildBars(); paintBars();
  function boot(rec) {
    try { if (rec && Array.isArray(rec.boards) && rec.boards.length) { S.boards = rec.boards.slice(0, MAXBOARDS).map(cleanBoard); S.cur = Math.max(0, Math.min(S.boards.length - 1, rec.cur | 0)); } } catch (e) { S.boards = []; }
    if (!S.boards.length) { S.boards = [newBoard()]; S.cur = 0; }
    pinLiveToFirst(false);
    S.boards.forEach(snapBoardText);
    S.ready = true; MAWB.ready = true; enterPresent({ silent: true }); resize(); paintBars(); draw();
    // forget pictures no board uses any more (done once per visit, never while undo history could still need them)
    var used = {}; S.boards.forEach(function (b) { if (b.bgImg) used[b.bgImg.key] = 1; b.objs.forEach(function (o) { if (o.t === 'image') used[o.key] = 1; }); });
    kv('img', 'readonly', function (st) { return st.getAllKeys(); }).then(function (keys) { var dead = (keys || []).filter(function (k) { return !used[k]; }); if (dead.length) kv('img', 'readwrite', function (st) { dead.forEach(function (k) { st.delete(k); }); return null; }).catch(function () { }); }).catch(function () { });
  }
  resize();
  idb().then(function () { return kv('kv', 'readonly', function (st) { return st.get('state'); }); }).then(boot, function () { idbOk = false; saveEl.textContent = 'Saving is off here (private window).'; boot(null); });
})();

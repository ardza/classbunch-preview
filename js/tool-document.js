/* Document tool: open a picture, PDF, Word (.docx) or text file, write on it, then print or download. Runs entirely in this browser.
   Pictures and PDFs get a markup layer (text boxes, pen, highlighter, shapes, eraser). Word and text files open as an editable page.
   Libraries (bundled in js/vendor/, loaded only when needed): PDF.js (Apache-2.0) for PDF pages, Mammoth (BSD-2-Clause) for .docx.
   Autosave: IndexedDB (database "ma-document"). Test hook: window.MADoc. */
(function () {
  'use strict';
  var SRC = document.currentScript ? document.currentScript.src : location.href;
  var VENDOR = new URL('vendor/', SRC).href;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function h(tag, attrs) {
    var e = document.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) { var v = attrs[k]; if (v === false || v == null) return; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null || c === false) continue; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
    return e;
  }
  var stage = $('#stage'), scroll = $('#scroll'), sheet = $('#sheet'), paper = $('#paper'), msg = $('#docMsg'), saveEl = $('#docSave');
  var COLORS = [['Red', '#D92B1B'], ['Orange', '#E8730C'], ['Yellow', '#F2C200'], ['Green', '#2E9E5E'], ['Blue', '#1B4FD8'], ['Purple', '#7B3FA8'], ['Black', '#111111'], ['White', '#FFFFFF']];
  var WIDTHS = [['Thin', 3], ['Medium', 7], ['Thick', 14]];
  var TOOLS = [['select', '☝', 'Move'], ['text', 'A', 'Text'], ['pen', '✎', 'Pen'], ['hl', '▮', 'Highlight'], ['rect', '▭', 'Box'], ['oval', '◯', 'Oval'], ['line', '╱', 'Line'], ['erase', '⌫', 'Eraser']];
  var FONT_SIZES = [16, 20, 24, 28, 32, 36, 44, 54, 64, 80];
  var MAXBYTES = 80 * 1024 * 1024;

  var S = { kind: 'none', name: '', mime: '', buf: null, pages: [], page: 0, zoom: 1, fit: 'width', tool: 'select', color: '#D92B1B', wi: 1, hist: [], hi: -1, sel: null, baseFs: 28, token: 0, restored: false, tfit: false };
  var pres = { on: false, opener: null, prev: null, wake: null, gen: 0, fsSeen: false, fsPromise: false, fsSeenTimer: 0, pendingLeaveGen: null };   // Present mode state (see the Present section)
  var nextId = 1;
  function say(t, bad) { msg.textContent = t || ''; msg.classList.toggle('bad', !!bad); if (t) { var a = $('#announce'); if (a) a.textContent = t; } }
  function setKind(k) { S.kind = k; stage.setAttribute('data-kind', k); document.body.setAttribute('data-doc', k); }
  function unitOf(p) { return p.W / 816; }

  /* ---------- IndexedDB autosave ---------- */
  var DB = 'ma-document', saveT = 0, dbp = null;
  function idb() { if (dbp) return dbp; dbp = new Promise(function (res, rej) { try { var r = indexedDB.open(DB, 1); r.onupgradeneeded = function () { r.result.createObjectStore('kv'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; } catch (e) { rej(e); } }); return dbp; }
  function kv(mode, fn) { return idb().then(function (db) { return new Promise(function (res, rej) { var tx = db.transaction('kv', mode), st = tx.objectStore('kv'), rq = fn(st); tx.oncomplete = function () { res(rq && rq.result); }; tx.onerror = tx.onabort = function () { rej(tx.error); }; }); }); }
  function queueSave() { saveEl.textContent = 'Saving…'; clearTimeout(saveT); saveT = setTimeout(saveNow, 700); }
  function saveNow() {
    saveT = 0; if (S.kind === 'none') return Promise.resolve();
    var rec = { kind: S.kind, name: S.name, mime: S.mime, saved: Date.now(), page: S.page };
    if (S.kind === 'text') { rec.html = paper.innerHTML; rec.fs = S.baseFs; } else { rec.buf = S.buf; rec.marks = snap(); }
    return kv('readwrite', function (st) { return st.put(rec, 'current'); }).then(function () { saveEl.textContent = 'Saved on this computer ✓'; MADoc.lastSave = Date.now(); }, function () { saveEl.textContent = 'Could not save here (private window or full disk).'; });
  }
  function clearSaved() { return kv('readwrite', function (st) { return st.delete('current'); }).catch(function () {}); }
  window.addEventListener('pagehide', function () { if (saveT) saveNow(); });

  /* ---------- libraries ---------- */
  var pdfLib = null, mamLib = null;
  function loadPdf() { return pdfLib || (pdfLib = import(VENDOR + 'pdf.min.js?v=44').then(function (m) { m.GlobalWorkerOptions.workerSrc = VENDOR + 'pdf.worker.min.js?v=44'; return m; })); }
  function loadMammoth() { return mamLib || (mamLib = new Promise(function (res, rej) { if (window.mammoth) return res(window.mammoth); var s = document.createElement('script'); s.src = VENDOR + 'mammoth.browser.min.js?v=44'; s.onload = function () { res(window.mammoth); }; s.onerror = function () { rej(new Error('mammoth')); }; document.head.appendChild(s); })); }

  /* ---------- safe HTML for the text page ---------- */
  var OKTAGS = { P: 1, DIV: 1, SPAN: 1, BR: 1, B: 1, I: 1, U: 1, STRONG: 1, EM: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, UL: 1, OL: 1, LI: 1, BLOCKQUOTE: 1, TABLE: 1, THEAD: 1, TBODY: 1, TFOOT: 1, TR: 1, TD: 1, TH: 1, IMG: 1, SUB: 1, SUP: 1, S: 1, STRIKE: 1, CODE: 1, PRE: 1, HR: 1, MARK: 1 };
  var DROP = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, LINK: 1, META: 1, HEAD: 1, TITLE: 1, NOSCRIPT: 1, TEMPLATE: 1, SVG: 1, MATH: 1, FORM: 1, INPUT: 1, BUTTON: 1, TEXTAREA: 1, SELECT: 1 };
  var OKCSS = { 'color': 1, 'background-color': 1, 'font-size': 1, 'font-weight': 1, 'font-style': 1, 'text-decoration': 1, 'text-align': 1, 'text-decoration-line': 1 };
  function cleanStyle(t) { return String(t || '').split(';').map(function (d) { var i = d.indexOf(':'); if (i < 0) return ''; var p = d.slice(0, i).trim().toLowerCase(), v = d.slice(i + 1).trim(); return OKCSS[p] && /^[#\w\s%.,()-]+$/.test(v) && !/expression|url|import/i.test(v) ? p + ':' + v : ''; }).filter(Boolean).join(';'); }
  function cleanNode(src, dst) {
    Array.prototype.forEach.call(src.childNodes, function (n) {
      if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); return; }
      if (n.nodeType !== 1) return; var tn = n.tagName.toUpperCase(); if (DROP[tn]) return;
      if (!OKTAGS[tn]) { cleanNode(n, dst); return; }
      var e = document.createElement(tn.toLowerCase());
      if (tn === 'IMG') { var sr = n.getAttribute('src') || ''; if (!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(sr)) return; e.setAttribute('src', sr); e.setAttribute('alt', (n.getAttribute('alt') || '').slice(0, 200)); }
      if (tn === 'TD' || tn === 'TH') { ['colspan', 'rowspan'].forEach(function (a) { var v = parseInt(n.getAttribute(a), 10); if (v > 1 && v < 50) e.setAttribute(a, v); }); }
      var st = cleanStyle(n.getAttribute('style')); if (st) e.setAttribute('style', st);
      cleanNode(n, e); dst.appendChild(e);
    });
  }
  function sanitize(html) { var doc = new DOMParser().parseFromString(String(html), 'text/html'), box = document.createElement('div'); cleanNode(doc.body, box); return box.innerHTML; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function textToHtml(t) {
    var out = [], list = null; String(t).replace(/\r/g, '').split('\n').forEach(function (ln) {
      var m;
      if ((m = /^\s*[-*•]\s+(.*)$/.exec(ln))) { if (!list) { list = []; } list.push('<li>' + esc(m[1]) + '</li>'); return; }
      if (list) { out.push('<ul>' + list.join('') + '</ul>'); list = null; }
      if ((m = /^(#{1,3})\s+(.*)$/.exec(ln))) out.push('<h' + (m[1].length + 1) + '>' + esc(m[2]) + '</h' + (m[1].length + 1) + '>');
      else if (!ln.trim()) out.push('<p><br></p>'); else out.push('<p>' + esc(ln) + '</p>');
    }); if (list) out.push('<ul>' + list.join('') + '</ul>'); return out.join('');
  }

  /* ---------- opening files ---------- */
  function ext(n) { var m = /\.([a-z0-9]+)$/i.exec(n || ''); return m ? m[1].toLowerCase() : ''; }
  function openFile(file, force) {
    if (!file) return Promise.resolve();
    var e = ext(file.name), t = (file.type || '').toLowerCase(), kind = null;
    if (/^image\/(png|jpeg|gif|webp)$/.test(t) || /^(png|jpe?g|gif|webp)$/.test(e)) kind = 'image';
    else if (t === 'application/pdf' || e === 'pdf') kind = 'pdf';
    else if (e === 'docx' || /wordprocessingml/.test(t)) kind = 'docx';
    else if (/^(txt|md|markdown|text)$/.test(e) || t === 'text/plain' || t === 'text/markdown') kind = 'txt';
    if (!kind) { say('I can’t open “' + file.name + '”. This tool opens pictures (PNG, JPG, GIF, WebP), PDF, Word .docx and plain text. For an older .doc or a slide show, save it as a PDF first.', true); return Promise.resolve(); }
    if (file.size > MAXBYTES) { say('That file is too big (' + Math.round(file.size / 1048576) + ' MB). The most this page opens is 80 MB.', true); return Promise.resolve(); }
    if (S.kind !== 'none' && !force) return askReplace(file);
    say('Opening ' + file.name + '…');
    return file.arrayBuffer().then(function (buf) { return openBuffer(kind, file.name, file.type, buf, null); }).catch(function (err) { say('Sorry, that file could not be opened (' + (err && err.message ? err.message : 'unknown problem') + ').', true); });
  }
  function askReplace(file) { ask('Replace the document you have open with “' + file.name + '”? Download your work first if you want to keep it.', 'Yes, open the new file', function () { openFile(file, true); }); }
  function openBuffer(kind, name, mime, buf, marks, restore) {
    var tok = ++S.token; S.buf = null; S.sel = null;
    if (kind === 'txt') { return finishText(name, textToHtml(new TextDecoder('utf-8').decode(buf)), 'text/plain', restore); }
    if (kind === 'docx') return loadMammoth().then(function (m) { return m.convertToHtml({ arrayBuffer: buf.slice(0) }); }).then(function (r) { if (tok !== S.token) return; return finishText(name, sanitize(r.value) || '<p><br></p>', mime, restore); });
    if (kind === 'image') return decodeImage(buf, mime).then(function (cv) { if (tok !== S.token) return; startPages(kind, name, mime, buf, [mkPage(cv)], marks, restore); });
    if (kind === 'pdf') return loadPdf().then(function (lib) { return lib.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise; }).then(function (pdf) {
      var pages = [], chain = Promise.resolve(); for (var i = 1; i <= pdf.numPages; i++) (function (n) { chain = chain.then(function () { return pdf.getPage(n).then(function (pg) { var vp = pg.getViewport({ scale: 4 / 3 }); pages.push({ W: Math.round(vp.width), H: Math.round(vp.height), marks: [], pdfPage: pg, bmp: null }); }); }); })(i);
      return chain.then(function () { if (tok !== S.token) return; S.pdf = pdf; startPages('pdf', name, mime, buf, pages, marks, restore); });
    });
  }
  function mkPage(cv) { return { W: cv.width, H: cv.height, marks: [], bmp: cv }; }
  function decodeImage(buf, mime) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(new Blob([buf], { type: mime || 'image/png' })), im = new Image();
      im.onload = function () { var w = im.naturalWidth, hh = im.naturalHeight, k = Math.min(1, 4096 / Math.max(w, hh)); var cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(hh * k)); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); res(cv); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('not a picture')); }; im.src = url;
    });
  }
  function startPages(kind, name, mime, buf, pages, marks, restore) {
    S.name = name; S.mime = mime; S.buf = buf; S.pages = pages; S.page = 0; S.hist = []; S.hi = -1; S.fit = 'width'; S.zoom = 1; S.tool = 'select';
    if (marks) { try { var m = JSON.parse(marks); pages.forEach(function (p, i) { p.marks = Array.isArray(m[i]) ? m[i] : []; }); } catch (e) {} }
    pages.forEach(function (p) { p.marks.forEach(function (mk) { if (mk.id >= nextId) nextId = mk.id + 1; }); });
    setKind(kind); paper.hidden = true; $('#drop').hidden = true; sheet.hidden = false; buildBars(); histPush(true); showPage(0);
    say(restore ? 'Welcome back: your last document was restored. “New document” starts fresh.' : (kind === 'pdf' ? name + ' opened (' + pages.length + (pages.length === 1 ? ' page' : ' pages') + ').' : name + ' opened.')); S.restored = !!restore; if (!restore) queueSave(); else saveEl.textContent = 'Saved on this computer ✓';
  }
  function finishText(name, html, mime, restore, fs) {
    S.name = name; S.mime = mime; S.pages = []; S.hist = []; S.hi = -1; S.baseFs = fs || 28; setKind('text'); sheet.hidden = true; $('#drop').hidden = true; paper.hidden = false;
    paper.innerHTML = html; paper.style.setProperty('--docfs', S.baseFs + 'px'); buildBars(); updateSizeOut(); paper.focus(); say(restore ? 'Welcome back: your last document was restored. “New document” starts fresh.' : name + ' opened. Click on the page to type.'); S.restored = !!restore; if (!restore) queueSave(); else saveEl.textContent = 'Saved on this computer ✓'; scroll.scrollTop = 0;
  }
  function blank() { if (S.kind !== 'none') return; finishText('Untitled.txt', '<p><br></p>', 'text/html'); queueSave(); }

  /* ---------- confirm banner ---------- */
  var onYes = null;
  function ask(text, yesLabel, fn) { $('#dcMsg').textContent = text; $('#dcYes').textContent = yesLabel || 'Yes'; onYes = fn; $('#docConfirm').hidden = false; $('#dcNo').focus(); }
  $('#dcYes').addEventListener('click', function () { var f = onYes; onYes = null; $('#docConfirm').hidden = true; if (f) f(); });
  $('#dcNo').addEventListener('click', function () { onYes = null; $('#docConfirm').hidden = true; });
  $('#newBtn').addEventListener('click', function () { ask('Start a new document? This clears the one you have open. Download it first if you want to keep it.', 'Yes, new document', newDoc); });
  function newDoc() {
    S.token++; clearTimeout(saveT); saveT = 0; S.buf = null; S.pdf = null; S.pages = []; S.hist = []; S.hi = -1; S.sel = null; S.name = ''; setKind('none'); sheet.hidden = true; sheet.textContent = ''; paper.hidden = true; paper.innerHTML = ''; $('#drop').hidden = false; saveEl.textContent = ''; say('Ready for a new document.'); clearSaved();
  }

  /* ---------- toolbars ---------- */
  var tbtn = function (id, text, label, fn, extra) { return h('button', { type: 'button', class: 'tbtn' + (extra ? ' ' + extra : ''), id: id, 'aria-label': label || null, title: label || null, onclick: fn }, text); };
  var keepSel = function (b) { b.addEventListener('mousedown', function (e) { e.preventDefault(); }); return b; };
  function buildBars() {
    var bt = $('#barTools'), bv = $('#barView'), tx = $('#barText'); bt.textContent = ''; bv.textContent = ''; tx.textContent = '';
    TOOLS.forEach(function (t) { bt.append(h('button', { type: 'button', class: 'tbtn doc-tool', 'data-tool': t[0], 'aria-pressed': String(S.tool === t[0]), onclick: function () { setTool(t[0]); } }, h('span', { class: 'ti', 'aria-hidden': 'true', text: t[1] }), ' ' + t[2])); });
    bt.append(h('span', { class: 'doc-sep' }));
    var cs = h('span', { class: 'doc-colors', role: 'group', 'aria-label': 'Color' });
    COLORS.forEach(function (c) { cs.append(h('button', { type: 'button', class: 'doc-sw', 'data-color': c[1], style: 'background:' + c[1], 'aria-label': c[0], 'aria-pressed': String(S.color === c[1]), onclick: function () { setColor(c[1]); } })); });
    bt.append(cs);
    var ws = h('span', { class: 'doc-wid', role: 'group', 'aria-label': 'Line thickness' });
    WIDTHS.forEach(function (w, i) { ws.append(h('button', { type: 'button', class: 'tbtn doc-w', 'data-w': i, 'aria-label': w[0] + ' line', title: w[0], 'aria-pressed': String(S.wi === i), onclick: function () { S.wi = i; syncBars(); } }, h('i', { style: 'height:' + (3 + i * 4) + 'px', 'aria-hidden': 'true' }))); });
    bv.append(tbtn('prevPg', '◀', 'Previous page', function () { goPage(S.page - 1); }, 'sq'), h('output', { id: 'pgOut', class: 'doc-out', 'aria-live': 'polite' }), tbtn('nextPg', '▶', 'Next page', function () { goPage(S.page + 1); }, 'sq'), h('span', { class: 'doc-sep' }),
      tbtn('zOut', '−', 'Zoom out', function () { zoomBy(1 / 1.25); }, 'sq'), h('output', { id: 'zOutV', class: 'doc-out' }), tbtn('zIn', '+', 'Zoom in', function () { zoomBy(1.25); }, 'sq'), tbtn('fitW', 'Fit width', 'Fit the page width', function () { setFit('width'); }), tbtn('fitP', 'Fit page', 'Fit the whole page', function () { setFit('page'); }), ws, h('span', { class: 'doc-sep' }),
      tbtn('tSmall', 'A−', 'Smaller text box text', function () { textSize(-1); }, 'sq'), h('output', { id: 'tsOut', class: 'doc-out', title: 'Text size' }), tbtn('tBig', 'A+', 'Bigger text box text', function () { textSize(1); }, 'sq'), h('span', { class: 'doc-sep' }),
      tbtn('undoBtn', '↶ Undo', 'Undo', undo), tbtn('redoBtn', '↷ Redo', 'Redo', redo), tbtn('clearBtn', '🗑 Clear', 'Clear all markup on this page', clearMarks, 'warn'));
    // text page
    var pr = function (b) { return keepSel(b); };
    tx.append(pr(tbtn('fB', 'B', 'Bold', function () { fmt('bold'); }, 'doc-b')), pr(tbtn('fI', 'I', 'Italic', function () { fmt('italic'); }, 'doc-i')), pr(tbtn('fU', 'U', 'Underline', function () { fmt('underline'); }, 'doc-u')), h('span', { class: 'doc-sep' }),
      pr(tbtn('fSm', 'A−', 'Smaller text', function () { fontSize(-1); })), h('output', { id: 'fsOut', class: 'doc-out', title: 'Text size' }), pr(tbtn('fBig', 'A+', 'Bigger text', function () { fontSize(1); })), h('span', { class: 'doc-sep' }));
    var hl = h('span', { class: 'doc-colors', role: 'group', 'aria-label': 'Highlight color' }); hl.append(h('span', { class: 'doc-lab', text: 'Highlight' }));
    [['Yellow', '#FFE45C'], ['Green', '#9BEFA8'], ['Pink', '#FFB3D1'], ['Blue', '#A7D3FF']].forEach(function (c) { hl.append(keepSel(h('button', { type: 'button', class: 'doc-sw', 'data-hl': c[1], style: 'background:' + c[1], 'aria-label': 'Highlight ' + c[0], onclick: function () { fmt('hiliteColor', c[1]); } }))); });
    hl.append(pr(tbtn('hlNone', 'None', 'Remove highlight', function () { fmt('hiliteColor', 'transparent'); }, 'doc-none'))); tx.append(hl, h('span', { class: 'doc-sep' }));
    var tc = h('span', { class: 'doc-colors', role: 'group', 'aria-label': 'Text color' }); tc.append(h('span', { class: 'doc-lab', text: 'Color' }));
    [['Black', '#111111'], ['Red', '#D92B1B'], ['Blue', '#1B4FD8'], ['Green', '#1E7F46']].forEach(function (c) { tc.append(keepSel(h('button', { type: 'button', class: 'doc-sw', 'data-fc': c[1], style: 'background:' + c[1], 'aria-label': 'Text ' + c[0], onclick: function () { fmt('foreColor', c[1]); } }))); }); tx.append(tc, h('span', { class: 'doc-sep' }),
      pr(tbtn('fUl', '• List', 'Bulleted list', function () { fmt('insertUnorderedList'); })), pr(tbtn('fOl', '1. List', 'Numbered list', function () { fmt('insertOrderedList'); })), h('span', { class: 'doc-sep' }),
      pr(tbtn('fL', '⯇', 'Align left', function () { fmt('justifyLeft'); })), pr(tbtn('fC', '≡', 'Center', function () { fmt('justifyCenter'); })), pr(tbtn('fR', '⯈', 'Align right', function () { fmt('justifyRight'); })), h('span', { class: 'doc-sep' }),
      pr(tbtn('fUndo', '↶ Undo', 'Undo', function () { fmt('undo'); })), pr(tbtn('fRedo', '↷ Redo', 'Redo', function () { fmt('redo'); })), h('span', { class: 'doc-sep' }),
      tbtn('tFitW', 'Fit width', 'Fit width: stretch the page across the whole box', function () { S.tfit = !S.tfit; syncTextFit(); }));
    syncTextFit();
    syncBars();
  }
  function syncTextFit() { paper.classList.toggle('fit-w', !!S.tfit); var b = $('#tFitW'); if (b) b.setAttribute('aria-pressed', String(!!S.tfit)); }
  function syncBars() {
    document.querySelectorAll('.doc-tool').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-tool') === S.tool)); });
    document.querySelectorAll('#barTools .doc-sw').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-color') === S.color)); });
    document.querySelectorAll('.doc-w').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-w') === S.wi)); });
    var p = S.pages[S.page]; if (p) {
      $('#pgOut').textContent = (S.page + 1) + ' of ' + S.pages.length; $('#pgOut').setAttribute('aria-label', 'Page ' + (S.page + 1) + ' of ' + S.pages.length); $('#prevPg').disabled = S.page <= 0; $('#nextPg').disabled = S.page >= S.pages.length - 1; $('#zOutV').textContent = Math.round(S.zoom * 100) + '%';
      $('#undoBtn').disabled = S.hi <= 0; $('#redoBtn').disabled = S.hi >= S.hist.length - 1; $('#clearBtn').disabled = !p.marks.length;
      $('#fitW').setAttribute('aria-pressed', String(S.fit === 'width')); $('#fitP').setAttribute('aria-pressed', String(S.fit === 'page')); $('#tsOut').textContent = String(curTextSize());
    }
    var dis = S.pages.length < 2; var pb = $('#prevPg'); if (pb && dis) { pb.disabled = true; $('#nextPg').disabled = true; }
    sheet.setAttribute('data-tool', S.tool);
    if (pres.on) syncPresNav();
  }
  function setTool(t) { S.tool = t; if (t === 'hl' && (S.color === '#111111' || S.color === '#FFFFFF')) S.color = '#F2C200'; if (t === 'text') say('Click on the page where the text should go.'); syncBars(); }
  function setColor(c) { S.color = c; var b = S.sel && boxById(S.sel); if (b) { b.mark.c = c; applyBox(b); histPush(); } syncBars(); }
  function curTextSize() { var m = S.sel && boxById(S.sel); if (m) return Math.round(m.mark.s); var p = S.pages[S.page]; return p ? defaultTextSize(p) : 28; }
  function defaultTextSize(p) { return p.textSize || Math.round(p.W / 26); }
  function textSize(dir) { var m = S.sel && boxById(S.sel), p = S.pages[S.page]; if (!p) return; if (m) { m.mark.s = Math.max(8, Math.round(m.mark.s * (dir > 0 ? 1.2 : 1 / 1.2))); applyBox(m); histPush(); } else { p.textSize = Math.max(8, Math.round(defaultTextSize(p) * (dir > 0 ? 1.2 : 1 / 1.2))); } syncBars(); }

  /* ---------- page documents: showing a page ---------- */
  var ink = null, inkCtx = null, boxLayer = null, rafDraw = 0, boxes = [];
  function pageBitmap(i) {
    var p = S.pages[i]; if (p.bmp) return Promise.resolve(p.bmp);
    var vp = p.pdfPage.getViewport({ scale: 8 / 3 }), cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    var ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    return p.pdfPage.render({ canvasContext: ctx, viewport: vp }).promise.then(function () { p.bmp = cv; S.pages.forEach(function (q, j) { if (q.bmp && q.pdfPage && Math.abs(j - S.page) > 3) q.bmp = null; }); return cv; });
  }
  function goPage(i) { if (i < 0 || i >= S.pages.length || i === S.page) return; commitBoxes(); S.page = i; S.sel = null; showPage(i); queueSave(); }
  function showPage(i) {
    var p = S.pages[i], tok = S.token; sheet.textContent = ''; ink = h('canvas', { class: 'doc-ink', 'aria-label': 'Markup layer' }); boxLayer = h('div', { class: 'doc-boxes' });
    var base = h('div', { class: 'doc-base' }, h('span', { class: 'doc-loading', text: 'Loading page…' })); sheet.append(base, ink, boxLayer); inkCtx = ink.getContext('2d'); bindInk(); layout();
    return pageBitmap(i).then(function (cv) { if (tok !== S.token || S.page !== i) return; base.textContent = ''; cv.className = 'doc-bmp'; base.append(cv); sheet.setAttribute('data-ready', '1'); }).catch(function () { base.textContent = 'This page could not be drawn.'; });
  }
  function fitZoom() {   /* the page fits inside the box's padding */ var p = S.pages[S.page]; if (!p) return 1; var cs = getComputedStyle(scroll), cw = scroll.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), ch = scroll.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);   var z = S.fit === 'page' ? Math.min(cw / p.W, ch / p.H) : cw / p.W; return Math.max(.1, Math.min(4, z)); }
  function layout() {
    var p = S.pages[S.page]; if (!p) return; if (S.fit) S.zoom = fitZoom(); sheet.style.width = Math.round(p.W * S.zoom) + 'px'; sheet.style.height = Math.round(p.H * S.zoom) + 'px'; sheet.style.setProperty('--z', S.zoom);
    /* a tall page brings up the vertical scrollbar, which narrows the box: fit again so there is never a sideways scrollbar */
    if (S.fit && scroll.scrollWidth > scroll.clientWidth + 1) { S.zoom = fitZoom(); sheet.style.width = Math.round(p.W * S.zoom) + 'px'; sheet.style.height = Math.round(p.H * S.zoom) + 'px'; sheet.style.setProperty('--z', S.zoom); }
    var dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.min(4096, Math.round(p.W * S.zoom * dpr)); ink.width = w; ink.height = Math.round(w * p.H / p.W); drawInk(); rebuildBoxes(); syncBars();
  }
  function setFit(m) { S.fit = m; layout(); }
  function zoomBy(f) { S.fit = null; S.zoom = Math.max(.2, Math.min(4, S.zoom * f)); layout(); }
  /* The document box fills the rest of the window under the title and buttons (so a whole page fits without shrinking the browser). */
  function sizeStage() {
    if (pres.on || window.innerWidth <= 760) { stage.style.height = ''; return; }
    var top = stage.getBoundingClientRect().top + window.scrollY, hh = Math.max(480, window.innerHeight - top - 10);
    if (stage.style.height !== hh + 'px') { stage.style.height = hh + 'px'; if (S.pages.length && S.fit) layout(); }
  }
  window.addEventListener('resize', function () { sizeStage(); if (S.pages.length && S.fit) layout(); });
  if (window.ResizeObserver) { var ro = new ResizeObserver(function () { sizeStage(); }); ro.observe($('.tool-head')); ro.observe($('#siteHeader')); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizeStage);
  window.addEventListener('load', sizeStage); sizeStage();

  /* ---------- drawing marks ---------- */
  function strokeMark(ctx, m, k, u) {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = m.c; ctx.lineWidth = m.w * k; ctx.globalAlpha = m.t === 'hl' ? .4 : 1;
    if (m.t === 'hl') ctx.lineCap = 'butt';
    ctx.beginPath();
    if (m.t === 'pen' || m.t === 'hl') { var q = m.pts; ctx.moveTo(q[0][0] * k, q[0][1] * k); if (q.length === 1) ctx.lineTo(q[0][0] * k + .01, q[0][1] * k); for (var i = 1; i < q.length - 1; i++) { var mx = (q[i][0] + q[i + 1][0]) / 2 * k, my = (q[i][1] + q[i + 1][1]) / 2 * k; ctx.quadraticCurveTo(q[i][0] * k, q[i][1] * k, mx, my); } if (q.length > 1) ctx.lineTo(q[q.length - 1][0] * k, q[q.length - 1][1] * k); }
    else if (m.t === 'rect') ctx.rect(Math.min(m.x1, m.x2) * k, Math.min(m.y1, m.y2) * k, Math.abs(m.x2 - m.x1) * k, Math.abs(m.y2 - m.y1) * k);
    else if (m.t === 'oval') ctx.ellipse((m.x1 + m.x2) / 2 * k, (m.y1 + m.y2) / 2 * k, Math.max(.5, Math.abs(m.x2 - m.x1) / 2 * k), Math.max(.5, Math.abs(m.y2 - m.y1) / 2 * k), 0, 0, Math.PI * 2);
    else if (m.t === 'line') { ctx.moveTo(m.x1 * k, m.y1 * k); ctx.lineTo(m.x2 * k, m.y2 * k); }
    ctx.stroke(); ctx.restore();
  }
  function drawMarks(ctx, p, k) { p.marks.forEach(function (m) { if (m.t !== 'text') strokeMark(ctx, m, k); }); }
  function drawInk() { if (!ink) return; var p = S.pages[S.page]; inkCtx.clearRect(0, 0, ink.width, ink.height); drawMarks(inkCtx, p, ink.width / p.W); }
  function scheduleInk() { if (rafDraw) return; rafDraw = requestAnimationFrame(function () { rafDraw = 0; drawInk(); }); }
  function pt(e) { var r = ink.getBoundingClientRect(), p = S.pages[S.page]; return [(e.clientX - r.left) / r.width * p.W, (e.clientY - r.top) / r.height * p.H]; }
  function bindInk() {
    var cur = null, erasing = false;
    ink.addEventListener('pointerdown', function (e) {
      if (S.tool === 'select' || (e.pointerType === 'mouse' && e.button !== 0)) return; var p = S.pages[S.page], u = unitOf(p), q = pt(e);
      e.preventDefault(); try { ink.setPointerCapture(e.pointerId); } catch (x) {} deselect();
      if (S.tool === 'text') { addText(q); return; }
      if (S.tool === 'erase') { erasing = true; eraseAt(q); return; }
      var w = WIDTHS[S.wi][1] * u;
      if (S.tool === 'pen') cur = { id: nextId++, t: 'pen', c: S.color, w: w, pts: [q] };
      else if (S.tool === 'hl') cur = { id: nextId++, t: 'hl', c: S.color, w: w * 3.2, pts: [q] };
      else cur = { id: nextId++, t: S.tool, c: S.color, w: w, x1: q[0], y1: q[1], x2: q[0], y2: q[1] };
      p.marks.push(cur);
    });
    ink.addEventListener('pointermove', function (e) {
      if (erasing) { eraseAt(pt(e)); return; } if (!cur) return; var q = pt(e);
      if (cur.pts) { var l = cur.pts[cur.pts.length - 1]; if (Math.abs(l[0] - q[0]) + Math.abs(l[1] - q[1]) > .5) cur.pts.push(q); } else { cur.x2 = q[0]; cur.y2 = q[1]; if (e.shiftKey && cur.t === 'line') { /* straight horizontal/vertical */ } }
      scheduleInk();
    });
    function up() {
      if (erasing) { erasing = false; if (erasedAny) { histPush(); erasedAny = false; } return; } if (!cur) return;
      var p = S.pages[S.page]; if (!cur.pts && Math.abs(cur.x2 - cur.x1) + Math.abs(cur.y2 - cur.y1) < 3 * unitOf(p)) p.marks.pop();   // a tap, not a shape
      cur = null; drawInk(); histPush(); syncBars();
    }
    ink.addEventListener('pointerup', up); ink.addEventListener('pointercancel', up);
  }
  var erasedAny = false;
  function dseg(px, py, ax, ay, bx, by) { var dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0, x = ax + t * dx - px, y = ay + t * dy - py; return Math.sqrt(x * x + y * y); }
  function hit(m, q, r) {
    var rr = r + m.w / 2; if (m.t === 'pen' || m.t === 'hl') { for (var i = 0; i < m.pts.length; i++) { var a = m.pts[i], b = m.pts[i + 1] || a; if (dseg(q[0], q[1], a[0], a[1], b[0], b[1]) <= rr) return true; } return false; }
    if (m.t === 'line') return dseg(q[0], q[1], m.x1, m.y1, m.x2, m.y2) <= rr;
    var x0 = Math.min(m.x1, m.x2), x1 = Math.max(m.x1, m.x2), y0 = Math.min(m.y1, m.y2), y1 = Math.max(m.y1, m.y2);
    if (m.t === 'rect') { var inX = q[0] >= x0 - rr && q[0] <= x1 + rr, inY = q[1] >= y0 - rr && q[1] <= y1 + rr; return inX && inY && (Math.abs(q[0] - x0) <= rr || Math.abs(q[0] - x1) <= rr || Math.abs(q[1] - y0) <= rr || Math.abs(q[1] - y1) <= rr); }
    if (m.t === 'oval') { var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2 || 1, ry = (y1 - y0) / 2 || 1, v = Math.sqrt(Math.pow((q[0] - cx) / rx, 2) + Math.pow((q[1] - cy) / ry, 2)); return Math.abs(v - 1) * Math.min(rx, ry) <= rr; }
    return false;
  }
  function eraseAt(q) { var p = S.pages[S.page], r = 16 * unitOf(p), n = p.marks.length; p.marks = p.marks.filter(function (m) { return m.t === 'text' || !hit(m, q, r); }); if (p.marks.length !== n) { erasedAny = true; drawInk(); syncBars(); } }

  /* ---------- text boxes ---------- */
  function boxById(id) { for (var i = 0; i < boxes.length; i++) if (boxes[i].mark.id === id) return boxes[i]; return null; }
  function rebuildBoxes() { boxLayer.textContent = ''; boxes = []; S.pages[S.page].marks.forEach(function (m) { if (m.t === 'text') mkBox(m); }); }
  function applyBox(b) { var m = b.mark, z = S.zoom; b.el.style.left = m.x * z + 'px'; b.el.style.top = m.y * z + 'px'; b.el.style.width = m.w * z + 'px'; b.txt.style.fontSize = m.s * z + 'px'; b.txt.style.color = m.c; b.el.classList.toggle('sel', S.sel === m.id); }
  function mkBox(m) {
    var el = h('div', { class: 'doc-tb', 'data-id': m.id }), bar = h('div', { class: 'doc-tb-bar', title: 'Drag to move' }, h('span', { 'aria-hidden': 'true', text: '⠿ Move' })), del = h('button', { type: 'button', class: 'doc-tb-del', 'aria-label': 'Delete this text box', text: '✕' });
    var txt = h('div', { class: 'doc-tb-text', contenteditable: 'true', role: 'textbox', 'aria-label': 'Text box', spellcheck: 'true' }); txt.textContent = m.text || '';
    var rs = h('div', { class: 'doc-tb-rs', title: 'Drag to resize', 'aria-hidden': 'true' }); el.append(bar, del, txt, rs); boxLayer.append(el);
    var b = { mark: m, el: el, txt: txt }; boxes.push(b); applyBox(b);
    function pts(e) { return [e.clientX / S.zoom, e.clientY / S.zoom]; }
    function drag(handle, onmove) {
      handle.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); e.stopPropagation(); try { handle.setPointerCapture(e.pointerId); } catch (x) {} select(m.id); var s0 = pts(e), o = { x: m.x, y: m.y, w: m.w }; var mv = function (ev) { var q = pts(ev); onmove(o, q[0] - s0[0], q[1] - s0[1]); applyBox(b); }; var upf = function () { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', upf); handle.removeEventListener('pointercancel', upf); histPush(); queueSave(); }; handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', upf); handle.addEventListener('pointercancel', upf); });
    }
    var P = S.pages[S.page];
    drag(bar, function (o, dx, dy) { m.x = Math.max(-m.w + 20, Math.min(P.W - 20, o.x + dx)); m.y = Math.max(-10, Math.min(P.H - 20, o.y + dy)); });
    drag(rs, function (o, dx) { m.w = Math.max(60, Math.min(P.W, o.w + dx)); });
    del.addEventListener('click', function () { removeBox(m.id); });
    txt.addEventListener('focus', function () { select(m.id); });
    txt.addEventListener('input', function () { m.text = txt.innerText.replace(/\n$/, ''); queueSave(); });
    txt.addEventListener('blur', function () { m.text = txt.innerText.replace(/\n$/, ''); if (!m.text.trim()) { removeBox(m.id, true); return; } if (lastText[m.id] !== m.text) { lastText[m.id] = m.text; histPush(); } });
    el.addEventListener('pointerdown', function (e) { if (S.tool === 'erase') { e.preventDefault(); removeBox(m.id); } });
    lastText[m.id] = m.text; return b;
  }
  var lastText = {};
  function select(id) { S.sel = id; boxes.forEach(function (b) { b.el.classList.toggle('sel', b.mark.id === id); }); syncBars(); }
  function deselect() { S.sel = null; boxes.forEach(function (b) { b.el.classList.remove('sel'); }); if (document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('doc-tb-text')) document.activeElement.blur(); }
  function addText(q) {
    var p = S.pages[S.page], s = defaultTextSize(p), w = Math.min(p.W * .4, Math.max(200, p.W - q[0] - 10)), m = { id: nextId++, t: 'text', x: Math.max(0, Math.min(p.W - 60, q[0])), y: Math.max(0, Math.min(p.H - s, q[1] - s * .6)), w: w, s: s, c: S.color === '#FFFFFF' ? '#111111' : S.color, text: '' };
    p.marks.push(m); var b = mkBox(m); setTool('select'); select(m.id); b.txt.focus();
  }
  function removeBox(id, silent) { var p = S.pages[S.page], i = boxes.map(function (b) { return b.mark.id; }).indexOf(id); if (i < 0) return; boxes[i].el.remove(); boxes.splice(i, 1); p.marks = p.marks.filter(function (m) { return m.id !== id; }); delete lastText[id]; if (S.sel === id) S.sel = null; if (!silent) histPush(); else queueSave(); syncBars(); }
  function commitBoxes() { boxes.forEach(function (b) { b.mark.text = b.txt.innerText.replace(/\n$/, ''); }); }

  /* ---------- undo / redo ---------- */
  function snap() { return JSON.stringify(S.pages.map(function (p) { return p.marks; })); }
  function histPush(initial) { var s = snap(); if (S.hist[S.hi] === s) { syncBars(); return; } S.hist = S.hist.slice(0, S.hi + 1); S.hist.push(s); if (S.hist.length > 120) S.hist.shift(); S.hi = S.hist.length - 1; if (!initial) queueSave(); syncBars(); }
  function applySnap(s) { var m = JSON.parse(s); S.pages.forEach(function (p, i) { p.marks = m[i] || []; }); S.sel = null; if (ink) { drawInk(); rebuildBoxes(); lastText = {}; boxes.forEach(function (b) { lastText[b.mark.id] = b.mark.text; }); } queueSave(); syncBars(); }
  function undo() { if (S.kind === 'text') return; commitBoxes(); if (S.hi <= 0) return; S.hi--; applySnap(S.hist[S.hi]); }
  function redo() { if (S.kind === 'text') return; if (S.hi >= S.hist.length - 1) return; S.hi++; applySnap(S.hist[S.hi]); }
  function clearMarks() { var p = S.pages[S.page]; if (!p || !p.marks.length) return; p.marks = []; drawInk(); rebuildBoxes(); histPush(); say('Markup on this page cleared. “Undo” brings it back.'); }
  document.addEventListener('keydown', function (e) {
    if (pres.on) return;   // Present mode has its own keys
    var inText = e.target && (e.target.isContentEditable || /INPUT|TEXTAREA/.test(e.target.tagName));
    if ((e.ctrlKey || e.metaKey) && !inText && S.kind !== 'text' && S.kind !== 'none') { if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (e.key === 'y') { e.preventDefault(); redo(); } }
    else if (!inText && S.pages.length > 1 && (e.key === 'PageDown' || e.key === 'ArrowRight')) { goPage(S.page + 1); } else if (!inText && S.pages.length > 1 && (e.key === 'PageUp' || e.key === 'ArrowLeft')) { goPage(S.page - 1); }
    else if (e.key === 'Escape') { if (!$('#docConfirm').hidden) $('#dcNo').click(); else deselect(); }
  });

  /* ---------- text page ---------- */
  var lastRange = null;
  document.addEventListener('selectionchange', function () { var s = getSelection(); if (s.rangeCount && paper.contains(s.anchorNode)) { lastRange = s.getRangeAt(0).cloneRange(); updateSizeOut(); } });
  function fmt(cmd, val) {
    paper.focus(); if (lastRange) { var s = getSelection(); s.removeAllRanges(); s.addRange(lastRange); }
    document.execCommand('styleWithCSS', false, cmd === 'hiliteColor' || cmd === 'foreColor'); document.execCommand(cmd, false, val); lastRange = getSelection().rangeCount ? getSelection().getRangeAt(0).cloneRange() : null; changed();
  }
  function selSize() { var s = getSelection(), n = s.anchorNode; if (!n || !paper.contains(n)) return S.baseFs; var el = n.nodeType === 1 ? n : n.parentElement; return Math.round(parseFloat(getComputedStyle(el).fontSize)) || S.baseFs; }
  function updateSizeOut() { var o = $('#fsOut'); if (o) o.textContent = String(selSize()); }
  function fontSize(dir) {
    paper.focus(); if (lastRange) { var s = getSelection(); s.removeAllRanges(); s.addRange(lastRange); } var sel = getSelection();
    if (sel.rangeCount && !sel.isCollapsed) {
      var cur = selSize(), nx = dir > 0 ? FONT_SIZES.filter(function (x) { return x > cur; })[0] || FONT_SIZES[FONT_SIZES.length - 1] : FONT_SIZES.filter(function (x) { return x < cur; }).pop() || FONT_SIZES[0];
      document.execCommand('styleWithCSS', false, false); document.execCommand('fontSize', false, '7');
      var spans = []; paper.querySelectorAll('font[size="7"]').forEach(function (f) { var sp = document.createElement('span'); sp.style.fontSize = nx + 'px'; while (f.firstChild) sp.appendChild(f.firstChild); f.replaceWith(sp); spans.push(sp); });
      if (spans.length) { var rg = document.createRange(); rg.setStartBefore(spans[0]); rg.setEndAfter(spans[spans.length - 1]); sel.removeAllRanges(); sel.addRange(rg); }   // keep the text selected so more formatting can follow
      lastRange = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
    } else { var c = S.baseFs; S.baseFs = dir > 0 ? FONT_SIZES.filter(function (x) { return x > c; })[0] || c : FONT_SIZES.filter(function (x) { return x < c; }).pop() || c; paper.style.setProperty('--docfs', S.baseFs + 'px'); }
    updateSizeOut(); changed();
  }
  function changed() { if (S.kind === 'text') queueSave(); }
  paper.addEventListener('input', changed);
  paper.addEventListener('paste', function (e) {
    if (pres.on) { e.preventDefault(); return; }   // Present: never edit or re-save
    var cd = e.clipboardData; if (!cd) return; var f = cd.files && cd.files[0];
    if (f && /^image\/(png|jpeg|gif|webp)$/.test(f.type)) { e.preventDefault(); readDataUrl(f).then(function (u) { document.execCommand('insertImage', false, u); paper.querySelectorAll('img').forEach(function (im) { im.style.maxWidth = '100%'; }); changed(); }); return; }
    e.preventDefault(); var html = cd.getData('text/html'), txt = cd.getData('text/plain');
    if (html) document.execCommand('insertHTML', false, sanitize(html)); else document.execCommand('insertText', false, txt); changed();
  });
  function readDataUrl(f) { return new Promise(function (res) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.readAsDataURL(f); }); }

  /* ---------- picking files, drag and drop, paste ---------- */
  var fileIn = $('#fileIn');
  function pick() { fileIn.value = ''; fileIn.click(); }
  $('#openBtn').addEventListener('click', pick); $('#openBtn2').addEventListener('click', pick); $('#blankBtn').addEventListener('click', blank);
  fileIn.addEventListener('change', function () { if (fileIn.files[0]) openFile(fileIn.files[0]); });
  var dragN = 0;
  document.addEventListener('dragenter', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { dragN++; stage.classList.add('dragging'); } });
  document.addEventListener('dragleave', function () { dragN = Math.max(0, dragN - 1); if (!dragN) stage.classList.remove('dragging'); });
  document.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) e.preventDefault(); });
  document.addEventListener('drop', function (e) { if (pres.on) { e.preventDefault(); return; } dragN = 0; stage.classList.remove('dragging'); var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) { e.preventDefault(); openFile(f); } });
  document.addEventListener('paste', function (e) {
    if (e.defaultPrevented || pres.on) return; var f = e.clipboardData && e.clipboardData.files && e.clipboardData.files[0];
    if (f && /^image\//.test(f.type)) { e.preventDefault(); var named = f.name && f.name !== 'image.png' ? f : new File([f], 'Pasted picture.png', { type: f.type }); openFile(named); }
  });

  /* ---------- exporting ---------- */
  function wrapLines(ctx, text, maxW) { var out = []; String(text).split('\n').forEach(function (par) { var words = par.split(/\s+/), line = ''; if (!par.trim()) { out.push(''); return; } words.forEach(function (w) { var t = line ? line + ' ' + w : w; if (line && ctx.measureText(t).width > maxW) { out.push(line); line = w; } else line = t; }); out.push(line); }); return out; }
  function flatten(i, scale) {
    return pageBitmap(i).then(function (bmp) {
      var p = S.pages[i], k = Math.min(scale, 4096 / Math.max(p.W, p.H)), cv = document.createElement('canvas'); cv.width = Math.round(p.W * k); cv.height = Math.round(p.H * k); var ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(bmp, 0, 0, cv.width, cv.height); drawMarks(ctx, p, k);
      p.marks.forEach(function (m) { if (m.t !== 'text' || !m.text) return; ctx.save(); ctx.font = '600 ' + (m.s * k) + 'px system-ui, "Segoe UI", Arial, sans-serif'; ctx.fillStyle = m.c; ctx.textBaseline = 'top'; var pad = m.s * .3 * k, lines = wrapLines(ctx, m.text, (m.w - m.s * .6) * k); lines.forEach(function (ln, j) { ctx.fillText(ln, m.x * k + pad, m.y * k + m.s * .2 * k + j * m.s * 1.25 * k); }); ctx.restore(); });
      return cv;
    });
  }
  function download(blob, name) { var a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
  function baseName() { return (S.name || 'document').replace(/\.[a-z0-9]+$/i, '').replace(/[^\w\- ]+/g, '').trim() || 'document'; }
  function enc(s) { return new TextEncoder().encode(s); }
  function buildPdf(pagesJpeg) {   // pagesJpeg: [{w,h (pixels), bytes}]
    var parts = [], offs = [], len = 0; function put(x) { var b = typeof x === 'string' ? enc(x) : x; parts.push(b); len += b.length; }
    function obj(n, body) { offs[n] = len; put(n + ' 0 obj\n'); put(body); put('\nendobj\n'); }
    put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'); var n = pagesJpeg.length, kids = []; for (var i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>');
    pagesJpeg.forEach(function (pg, i) {
      var pn = 3 + i * 3, W = (pg.pw * .75).toFixed(2), H = (pg.ph * .75).toFixed(2), content = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q';
      obj(pn, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 ' + (pn + 2) + ' 0 R >> >> /Contents ' + (pn + 1) + ' 0 R >>');
      obj(pn + 1, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
      offs[pn + 2] = len; put((pn + 2) + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + pg.w + ' /Height ' + pg.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + pg.bytes.length + ' >>\nstream\n'); put(pg.bytes); put('\nendstream\nendobj\n');
    });
    var total = 3 + n * 3, xr = len; put('xref\n0 ' + total + '\n0000000000 65535 f \n'); for (var j = 1; j < total; j++) put(('0000000000' + offs[j]).slice(-10) + ' 00000 n \n');
    put('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF'); return new Blob(parts, { type: 'application/pdf' });
  }
  function toJpeg(cv) { return new Promise(function (res) { cv.toBlob(function (b) { b.arrayBuffer().then(function (ab) { res(new Uint8Array(ab)); }); }, 'image/jpeg', .92); }); }
  function exportPdf() {
    commitBoxes(); say('Making the PDF…'); var out = [], chain = Promise.resolve();
    S.pages.forEach(function (p, i) { chain = chain.then(function () { return flatten(i, 2); }).then(function (cv) { return toJpeg(cv).then(function (bytes) { out.push({ w: cv.width, h: cv.height, pw: p.W, ph: p.H, bytes: bytes }); }); }); });
    return chain.then(function () { download(buildPdf(out), baseName() + ' (marked up).pdf'); say('PDF downloaded.'); MADoc.lastExport = 'pdf'; }).catch(function () { say('Sorry, the PDF could not be made.', true); });
  }
  function exportPng() { commitBoxes(); return flatten(S.page, 2).then(function (cv) { return new Promise(function (res) { cv.toBlob(function (b) { download(b, baseName() + ' page ' + (S.page + 1) + '.png'); say('Picture downloaded.'); MADoc.lastExport = 'png'; res(); }, 'image/png'); }); }); }
  function exportHtml() { var htm = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>' + esc(baseName()) + '</title><style>body{font-family:system-ui,"Segoe UI",Arial,sans-serif;font-size:' + S.baseFs + 'px;line-height:1.45;max-width:52rem;margin:2rem auto;padding:0 1rem;color:#111}img{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid #888;padding:.3em .5em}</style></head><body>\n' + paper.innerHTML + '\n</body></html>\n'; download(new Blob([htm], { type: 'text/html' }), baseName() + '.html'); say('Web page downloaded.'); MADoc.lastExport = 'html'; }
  function exportTxt() { download(new Blob([paper.innerText.replace(/\n{3,}/g, '\n\n')], { type: 'text/plain' }), baseName() + '.txt'); say('Text file downloaded.'); MADoc.lastExport = 'txt'; }
  function closeMenu() { $('#dlMenu').open = false; }
  $('#dlPdf').addEventListener('click', function () { closeMenu(); exportPdf(); }); $('#dlPng').addEventListener('click', function () { closeMenu(); exportPng(); });
  $('#dlHtml').addEventListener('click', function () { closeMenu(); exportHtml(); }); $('#dlTxt').addEventListener('click', function () { closeMenu(); exportTxt(); });
  function doPrint() {
    var pa = $('#printArea'); pa.textContent = ''; commitBoxes();
    var go = function () { document.body.classList.add('doc-printing'); var done = function () { document.body.classList.remove('doc-printing'); pa.textContent = ''; window.removeEventListener('afterprint', done); }; window.addEventListener('afterprint', done); setTimeout(function () { window.print(); }, 50); };
    if (S.kind === 'text') { var d = h('div', { class: 'doc-print-text' }); d.style.fontSize = S.baseFs + 'px'; d.innerHTML = sanitize(paper.innerHTML); pa.append(d); go(); return; }
    var chain = Promise.resolve(); S.pages.forEach(function (p, i) { chain = chain.then(function () { return flatten(i, 1.5); }).then(function (cv) { pa.append(h('img', { class: 'doc-print-pg', alt: 'Page ' + (i + 1), src: cv.toDataURL('image/jpeg', .9) })); }); }); chain.then(go);
  }
  $('#printBtn').addEventListener('click', doPrint);


  /* ---------- Present mode (same idea as the whiteboard's Present) ----------
     Full screen (Fullscreen API, with a CSS full-window fallback), the document big, and nothing but the document on screen:
     no site header, account menu or email, no Report a Bug button, no toolbars or editing buttons, no download or print.
     Esc and the Exit button both leave it and give focus back to the element that opened it. The button only shows when the console
     switch "tool-document-present" is On (accounts-switches.js shows or hides [data-ma-tile]); without it Present never opens. */
  var presBtn = $('#presentBtn'), presExit = $('#docExit'), presNav = $('#docPresNav');
  function isShown(el) { return !!(el && el.isConnected && !el.closest('[hidden]') && el.getClientRects().length); }
  function inFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function markFsSeenSoon() {   // wait a tick so a leftover exitFullscreen from a previous Present does not count as "this Present was full screen"
    if (pres.fsSeenTimer) clearTimeout(pres.fsSeenTimer);
    pres.fsSeenTimer = setTimeout(function () {
      pres.fsSeenTimer = 0;
      if (pres.on && inFullscreen()) pres.fsSeen = true;
    }, 80);
  }
  function requestPresentFs(gen) {   // enter, or re-enter after a stale exitFullscreen from a previous Present
    var el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!rq) return;
    try {
      var pr = rq.call(el);
      if (pr && pr.then) {
        pres.fsPromise = true;
        pr.then(function () {
          // Only auto-exit if Present is already off. A stale gen must not exit full screen
          // (that would close a newer Present via onFsChange once fsSeen is set). If a newer
          // Present is on, leave full screen alone and mark it as this session's so Esc or a
          // later fullscreen exit still leaves Present.
          if (!pres.on) { if (inFullscreen()) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { } } return; }
          if (inFullscreen()) markFsSeenSoon();
        }, function () { });
      }
    } catch (e) { }
  }
  function presentFs() { return Math.max(S.baseFs, Math.round(window.innerWidth / 40)); }
  function applyPresentFonts(on) {   // floor author-sized spans at the Present base; leave larger sizes alone; clear on exit so a save does not keep the helper property
    paper.querySelectorAll('[style]').forEach(function (el) {
      if (!el.style.fontSize) return;
      if (on) el.style.setProperty('--docafs', el.style.fontSize); else el.style.removeProperty('--docafs');
    });
  }
  function syncPresNav() {
    var many = pres.on && S.kind !== 'text' && S.pages.length > 1; document.body.classList.toggle('doc-pres-paging', !!many); presNav.hidden = !many; if (!many) return;
    $('#presPg').textContent = (S.page + 1) + ' of ' + S.pages.length; $('#presPg').setAttribute('aria-label', 'Page ' + (S.page + 1) + ' of ' + S.pages.length);
    $('#presPrev').disabled = S.page <= 0; $('#presNext').disabled = S.page >= S.pages.length - 1;
  }
  function setPresent(on) {
    pres.on = on; document.body.classList.toggle('present', on); document.body.classList.toggle('doc-present', on);
    presBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); presExit.hidden = !on;
    if (on) { scroll.tabIndex = 0; scroll.setAttribute('role', 'region'); scroll.setAttribute('aria-label', 'Document: use the arrow keys to scroll'); } else { scroll.removeAttribute('tabindex'); scroll.removeAttribute('role'); scroll.removeAttribute('aria-label'); }
    sheet.inert = on; paper.setAttribute('contenteditable', on ? 'false' : 'true'); paper.setAttribute('tabindex', on ? '-1' : '0'); if (on) paper.setAttribute('aria-readonly', 'true'); else paper.removeAttribute('aria-readonly');
    if (S.kind === 'text') { paper.style.setProperty('--docfs', (on ? presentFs() : S.baseFs) + 'px'); applyPresentFonts(on); }
    else if (S.pages.length) { if (on) S.fit = 'page'; else { S.fit = pres.prev ? pres.prev.fit : 'width'; if (!S.fit && pres.prev) S.zoom = pres.prev.zoom; } }
    syncPresNav();   // sets .doc-pres-paging (reserved top padding) before the page is fitted
    if (S.pages.length) layout();
    sizeStage();
    scroll.scrollTop = on ? 0 : (pres.prev ? pres.prev.top : 0);
    try { if (on && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { pres.wake = l; }).catch(function () { }); if (!on && pres.wake) { pres.wake.release(); pres.wake = null; } } catch (e) { }
    var again = function () { if (pres.on !== on) return; if (S.kind === 'text') { paper.style.setProperty('--docfs', (on ? presentFs() : S.baseFs) + 'px'); applyPresentFonts(on); } else if (S.pages.length && S.fit) layout(); };
    setTimeout(again, 60); setTimeout(again, 400);
  }
  function enterPresent() {
    if (pres.on || S.kind === 'none' || presBtn.hidden) return;   // nothing open, or the console switch is Off
    var ae = document.activeElement; pres.opener = ae && ae !== document.body ? ae : presBtn;
    commitBoxes(); deselect(); if (S.kind === 'text' && document.activeElement === paper) paper.blur(); if (saveT) saveNow();
    pres.prev = { fit: S.fit, zoom: S.zoom, top: scroll.scrollTop }; pres.fsSeen = false;
    setPresent(true);
    var gen = ++pres.gen; pres.fsPromise = false;
    requestPresentFs(gen);
    presExit.focus(); say('Presenting. Press Escape or the Exit button to leave.');
  }
  function exitPresent() {
    if (!pres.on) return;
    if (pres.fsSeenTimer) { clearTimeout(pres.fsSeenTimer); pres.fsSeenTimer = 0; }
    var leavingGen = pres.gen;
    setPresent(false);
    if (inFullscreen()) { pres.pendingLeaveGen = leavingGen; try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { } }
    var el = pres.opener; pres.opener = null; pres.prev = null;
    if (!isShown(el)) el = isShown(presBtn) ? presBtn : $('#openBtn');
    if (el) el.focus();   // back to whatever opened Present, so a keyboard user is not dropped at the top of the page
    say('Present mode closed.');
  }
  presBtn.addEventListener('click', function () { pres.on ? exitPresent() : enterPresent(); });
  presExit.addEventListener('click', exitPresent);
  $('#presPrev').addEventListener('click', function () { goPage(S.page - 1); });
  $('#presNext').addEventListener('click', function () { goPage(S.page + 1); });
  /* The browser's own Esc (or a swipe) can leave full screen with no keydown reaching the page: leave Present too, and give focus back. */
  function onFsChange() {
    if (inFullscreen()) { if (pres.on && !pres.fsPromise) pres.fsSeen = true; return; }   // (browsers without a promise from the request: trust the event)
    // A late exitFullscreen from a previous Present must not close or drop full screen on a new one: re-request if this session already moved on.
    if (pres.on && pres.pendingLeaveGen != null && pres.gen !== pres.pendingLeaveGen) { pres.pendingLeaveGen = null; requestPresentFs(pres.gen); return; }
    pres.pendingLeaveGen = null;
    if (pres.on && pres.fsSeen) exitPresent();   // only after this Present really was full screen
  }
  document.addEventListener('fullscreenchange', onFsChange); document.addEventListener('webkitfullscreenchange', onFsChange);
  document.addEventListener('keydown', function (e) {
    if (!pres.on) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); exitPresent(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '')) return;
    var k = e.key, step = 0;
    if (S.kind === 'text') {
      step = k === 'ArrowDown' ? 90 : k === 'ArrowUp' ? -90 : k === 'PageDown' ? scroll.clientHeight * .9 : k === 'PageUp' ? -scroll.clientHeight * .9 : 0;
      if (k === 'Home') { e.preventDefault(); scroll.scrollTop = 0; return; } if (k === 'End') { e.preventDefault(); scroll.scrollTop = scroll.scrollHeight; return; }
      if (step) { e.preventDefault(); scroll.scrollBy({ top: step }); }
    } else if (S.pages.length > 1) {
      if (k === 'ArrowRight' || k === 'PageDown' || k === 'ArrowDown') { e.preventDefault(); goPage(S.page + 1); } else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'ArrowUp') { e.preventDefault(); goPage(S.page - 1); }
    }
  });

  /* ---------- start ---------- */
  var MADoc = window.MADoc = { state: S, open: openFile, ready: null, lastSave: 0, lastExport: '', get marks() { return S.pages.map(function (p) { return p.marks; }); }, saveNow: saveNow, sanitize: sanitize, print: doPrint, present: enterPresent, exitPresent: exitPresent, get presenting() { return pres.on; } };
  setKind('none');
  MADoc.ready = (function () {
    return kv('readonly', function (st) { return st.get('current'); }).then(function (rec) {
      if (!rec || !rec.kind) return;
      if (rec.kind === 'text') { finishText(rec.name || 'Document', sanitize(rec.html || '') || '<p><br></p>', 'text/html', true, rec.fs); return; }
      return openBuffer(rec.kind, rec.name, rec.mime, rec.buf, rec.marks, true).then(function () { if (rec.page > 0 && rec.page < S.pages.length) { S.page = rec.page; showPage(rec.page); } });
    }).catch(function () {});
  })();
})();

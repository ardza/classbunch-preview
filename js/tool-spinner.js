/* Spinning wheel: add names or incentives, spin, and (optionally) remove each winner so names do not repeat.
   Entries are kept in localStorage (ma:spinner:v1). For tests: ?seed=N makes the random choice repeatable, and window.MASpinner exposes the state. */
(function () {
  'use strict';
  var $ = MATools.$, KEY = 'ma:spinner:v1', MAX_ENTRIES = 80;
  var COLORS = ['#D92B1B', '#2F6BDC', '#F2B600', '#25803A', '#7B4FC9', '#E8731A', '#0B7A83', '#C42A80', '#5B6578', '#8B5A2B'];
  var LISTS = {
    incentives: ['Extra recess', 'Pick your seat', 'Sticker', 'Dance break', 'Lunch with the teacher', 'Be the line leader', 'Homework pass', 'Choose a class game', 'Draw on the board', 'Read with a friend'],
    names: [],
    yesno: ['Yes', 'No']
  };
  var NAMES = { incentives: 'the Incentives list', names: 'a blank Class names list', yesno: 'Yes / No' };
  var canvas = $('#wheel'), ctx = canvas.getContext('2d'), box = $('#wheelBox'), banner = $('#banner'), list = $('#list');
  var S = load(), rot = -Math.PI / 2, spinning = false, anim = null, glowIdx = -1, size = 400, dpr = 1, seedSet = false, rng = Math.random, pendingList = null, lastFocus = null, audio = null, lastTick = -1;
  var reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  function seed(n) { var a = (n >>> 0) || 1; seedSet = true; rng = function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var m = /[?&]seed=(\d+)/.exec(location.search); if (m) seed(+m[1]);

  function fresh() { return { v: 1, entries: LISTS.incentives.slice(0, 8), removed: [], removeWinner: false, sound: false }; }
  function clean(a) { return (Array.isArray(a) ? a : []).filter(function (x) { return typeof x === 'string'; }).map(function (x) { return x.replace(/\s+/g, ' ').trim().slice(0, 40); }).filter(Boolean).slice(0, MAX_ENTRIES); }
  function load() {
    var s = fresh(), raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object') return s;
    if (Array.isArray(raw.entries)) s.entries = clean(raw.entries);
    s.removed = clean(raw.removed); s.removeWinner = !!raw.removeWinner; s.sound = !!raw.sound; return s;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage blocked: keep working */ } }
  /* Console switch edit-spinner (Free by default, so the wheel stays fully editable unless the console says otherwise). */
  function blk(show) { return !!(window.MAFeatures && MAFeatures.blocked && MAFeatures.blocked('edit-spinner', show)); }
  ['#addIn', '#manyBtn', '#clearAll'].forEach(function (q) { var e = document.querySelector(q); if (e) { e.setAttribute('data-ma-edit', 'edit-spinner'); e.setAttribute('data-ma-edit-badge', 'no'); } });
  document.querySelectorAll('[data-list]').forEach(function (b) { b.setAttribute('data-ma-edit', 'edit-spinner'); b.setAttribute('data-ma-edit-badge', 'no'); });
  function say(t) { MATools.announce(t || ''); }
  function lum(hex) { var c = [1, 3, 5].map(function (k) { var v = parseInt(hex.substr(k, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
  function textOn(hex) { var l = lum(hex); return (1.05 / (l + .05)) >= (l + .05) / (lum('#26243A') + .05) ? '#FFFFFF' : '#26243A'; }
  function colorOf(i, n) { var c = i % COLORS.length; if (i === n - 1 && n > 1 && c === 0) c = 5 % COLORS.length === 0 ? 1 : 5; return COLORS[c]; }

  /* ---- drawing ---- */
  function fitCanvas() {
    var r = box.getBoundingClientRect(), s = Math.floor(Math.min(r.width, r.height)); if (s < 120) s = 120;
    dpr = Math.min(2.5, window.devicePixelRatio || 1); size = s;
    $('#spinBtn').style.width = Math.round(s * .24) + 'px'; canvas.style.width = s + 'px'; canvas.style.height = s + 'px'; canvas.width = Math.round(s * dpr); canvas.height = Math.round(s * dpr); draw();
  }
  function fitText(txt, maxW, maxFs, minFs) {
    var fs = maxFs; ctx.font = '900 ' + fs + 'px ' + getComputedStyle(document.body).fontFamily;
    var w = ctx.measureText(txt).width; if (w > maxW) { fs = Math.max(minFs, Math.floor(fs * maxW / w)); ctx.font = '900 ' + fs + 'px ' + getComputedStyle(document.body).fontFamily; }
    return fs;
  }
  function draw() {
    var n = S.entries.length, R = size / 2, cx = R, cy = R, rad = R - 10;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, size, size);
    ctx.save(); ctx.translate(cx, cy);
    if (n < 1) {
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fillStyle = '#E8DEC8'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#26243A'; ctx.stroke();
      ctx.fillStyle = '#575570'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 ' + Math.max(16, Math.round(size * .05)) + 'px ' + getComputedStyle(document.body).fontFamily; ctx.fillText('Add some entries', 0, -size * .22); ctx.restore(); return;
    }
    var a = Math.PI * 2 / n, i;
    ctx.rotate(rot);
    for (i = 0; i < n; i++) {
      var col = colorOf(i, n); ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, rad, i * a, (i + 1) * a); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#ffffffcc'; ctx.stroke();
    }
    if (n === 1) { ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fillStyle = colorOf(0, 1); ctx.fill(); }
    var hub = rad * 0.27, mid = (rad + hub) / 2, sliceH = a * mid;
    for (i = 0; i < n; i++) {
      var col2 = colorOf(i, n), fg = textOn(col2), maxFs = Math.max(16, Math.min(size * .075, Math.max(16, sliceH * .64))), len = rad - hub - rad * .08;
      ctx.save(); ctx.rotate((i + .5) * a); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = fg;
      var txt = S.entries[i], fs = fitText(txt, len, maxFs, 16);
      if (ctx.measureText(txt).width > len) { while (txt.length > 2 && ctx.measureText(txt + '\u2026').width > len) txt = txt.slice(0, -1); txt += '\u2026'; }
      ctx.fillText(txt, rad - rad * .06, 0); ctx.restore();
    }
    if (glowIdx >= 0 && glowIdx < n) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, rad, glowIdx * a, (glowIdx + 1) * a); ctx.closePath(); ctx.lineWidth = 9; ctx.strokeStyle = '#26243A'; ctx.lineJoin = 'round'; ctx.stroke(); ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.lineWidth = 8; ctx.strokeStyle = '#26243A'; ctx.stroke();
    ctx.restore();
  }
  function twoPi(x) { var t = Math.PI * 2; return ((x % t) + t) % t; }
  function indexAt(r) { var n = S.entries.length; if (!n) return -1; return Math.floor(twoPi(-Math.PI / 2 - r) / (Math.PI * 2 / n)) % n; }

  /* ---- spinning ---- */
  function tick() {
    if (!S.sound) return;
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      var o = audio.createOscillator(), g = audio.createGain(); o.type = 'square'; o.frequency.value = 900; g.gain.value = .04; o.connect(g); g.connect(audio.destination);
      o.start(); g.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + .05); o.stop(audio.currentTime + .06);
    } catch (e) { /* no audio available */ }
  }
  function spin(forceIndex) {
    var n = S.entries.length; if (spinning || n < 2) { if (n < 2) bannerSet(n ? 'Add at least 2 entries' : 'Add some entries first', null); return; }
    glowIdx = -1; clearTimeout(spin._t);
    var w = typeof forceIndex === 'number' && forceIndex >= 0 && forceIndex < n ? forceIndex : Math.min(n - 1, Math.floor(rng() * n)), a = Math.PI * 2 / n, off = .15 + rng() * .7;
    var turns = reduced.matches ? 2 : 5 + Math.floor(rng() * 3), dur = reduced.matches ? 1100 : (window.MASpinner && window.MASpinner.fast ? 700 : 5200);
    var target = -Math.PI / 2 - (w + off) * a; while (target < rot + Math.PI * 2 * turns) target += Math.PI * 2;   // always spins forward
    var from = rot, t0 = null; spinning = true; lastTick = indexAt(rot); $('#spinBtn').disabled = true; box.classList.add('spinning'); bannerSet('Spinning\u2026', null); say('Spinning');
    function frame(ts) {
      if (t0 === null) t0 = ts; var t = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - t, 4);
      rot = from + (target - from) * e; var idx = indexAt(rot); if (idx !== lastTick) { lastTick = idx; tick(); } draw();
      if (t < 1) anim = requestAnimationFrame(frame); else done(w);
    }
    anim = requestAnimationFrame(frame);
  }
  function done(w) {
    spinning = false; box.classList.remove('spinning'); glowIdx = w; draw();
    var name = S.entries[w]; bannerSet(name, colorOf(w, S.entries.length)); say('The winner is ' + name);
    S.last = name;
    if (S.removeWinner) {
      spin._t = setTimeout(function () {
        var i = S.entries.indexOf(name); if (i < 0) return; S.entries.splice(i, 1); S.removed.push(name); glowIdx = -1; save(); render(); draw();
        if (S.entries.length < 2) bannerSet(name, null, S.entries.length ? 'Only one is left. Put the winners back to keep going.' : 'That was the last one. Put the winners back to keep going.');
        else bannerSet(name, colorOf(Math.min(w, S.entries.length - 1), S.entries.length), 'Removed from the wheel');
      }, 1600);
    }
    $('#spinBtn').disabled = S.entries.length < 2; render();
  }
  function bannerSet(text, color, sub) {
    banner.textContent = ''; var b = document.createElement('span'); b.className = 'sp-win'; b.textContent = text; banner.appendChild(b);
    if (sub) { var s = document.createElement('span'); s.className = 'sp-sub'; s.textContent = sub; banner.appendChild(s); }
    banner.style.background = color || ''; banner.style.color = color ? textOn(color) : ''; banner.classList.toggle('won', !!color);
  }

  /* ---- entries ---- */
  function render() {
    var n = S.entries.length; list.textContent = '';
    S.entries.forEach(function (t, i) {
      var li = document.createElement('li'); li.className = 'sp-item'; li.style.setProperty('--ic', colorOf(i, n));
      var sw = document.createElement('span'); sw.className = 'sp-sw'; sw.setAttribute('aria-hidden', 'true');
      var inp = document.createElement('input'); inp.type = 'text'; inp.value = t; inp.maxLength = 40; inp.setAttribute('aria-label', 'Entry ' + (i + 1));
      inp.addEventListener('change', function () { if (blk(true)) { render(); return; } var v = inp.value.replace(/\s+/g, ' ').trim(); if (!v) { S.entries.splice(i, 1); } else S.entries[i] = v.slice(0, 40); save(); render(); draw(); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); });
      var x = document.createElement('button'); x.type = 'button'; x.className = 'sp-x'; x.textContent = '\u00D7'; x.setAttribute('aria-label', 'Remove ' + t);
      x.addEventListener('click', function () { if (blk(true)) return; S.entries.splice(i, 1); glowIdx = -1; save(); render(); draw(); say('Removed ' + t); });
      li.appendChild(sw); li.appendChild(inp); li.appendChild(x); list.appendChild(li);
    });
    $('#count').textContent = n + (n === 1 ? ' entry' : ' entries');
    $('#spinBtn').disabled = spinning || n < 2; $('#restoreBtn').disabled = !S.removed.length; $('#restoreBtn').textContent = S.removed.length ? 'Put winners back (' + S.removed.length + ')' : 'Put winners back';
    $('#removeOpt').setAttribute('aria-pressed', S.removeWinner); $('#soundOpt').setAttribute('aria-pressed', S.sound); $('#soundOpt').textContent = 'Tick sound: ' + (S.sound ? 'on' : 'off');
    $('#clearAll').disabled = !n;
  }
  function addMany(arr) {
    if (blk(true)) return 0;
    var added = 0; clean(arr).forEach(function (t) { if (S.entries.length < MAX_ENTRIES) { S.entries.push(t); added++; } });
    if (added) { glowIdx = -1; save(); render(); draw(); say(added + ' added'); } return added;
  }
  $('#addForm').addEventListener('submit', function (e) { e.preventDefault(); var v = $('#addIn').value; if (addMany(v.split(/\r?\n/))) { $('#addIn').value = ''; var l = list.lastElementChild; if (l) l.scrollIntoView({ block: 'nearest' }); } $('#addIn').focus(); });
  $('#addIn').addEventListener('paste', function (e) {
    var t = (e.clipboardData || window.clipboardData).getData('text'); if (/\r?\n/.test(t.trim())) { e.preventDefault(); addMany(t.split(/\r?\n/)); }
  });
  $('#manyBtn').addEventListener('click', function () { var on = $('#manyBox').hidden; $('#manyBox').hidden = !on; this.setAttribute('aria-expanded', on); if (on) $('#manyIn').focus(); });
  $('#manyAdd').addEventListener('click', function () { if (addMany($('#manyIn').value.split(/\r?\n/))) { $('#manyIn').value = ''; $('#manyBox').hidden = true; $('#manyBtn').setAttribute('aria-expanded', 'false'); } });
  $('#removeOpt').addEventListener('click', function () { S.removeWinner = !S.removeWinner; save(); render(); say(S.removeWinner ? 'Winners will be removed after each spin.' : 'Winners stay on the wheel.'); });
  $('#soundOpt').addEventListener('click', function () { S.sound = !S.sound; save(); render(); if (S.sound) tick(); });
  $('#restoreBtn').addEventListener('click', function () { if (!S.removed.length) return; S.entries = S.entries.concat(S.removed).slice(0, MAX_ENTRIES); S.removed = []; glowIdx = -1; save(); render(); draw(); bannerSet('Winners are back on the wheel', null); });

  /* quick lists and clear (confirm when something would be lost) */
  function ask(kind, opener) {
    if (blk(true)) return;
    pendingList = kind; lastFocus = opener;
    $('#modalTitle').textContent = kind === 'clear' ? 'Clear all entries?' : 'Replace the entries?';
    $('#modalText').textContent = kind === 'clear' ? 'The wheel will be empty.' : 'The entries on the wheel will be replaced by ' + NAMES[kind] + '.';
    $('#modalYes').textContent = kind === 'clear' ? 'Yes, clear all' : 'Yes, replace';
    $('#modal').hidden = false; $('#modalNo').focus();
  }
  function closeModal() { $('#modal').hidden = true; pendingList = null; if (lastFocus) lastFocus.focus(); }
  function applyList(kind) {
    if (blk(false)) return;
    S.entries = kind === 'clear' ? [] : LISTS[kind].slice(); S.removed = []; glowIdx = -1; save(); render(); draw();
    bannerSet(kind === 'names' ? 'Type or paste your class names' : kind === 'clear' ? 'Add some entries' : 'Tap the wheel or press SPIN', null);
    if (kind === 'names' || kind === 'clear') $('#addIn').focus();
  }
  document.querySelectorAll('[data-list]').forEach(function (b) { b.addEventListener('click', function () { if (blk(true)) return; if (S.entries.length || S.removed.length) ask(b.dataset.list, b); else applyList(b.dataset.list); }); });
  $('#clearAll').addEventListener('click', function () { ask('clear', this); });
  $('#modalNo').addEventListener('click', closeModal);
  $('#modal').addEventListener('pointerdown', function (e) { if (e.target === this) closeModal(); });
  $('#modal').addEventListener('keydown', function (e) { if (e.key === 'Tab') { var f = [$('#modalYes'), $('#modalNo')], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + 2) % 2].focus(); } if (e.key === 'Escape') closeModal(); });
  $('#modalYes').addEventListener('click', function () { var k = pendingList; $('#modal').hidden = true; pendingList = null; if (k) applyList(k); if (lastFocus) lastFocus.focus(); });

  /* spin triggers: the SPIN button, tapping the wheel, Enter/Space on the wheel */
  $('#spinBtn').addEventListener('click', function () { spin(); });
  var downAt = null;
  canvas.addEventListener('pointerdown', function (e) { downAt = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', function (e) { if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 12) spin(); downAt = null; });
  canvas.addEventListener('pointercancel', function () { downAt = null; });
  canvas.tabIndex = 0; canvas.setAttribute('role', 'button'); canvas.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); spin(); } });

  if (window.ResizeObserver) new ResizeObserver(fitCanvas).observe(box); else window.addEventListener('resize', fitCanvas);
  window.MASpinner = {
    fast: false, seed: seed, spin: spin, get spinning() { return spinning; }, get entries() { return S.entries.slice(); }, get removed() { return S.removed.slice(); }, get last() { return S.last || null; },
    get rotation() { return rot; }, get winnerIndex() { return indexAt(rot); }
  };
  render(); fitCanvas();
})();

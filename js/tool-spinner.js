/* Spinning wheel: add names or incentives, spin, and (optionally) remove each winner so names do not repeat.
   The wheel itself (drawing, pegs, needle, landing) is the shared js/spin-wheel.js. The winner is picked first, fairly
   (crypto.getRandomValues), and the wheel is animated to stop on it.
   "Use class list" fills the wheel from the active class in the site's class list (js/classes.js, ma:classes:v1, the same list the
   games' student picker and the dashboard use). Replacing the entries (class list, quick lists, Clear all) can always be undone.
   Present (console switch tool-spinner-present, starts Off): just the banner and a big wheel, for the projector; Esc or Exit leaves.
   Entries are kept in localStorage (ma:spinner:v1). For tests: ?seed=N makes the random choice repeatable, and window.MASpinner exposes the state. */
(function () {
  'use strict';
  var $ = MATools.$, KEY = 'ma:spinner:v1', MAX_ENTRIES = 80, SW = window.MASpinWheel;
  var LISTS = {
    incentives: ['Extra recess', 'Pick your seat', 'Sticker', 'Dance break', 'Lunch with the teacher', 'Be the line leader', 'Homework pass', 'Choose a class game', 'Draw on the board', 'Read with a friend'],
    names: [],
    yesno: ['Yes', 'No']
  };
  var NAMES = { incentives: 'the Incentives list', names: 'a blank list', yesno: 'Yes / No' };
  var canvas = $('#wheel'), box = $('#wheelBox'), banner = $('#banner'), list = $('#list');
  var S = load(), seedSet = false, rng = null, pendingList = null, lastFocus = null, audio = null;
  var reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var wheel = SW.create(canvas, { drawHub: false, empty: 'Add some entries' });

  function seed(n) { seedSet = true; rng = SW.seeded(n); }
  var m = /[?&]seed=(\d+)/.exec(location.search); if (m) seed(+m[1]);

  function fresh() { return { v: 1, entries: LISTS.incentives.slice(0, 8), removed: [], removeWinner: false, sound: false, undo: null }; }
  function clean(a) { return (Array.isArray(a) ? a : []).filter(function (x) { return typeof x === 'string'; }).map(function (x) { return x.replace(/\s+/g, ' ').trim().slice(0, 40); }).filter(Boolean).slice(0, MAX_ENTRIES); }
  function load() {
    var s = fresh(), raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object') return s;
    if (Array.isArray(raw.entries)) s.entries = clean(raw.entries);
    s.removed = clean(raw.removed); s.removeWinner = !!raw.removeWinner; s.sound = !!raw.sound;
    var u = raw.undo; if (u && typeof u === 'object' && Array.isArray(u.entries)) s.undo = { entries: clean(u.entries), removed: clean(u.removed), what: String(u.what || '').slice(0, 120), orig: String(u.orig || u.what || '').slice(0, 120), redo: !!u.redo };
    return s;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage blocked: keep working */ } }
  /* Console switch edit-spinner (Free by default, so the wheel stays fully editable unless the console says otherwise). */
  function blk(show) { return !!(window.MAFeatures && MAFeatures.blocked && MAFeatures.blocked('edit-spinner', show)); }
  ['#addIn', '#manyBtn', '#clearAll', '#classBtn', '#undoBtn'].forEach(function (q) { var e = document.querySelector(q); if (e) { e.setAttribute('data-ma-edit', 'edit-spinner'); e.setAttribute('data-ma-edit-badge', 'no'); } });
  document.querySelectorAll('[data-list]').forEach(function (b) { b.setAttribute('data-ma-edit', 'edit-spinner'); b.setAttribute('data-ma-edit-badge', 'no'); });
  function say(t) { MATools.announce(t || ''); }
  function colorOf(i, n) { return wheel.colorOf(i, n); }   // follows the --sw-colors theme of the wheel

  /* ---- drawing ---- */
  function fitCanvas() {
    var r = box.getBoundingClientRect(), s = Math.floor(Math.min(r.width, r.height)); if (s < 120) s = 120;
    wheel.fit(s);
    var pad = Math.max(10, s * .075), btn = $('#spinBtn');
    btn.style.width = Math.max(64, Math.round(s * .25)) + 'px'; btn.style.setProperty('--sp-dy', Math.round(pad * .3) + 'px');
  }
  function draw() { wheel.setEntries(S.entries); }
  function indexAt(r) { return SW.indexAt(r, S.entries.length); }

  /* ---- spinning ---- */
  function tick() {
    if (!S.sound) return;
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      var o = audio.createOscillator(), g = audio.createGain(); o.type = 'triangle'; o.frequency.value = 760; g.gain.value = .03; o.connect(g); g.connect(audio.destination);
      o.start(); g.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + .045); o.stop(audio.currentTime + .05);
    } catch (e) { /* no audio available */ }
  }
  function spin(forceIndex) {
    var n = S.entries.length; if (wheel.spinning || n < 2) { if (n < 2) bannerSet(n ? 'Add at least 2 entries' : 'Add some entries first', null); return; }
    clearTimeout(spin._t);
    /* the winner first (fair), then the wheel is animated to land on it */
    var w = typeof forceIndex === 'number' && forceIndex >= 0 && forceIndex < n ? forceIndex : SW.randomInt(n, seedSet ? rng : null);
    $('#spinBtn').disabled = true; box.classList.add('spinning'); bannerSet('Spinning\u2026', null); say('Spinning');
    wheel.spin(w, { rng: seedSet ? rng : Math.random, reduced: reduced.matches, fast: !!(window.MASpinner && window.MASpinner.fast), onTick: tick, onDone: done });
  }
  function done(w) {
    box.classList.remove('spinning');
    var name = S.entries[w]; bannerSet(name, colorOf(w, S.entries.length)); say('The winner is ' + name);
    S.last = name;
    if (S.removeWinner) {
      spin._t = setTimeout(function () {
        var i = S.entries.indexOf(name); if (i < 0) return; S.entries.splice(i, 1); S.removed.push(name); wheel.glow = -1; save(); render(); draw();
        if (S.entries.length < 2) bannerSet(name, null, S.entries.length ? 'Only one is left. Put the winners back to keep going.' : 'That was the last one. Put the winners back to keep going.');
        else bannerSet(name, colorOf(Math.min(w, S.entries.length - 1), S.entries.length), 'Removed from the wheel');
      }, 1600);
    }
    $('#spinBtn').disabled = S.entries.length < 2; render();
  }
  function bannerSet(text, color, sub) {
    banner.textContent = ''; var b = document.createElement('span'); b.className = 'sp-win'; b.textContent = text; banner.appendChild(b);
    if (sub) { var s = document.createElement('span'); s.className = 'sp-sub'; s.textContent = sub; banner.appendChild(s); }
    banner.style.background = color || ''; banner.style.color = color ? SW.textOn(color) : ''; banner.classList.toggle('won', !!color);
  }

  /* ---- the class list (js/classes.js) ---- */
  function C() { return window.MAClasses || null; }
  function activeClass() { var c = C(); if (!c) return null; try { var cur = c.current(); return cur && Array.isArray(cur.students) ? cur : null; } catch (e) { return null; } }
  function settingsHref() { return '../../settings/#classListSettings'; }
  function paintClass() {
    var cls = activeClass(), btn = $('#classBtn'), hint = $('#classHint'), n = cls ? cls.students.length : 0;
    btn.disabled = !n || wheel.spinning; hint.textContent = '';
    if (n) { hint.appendChild(document.createTextNode('From ' + (cls.name || 'your class') + ' (' + n + (n === 1 ? ' student' : ' students') + ')')); }
    else {
      hint.appendChild(document.createTextNode('No class list yet. '));
      var a = document.createElement('a'); a.href = settingsHref(); a.className = 'sp-hint-link'; a.textContent = 'Add your students in Settings'; hint.appendChild(a);
    }
  }
  function remember(what) { S.undo = { entries: S.entries.slice(), removed: S.removed.slice(), what: what, orig: what, redo: false }; }
  function useClass() {
    if (blk(true) || wheel.spinning) return;
    var cls = activeClass(); if (!cls || !cls.students.length) { paintClass(); return; }
    var names = clean(cls.students);
    if (names.join('\n') === S.entries.join('\n') && !S.removed.length) { bannerSet('Your class list is already on the wheel', null); say('Your class list is already on the wheel.'); return; }
    if (S.entries.length || S.removed.length) remember('Filled from ' + (cls.name || 'your class') + '.'); else S.undo = null;
    S.entries = names; S.removed = []; wheel.glow = -1; save(); render(); draw();
    bannerSet('Tap the wheel or press Spin', null, names.length + (names.length === 1 ? ' name' : ' names') + ' from ' + (cls.name || 'your class'));
    say(names.length + ' names from ' + (cls.name || 'your class') + ' are on the wheel.' + (S.undo ? ' Undo puts your earlier entries back.' : ''));
  }
  function undo() {
    if (blk(true) || !S.undo || wheel.spinning) return;
    var back = S.undo, orig = back.orig || back.what, redo = !back.redo;
    S.undo = { entries: S.entries.slice(), removed: S.removed.slice(), orig: orig, what: redo ? 'Your earlier entries are back.' : orig, redo: redo };
    S.entries = back.entries.slice(); S.removed = back.removed.slice(); wheel.glow = -1; save(); render(); draw();
    bannerSet('Tap the wheel or press Spin', null); say(redo ? 'Your earlier entries are back. Redo puts the new ones back.' : 'The new entries are back.');
    $('#undoBtn').focus();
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
      x.addEventListener('click', function () { if (blk(true)) return; S.entries.splice(i, 1); wheel.glow = -1; save(); render(); draw(); say('Removed ' + t); });
      li.appendChild(sw); li.appendChild(inp); li.appendChild(x); list.appendChild(li);
    });
    $('#count').textContent = n + (n === 1 ? ' entry' : ' entries');
    $('#spinBtn').disabled = wheel.spinning || n < 2; $('#restoreBtn').disabled = !S.removed.length; $('#restoreBtn').textContent = S.removed.length ? 'Put winners back (' + S.removed.length + ')' : 'Put winners back';
    $('#removeOpt').setAttribute('aria-pressed', S.removeWinner); $('#soundOpt').setAttribute('aria-pressed', S.sound); $('#soundOpt').textContent = 'Tick sound: ' + (S.sound ? 'on' : 'off');
    $('#clearAll').disabled = !n;
    $('#undoBox').hidden = !S.undo; if (S.undo) { $('#undoText').textContent = S.undo.what || 'The entries were replaced.'; $('#undoBtn').textContent = S.undo.redo ? 'Redo' : 'Undo'; }
    paintClass();
  }
  function addMany(arr) {
    if (blk(true)) return 0;
    var added = 0; clean(arr).forEach(function (t) { if (S.entries.length < MAX_ENTRIES) { S.entries.push(t); added++; } });
    if (added) { wheel.glow = -1; save(); render(); draw(); say(added + ' added'); } return added;
  }
  $('#addForm').addEventListener('submit', function (e) { e.preventDefault(); var v = $('#addIn').value; if (addMany(v.split(/\r?\n/))) { $('#addIn').value = ''; var l = list.lastElementChild; if (l) l.scrollIntoView({ block: 'nearest' }); } $('#addIn').focus(); });
  $('#addIn').addEventListener('paste', function (e) {
    var t = (e.clipboardData || window.clipboardData).getData('text'); if (/\r?\n/.test(t.trim())) { e.preventDefault(); addMany(t.split(/\r?\n/)); }
  });
  $('#manyBtn').addEventListener('click', function () { var on = $('#manyBox').hidden; $('#manyBox').hidden = !on; this.setAttribute('aria-expanded', on); if (on) $('#manyIn').focus(); });
  $('#manyAdd').addEventListener('click', function () { if (addMany($('#manyIn').value.split(/\r?\n/))) { $('#manyIn').value = ''; $('#manyBox').hidden = true; $('#manyBtn').setAttribute('aria-expanded', 'false'); } });
  $('#removeOpt').addEventListener('click', function () { S.removeWinner = !S.removeWinner; save(); render(); say(S.removeWinner ? 'Winners will be removed after each spin.' : 'Winners stay on the wheel.'); });
  $('#soundOpt').addEventListener('click', function () { S.sound = !S.sound; save(); render(); if (S.sound) tick(); });
  $('#restoreBtn').addEventListener('click', function () { if (!S.removed.length) return; S.entries = S.entries.concat(S.removed).slice(0, MAX_ENTRIES); S.removed = []; wheel.glow = -1; save(); render(); draw(); bannerSet('Winners are back on the wheel', null); });
  $('#classBtn').addEventListener('click', useClass);
  $('#undoBtn').addEventListener('click', undo);
  document.addEventListener('ma:classes', paintClass);

  /* quick lists and clear (confirm when something would be lost; Undo brings it back) */
  function ask(kind, opener) {
    if (blk(true)) return;
    pendingList = kind; lastFocus = opener;
    $('#modalTitle').textContent = kind === 'clear' ? 'Clear all entries?' : 'Replace the entries?';
    $('#modalText').textContent = kind === 'clear' ? 'The wheel will be empty. You can undo this.' : 'The entries on the wheel will be replaced by ' + NAMES[kind] + '. You can undo this.';
    $('#modalYes').textContent = kind === 'clear' ? 'Yes, clear all' : 'Yes, replace';
    $('#modal').hidden = false; $('#modalNo').focus();
  }
  function closeModal() { $('#modal').hidden = true; pendingList = null; if (lastFocus) lastFocus.focus(); }
  function applyList(kind) {
    if (blk(false)) return;
    if (S.entries.length || S.removed.length) remember(kind === 'clear' ? 'The wheel was cleared.' : 'The entries were replaced.');
    S.entries = kind === 'clear' ? [] : LISTS[kind].slice(); S.removed = []; wheel.glow = -1; save(); render(); draw();
    bannerSet(kind === 'names' ? 'Type or paste your class names' : kind === 'clear' ? 'Add some entries' : 'Tap the wheel or press Spin', null);
    if (kind === 'names' || kind === 'clear') $('#addIn').focus();
  }
  document.querySelectorAll('[data-list]').forEach(function (b) { b.addEventListener('click', function () { if (blk(true)) return; if (S.entries.length || S.removed.length) ask(b.dataset.list, b); else applyList(b.dataset.list); }); });
  $('#clearAll').addEventListener('click', function () { ask('clear', this); });
  $('#modalNo').addEventListener('click', closeModal);
  $('#modal').addEventListener('pointerdown', function (e) { if (e.target === this) closeModal(); });
  $('#modal').addEventListener('keydown', function (e) { if (e.key === 'Tab') { var f = [$('#modalYes'), $('#modalNo')], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + 2) % 2].focus(); } if (e.key === 'Escape') closeModal(); });
  $('#modalYes').addEventListener('click', function () { var k = pendingList; $('#modal').hidden = true; pendingList = null; if (k) applyList(k); if (lastFocus && document.contains(lastFocus) && !(k === 'names' || k === 'clear')) lastFocus.focus(); });

  /* spin triggers: the Spin button, tapping the wheel, Enter/Space on the wheel */
  $('#spinBtn').addEventListener('click', function () { spin(); });
  var downAt = null;
  canvas.addEventListener('pointerdown', function (e) { downAt = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', function (e) { if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 12) spin(); downAt = null; });
  canvas.addEventListener('pointercancel', function () { downAt = null; });
  canvas.tabIndex = 0; canvas.setAttribute('role', 'button'); canvas.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); spin(); } });

  /* ---- Present: only the banner and a big wheel (console switch tool-spinner-present; the button stays hidden while it is Off) ---- */
  var pres = { on: false, opener: null, fs: false };
  function setPresent(on) {
    if (pres.on === on) return; pres.on = on;
    document.body.classList.toggle('sp-present', on); document.body.classList.toggle('present', on);
    $('#spExit').hidden = !on; $('#presentBtn').setAttribute('aria-pressed', on ? 'true' : 'false');
    if (on) { pres.opener = document.activeElement; try { var r = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (r && r.then) r.then(function () { pres.fs = true; }, function () {}); } catch (e) {} }
    else { if (pres.fs && document.fullscreenElement && document.exitFullscreen) { try { document.exitFullscreen().catch(function () {}); } catch (e) {} } pres.fs = false; }
    requestAnimationFrame(fitCanvas);
    if (on) canvas.focus({ preventScroll: true }); else if (pres.opener && document.contains(pres.opener) && !pres.opener.closest('[hidden]')) pres.opener.focus({ preventScroll: true });
    say(on ? 'Present mode. Tap the wheel or press Enter to spin. Press Escape to leave.' : 'Left present mode.');
  }
  $('#presentBtn').addEventListener('click', function () { setPresent(!pres.on); });
  $('#spExit').addEventListener('click', function () { setPresent(false); });
  document.addEventListener('keydown', function (e) { if (pres.on && (e.key === 'Escape' || e.key === 'Esc') && $('#modal').hidden) { e.preventDefault(); setPresent(false); } });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && pres.fs && pres.on) { pres.fs = false; setPresent(false); } });

  if (window.ResizeObserver) new ResizeObserver(fitCanvas).observe(box); else window.addEventListener('resize', fitCanvas);
  window.MASpinner = {
    fast: false, seed: seed, spin: spin, get spinning() { return wheel.spinning; }, get entries() { return S.entries.slice(); }, get removed() { return S.removed.slice(); }, get last() { return S.last || null; },
    get rotation() { return wheel.rot; }, get winnerIndex() { return indexAt(wheel.rot); }, get plan() { return wheel.plan; }, get undo() { return S.undo; },
    useClass: useClass, present: setPresent, wheel: wheel
  };
  render(); draw(); fitCanvas();
})();

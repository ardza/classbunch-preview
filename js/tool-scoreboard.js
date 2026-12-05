/* Scoreboard: table points or team points for the projector. Names, colors, scores and settings are kept in localStorage (ma:scoreboard:v1). */
(function () {
  'use strict';
  var $ = MATools.$, KEY = 'ma:scoreboard:v1', MIN_N = 2, MAX_N = 10, MAXS = 9999, MINS = -999;
  var COLORS = [
    ['Red', '#D92B1B'], ['Blue', '#2F6BDC'], ['Green', '#25803A'], ['Gold', '#F2B600'], ['Purple', '#7B4FC9'],
    ['Orange', '#E8731A'], ['Teal', '#0B7A83'], ['Pink', '#C42A80'], ['Brown', '#8B5A2B'], ['Gray', '#5B6578']
  ];
  var board = $('#board'), modal = $('#modal'), cards = [], openPal = -1, pending = null, lastFocus = null;
  var reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  function fresh() {
    var g = []; for (var i = 0; i < MAX_N; i++) g.push({ name: '', color: i, score: 0 });
    return { v: 1, mode: 'tables', n: 4, goal: 0, custom: 10, sort: false, groups: g };
  }
  function int(v, a, b, d) { v = parseInt(v, 10); return isFinite(v) ? Math.max(a, Math.min(b, v)) : d; }
  function load() {
    var s = fresh(), raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object') return s;
    s.mode = raw.mode === 'teams' ? 'teams' : 'tables';
    s.n = int(raw.n, MIN_N, MAX_N, 4); s.goal = int(raw.goal, 0, MAXS, 0); s.custom = int(raw.custom, MINS, 999, 10); s.sort = !!raw.sort;
    if (Array.isArray(raw.groups)) raw.groups.slice(0, MAX_N).forEach(function (g, i) {
      if (!g || typeof g !== 'object') return;
      s.groups[i] = { name: typeof g.name === 'string' ? g.name.slice(0, 20) : '', color: int(g.color, 0, COLORS.length - 1, i), score: int(g.score, MINS, MAXS, 0) };
    });
    return s;
  }
  var S = load();
  /* Console switch edit-scoreboard (Premium / Off): renaming the tables and teams. Scores can always be changed. */
  function blk(show) { return !!(window.MAFeatures && MAFeatures.blocked && MAFeatures.blocked('edit-scoreboard', show)); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked: keep working in memory */ } }
  function say(t) { MATools.announce(t || ''); }
  function word() { return S.mode === 'teams' ? 'Team' : 'Table'; }
  function defName(i) { return word() + ' ' + (i + 1); }
  function nameOf(i) { return (S.groups[i].name || '').trim() || defName(i); }
  function lum(hex) { var c = [1, 3, 5].map(function (k) { var v = parseInt(hex.substr(k, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
  function textOn(hex) { var l = lum(hex); return (1.05 / (l + .05)) >= (l + .05) / (lum('#26243A') + .05) ? '#FFFFFF' : '#26243A'; }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function fmt(v) { return v < 0 ? '\u2212' + (-v) : String(v); }

  function customLabel() { return S.custom < 0 ? '\u2212' + (-S.custom) : '+' + S.custom; }

  function build() {
    board.textContent = ''; cards = []; openPal = -1;
    board.dataset.n = S.n;
    for (var i = 0; i < S.n; i++) { cards.push(makeCard(i)); board.appendChild(cards[i]); }
    refresh();
  }
  function makeCard(i) {
    var c = el('article', 'sb-card'); c.setAttribute('role', 'group');
    var head = el('div', 'sb-head');
    var inp = el('input', 'sb-name'); inp.type = 'text'; inp.maxLength = 20; inp.title = "Tap to rename"; inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('autocapitalize', 'words');
    var cb = el('button', 'sb-colorbtn', 'Color'); cb.type = 'button'; cb.setAttribute('aria-haspopup', 'true'); cb.setAttribute('aria-expanded', 'false');
    head.appendChild(inp); head.appendChild(cb);
    var pal = el('div', 'sb-pal'); pal.hidden = true; pal.setAttribute('role', 'group'); pal.setAttribute('aria-label', 'Choose a color');
    COLORS.forEach(function (col, k) {
      var b = el('button', 'sb-chip'); b.type = 'button'; b.style.background = col[1]; b.setAttribute('aria-label', col[0]); b.dataset.k = k;
      b.addEventListener('click', function () { S.groups[i].color = k; save(); setPal(-1); refresh(); say(nameOf(i) + ' is now ' + col[0] + '.'); cb.focus(); });
      pal.appendChild(b);
    });
    var mid = el('div', 'sb-mid');
    var score = el('div', 'sb-score', '0'); score.setAttribute('aria-hidden', 'true');
    var lead = badge('lead', '\u2605', 'Leader'), goal = badge('goal', '\u2713', 'Goal reached'); lead.hidden = goal.hidden = true;
    head.insertBefore(goal, cb); head.insertBefore(lead, goal);
    mid.appendChild(score);
    var btns = el('div', 'sb-btns');
    var defs = [['minus', -1, '\u22121'], ['plus1', 1, '+1'], ['plus5', 5, '+5'], ['custom', 0, '']];
    defs.forEach(function (d) {
      var b = el('button', 'sb-btn ' + d[0], d[2]); b.type = 'button';
      b.addEventListener('click', function () { change(i, d[0] === 'custom' ? S.custom : d[1]); });
      btns.appendChild(b);
    });
    var conf = el('div', 'sb-confetti'); conf.setAttribute('aria-hidden', 'true');
    c.appendChild(head); c.appendChild(pal); c.appendChild(mid); c.appendChild(btns); c.appendChild(conf);
    inp.setAttribute('data-ma-edit', 'edit-scoreboard'); inp.setAttribute('data-ma-edit-badge', 'no');
    inp.addEventListener('input', function () { if (blk(false)) { inp.value = nameOf(i); return; } S.groups[i].name = inp.value.slice(0, 20); save(); c.setAttribute('aria-label', nameOf(i)); fixButtonLabels(i); });
    inp.addEventListener('change', function () { fixName(i); });
    inp.addEventListener('blur', function () { fixName(i); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); });
    inp.addEventListener('focus', function () { setTimeout(function () { try { inp.select(); } catch (e) {} }, 0); });
    cb.addEventListener('click', function () { setPal(openPal === i ? -1 : i); });
    c._ = { inp: inp, cb: cb, pal: pal, score: score, lead: lead, goal: goal, btns: btns, conf: conf };
    return c;
  }
  function badge(cls, icon, text) { var b = el('span', 'sb-badge ' + cls); b.appendChild(el('span', 'ic', icon)); b.lastChild.setAttribute('aria-hidden', 'true'); b.appendChild(el('span', 't', text)); return b; }
  function fixName(i) {
    if (blk(false)) { var c0 = cards[i]; if (c0) c0._.inp.value = nameOf(i); return; }
    var g = S.groups[i], t = (g.name || '').replace(/\s+/g, ' ').trim(), c = cards[i];
    g.name = (t === defName(i)) ? '' : t; save();
    if (c) { c._.inp.value = nameOf(i); c.setAttribute('aria-label', nameOf(i)); fixButtonLabels(i); }
  }
  function fixButtonLabels(i) {
    var c = cards[i], n = nameOf(i), b = c._.btns.children;
    b[0].setAttribute('aria-label', 'Take 1 point from ' + n); b[1].setAttribute('aria-label', 'Add 1 point to ' + n); b[2].setAttribute('aria-label', 'Add 5 points to ' + n);
    b[3].setAttribute('aria-label', (S.custom < 0 ? 'Take ' + (-S.custom) + ' points from ' : 'Add ' + S.custom + ' points to ') + n);
    c._.cb.setAttribute('aria-label', 'Change color for ' + n);
  }
  function setPal(i) {
    openPal = i;
    cards.forEach(function (c, k) { var on = k === i; c._.pal.hidden = !on; c.classList.toggle('pal-open', on); c._.cb.setAttribute('aria-expanded', on ? 'true' : 'false'); });
  }

  function leaders() {
    var max = 0; for (var i = 0; i < S.n; i++) if (S.groups[i].score > max) max = S.groups[i].score;
    return max > 0 ? max : null;
  }
  function refresh() {
    var max = leaders(), order = [];
    for (var i = 0; i < S.n; i++) order.push(i);
    if (S.sort) order.sort(function (a, b) { return S.groups[b].score - S.groups[a].score || a - b; });
    cards.forEach(function (c, i) {
      var g = S.groups[i], col = COLORS[g.color][1], u = c._;
      c.style.setProperty('--gc', col); c.style.setProperty('--gt', textOn(col));
      if (document.activeElement !== u.inp) u.inp.value = nameOf(i);
      c.setAttribute('aria-label', nameOf(i));
      u.score.textContent = fmt(g.score);
      var isLead = max !== null && g.score === max, reached = S.goal > 0 && g.score >= S.goal;
      c.classList.toggle('lead', isLead); c.classList.toggle('won', reached);
      u.lead.hidden = !isLead; u.goal.hidden = !reached;
      u.btns.children[3].textContent = customLabel(); u.btns.children[3].disabled = S.custom === 0;
      c.style.order = order.indexOf(i);
      u.pal.querySelectorAll('.sb-chip').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.k === g.color ? 'true' : 'false'); });
      fixButtonLabels(i);
    });
    $('#modeTables').setAttribute('aria-pressed', S.mode === 'tables'); $('#modeTeams').setAttribute('aria-pressed', S.mode === 'teams');
    $('#nOut').textContent = S.n; $('#nDown').disabled = S.n <= MIN_N; $('#nUp').disabled = S.n >= MAX_N;
    $('#nLab').textContent = S.mode === 'teams' ? 'Teams' : 'Tables';
    $('#sortBtn').setAttribute('aria-pressed', S.sort);
    if (document.activeElement !== $('#customIn')) $('#customIn').value = S.custom;
    if (document.activeElement !== $('#goalIn')) $('#goalIn').value = S.goal || '';
  }

  function change(i, d) {
    var g = S.groups[i], before = g.score; g.score = Math.max(MINS, Math.min(MAXS, before + d)); save(); refresh();
    var c = cards[i]; bump(c);
    MATools.announce(nameOf(i) + ': ' + g.score);
    if (S.goal > 0 && before < S.goal && g.score >= S.goal) celebrate(c, i);
  }
  function bump(c) {
    if (reduced.matches) return;
    var s = c._.score; s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump');
  }
  function celebrate(c, i) {
    say(nameOf(i) + ' reached the goal of ' + S.goal + '!');
    if (reduced.matches) return;
    var box = c._.conf; box.textContent = '';
    for (var k = 0; k < 26; k++) {
      var p = el('span', 'sb-conf'), a = (k / 26) * Math.PI * 2 + Math.random() * .5, r = 40 + Math.random() * 55;
      p.style.setProperty('--dx', Math.cos(a) * r + '%'); p.style.setProperty('--dy', (Math.sin(a) * r * .8 - 25) + '%'); p.style.setProperty('--rot', Math.round(Math.random() * 720 - 360) + 'deg');
      p.style.background = COLORS[(k * 3 + i) % COLORS.length][1]; p.style.animationDelay = (Math.random() * .12) + 's';
      box.appendChild(p);
    }
    setTimeout(function () { if (box) box.textContent = ''; }, 1800);
  }

  /* settings bar */
  function setMode(m) { if (S.mode === m) return; S.mode = m; save(); refresh(); say('Now keeping score for ' + (m === 'teams' ? 'teams' : 'tables') + '.'); }
  $('#modeTables').addEventListener('click', function () { setMode('tables'); });
  $('#modeTeams').addEventListener('click', function () { setMode('teams'); });
  function setN(n) { n = Math.max(MIN_N, Math.min(MAX_N, n)); if (n === S.n) return; S.n = n; save(); build(); say(n + ' ' + (S.mode === 'teams' ? 'teams' : 'tables') + '.'); }
  $('#nDown').addEventListener('click', function () { setN(S.n - 1); });
  $('#nUp').addEventListener('click', function () { setN(S.n + 1); });
  $('#customIn').addEventListener('input', function () { var v = this.value.trim(); S.custom = v === '' || v === '-' ? 0 : int(v, MINS, 999, S.custom); save(); refresh(); });
  $('#customIn').addEventListener('blur', function () { this.value = S.custom; });
  $('#goalIn').addEventListener('input', function () { S.goal = int(this.value, 0, MAXS, 0); if (this.value.trim() === '') S.goal = 0; save(); refresh(); });
  $('#goalIn').addEventListener('blur', function () { this.value = S.goal || ''; });
  $('#sortBtn').addEventListener('click', function () { S.sort = !S.sort; save(); refresh(); say(S.sort ? 'Sorted by score, highest first.' : 'Back to the usual order.'); });
  document.addEventListener('pointerdown', function (e) { if (openPal >= 0 && !e.target.closest('.sb-pal, .sb-colorbtn')) setPal(-1); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (!modal.hidden) closeModal(); else if (openPal >= 0) { var k = openPal; setPal(-1); cards[k]._.cb.focus(); } } });

  /* confirm dialogs */
  function ask(kind, opener) {
    pending = kind; lastFocus = opener;
    $('#modalTitle').textContent = kind === 'new' ? 'Start a new game?' : 'Reset all scores to 0?';
    $('#modalText').textContent = kind === 'new' ? 'This sets every score to 0 and puts the names, colors and number of groups back to the start.' : 'Names and colors stay the same.';
    $('#modalYes').textContent = kind === 'new' ? 'Yes, new game' : 'Yes, reset scores';
    modal.hidden = false; $('#modalNo').focus();
  }
  function closeModal() { modal.hidden = true; pending = null; if (lastFocus) lastFocus.focus(); }
  $('#resetBtn').addEventListener('click', function () { ask('scores', this); });
  $('#newBtn').addEventListener('click', function () { ask('new', this); });
  $('#modalNo').addEventListener('click', closeModal);
  modal.addEventListener('pointerdown', function (e) { if (e.target === modal) closeModal(); });
  modal.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var f = [$('#modalYes'), $('#modalNo')], i = f.indexOf(document.activeElement);
    e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + 2) % 2].focus();
  });
  $('#modalYes').addEventListener('click', function () {
    var kind = pending;
    if (kind === 'new') { var keepSort = S.sort; S = fresh(); S.sort = keepSort; save(); build(); say('New game. Everything is back to the start.'); }
    else { S.groups.forEach(function (g) { g.score = 0; }); save(); refresh(); say('All scores are 0.'); }
    modal.hidden = true; pending = null; if (lastFocus) lastFocus.focus();
  });

  window.MAScoreboard = { get state() { return JSON.parse(JSON.stringify(S)); } };
  build();
})();

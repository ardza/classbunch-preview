/* Games > Matching: a memory / match-up game for unit vocabulary. Plain JavaScript, no libraries.
   Units live in js/games-data.js (starters) and in this browser's localStorage key "ma:games:v1" (the teacher's edits and new units).
   Nothing is sent anywhere. Test hooks: ?seed=N makes the shuffle repeatable; window.MAMatch exposes the state. */
(function () {
  'use strict';
  var KEY = 'ma:games:v1';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function h(tag, attrs) {
    var e = document.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) { var v = attrs[k]; if (v === false || v == null) return; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null || c === false) continue; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
    return e;
  }
  var params = new URLSearchParams(location.search);
  var seedN = params.has('seed') ? (parseInt(params.get('seed'), 10) || 1) : 0;
  function rand() {
    if (seedN) { seedN = (seedN + 0x6D2B79F5) | 0; var t = Math.imul(seedN ^ (seedN >>> 15), 1 | seedN); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    if (window.crypto && crypto.getRandomValues) { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; }
    return Math.random();
  }
  function shuffle(arr) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function announce(m) { var a = $('#announce'); if (a) a.textContent = m; }
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- saved data ---------- */
  var DEFAULTS = (window.MAGamesData || []).map(function (u) { return { id: u.id, name: u.name, icon: u.icon || '📚', pairs: u.pairs.map(function (p) { return [p[0], p[1]]; }), builtin: true }; });
  var RETIRED = {}; (window.MAGamesRetired || []).forEach(function (id) { RETIRED[id] = 1; });
  var OLD_NAMES = { 'states-all': ['States & Capitals: all 50'] };
  var MAXU = 40, MAXP = 200;
  function cleanPairs(ps) {
    var out = []; (Array.isArray(ps) ? ps : []).forEach(function (p) {
      if (!Array.isArray(p) || out.length >= MAXP) return;
      var a = String(p[0] == null ? '' : p[0]).trim().slice(0, 80), b = String(p[1] == null ? '' : p[1]).trim().slice(0, 160); if (a && b) out.push([a, b]);
    }); return out;
  }
  function migrateName(u) {
    var d = DEFAULTS.filter(function (x) { return x.id === u.id; })[0], old = OLD_NAMES[u.id];
    if (u.builtin && d && old && old.indexOf(u.name) >= 0) u.name = d.name;
    return u;
  }
  function load() {
    var raw = null; try { raw = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    var S = { v: 1, units: [], deleted: [], size: 16, teams: 0 };
    if (raw && typeof raw === 'object') {
      if ([12, 16, 20].indexOf(raw.size) >= 0) S.size = raw.size;
      if ([0, 2, 3, 4].indexOf(raw.teams) >= 0) S.teams = raw.teams;
      if (Array.isArray(raw.deleted)) S.deleted = raw.deleted.filter(function (x) { return typeof x === 'string' && !RETIRED[x]; });
      (Array.isArray(raw.units) ? raw.units : []).slice(0, MAXU).forEach(function (u) {
        if (!u || typeof u.id !== 'string' || typeof u.name !== 'string') return;
        if (RETIRED[u.id]) return;
        S.units.push(migrateName({ id: u.id.slice(0, 40), name: u.name.trim().slice(0, 60) || 'My unit', icon: typeof u.icon === 'string' ? u.icon.slice(0, 8) : '📚', pairs: cleanPairs(u.pairs), builtin: !!u.builtin && DEFAULTS.some(function (d) { return d.id === u.id; }) }));
      });
    }
    // starter units that are not saved yet (and not deleted by the teacher) are added in their usual order
    var have = {}; S.units.forEach(function (u) { have[u.id] = 1; });
    var missing = DEFAULTS.filter(function (d) { return !have[d.id] && S.deleted.indexOf(d.id) < 0; }).map(function (d) { return { id: d.id, name: d.name, icon: d.icon, pairs: d.pairs.map(function (p) { return p.slice(); }), builtin: true }; });
    S.units = missing.concat(S.units); if (!raw) S.units = missing;
    return S;
  }
  var S = load();
  /* Unit editing is Premium (switch "unit-editing"; admins and Premium plans always may). Without the account scripts nothing is gated.
     save() is also used for game options (teams), so only the unit-editing writes go through saveUnits(). */
  function editBlocked(showDialog) {
    var F = window.MAFeatures, Sw = window.MASwitches;
    if (Sw && typeof Sw.isOff === 'function' && Sw.isOff('unit-editing')) return true;
    if (Sw && typeof Sw.isSoon === 'function' && Sw.isSoon('unit-editing')) { if (showDialog && typeof Sw.showSoon === 'function') Sw.showSoon('unit-editing'); return true; }
    if (F && typeof F.locked === 'function' && F.locked('unit-editing')) { if (showDialog && typeof F.showModal === 'function') F.showModal('unit-editing'); return true; }
    return false;
  }
  /* ?edit=1 while the plan check is still out: a short "Checking your plan…" note instead of the picker (no picker flash).
     stuck: the check has taken about 10s or failed and is being retried, so say so and offer a way back to the games. */
  function planWait(on, stuck) {
    var note = document.getElementById('gxPlanWait'), pick = document.getElementById('vPick');
    if (!on) { if (note) note.remove(); return; }
    ['vPick', 'vPlay', 'vEdit'].forEach(function (id) { var v = document.getElementById(id); if (v) v.hidden = true; });
    document.body.setAttribute('data-view', 'checking');
    if (!note && pick) { note = h('div', { id: 'gxPlanWait', class: 'gx-plan-wait', role: 'status' }); pick.parentNode.insertBefore(note, pick); }
    if (!note || note.getAttribute('data-stuck') === String(!!stuck)) return;
    note.setAttribute('data-stuck', String(!!stuck)); note.textContent = '';
    note.appendChild(h('p', { class: 'gx-plan-msg', text: stuck ? 'We could not check your plan yet. Still trying\u2026' : 'Checking your plan\u2026' }));
    if (stuck) note.appendChild(h('a', { class: 'tbtn gx-plan-back', href: '../', text: 'Back to games' }));
  }
  /* ?edit=1 opens the editor while the page is still loading, before the sign-in check is back (see openEditLink in games-common.js). */
  /* checks the lock itself before every show('edit') (Y1); show() keeps its own check too */
  function openEditLink() {
    var A = window.MAAccounts;
    document.documentElement.classList.remove('gx-edit-link');   /* set by theme.js so the picker cannot flash before this runs */
    if (!A || typeof A.whenReady !== 'function' || !A.pending) { if (editBlocked(true)) { show('pick'); return; } show('edit'); return; }
    if (!editBlocked(false)) { show('edit'); A.whenReady().then(function () { if (editBlocked(false)) { show('pick'); editBlocked(true); } }); return; }
    /* wait as long as it takes: about 10s in, or if the check came back unanswered (a remembered sign-in the server has not
       confirmed yet), say we are still trying; the editor or the Premium dialog only comes once the server has answered */
    planWait(true);
    var finished = false, timer = setTimeout(function () { if (!finished) planWait(true, true); }, 10000);
    var finish = function () {
      if (finished) return; finished = true; clearTimeout(timer); window.removeEventListener('ma-acc-state', check); planWait(false);
      if (editBlocked(true)) { show('pick'); return; } show('edit');
    };
    var check = function () { if (A.pending) return; if (A.confirmed === false && A.user) { planWait(true, true); return; } finish(); };
    window.addEventListener('ma-acc-state', check);
    A.whenReady().then(check, check);
  }
  function saveUnits() { if (editBlocked(false)) return false; save(); return true; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function unitById(id) { return S.units.filter(function (u) { return u.id === id; })[0]; }
  function newId() { return 'u' + Date.now().toString(36) + Math.floor(rand() * 1e4).toString(36); }

  /* ---------- views ---------- */
  var views = { pick: $('#vPick'), play: $('#vPlay'), edit: $('#vEdit') }, current = 'pick';
  function show(v) {
    if (v === 'edit' && editBlocked(true)) v = 'pick';   /* also covers ?edit=1 */
    current = v; Object.keys(views).forEach(function (k) { views[k].hidden = k !== v; });
    document.body.setAttribute('data-view', v); window.scrollTo(0, 0); sizeStage();
    if (v === 'pick') renderPick(); if (v === 'edit') renderEdit();
  }
  function sizeStage() { var hd = $('#siteHeader'); document.documentElement.style.setProperty('--hdrh', (hd ? hd.offsetHeight : 64) + 'px'); }

  /* ---------- unit picker ---------- */
  var SIZES = [[12, 'Easy', '12 cards'], [16, 'Medium', '16 cards'], [20, 'Hard', '20 cards']];
  function renderPick() {
    var sz = $('#sizeBtns'); sz.textContent = '';
    SIZES.forEach(function (s) { sz.append(h('button', { type: 'button', class: 'tbtn', 'data-size': s[0], 'aria-pressed': String(S.size === s[0]), text: s[1] + ' · ' + s[2], onclick: function () { S.size = s[0]; save(); renderPick(); } })); });
    var pl = $('#playerBtns'); pl.textContent = '';
    pl.append(h('button', { type: 'button', class: 'tbtn', id: 'modeSolo', 'aria-pressed': String(!S.teams), text: 'No teams', onclick: function () { S.teams = 0; save(); renderPick(); } }));
    pl.append(h('button', { type: 'button', class: 'tbtn', id: 'modeTeams', 'aria-pressed': String(!!S.teams), text: 'Teams', onclick: function () { S.teams = S.teams || 2; save(); renderPick(); } }));
    var tc = $('#teamCountBtns'); tc.hidden = !S.teams; tc.textContent = '';
    if (S.teams) { tc.append(h('span', { class: 'mt-lab', text: 'How many teams?' })); [2, 3, 4].forEach(function (n) { tc.append(h('button', { type: 'button', class: 'tbtn', 'data-teams': n, 'aria-pressed': String(S.teams === n), text: String(n), onclick: function () { S.teams = n; save(); renderPick(); } })); }); }
    var wn = $('#whoNote'); if (wn) { wn.hidden = !!S.teams; if (!S.teams && window.MAGamePicker) window.MAGamePicker.paintNote(wn); }
    var g = $('#unitGrid'); g.textContent = '';
    S.units.forEach(function (u, i) {
      var ok = u.pairs.length >= 2;
      g.append(h('button', { type: 'button', class: 'mt-unit', 'data-unit': u.id, style: '--uc:' + UC[i % UC.length], disabled: !ok, onclick: function () { startGame(u.id); } },
        h('span', { class: 'ui', 'aria-hidden': 'true', text: u.icon || '📚' }), h('span', { class: 'un', text: u.name }), h('span', { class: 'uc', text: ok ? u.pairs.length + ' pairs' : 'Add at least 2 pairs to play' })));
    });
    g.append(h('button', { type: 'button', class: 'mt-unit mt-new', id: 'createUnit', onclick: function () { if (editBlocked(true)) return; startCustom(); } },
      h('span', { class: 'ui', 'aria-hidden': 'true', text: '✏️' }), h('span', { class: 'un', text: 'Create your own' }), h('span', { class: 'uc', text: 'Make a custom unit' })));
    if (!S.units.length) g.append(h('p', { class: 'mt-empty', text: 'No built-in units are left. Choose “Create your own” or reset to the starter units.' }));
  }
  var UC = ['#0E6F78', '#B83A25', '#5B3FA8', '#2E7D32', '#1E5BC6', '#A15C00'];

  /* ---------- the game ---------- */
  var TEAMS = [['Red', '#C62828'], ['Blue', '#1E5BC6'], ['Green', '#2E7D32'], ['Purple', '#7B3FA8']];
  var G = null, timerId = 0, hideTimer = 0;
  function isPicture(t) { return !/[A-Za-z0-9]/.test(t) && t.length <= 12; }
  function startGame(id, opts) {
    var u = unitById(id); if (!u || u.pairs.length < 2) return; window.MAUsage && MAUsage.track('game', 'matching');
    opts = opts || {}; var size = opts.size || S.size, teams = opts.teams != null ? opts.teams : S.teams;
    var npairs = Math.min(size / 2, u.pairs.length), pick = shuffle(u.pairs.map(function (p, i) { return i; })).slice(0, npairs), cards = [];
    pick.forEach(function (pi, k) { var p = u.pairs[pi]; cards.push({ pair: k, side: 't', text: p[0] }, { pair: k, side: 'd', text: p[1] }); });
    cards = shuffle(cards); cards.forEach(function (c, i) { c.i = i; c.open = false; c.matched = false; c.team = -1; });
    clearTimeout(hideTimer); clearInterval(timerId);
    G = { unit: u.id, name: u.name, cards: cards, pairs: npairs, found: 0, first: null, wait: null, moves: 0, secs: 0, t0: 0, over: false, teams: teams ? TEAMS.slice(0, teams).map(function (t) { return { name: t[0], color: t[1], score: 0 }; }) : null, turn: 0, size: size };
    G.student = null; var pk = !G.teams && window.MAGamePicker ? window.MAGamePicker.next() : null; if (pk) G.student = pk.name;   // No teams: a random student, and a new one after each miss
    $('#win').hidden = true; show('play'); buildBoard(); renderHud(); if (pk) window.MAGamePicker.moment(pk, {}, null); announce(u.name + ': ' + cards.length + ' cards. Flip two cards to find a matching pair.');
  }
  function cols(n) {
    var w = window.innerWidth, ht = window.innerHeight;
    if (w < ht) return w < 600 ? 3 : 4;
    return n <= 16 ? 4 : 5;
  }
  function buildBoard() {
    var b = $('#board'); b.textContent = ''; var n = G.cards.length, c = cols(n);
    b.style.setProperty('--cols', c); b.style.setProperty('--rows', Math.ceil(n / c));
    G.cards.forEach(function (card) {
      var front = h('span', { class: 'face front ' + (card.side === 't' ? 'term' : 'def') + (isPicture(card.text) ? ' pic' : '') }, h('span', { class: 'ft', text: card.text }));
      var el = h('button', { type: 'button', class: 'mt-card', 'data-i': card.i, 'data-pair': card.pair, 'data-side': card.side, onclick: function () { flip(card.i); } },
        h('span', { class: 'inner' }, h('span', { class: 'face back', 'aria-hidden': 'true' }, h('span', { class: 'q', text: '?' })), front));
      card.el = el; b.append(el); label(card);
    });
    requestAnimationFrame(fitAll);
  }
  function label(card) { card.el.setAttribute('aria-label', card.open || card.matched ? (card.side === 't' ? 'Word: ' : 'Meaning: ') + card.text + (card.matched ? ', matched' : '') : 'Card ' + (card.i + 1) + ', face down'); card.el.classList.toggle('open', card.open || card.matched); card.el.classList.toggle('matched', card.matched); card.el.disabled = card.matched || G.over; }
  function fit(face) {
    var ft = face.querySelector('.ft'); if (!ft) return; var W = face.clientWidth, H = face.clientHeight; if (!W || !H) return;
    var pic = face.classList.contains('pic'), hi = pic ? Math.min(W, H) * .6 : Math.min(H * .34, W * .2, 64), lo = 15;
    if (!pic && face.classList.contains('def')) hi = Math.min(hi, 38);
    function ok(px) { ft.style.fontSize = px + 'px'; return ft.scrollHeight <= H - 8 && ft.scrollWidth <= W - 8; }
    while (hi - lo > 1) { var mid = (hi + lo) / 2; if (ok(mid)) lo = mid; else hi = mid; }
    ft.style.fontSize = Math.floor(ok(hi) ? hi : lo) + 'px';
  }
  function fitAll() { $$('#board .face.front').forEach(fit); }
  function flip(i) {
    if (!G || G.over) return; var c = G.cards[i];
    if (G.wait) { resolveWait(); }
    if (c.open || c.matched) return;
    if (!G.t0) { G.t0 = Date.now(); timerId = setInterval(tick, 250); }
    c.open = true; label(c);
    if (G.first == null) { G.first = i; announce((c.side === 't' ? 'Word: ' : 'Meaning: ') + c.text); return; }
    var a = G.cards[G.first], b = c; G.first = null; G.moves++;
    if (a.pair === b.pair && a.side !== b.side) {
      a.matched = b.matched = true; G.found++;
      if (G.teams) { a.team = b.team = G.turn; G.teams[G.turn].score++; a.el.style.setProperty('--tc', G.teams[G.turn].color); b.el.style.setProperty('--tc', G.teams[G.turn].color); }
      label(a); label(b); announce('A match! ' + a.text + ' and ' + b.text + '.'); renderHud();
      if (G.found === G.pairs) win();
    } else {
      G.wait = [a, b]; announce('Not a match: ' + b.text + '.'); renderHud();
      hideTimer = setTimeout(resolveWait, 1400);
    }
  }
  function resolveWait() {
    clearTimeout(hideTimer); if (!G || !G.wait) return; var w = G.wait; G.wait = null;
    w.forEach(function (c) { c.open = false; label(c); });
    if (G.teams) G.turn = (G.turn + 1) % G.teams.length;
    else if (window.MAGamePicker && !G.over) { var pk = window.MAGamePicker.next(); if (pk) { G.student = pk.name; renderHud(); window.MAGamePicker.moment(pk, {}, null); return; } }
    renderHud();
  }
  function tick() { if (!G || G.over) return; G.secs = Math.floor((Date.now() - G.t0) / 1000); renderHud(); }
  function fmt(s) { return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); }
  function renderHud() {
    if (!G) return; $('#hudName').textContent = G.name; $('#hudMoves').textContent = G.moves; $('#hudTime').textContent = fmt(G.secs); $('#hudLeft').textContent = (G.pairs - G.found);
    var t = $('#teamBar'); t.hidden = !G.teams && !G.student; t.textContent = '';
    if (!G.teams && G.student && !G.over) t.append(h('div', { class: 'mt-team on mt-student', style: '--tc:#0B2559', 'data-student': G.student, title: G.student + "'s turn" }, h('span', { class: 'tt', text: G.student + "'s turn" })));
    else if (!G.teams) t.hidden = true;
    if (G.teams) G.teams.forEach(function (tm, k) {
      var on = k === G.turn && !G.over;
      t.append(h('div', { class: 'mt-team' + (on ? ' on' : ''), 'data-team': k, style: '--tc:' + tm.color, 'aria-label': tm.name + ' team, ' + tm.score + (tm.score === 1 ? ' point' : ' points') + (on ? ', your turn' : '') },
        h('span', { class: 'tn', text: tm.name }), h('span', { class: 'ts', text: String(tm.score) }), h('span', { class: 'tt', text: on ? '◀ Turn' : '' })));
    });
  }
  function win() {
    G.over = true; clearInterval(timerId); G.secs = G.t0 ? Math.floor((Date.now() - G.t0) / 1000) : 0; renderHud(); G.cards.forEach(label);
    var title, sub;
    if (G.teams) {
      var best = Math.max.apply(null, G.teams.map(function (t) { return t.score; })), ws = G.teams.filter(function (t) { return t.score === best; });
      title = ws.length === 1 ? ws[0].name + ' team wins!' : 'It’s a tie!'; sub = G.teams.map(function (t) { return t.name + ' ' + t.score; }).join(' · ');
      $('#winCard').style.setProperty('--tc', ws.length === 1 ? ws[0].color : '#0E6F78');
    } else { title = 'You matched them all!'; sub = G.moves + ' moves · ' + fmt(G.secs); $('#winCard').style.setProperty('--tc', '#0E6F78'); }
    $('#winTitle').textContent = title; $('#winSub').textContent = sub; $('#win').hidden = false; confetti(); announce(title + ' ' + sub);
    setTimeout(function () { var b = $('#winAgain'); if (b && !$('#win').hidden) b.focus(); }, 50);
  }
  function confetti() {
    var box = $('#confetti'); box.textContent = ''; if (reduceMotion) return; var cs = ['#C62828', '#1E5BC6', '#2E7D32', '#7B3FA8', '#FFC94A', '#0E6F78'];
    for (var i = 0; i < 60; i++) { var s = h('span', { style: 'left:' + Math.floor(rand() * 100) + '%;background:' + cs[i % cs.length] + ';animation-delay:' + (rand() * 1.2).toFixed(2) + 's;animation-duration:' + (2.2 + rand() * 1.6).toFixed(2) + 's;transform:rotate(' + Math.floor(rand() * 360) + 'deg)' }); box.append(s); }
  }
  function again() { if (G) startGame(G.unit, { size: G.size, teams: G.teams ? G.teams.length : 0 }); }
  $('#winAgain').addEventListener('click', again);
  $('#shuffleBtn').addEventListener('click', again);
  function toPick() { clearInterval(timerId); clearTimeout(hideTimer); G = null; $('#win').hidden = true; show('pick'); }
  $('#unitsBtn').addEventListener('click', toPick); $('#winUnits').addEventListener('click', toPick);
  $('#editBtn').addEventListener('click', function () { if (editBlocked(true)) return; show('edit'); });
  $('#winEdit').addEventListener('click', function () { if (editBlocked(true)) return; clearInterval(timerId); $('#win').hidden = true; show('edit'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && current === 'play' && !$('#win').hidden) toPick(); });
  var rz = 0; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { sizeStage(); if (current === 'play' && G) { var n = G.cards.length, c = cols(n), b = $('#board'); b.style.setProperty('--cols', c); b.style.setProperty('--rows', Math.ceil(n / c)); fitAll(); } }, 120); });

  /* ---------- the editor ---------- */
  var editId = null, saveT = 0;
  function parseLines(text) {
    var pairs = [], bad = [];
    String(text).split(/\r?\n/).forEach(function (line, k) {
      var t = line.trim(); if (!t) return; var a, b, m;
      if (t.indexOf('|') >= 0) { m = t.indexOf('|'); a = t.slice(0, m); b = t.slice(m + 1); }
      else if (t.indexOf('\t') >= 0) { m = t.indexOf('\t'); a = t.slice(0, m); b = t.slice(m + 1); }
      else if ((m = t.search(/\s[=–—-]\s/)) >= 0) { a = t.slice(0, m); b = t.slice(m + 3); }
      else { bad.push(k + 1); return; }
      a = a.trim(); b = b.trim(); if (!a || !b) { bad.push(k + 1); return; } pairs.push([a.slice(0, 80), b.slice(0, 160)]);
    });
    return { pairs: pairs.slice(0, MAXP), bad: bad, over: pairs.length > MAXP };
  }
  function pairsText(u) { return u.pairs.map(function (p) { return p[0] + ' | ' + p[1]; }).join('\n'); }
  function renderEdit() {
    var list = $('#edList'); list.textContent = '';
    S.units.forEach(function (u) { list.append(h('li', null, h('button', { type: 'button', class: 'mt-edit-unit', 'data-unit': u.id, 'aria-current': u.id === editId ? 'true' : null, onclick: function () { flushSave(); editId = u.id; renderEdit(); } }, h('span', { 'aria-hidden': 'true', text: (u.icon || '📚') + ' ' }), u.name, h('small', { text: ' · ' + u.pairs.length })))); });
    var u = unitById(editId), form = $('#edForm'); form.hidden = !u; $('#edNone').hidden = !!u;
    if (u) {
      $('#edName').value = u.name; $('#edText').value = pairsText(u); $('#edReset').hidden = !u.builtin; $('#edPlay').disabled = u.pairs.length < 2; $('#edDelPanel').hidden = true; $('#edDel').hidden = false; showStats(parseLines($('#edText').value), true);
    }
    $('#edAllPanel').hidden = true; $('#edAll').hidden = false;
  }
  function showStats(r, saved) {
    var msg = r.pairs.length + (r.pairs.length === 1 ? ' pair' : ' pairs') + (r.pairs.length < 2 ? ' (add at least 2 to play)' : '') + (saved ? ' · Saved ✓' : '');
    $('#edCount').textContent = msg;
    var w = $('#edWarn'); w.textContent = r.bad.length ? 'Line' + (r.bad.length > 1 ? 's ' : ' ') + r.bad.slice(0, 8).join(', ') + (r.bad.length > 1 ? ' need' : ' needs') + ' a “|” between the word and its meaning, so ' + (r.bad.length > 1 ? 'they are' : 'it is') + ' not saved.' : (r.over ? 'Only the first ' + MAXP + ' pairs are kept.' : ''); w.hidden = !w.textContent;
  }
  /* Kid-safe save check: every meaning (auto-filled, typed or pasted) is checked with the list in js/define.js.
     A line whose meaning is not classroom-friendly is left out of the saved unit, and a note says which lines. */
  function kidSafeSplit(r) {
    var keep = [], bad = [];
    var can = window.MADefine && typeof MADefine.meaningBlocked === 'function';
    (r.pairs || []).forEach(function (p) {
      if (can && MADefine.meaningBlocked(p[1])) bad.push(p[0]); else keep.push(p);
    });
    return { keep: keep, bad: bad };
  }
  function kidSafeNote(bad) {
    return (bad.length ? ' ' : '') + 'Not saved: ' + (bad.length > 1 ? 'the meanings for ' : 'the meaning for ') + bad.slice(0, 6).map(function (w) { return '“' + w + '”'; }).join(', ') + (bad.length > 6 ? ' and more' : '') + ' ' + (bad.length > 1 ? 'need' : 'needs') + ' classroom-friendly words. Please change ' + (bad.length > 1 ? 'them' : 'it') + '.';
  }
  function doSave() {
    saveT = 0; var u = unitById(editId); if (!u) return; var r = parseLines($('#edText').value);
    if (editBlocked(true)) return; u.name = $('#edName').value.trim().slice(0, 60) || 'My unit'; var ks = kidSafeSplit(r); u.pairs = ks.keep; saveUnits(); showStats(r, true); if (ks.bad.length) { var wn = $('#edWarn'); wn.textContent = (wn.textContent || '') + kidSafeNote(ks.bad); wn.hidden = false; } $('#edPlay').disabled = u.pairs.length < 2;
    var btn = $('.mt-edit-unit[data-unit="' + u.id + '"]'); if (btn) { btn.textContent = ''; btn.append(h('span', { 'aria-hidden': 'true', text: (u.icon || '📚') + ' ' }), u.name, h('small', { text: ' · ' + u.pairs.length })); }
  }
  function flushSave() { if (saveT) { clearTimeout(saveT); doSave(); } }
  function queueSave() { showStats(parseLines($('#edText').value), false); clearTimeout(saveT); saveT = setTimeout(doSave, 350); }
  $('#edText').addEventListener('input', queueSave); $('#edName').addEventListener('input', queueSave);
  if (window.MADefine) MADefine.wirePairEditor();

  function startCustom() {
    if (editBlocked(true)) return;
    flushSave(); if (S.units.length >= MAXU) { announce('That is the most units this page keeps.'); return; }
    var u = { id: newId(), name: 'My new unit', icon: '📝', pairs: [], builtin: false }; S.units.push(u); saveUnits(); editId = u.id; show('edit'); $('#edName').focus(); $('#edName').select();
  }
  $('#edNew').addEventListener('click', startCustom);
  $('#edDel').addEventListener('click', function () { $('#edDel').hidden = true; $('#edDelPanel').hidden = false; $('#edDelYes').focus(); });
  $('#edDelNo').addEventListener('click', function () { $('#edDelPanel').hidden = true; $('#edDel').hidden = false; });
  $('#edDelYes').addEventListener('click', function () {
    if (editBlocked(true)) return;
    var u = unitById(editId); if (!u) return; clearTimeout(saveT); saveT = 0;
    if (u.builtin && S.deleted.indexOf(u.id) < 0) S.deleted.push(u.id); S.units = S.units.filter(function (x) { return x !== u; }); editId = S.units[0] ? S.units[0].id : null; saveUnits(); renderEdit(); announce('Unit deleted.');
  });
  $('#edReset').addEventListener('click', function () {
    var u = unitById(editId), d = DEFAULTS.filter(function (x) { return x.id === editId; })[0]; if (!u || !d) return; if (editBlocked(true)) return; clearTimeout(saveT); saveT = 0;
    u.name = d.name; u.pairs = d.pairs.map(function (p) { return p.slice(); }); saveUnits(); renderEdit(); announce('This unit is back to the starter words.');
  });
  $('#edAll').addEventListener('click', function () { $('#edAll').hidden = true; $('#edAllPanel').hidden = false; $('#edAllNo').focus(); });
  $('#edAllNo').addEventListener('click', function () { $('#edAllPanel').hidden = true; $('#edAll').hidden = false; });
  $('#edAllYes').addEventListener('click', function () { if (editBlocked(true)) return; clearTimeout(saveT); saveT = 0; S.units = DEFAULTS.map(function (d) { return { id: d.id, name: d.name, icon: d.icon, pairs: d.pairs.map(function (p) { return p.slice(); }), builtin: true }; }); S.deleted = []; saveUnits(); editId = S.units[0].id; renderEdit(); announce('All units are back to the starter units.'); });
  $('#edPlay').addEventListener('click', function () { flushSave(); var id = editId; startGame(id); });
  $('#edDone').addEventListener('click', function () { flushSave(); show('pick'); });
  window.addEventListener('pagehide', flushSave);

  /* ---------- go ---------- */
  window.MAMatch = { get state() { return S; }, get game() { return G; }, start: startGame, parseLines: parseLines, seed: function (n) { seedN = n; }, reload: function () { S = load(); } };
  sizeStage(); editId = S.units[0] ? S.units[0].id : null;
  var qu = params.get('unit');
  if (params.get('edit') === '1') openEditLink();
  else if (qu && unitById(qu)) startGame(qu, { size: [12, 16, 20].indexOf(+params.get('cards')) >= 0 ? +params.get('cards') : undefined, teams: params.has('teams') ? (+params.get('teams') >= 2 ? Math.min(4, +params.get('teams')) : 0) : undefined });
  else show('pick');
})();

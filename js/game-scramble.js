/* Games > Word Scramble: unscramble the unit word; the meaning is shown as a hint. Shared units (ma:games:v1).
   Test hooks: ?seed=N, ?unit=, ?teams=; window.MAScramble. */
(function () {
  'use strict';
  var Gx = window.MAGames, $ = Gx.$, h = Gx.h;
  var prefs = Object.assign({ teams: 0 }, Gx.loadOpts().sc || {});
  prefs.teams = [0, 2, 3, 4].indexOf(+prefs.teams) >= 0 ? +prefs.teams : 0;
  if (Gx.params.has('teams')) prefs.teams = +Gx.params.get('teams') >= 2 ? Math.min(4, +Gx.params.get('teams')) : 0;
  function persist() { Gx.saveOpts({ sc: { teams: prefs.teams } }); }

  var views = { pick: $('#vPick'), play: $('#vPlay'), edit: $('#vEdit') }, current = 'pick';
  function show(v) {
    if (v === 'edit' && Gx.editBlocked(true)) v = 'pick';   /* editing units is Premium (switch unit-editing): also covers ?edit=1 */
    current = v; Object.keys(views).forEach(function (k) { views[k].hidden = k !== v; });
    document.body.setAttribute('data-view', v); window.scrollTo(0, 0); Gx.sizeStage();
    if (v === 'pick') renderPick();
    if (v === 'edit') { if (!views.edit.querySelector('#edList')) Gx.mountEditor(views.edit, { onDone: function () { show('pick'); }, onPlay: startGame, onEdit: function () { show('edit'); Gx.renderEdit(); } }); else Gx.renderEdit(); }
  }
  function renderPick() {
    var pl = $('#playerBtns'); pl.textContent = '';
    pl.append(h('button', { type: 'button', class: 'tbtn', id: 'modeSolo', 'aria-pressed': String(!prefs.teams), text: 'No teams', onclick: function () { prefs.teams = 0; persist(); renderPick(); } }));
    pl.append(h('button', { type: 'button', class: 'tbtn', id: 'modeTeams', 'aria-pressed': String(!!prefs.teams), text: 'Teams', onclick: function () { prefs.teams = prefs.teams || 2; persist(); renderPick(); } }));
    var tc = $('#teamCountBtns'); tc.hidden = !prefs.teams; tc.textContent = '';
    if (prefs.teams) { [2, 3, 4].forEach(function (n) { tc.append(h('button', { type: 'button', class: 'tbtn', 'data-teams': n, 'aria-pressed': String(prefs.teams === n), text: String(n), onclick: function () { prefs.teams = n; persist(); renderPick(); } })); }); }
    var wn = $('#whoNote'); if (wn) { wn.hidden = !!prefs.teams; if (!prefs.teams && window.MAGamePicker) window.MAGamePicker.paintNote(wn); }
    Gx.renderUnitGrid($('#unitGrid'), { minPairs: 1, onPick: startGame, onCreate: function () { if (Gx.editBlocked(true)) return; Gx.startCustom(); show('edit'); } });
  }

  var G = null;
  function letters(w) { return w.replace(/[^A-Za-z]/g, '').split(''); }
  function scrambleWord(w) {
    var chars = letters(w), tries = 0, out;
    if (chars.length < 2) return chars.join('');
    do { out = Gx.shuffle(chars); tries++; } while (out.join('').toLowerCase() === chars.join('').toLowerCase() && tries < 20);
    return out;
  }
  function startGame(id) {
    Gx.flushSave();
    var u = Gx.unitById(id); if (!u || !u.pairs.length) return; window.MAUsage && MAUsage.track('game', 'scramble');
    G = { unit: u.id, name: u.name, deck: Gx.shuffle(Gx.deck(u, false)), i: 0, teams: prefs.teams ? Gx.makeTeams(prefs.teams) : null, turn: 0, over: false, solved: 0 };
    $('#win').hidden = true; show('play'); deal();
  }
  function deal() {
    if (!G || G.i >= G.deck.length) { endRound(); return; }
    var c = G.deck[G.i];
    G.word = c.word; G.hint = c.hint;
    G.pool = scrambleWord(G.word).map(function (ch, i) { return { ch: ch, i: i, used: false }; });
    G.slots = letters(G.word).map(function () { return null; });
    G.won = false; G.revealed = false; G.message = '';
    var pk = !G.teams && window.MAGamePicker ? window.MAGamePicker.next() : null; G.student = pk ? pk.name : null;   // No teams: a random student each word
    renderPlay();
    if (pk) window.MAGamePicker.moment(pk, {}, null);
  }
  function answer() { return G.slots.map(function (s) { return s ? s.ch : ''; }).join(''); }
  function target() { return letters(G.word).join(''); }
  function place(i) {
    if (!G || G.won || G.revealed) return;
    var tile = G.pool[i]; if (!tile || tile.used) return;
    for (var s = 0; s < G.slots.length; s++) if (!G.slots[s]) { G.slots[s] = { ch: tile.ch, from: i }; tile.used = true; G.message = ''; renderPlay(); return; }
  }
  function take(s) {
    if (!G || G.won || G.revealed) return;
    var sl = G.slots[s]; if (!sl) return;
    G.pool[sl.from].used = false; G.slots[s] = null; G.message = ''; renderPlay();
  }
  function clearAns() {
    if (!G || G.won) return;
    G.pool.forEach(function (t) { t.used = false; }); G.slots = G.slots.map(function () { return null; }); G.message = ''; renderPlay();
  }
  function check() {
    if (!G || G.won || G.revealed) return false;
    if (G.slots.some(function (s) { return !s; })) { G.message = 'Fill every letter first.'; renderPlay(); return false; }
    if (answer().toLowerCase() === target().toLowerCase()) {
      G.won = true; G.solved++; if (G.teams) G.teams[G.turn].score++; G.message = 'Yes!';
      if (G.teams) G.turn = (G.turn + 1) % G.teams.length;
      renderPlay(); return true;
    }
    G.message = 'Not quite — try again.'; renderPlay(); return false;
  }
  function reveal() {
    if (!G || G.won) return;
    G.revealed = true; G.message = 'The word is “' + G.word + '”.';
    if (G.teams) G.turn = (G.turn + 1) % G.teams.length;
    renderPlay();
  }
  function skip() { if (!G) return; if (G.teams && !G.won) G.turn = (G.turn + 1) % G.teams.length; G.i++; deal(); }
  function next() { if (!G) return; if (G.won || G.revealed) { G.i++; deal(); } }
  function endRound() {
    G.over = true;
    if (G.teams) {
      var winner = G.teams.slice().sort(function (a, b) { return b.score - a.score; })[0];
      var tie = G.teams.filter(function (t) { return t.score === winner.score; }).length > 1;
      $('#winTitle').textContent = tie ? 'It is a tie!' : winner.name + ' wins!';
      $('#winSub').textContent = G.teams.map(function (t) { return t.name + ' ' + t.score; }).join(' · ');
    } else { $('#winTitle').textContent = 'Nice work!'; $('#winSub').textContent = 'You unscrambled ' + G.solved + ' of ' + G.deck.length + '.'; }
    $('#win').hidden = false; renderPlay();
  }
  function renderPlay() {
    if (!G) return;
    $('#hudName').textContent = G.name;
    Gx.renderTeamBar($('#teamBar'), G.teams, (G.over || G.won || G.revealed) ? -1 : (G.teams ? G.turn : -1), (G.over || G.won || G.revealed) ? null : G.student);
    $('#scHint').textContent = G.hint || '';
    var ans = $('#scAnswer'); ans.textContent = '';
    (G.slots || []).forEach(function (s, i) {
      ans.append(h('button', { type: 'button', class: 'sc-slot' + (s ? ' filled' : '') + (G.won ? ' ok' : ''), 'data-slot': i, text: s ? s.ch : '', onclick: function () { take(i); } }));
    });
    var pool = $('#scPool'); pool.textContent = '';
    (G.pool || []).forEach(function (t, i) {
      pool.append(h('button', { type: 'button', class: 'sc-tile', 'data-tile': i, disabled: t.used || G.won || G.revealed || G.over, text: t.ch, onclick: function () { place(i); } }));
    });
    $('#scMsg').textContent = G.message || (G.won || G.revealed ? '' : G.teams ? G.teams[G.turn].name + ' is up.' : (G.student ? G.student + ' is up.' : ''));
    $('#scNext').hidden = !(G.won || G.revealed) || G.over;
    $('#scCheck').disabled = !!(G.won || G.revealed || G.over);
    $('#scClear').disabled = !!(G.won || G.revealed || G.over);
    $('#scReveal').disabled = !!(G.won || G.revealed || G.over);
    $('#scSkip').disabled = !!(G.over);
  }

  $('#scCheck').addEventListener('click', check);
  $('#scClear').addEventListener('click', clearAns);
  $('#scReveal').addEventListener('click', reveal);
  $('#scSkip').addEventListener('click', skip);
  $('#scNext').addEventListener('click', next);
  $('#unitsBtn').addEventListener('click', function () { G = null; $('#win').hidden = true; show('pick'); });
  $('#editBtn').addEventListener('click', function () { if (Gx.editBlocked(true)) return; show('edit'); });
  $('#winAgain').addEventListener('click', function () { if (G) startGame(G.unit); });
  $('#winUnits').addEventListener('click', function () { G = null; $('#win').hidden = true; show('pick'); });
  document.addEventListener('keydown', function (e) {
    if (current !== 'play' || !G || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Enter') { e.preventDefault(); if (G.won || G.revealed) next(); else check(); }
    else if (e.key === 'Backspace') { e.preventDefault(); for (var i = G.slots.length - 1; i >= 0; i--) if (G.slots[i]) { take(i); break; } }
  });

  window.MAScramble = { get state() { return prefs; }, get game() { return G; }, start: startGame, place: place, take: take, check: check, clear: clearAns, reveal: reveal, skip: skip, next: next, answer: function () { return G ? answer() : ''; }, seed: Gx.seed };
  Gx.sizeStage();
  var qu = Gx.params.get('unit');
  if (Gx.params.get('edit') === '1') Gx.openEditLink(show);
  else if (qu && Gx.unitById(qu)) startGame(qu);
  else show('pick');
})();

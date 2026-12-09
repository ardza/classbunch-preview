/* Games > Word Guess (the folder and test hooks keep the old name): guess the unit word, with its meaning shown as a hint. Shared units (ma:games:v1).
   Test hooks: ?seed=N, ?unit=, ?teams=; window.MAHangman. */
(function () {
  'use strict';
  var Gx = window.MAGames, $ = Gx.$, h = Gx.h;
  var prefs = Object.assign({ teams: 0 }, Gx.loadOpts().hg || {});
  prefs.teams = [0, 2, 3, 4].indexOf(+prefs.teams) >= 0 ? +prefs.teams : 0;
  if (Gx.params.has('teams')) prefs.teams = +Gx.params.get('teams') >= 2 ? Math.min(4, +Gx.params.get('teams')) : 0;
  function persist() { Gx.saveOpts({ hg: { teams: prefs.teams } }); }
  var LIVES = 7;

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
  function lettersOf(w) { return w.toUpperCase().replace(/[^A-Z]/g, ''); }
  function startGame(id) {
    Gx.flushSave();
    var u = Gx.unitById(id); if (!u || !u.pairs.length) return; window.MAUsage && MAUsage.track('game', 'hangman');
    G = { unit: u.id, name: u.name, deck: Gx.shuffle(Gx.deck(u, false)), i: 0, teams: prefs.teams ? Gx.makeTeams(prefs.teams) : null, turn: 0, over: false, solved: 0 };
    $('#win').hidden = true; show('play'); deal();
  }
  function deal() {
    if (!G || G.i >= G.deck.length) { endRound(); return; }
    var c = G.deck[G.i], word = c.word;
    G.word = word; G.hint = c.hint; G.guessed = {}; G.wrong = 0; G.won = false; G.lost = false;
    var pk = !G.teams && window.MAGamePicker ? window.MAGamePicker.next() : null; G.student = pk ? pk.name : null;   // No teams: a random student each word
    renderPlay(); Gx.announce((G.teams ? G.teams[G.turn].name + ': ' : G.student ? G.student + ': ' : '') + 'Guess the word. Hint: ' + G.hint);
    if (pk) window.MAGamePicker.moment(pk, {}, null);
  }
  function masked() {
    return G.word.split('').map(function (ch) {
      var up = ch.toUpperCase();
      if (/[A-Z]/.test(up)) return G.guessed[up] ? ch : '_';
      return ch;
    }).join('');
  }
  function allIn() { return lettersOf(G.word).split('').every(function (c) { return G.guessed[c]; }); }
  function guess(letter) {
    if (!G || G.won || G.lost || G.over) return false;
    letter = String(letter || '').toUpperCase().replace(/[^A-Z]/g, ''); if (!letter || G.guessed[letter]) return false;
    G.guessed[letter] = true;
    if (lettersOf(G.word).indexOf(letter) < 0) {
      G.wrong++;
      if (G.wrong >= LIVES) { G.lost = true; finishWord(false); }
    } else if (allIn()) { G.won = true; finishWord(true); }
    renderPlay(); return true;
  }
  function finishWord(ok) {
    if (ok) { G.solved++; if (G.teams) G.teams[G.turn].score++; Gx.announce('Yes! The word was ' + G.word + '.'); }
    else Gx.announce('The word was ' + G.word + '.');
    if (G.teams) G.turn = (G.turn + 1) % G.teams.length;
  }
  function next() { if (!G) return; if (G.won || G.lost) { G.i++; deal(); } }
  function endRound() {
    G.over = true;
    var msg = 'You solved ' + G.solved + ' of ' + G.deck.length + '.';
    if (G.teams) {
      var winner = G.teams.slice().sort(function (a, b) { return b.score - a.score; })[0];
      var tie = G.teams.filter(function (t) { return t.score === winner.score; }).length > 1;
      $('#winTitle').textContent = tie ? 'It is a tie!' : winner.name + ' wins!';
      $('#winSub').textContent = G.teams.map(function (t) { return t.name + ' ' + t.score; }).join(' · ');
    } else { $('#winTitle').textContent = 'Nice work!'; $('#winSub').textContent = msg; }
    $('#win').hidden = false; renderPlay();
  }
  function renderPlay() {
    if (!G) return;
    $('#hudName').textContent = G.name;
    $('#hudLives').textContent = G.over ? '—' : String(Math.max(0, LIVES - G.wrong));
    Gx.renderTeamBar($('#teamBar'), G.teams, (G.over || G.won || G.lost) ? -1 : (G.teams ? G.turn : -1), (G.over || G.won || G.lost) ? null : G.student);
    $('#hgHint').textContent = G.hint || '';
    var mask = $('#hgMask'); mask.textContent = '';
    if (G.word) {
      var showAll = G.won || G.lost || G.over;
      G.word.split('').forEach(function (ch) {
        var up = ch.toUpperCase(), known = showAll || !/[A-Z]/.test(up) || G.guessed[up];
        mask.append(h('span', { class: 'hg-ch' + (/[A-Z]/.test(up) ? '' : ' hg-sp') + (G.lost && /[A-Z]/.test(up) && !G.guessed[up] ? ' miss' : ''), text: known ? ch : '_' }));
      });
    }
    drawGallows(G.wrong || 0, G.won);
    var pad = $('#hgPad'); pad.textContent = '';
    for (var i = 0; i < 26; i++) {
      var L = String.fromCharCode(65 + i), used = !!(G.guessed && G.guessed[L]);
      var hit = used && lettersOf(G.word || '').indexOf(L) >= 0;
      pad.append(h('button', { type: 'button', class: 'hg-key' + (used ? (hit ? ' hit' : ' miss') : ''), 'data-letter': L, disabled: used || G.won || G.lost || G.over, text: L, onclick: (function (x) { return function () { guess(x); }; })(L) }));
    }
    $('#hgNext').hidden = !(G.won || G.lost) || G.over;
    $('#hgStatus').textContent = G.won ? 'You got it!' : (G.lost ? 'The word was “' + G.word + '”.' : (G.teams ? G.teams[G.turn].name + ' is guessing.' : (G.student ? G.student + ' is guessing.' : 'Pick a letter.')));
  }
  /* Gentle picture: a little gift box holds 7 balloons. Each wrong guess pops one balloon (same 7 steps as before). */
  var BALLOONS = [[80, 30, '#F2593F'], [50, 52, '#FFC94A'], [110, 52, '#4FACFE'], [28, 82, '#2CDC7C'], [80, 74, '#A45CFF'], [132, 82, '#FF8FB1'], [80, 112, '#17A2A8']];
  function star(x, y, r, col) { return '<path d="M' + x + ' ' + (y - r) + 'L' + (x + r * 0.28) + ' ' + (y - r * 0.28) + 'L' + (x + r) + ' ' + y + 'L' + (x + r * 0.28) + ' ' + (y + r * 0.28) + 'L' + x + ' ' + (y + r) + 'L' + (x - r * 0.28) + ' ' + (y + r * 0.28) + 'L' + (x - r) + ' ' + y + 'L' + (x - r * 0.28) + ' ' + (y - r * 0.28) + 'Z" fill="' + col + '"/>'; }
  function drawGallows(wrong, won) {
    var s = $('#hgArt'), left = Math.max(0, LIVES - Math.min(LIVES, wrong)), out = '';
    BALLOONS.forEach(function (b, i) {
      if (i >= left) return;
      out += '<line x1="' + b[0] + '" y1="' + (b[1] + 18) + '" x2="80" y2="150" stroke="currentColor" stroke-width="1.5" opacity=".55"/>' +
        '<ellipse cx="' + b[0] + '" cy="' + b[1] + '" rx="15" ry="18" fill="' + b[2] + '" stroke="currentColor" stroke-width="2"/>' +
        '<ellipse cx="' + (b[0] - 5) + '" cy="' + (b[1] - 7) + '" rx="3" ry="5" fill="#fff" opacity=".6"/>';
    });
    if (wrong > 0 && wrong <= LIVES) { var pb = BALLOONS[LIVES - wrong]; out += star(pb[0], pb[1], 11, pb[2]); }
    out += '<rect x="58" y="150" width="44" height="30" rx="6" fill="#F6DEB4" stroke="currentColor" stroke-width="4"/>' +
      '<line x1="80" y1="150" x2="80" y2="180" stroke="#F2593F" stroke-width="5"/>' +
      '<circle cx="70" cy="164" r="2.2" fill="#2a1a10"/><circle cx="90" cy="164" r="2.2" fill="#2a1a10"/>' +
      '<path d="M72 171 Q80 177 88 171" fill="none" stroke="#5a3020" stroke-width="2" stroke-linecap="round"/>' +
      '<line x1="30" y1="184" x2="130" y2="184" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>';
    if (won) out += star(24, 30, 8, '#FFC94A') + star(138, 36, 6, '#FFC94A') + star(20, 126, 6, '#FF8FB1') + star(142, 124, 8, '#FFC94A');
    s.innerHTML = out;
  }

  $('#hgNext').addEventListener('click', next);
  $('#unitsBtn').addEventListener('click', function () { G = null; $('#win').hidden = true; show('pick'); });
  $('#editBtn').addEventListener('click', function () { if (Gx.editBlocked(true)) return; show('edit'); });
  $('#winAgain').addEventListener('click', function () { if (G) startGame(G.unit); });
  $('#winUnits').addEventListener('click', function () { G = null; $('#win').hidden = true; show('pick'); });
  document.addEventListener('keydown', function (e) {
    if (current !== 'play' || !G || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Enter' && (G.won || G.lost)) { e.preventDefault(); next(); return; }
    if (/^[a-zA-Z]$/.test(e.key)) { e.preventDefault(); guess(e.key); }
  });

  window.MAHangman = { get state() { return prefs; }, get game() { return G; }, start: startGame, guess: guess, next: next, masked: function () { return G ? masked() : ''; }, seed: Gx.seed, LIVES: LIVES };
  Gx.sizeStage();
  var qu = Gx.params.get('unit');
  if (Gx.params.get('edit') === '1') Gx.openEditLink(show);
  else if (qu && Gx.unitById(qu)) startGame(qu);
  else show('pick');
})();

/* Games > Password: a vocab word is shown to clue-givers; a classmate guesses it from one-word clues.
   Units and custom lists are shared (ma:games:v1). Test hooks: ?seed=N, ?unit=, ?teams=, ?timer=, ?mode=turns|full; window.MAPassword. */
(function () {
  'use strict';
  var Gx = window.MAGames, $ = Gx.$, h = Gx.h;
  var prefs = Object.assign({ teams: 2, timer: 60, mode: 'turns' }, Gx.loadOpts().pw || {});
  prefs.teams = Math.max(2, Math.min(4, Math.round(+prefs.teams || 2)));
  prefs.timer = Math.max(15, Math.min(180, Math.round(+prefs.timer || 60)));
  prefs.mode = prefs.mode === 'full' ? 'full' : 'turns';
  if (Gx.params.has('teams')) prefs.teams = Math.max(2, Math.min(4, +Gx.params.get('teams') || 2));
  if (Gx.params.has('timer')) prefs.timer = Math.max(15, Math.min(180, +Gx.params.get('timer') || 60));
  if (Gx.params.has('mode')) prefs.mode = Gx.params.get('mode') === 'full' ? 'full' : 'turns';
  function persist() { Gx.saveOpts({ pw: { teams: prefs.teams, timer: prefs.timer, mode: prefs.mode } }); }

  var views = { pick: $('#vPick'), play: $('#vPlay'), edit: $('#vEdit') }, current = 'pick';
  function show(v) {
    if (v === 'edit' && Gx.editBlocked(true)) v = 'pick';   /* editing units is Premium (switch unit-editing): also covers ?edit=1 */
    current = v; Object.keys(views).forEach(function (k) { views[k].hidden = k !== v; });
    document.body.setAttribute('data-view', v); window.scrollTo(0, 0); Gx.sizeStage();
    if (v === 'pick') renderPick();
    if (v === 'edit') { if (!views.edit.querySelector('#edList')) Gx.mountEditor(views.edit, { onDone: function () { show('pick'); }, onPlay: startGame, onEdit: function () { show('edit'); Gx.renderEdit(); } }); else Gx.renderEdit(); }
  }

  var TIMERS = [30, 45, 60, 90, 120];
  var MODES = [
    { id: 'turns', label: 'Take turns', hint: 'Teams switch after every word. Every word starts a fresh clock.' },
    { id: 'full', label: 'Full time each', hint: 'Each team keeps the clock and guesses as many words as they can. Then the next team gets the same time.' }
  ];
  function timerLabel(s) {
    return s < 60 ? s + ' seconds' : (s === 60 ? '1 minute' : (s === 90 ? '1½ minutes' : '2 minutes'));
  }
  function renderPick() {
    var tb = $('#teamCountBtns'); tb.textContent = '';
    [2, 3, 4].forEach(function (n) { tb.append(h('button', { type: 'button', class: 'tbtn', 'data-teams': n, 'aria-pressed': String(prefs.teams === n), text: String(n), onclick: function () { prefs.teams = n; persist(); renderPick(); } })); });
    var tm = $('#timerBtns'); tm.textContent = '';
    TIMERS.forEach(function (s) {
      tm.append(h('button', { type: 'button', class: 'tbtn', 'data-timer': s, 'aria-pressed': String(prefs.timer === s), text: timerLabel(s), onclick: function () { prefs.timer = s; persist(); renderPick(); } }));
    });
    var mb = $('#modeBtns'); mb.textContent = '';
    MODES.forEach(function (m) {
      mb.append(h('button', { type: 'button', class: 'tbtn', 'data-mode': m.id, 'aria-pressed': String(prefs.mode === m.id), text: m.label, onclick: function () { prefs.mode = m.id; persist(); renderPick(); } }));
    });
    var hint = $('#modeHint');
    var picked = MODES.filter(function (m) { return m.id === prefs.mode; })[0] || MODES[0];
    hint.textContent = picked.hint;
    Gx.renderUnitGrid($('#unitGrid'), { minPairs: 1, onPick: startGame, onCreate: function () { if (Gx.editBlocked(true)) return; Gx.startCustom(); show('edit'); } });
  }

  var G = null, tickId = 0;
  function isFull() { return G && G.mode === 'full'; }
  function buildDeck(u) { return Gx.shuffle(Gx.deck(u, u.id === 'states-all')); }
  function startGame(id) {
    Gx.flushSave();
    var u = Gx.unitById(id); if (!u || !u.pairs.length) return; window.MAUsage && MAUsage.track('game', 'password');
    var deck = buildDeck(u); if (!deck.length) return;
    clearInterval(tickId);
    G = { unit: u.id, name: u.name, deck: deck, source: deck.slice(), i: 0, teams: Gx.makeTeams(prefs.teams), turn: 0, shown: false, seen: false, left: prefs.timer, timer: prefs.timer, endsAt: 0, over: false, correct: 0, skipped: 0, mode: prefs.mode, handoff: prefs.mode === 'full', skippedCards: [], exhausted: false };
    $('#win').hidden = true; show('play'); nextWord(true); Gx.announce(u.name + ': Team ' + G.teams[0].name + (isFull() ? ', get ready.' : ' is up. The guesser should look away.'));
  }
  function card() { return G && G.i < G.deck.length ? G.deck[G.i] : null; }
  function nextWord(first, keepClock) {
    if (!first) G.i++;
    if (!G || G.i >= G.deck.length) { endRound(); return; }
    G.shown = false; G.seen = false;
    if (!first) G.handoff = false;
    if (keepClock && isFull() && G.endsAt && G.left > 0) {
      renderPlay();
      return;
    }
    G.left = G.timer; G.endsAt = 0; clearInterval(tickId);
    renderPlay();
  }
  function showWord() {
    if (!G || G.over || !card()) return;
    G.shown = true; G.seen = true; G.handoff = false;
    if (!G.endsAt) G.endsAt = Date.now() + G.left * 1000;
    clearInterval(tickId); tickId = setInterval(tick, 200); renderPlay(); Gx.announce('The word is on the screen. Give one-word clues.');
  }
  function hideWord() { if (!G || !G.shown) return; G.shown = false; if (G.endsAt) G.left = Math.max(0, Math.ceil((G.endsAt - Date.now()) / 1000)); renderPlay(); }
  function tick() {
    if (!G || G.over || !G.endsAt) return;
    G.left = Math.max(0, Math.ceil((G.endsAt - Date.now()) / 1000));
    var el = $('#pwTime'); if (el) el.textContent = Gx.fmtSec(G.left);
    if (G.left <= 0) { clearInterval(tickId); if (isFull()) endTeamTurn(); else skip(true); }
  }
  function refillIfNeeded() {
    if (!isFull() || G.i < G.deck.length) return true;
    G.exhausted = true;
    var pile = (G.skippedCards && G.skippedCards.length) ? G.skippedCards.slice() : ((G.source && G.source.length) ? G.source.slice() : G.deck.slice());
    G.skippedCards = [];
    if (!pile.length) return false;
    G.deck = G.deck.concat(Gx.shuffle(pile));
    return G.i < G.deck.length;
  }
  function noteSkip() { if (isFull() && card()) G.skippedCards.push(card()); }
  function advance(scored) {
    if (scored) { G.teams[G.turn].score++; G.correct++; } else { G.skipped++; noteSkip(); }
    if (isFull()) {
      G.i++; G.shown = false; G.seen = false; G.handoff = false;
      if (G.left <= 0) { endTeamTurn(); return; }
      if (!refillIfNeeded()) { endRound(); return; }
      showWord();
      return;
    }
    G.turn = (G.turn + 1) % G.teams.length;
    nextWord();
  }
  function correct() { if (!G || G.over || !card()) return; advance(true); }
  function skip(timedOut) { if (!G || G.over || !card()) return; advance(false); if (timedOut) Gx.announce('Time is up. Next team.'); }
  function endTeamTurn() {
    if (!G || G.over) return;
    clearInterval(tickId);
    if (G.seen) { G.skipped++; noteSkip(); G.i++; }
    if (G.i >= G.deck.length) G.exhausted = true;
    var next = (G.turn + 1) % G.teams.length;
    if (next === 0 && G.exhausted) { endRound(); return; }
    G.turn = next;
    G.shown = false; G.seen = false; G.left = G.timer; G.endsAt = 0; G.handoff = true;
    if (!refillIfNeeded()) { endRound(); return; }
    renderPlay();
    Gx.announce('Time is up. Team ' + G.teams[G.turn].name + ', get ready.');
  }
  function endRound() {
    G.over = true; G.shown = false; G.handoff = false; clearInterval(tickId);
    var winner = G.teams.slice().sort(function (a, b) { return b.score - a.score; })[0];
    var tie = G.teams.filter(function (t) { return t.score === winner.score; }).length > 1;
    $('#winTitle').textContent = tie ? 'It is a tie!' : winner.name + ' wins!';
    $('#winSub').textContent = G.teams.map(function (t) { return t.name + ' ' + t.score; }).join(' · ') + ' · ' + G.correct + ' correct';
    $('#win').hidden = false; Gx.announce($('#winTitle').textContent);
    renderPlay();
  }
  function fillReadyLine(name, color, fullHandoff) {
    var line = $('#pwReadyLine'), span = $('#pwReadyTeam');
    line.textContent = '';
    span.textContent = name;
    span.style.color = color;
    if (fullHandoff) {
      line.appendChild(document.createTextNode('Team '));
      line.appendChild(span);
      line.appendChild(document.createTextNode(', get ready'));
    } else {
      line.appendChild(span);
      line.appendChild(document.createTextNode(' is up'));
    }
  }
  function renderPlay() {
    if (!G) return;
    $('#hudName').textContent = G.name;
    Gx.renderTeamBar($('#teamBar'), G.teams, G.over ? -1 : G.turn);
    $('#pwTime').textContent = Gx.fmtSec(G.left);
    var timeLab = $('#pwTime') && $('#pwTime').previousElementSibling;
    if (timeLab && timeLab.tagName === 'SMALL') timeLab.textContent = isFull() ? 'Team time' : 'Time';
    var c = card();
    var ready = $('#pwReady'), face = $('#pwFace'), back = $('#pwBack'), word = $('#pwWord');
    var showBtn = $('#pwShow'), hideBtn = $('#pwHide');
    ready.classList.toggle('pw-handoff', !!(isFull() && G.handoff && !G.over && c));
    if (G.over || !c) {
      ready.hidden = true; face.hidden = true; back.hidden = false; back.textContent = 'That is the whole unit!';
      showBtn.hidden = true; hideBtn.hidden = true;
    } else if (!G.shown && !G.endsAt) {
      ready.hidden = false; face.hidden = true; back.hidden = true;
      var handoff = isFull() && G.handoff;
      fillReadyLine(G.teams[G.turn].name, G.teams[G.turn].color, handoff);
      $('#pwReadyKicker').textContent = handoff ? 'Pass the device' : 'Pass the device · look away, guesser';
      $('#pwReadyHelp').innerHTML = handoff
        ? ('This team has ' + timerLabel(G.timer) + ' to guess as many words as they can. The guesser should look away from the projector. Clue-givers, tap Show word when you are ready. Give <strong>one-word clues</strong> only.')
        : 'The student who is guessing should face the class or look away from the projector. Clue-givers, tap Show word when you are ready. Give <strong>one-word clues</strong> only.';
      showBtn.hidden = false; hideBtn.hidden = true;
    } else if (!G.shown) {
      ready.hidden = true; face.hidden = true; back.hidden = false; back.textContent = 'Word is hidden';
      showBtn.hidden = false; hideBtn.hidden = true;
    } else {
      ready.hidden = true; face.hidden = false; back.hidden = true;
      word.textContent = c.word;
      showBtn.hidden = true; hideBtn.hidden = false;
    }
    $('#pwLeft').textContent = G.over ? '0' : String(G.deck.length - G.i);
  }

  $('#pwShow').addEventListener('click', showWord);
  $('#pwHide').addEventListener('click', hideWord);
  $('#pwYes').addEventListener('click', correct);
  $('#pwSkip').addEventListener('click', function () { skip(false); });
  $('#unitsBtn').addEventListener('click', function () { clearInterval(tickId); G = null; $('#win').hidden = true; show('pick'); });
  $('#editBtn').addEventListener('click', function () { if (Gx.editBlocked(true)) return; show('edit'); });
  $('#winAgain').addEventListener('click', function () { if (G) startGame(G.unit); });
  $('#winUnits').addEventListener('click', function () { clearInterval(tickId); G = null; $('#win').hidden = true; show('pick'); });
  window.addEventListener('resize', function () { Gx.sizeStage(); });

  window.MAPassword = {
    get state() { return prefs; }, get game() { return G; },
    start: startGame, showWord: showWord, hideWord: hideWord, correct: correct, skip: function () { skip(false); },
    seed: Gx.seed,
    setLeft: function (s) { if (!G) return; G.left = Math.max(0, s); G.endsAt = Date.now() + G.left * 1000; if (G.left <= 0) { clearInterval(tickId); if (isFull()) endTeamTurn(); else skip(true); } else renderPlay(); }
  };
  Gx.sizeStage();
  var qu = Gx.params.get('unit');
  if (Gx.params.get('edit') === '1') Gx.openEditLink(show);
  else if (qu && Gx.unitById(qu)) startGame(qu);
  else show('pick');
})();

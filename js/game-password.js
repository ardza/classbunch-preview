/* Games > Password: a vocab word is shown to clue-givers; a classmate guesses it from one-word clues.
   Units and custom lists are shared (ma:games:v1). Test hooks: ?seed=N, ?unit=, ?teams=, ?timer=; window.MAPassword. */
(function () {
  'use strict';
  var Gx = window.MAGames, $ = Gx.$, h = Gx.h;
  var prefs = Object.assign({ teams: 2, timer: 60 }, Gx.loadOpts().pw || {});
  prefs.teams = Math.max(2, Math.min(4, Math.round(+prefs.teams || 2)));
  prefs.timer = Math.max(15, Math.min(180, Math.round(+prefs.timer || 60)));
  if (Gx.params.has('teams')) prefs.teams = Math.max(2, Math.min(4, +Gx.params.get('teams') || 2));
  if (Gx.params.has('timer')) prefs.timer = Math.max(15, Math.min(180, +Gx.params.get('timer') || 60));
  function persist() { Gx.saveOpts({ pw: { teams: prefs.teams, timer: prefs.timer } }); }

  var views = { pick: $('#vPick'), play: $('#vPlay'), edit: $('#vEdit') }, current = 'pick';
  function show(v) {
    current = v; Object.keys(views).forEach(function (k) { views[k].hidden = k !== v; });
    document.body.setAttribute('data-view', v); window.scrollTo(0, 0); Gx.sizeStage();
    if (v === 'pick') renderPick();
    if (v === 'edit') { if (!views.edit.querySelector('#edList')) Gx.mountEditor(views.edit, { onDone: function () { show('pick'); }, onPlay: startGame, onEdit: function () { show('edit'); Gx.renderEdit(); } }); else Gx.renderEdit(); }
  }

  var TIMERS = [30, 45, 60, 90, 120];
  function renderPick() {
    var tb = $('#teamCountBtns'); tb.textContent = '';
    [2, 3, 4].forEach(function (n) { tb.append(h('button', { type: 'button', class: 'tbtn', 'data-teams': n, 'aria-pressed': String(prefs.teams === n), text: String(n), onclick: function () { prefs.teams = n; persist(); renderPick(); } })); });
    var tm = $('#timerBtns'); tm.textContent = '';
    TIMERS.forEach(function (s) {
      var label = s < 60 ? s + ' seconds' : (s === 60 ? '1 minute' : (s === 90 ? '1½ minutes' : '2 minutes'));
      tm.append(h('button', { type: 'button', class: 'tbtn', 'data-timer': s, 'aria-pressed': String(prefs.timer === s), text: label, onclick: function () { prefs.timer = s; persist(); renderPick(); } }));
    });
    Gx.renderUnitGrid($('#unitGrid'), { minPairs: 1, onPick: startGame, onCreate: function () { Gx.startCustom(); show('edit'); } });
  }

  var G = null, tickId = 0;
  function buildDeck(u) { return Gx.shuffle(Gx.deck(u, u.id === 'states-all')); }
  function startGame(id) {
    Gx.flushSave();
    var u = Gx.unitById(id); if (!u || !u.pairs.length) return; window.MAUsage && MAUsage.track('game', 'password');
    var deck = buildDeck(u); if (!deck.length) return;
    clearInterval(tickId);
    G = { unit: u.id, name: u.name, deck: deck, i: 0, teams: Gx.makeTeams(prefs.teams), turn: 0, shown: false, left: prefs.timer, timer: prefs.timer, endsAt: 0, over: false, correct: 0, skipped: 0 };
    $('#win').hidden = true; show('play'); nextWord(true); Gx.announce(u.name + ': Team ' + G.teams[0].name + ' is up. The guesser should look away.');
  }
  function card() { return G && G.i < G.deck.length ? G.deck[G.i] : null; }
  function nextWord(first) {
    if (!first) G.i++;
    if (!G || G.i >= G.deck.length) { endRound(); return; }
    G.shown = false; G.left = G.timer; G.endsAt = 0; clearInterval(tickId);
    renderPlay();
  }
  function showWord() {
    if (!G || G.over || !card()) return;
    G.shown = true; G.endsAt = Date.now() + G.left * 1000;
    clearInterval(tickId); tickId = setInterval(tick, 200); renderPlay(); Gx.announce('The word is on the screen. Give one-word clues.');
  }
  function hideWord() { if (!G || !G.shown) return; G.shown = false; if (G.endsAt) G.left = Math.max(0, Math.ceil((G.endsAt - Date.now()) / 1000)); renderPlay(); }
  function tick() {
    if (!G || G.over || !G.endsAt) return;
    G.left = Math.max(0, Math.ceil((G.endsAt - Date.now()) / 1000));
    var el = $('#pwTime'); if (el) el.textContent = Gx.fmtSec(G.left);
    if (G.left <= 0) { clearInterval(tickId); skip(true); }
  }
  function advance(scored) {
    if (scored) { G.teams[G.turn].score++; G.correct++; } else G.skipped++;
    G.turn = (G.turn + 1) % G.teams.length;
    nextWord();
  }
  function correct() { if (!G || G.over || !card()) return; advance(true); }
  function skip(timedOut) { if (!G || G.over || !card()) return; advance(false); if (timedOut) Gx.announce('Time is up. Next team.'); }
  function endRound() {
    G.over = true; G.shown = false; clearInterval(tickId);
    var winner = G.teams.slice().sort(function (a, b) { return b.score - a.score; })[0];
    var tie = G.teams.filter(function (t) { return t.score === winner.score; }).length > 1;
    $('#winTitle').textContent = tie ? 'It is a tie!' : winner.name + ' wins!';
    $('#winSub').textContent = G.teams.map(function (t) { return t.name + ' ' + t.score; }).join(' · ') + ' · ' + G.correct + ' correct';
    $('#win').hidden = false; Gx.announce($('#winTitle').textContent);
    renderPlay();
  }
  function renderPlay() {
    if (!G) return;
    $('#hudName').textContent = G.name;
    Gx.renderTeamBar($('#teamBar'), G.teams, G.over ? -1 : G.turn);
    $('#pwTime').textContent = Gx.fmtSec(G.left);
    var c = card();
    var ready = $('#pwReady'), face = $('#pwFace'), back = $('#pwBack'), word = $('#pwWord');
    var showBtn = $('#pwShow'), hideBtn = $('#pwHide');
    if (G.over || !c) {
      ready.hidden = true; face.hidden = true; back.hidden = false; back.textContent = 'That is the whole unit!';
      showBtn.hidden = true; hideBtn.hidden = true;
    } else if (!G.shown && !G.endsAt) {
      ready.hidden = false; face.hidden = true; back.hidden = true;
      $('#pwReadyTeam').textContent = G.teams[G.turn].name;
      $('#pwReadyTeam').style.color = G.teams[G.turn].color;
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
  $('#editBtn').addEventListener('click', function () { show('edit'); });
  $('#winAgain').addEventListener('click', function () { if (G) startGame(G.unit); });
  $('#winUnits').addEventListener('click', function () { clearInterval(tickId); G = null; $('#win').hidden = true; show('pick'); });
  window.addEventListener('resize', function () { Gx.sizeStage(); });

  window.MAPassword = {
    get state() { return prefs; }, get game() { return G; },
    start: startGame, showWord: showWord, hideWord: hideWord, correct: correct, skip: function () { skip(false); },
    seed: Gx.seed,
    setLeft: function (s) { if (!G) return; G.left = Math.max(0, s); G.endsAt = Date.now() + G.left * 1000; if (G.left <= 0) skip(true); else renderPlay(); }
  };
  Gx.sizeStage();
  var qu = Gx.params.get('unit');
  if (Gx.params.get('edit') === '1') show('edit');
  else if (qu && Gx.unitById(qu)) startGame(qu);
  else show('pick');
})();

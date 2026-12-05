/* Games > Bingo: printable and playable cards from a unit's words. The teacher calls the meanings.
   Shared units (ma:games:v1). Test hooks: ?seed=N, ?unit=, ?cards=; window.MABingo. */
(function () {
  'use strict';
  var Gx = window.MAGames, $ = Gx.$, h = Gx.h;
  var prefs = Object.assign({ cards: 4 }, Gx.loadOpts().bg || {});
  prefs.cards = Math.max(1, Math.min(8, Math.round(+prefs.cards || 4)));
  if (Gx.params.has('cards')) prefs.cards = Math.max(1, Math.min(8, +Gx.params.get('cards') || 4));
  function persist() { Gx.saveOpts({ bg: { cards: prefs.cards } }); }

  var views = { pick: $('#vPick'), play: $('#vPlay'), edit: $('#vEdit') }, current = 'pick';
  function show(v) {
    current = v; Object.keys(views).forEach(function (k) { views[k].hidden = k !== v; });
    document.body.setAttribute('data-view', v); window.scrollTo(0, 0); Gx.sizeStage();
    if (v === 'pick') renderPick();
    if (v === 'edit') { if (!views.edit.querySelector('#edList')) Gx.mountEditor(views.edit, { onDone: function () { show('pick'); }, onPlay: startGame, onEdit: function () { show('edit'); Gx.renderEdit(); } }); else Gx.renderEdit(); }
  }
  function renderPick() {
    var cb = $('#cardCountBtns'); cb.textContent = '';
    [1, 2, 4, 6, 8].forEach(function (n) { cb.append(h('button', { type: 'button', class: 'tbtn', 'data-cards': n, 'aria-pressed': String(prefs.cards === n), text: String(n), onclick: function () { prefs.cards = n; persist(); renderPick(); } })); });
    Gx.renderUnitGrid($('#unitGrid'), { minPairs: 4, onPick: startGame, onCreate: function () { Gx.startCustom(); show('edit'); } });
  }

  function gridFor(n) {
    if (n >= 24) return { size: 5, free: true, need: 24 };
    if (n >= 16) return { size: 4, free: false, need: 16 };
    if (n >= 9) return { size: 3, free: false, need: 9 };
    return { size: 2, free: false, need: 4 };
  }
  function makeCard(words, grid, id) {
    var pick = Gx.shuffle(words).slice(0, grid.need), cells = [], k = 0, mid = Math.floor(grid.size * grid.size / 2);
    for (var r = 0; r < grid.size; r++) for (var c = 0; c < grid.size; c++) {
      var i = r * grid.size + c, free = grid.free && i === mid;
      cells.push(free ? { free: true, word: 'FREE', hint: '', marked: true } : { free: false, word: pick[k].word, hint: pick[k].hint, marked: false, k: k++ });
    }
    return { id: id, size: grid.size, cells: cells };
  }
  var G = null, viewCard = 0;
  function startGame(id) {
    Gx.flushSave();
    var u = Gx.unitById(id); if (!u || u.pairs.length < 4) return; window.MAUsage && MAUsage.track('game', 'bingo');
    var words = u.pairs.map(function (p) { return { word: p[0], hint: p[1] }; });
    var grid = gridFor(words.length);
    var cards = [];
    for (var i = 0; i < prefs.cards; i++) cards.push(makeCard(words, grid, i));
    var calls = Gx.shuffle(words.slice());
    G = { unit: u.id, name: u.name, words: words, grid: grid, cards: cards, calls: calls, callI: -1, revealed: false, over: false };
    viewCard = 0; var win = $('#win'); if (win) win.hidden = true; show('play'); renderPlay(); Gx.announce(u.name + ': ' + cards.length + ' bingo cards, ' + grid.size + ' by ' + grid.size + '. Call the next meaning when you are ready.');
  }
  function currentCall() { return G && G.callI >= 0 && G.callI < G.calls.length ? G.calls[G.callI] : null; }
  function nextCall() {
    if (!G || G.over) return null;
    if (G.callI >= 0 && !G.revealed) { G.revealed = true; renderPlay(); return currentCall(); }
    if (G.callI + 1 >= G.calls.length) { G.over = true; G.revealed = true; renderPlay(); Gx.announce('That was the last word.'); return null; }
    G.callI++; G.revealed = false; renderPlay(); Gx.announce('Call: ' + currentCall().hint); return currentCall();
  }
  function revealCall() { if (!G || G.callI < 0) return; G.revealed = true; renderPlay(); }
  function mark(cardI, cellI) {
    if (!G || !G.cards[cardI]) return false;
    var cell = G.cards[cardI].cells[cellI]; if (!cell || cell.free) return false;
    cell.marked = !cell.marked; renderPlay(); return cell.marked;
  }
  function hasBingo(card) {
    var n = card.size, c = card.cells, i, ok;
    for (var r = 0; r < n; r++) { ok = true; for (i = 0; i < n; i++) if (!c[r * n + i].marked) ok = false; if (ok) return true; }
    for (var col = 0; col < n; col++) { ok = true; for (i = 0; i < n; i++) if (!c[i * n + col].marked) ok = false; if (ok) return true; }
    ok = true; for (i = 0; i < n; i++) if (!c[i * n + i].marked) ok = false; if (ok) return true;
    ok = true; for (i = 0; i < n; i++) if (!c[i * n + (n - 1 - i)].marked) ok = false; if (ok) return true;
    return false;
  }
  function renderCard(card, playable) {
    var board = h('div', { class: 'bg-board' + (hasBingo(card) ? ' bingo' : ''), style: '--n:' + card.size, 'data-card': String(card.id) });
    card.cells.forEach(function (cell, i) {
      board.append(h('button', { type: 'button', class: 'bg-cell' + (cell.free ? ' free' : '') + (cell.marked ? ' on' : ''), 'data-cell': i, disabled: !playable || cell.free, text: cell.word, onclick: playable ? function () { mark(card.id, i); } : null }));
    });
    return board;
  }
  function renderPlay() {
    if (!G) return;
    $('#hudName').textContent = G.name;
    $('#bgCallN').textContent = G.callI < 0 ? '0' : String(G.callI + 1);
    $('#bgCallTotal').textContent = String(G.calls.length);
    var call = currentCall();
    $('#bgDef').textContent = call ? call.hint : 'Tap “Next call” to read a meaning. Students mark the matching word on their cards.';
    $('#bgAns').textContent = (call && G.revealed) ? call.word : (call ? 'Word hidden' : '');
    $('#bgAns').className = 'bg-ans' + (call && G.revealed ? ' on' : '');
    $('#bgNext').textContent = (G.callI >= 0 && !G.revealed) ? 'Reveal word' : (G.over ? 'All done' : 'Next call');
    $('#bgNext').disabled = !!G.over && G.revealed;
    var wrap = $('#bgCardWrap'); wrap.textContent = '';
    if (G.cards[viewCard]) {
      wrap.append(h('p', { class: 'bg-which', text: 'Card ' + (viewCard + 1) + ' of ' + G.cards.length + (hasBingo(G.cards[viewCard]) ? ' · BINGO!' : '') }));
      wrap.append(renderCard(G.cards[viewCard], true));
    }
    $('#bgPrevCard').disabled = viewCard <= 0; $('#bgNextCard').disabled = viewCard >= G.cards.length - 1;
    var sheet = $('#bgPrint'); sheet.textContent = '';
    G.cards.forEach(function (card, i) {
      var blk = h('div', { class: 'bg-print-card' }, h('h3', { text: G.name + ' · Card ' + (i + 1) }));
      blk.append(renderCard(card, false));
      sheet.append(blk);
    });
    var list = $('#bgCallList'); list.textContent = '';
    list.append(h('h3', { text: 'Teacher call list (meanings)' }));
    var ol = h('ol', { class: 'bg-calls' });
    G.calls.forEach(function (c, i) { ol.append(h('li', { class: i === G.callI ? 'on' : (i < G.callI ? 'done' : ''), text: c.hint + (i < G.callI || (i === G.callI && G.revealed) ? '  —  ' + c.word : '') })); });
    list.append(ol);
  }

  $('#bgNext').addEventListener('click', function () {
    if (G && G.callI >= 0 && !G.revealed) revealCall(); else nextCall();
  });
  $('#bgPrevCard').addEventListener('click', function () { if (viewCard > 0) { viewCard--; renderPlay(); } });
  $('#bgNextCard').addEventListener('click', function () { if (G && viewCard < G.cards.length - 1) { viewCard++; renderPlay(); } });
  $('#bgPrintBtn').addEventListener('click', function () { window.print(); });
  $('#unitsBtn').addEventListener('click', function () { G = null; show('pick'); });
  $('#editBtn').addEventListener('click', function () { show('edit'); });

  window.MABingo = { get state() { return prefs; }, get game() { return G; }, start: startGame, nextCall: nextCall, revealCall: revealCall, mark: mark, hasBingo: function (i) { return G && G.cards[i] ? hasBingo(G.cards[i]) : false; }, seed: Gx.seed };
  Gx.sizeStage();
  var qu = Gx.params.get('unit');
  if (Gx.params.get('edit') === '1') show('edit');
  else if (qu && Gx.unitById(qu)) startGame(qu);
  else show('pick');
})();

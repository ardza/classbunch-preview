/* Which pizza is right? A whole-class fractions game at Sandy's Slice Shop. The teacher runs it at the board; students sit at their
   desks and answer together.
   Each order goes to one team at a time, and the turns rotate (Team 1, Team 2, ... then Team 1 again). An order shows a fraction. Three pizzas
   (A, B, C) have some slices topped, and only one is the right share. The team on turn shows 1, 2 or 3 fingers for A, B or C, the teacher taps
   that pick, then Reveal. A right pick scores a point. Every team gets the same number of orders; then the most points wins (ties are allowed).
   With No teams (see js/game-picker.js) the whole class plays and each order picks a random student. There is no timer.
   The round maker (makeRound), the turn plan (plan, teamFor), the scoring (scoreRound) and the winner rule (decide) are plain functions,
   so tests/game-pizza-pick.test.js can check them thousands of times (window.MAPizzaPick). */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var LETTERS = ['A', 'B', 'C'], MAX_SLICES = 12, ROUND_CHOICES = [5, 10, 15];
  var DENS = [2, 3, 4, 5, 6, 8, 10, 12], EQUAL_SLICES = [4, 6, 8, 10, 12];   // used when js/math-levels.js has no table for the grade

  function gcd(a, b) { while (b) { var t = b; b = a % b; a = t; } return a; }
  function key(o) { return o.t + '/' + o.s; }
  function same(o, n, d) { return o.t * d === n * o.s; }   // is this pizza's share equal to n/d? (cross-multiplied, so equivalent forms count)

  /* ---------- the round: one order and three pizzas ---------- */
  /* The order comes from the grade's fraction table (js/math-levels.js): halves and fourths in grade 1 up to twelfths, percents,
     decimals and fractions that can be simplified in grades 6 to 8. */
  function makeOrder(r, grade) {
    var LV = window.MAMathLevels, F = LV && grade ? LV.fractions(grade) : null, gi = LV && grade ? LV.index(grade) : 99;
    var d, n, show = null;
    if (F && F.pct && r() < 0.3) {                                  // grades 6 to 8: "25% of the pizza", "0.5 of the pizza"
      d = r.pick(F.pct); n = r.int(1, d - 1);
      var pct = 100 * n / d; show = F.dec && r() < 0.4 ? String(pct / 100) : pct + '%';
    } else {
      d = r.pick(F ? F.dens : DENS); n = r.int(1, d - 1);
      if (F && F.unreduced && r() < 0.5) { var un = []; for (var u = 2; u < d; u++) if (gcd(u, d) > 1) un.push(u); if (un.length) n = r.pick(un); }
      else if (!(F && F.unreduced)) { var tries = 0; while (gcd(n, d) !== 1 && tries++ < 30) n = r.int(1, d - 1); }
    }
    return { n: n, d: d, show: show, gi: gi, F: F };
  }
  /* the right pizza: d slices, or (grade 3 and up) an equal fraction such as 6 of 8 for 3/4 */
  function rightPizza(r, o) {
    var s = o.d, F = o.F;
    if (o.gi >= 3 && r() < 0.5) {
      var list = (F ? F.equal.slices : EQUAL_SLICES).filter(function (x) { return x % o.d === 0 && x !== o.d && x <= MAX_SLICES; });
      if (list.length && (!F || !F.equal.dens || F.equal.dens.indexOf(o.d) >= 0 || o.show)) s = r.pick(list);
    }
    return { t: o.n * s / o.d, s: s };
  }
  /* near misses: one slice more or less, the same top number on a different number of slices, the share that is left over,
     and the same top number on the right pizza size. Groups come first-to-last in how tempting they are. */
  function nearMisses(o, right) {
    var n = o.n, d = o.d, t = right.t, s = right.s, g1 = [], g2 = [], g3 = [], g4 = [];
    [-1, 1, -2, 2].forEach(function (k) { g1.push({ t: t + k, s: s }); });
    [-1, 1, -2, 2].forEach(function (k) { g2.push({ t: n, s: d + k }); });
    g3.push({ t: s - t, s: s }, { t: n, s: s }, { t: d - n, s: d });
    for (var s2 = 2; s2 <= MAX_SLICES; s2++) for (var t2 = 1; t2 <= s2; t2++) g4.push({ t: t2, s: s2 });
    return [g1, g2, g3, g4];
  }
  function validDistractor(c, o, taken, allowFull) {
    if (!(c.s >= 2 && c.s <= MAX_SLICES && c.t >= 1 && c.t <= (allowFull ? c.s : c.s - 1))) return false;   // a pizza with every slice topped only as a last resort
    if (same(c, o.n, o.d)) return false;                             // never equal to the order, in any form
    for (var i = 0; i < taken.length; i++) if (key(taken[i]) === key(c) || taken[i].t * c.s === c.t * taken[i].s) return false;   // no repeats, no equal pairs
    return true;
  }
  function makeRound(r, grade, last) {
    var o, tries = 0;
    do { o = makeOrder(r, grade); } while (last && last === o.n + '/' + o.d + (o.show || '') && tries++ < 20);
    var right = rightPizza(r, o), taken = [right], groups = nearMisses(o, right), guard = 0;
    while (taken.length < 3 && guard++ < 4) {                         // one from each group in turn, then whatever is left
      var full = guard > 2;
      for (var gi = 0; gi < groups.length && taken.length < 3; gi++) {
        var pool = gi === 3 ? r.shuffle(groups[gi]) : groups[gi];
        for (var k = 0; k < pool.length; k++) if (validDistractor(pool[k], o, taken, full)) { taken.push({ t: pool[k].t, s: pool[k].s }); break; }
      }
    }
    var order = r.shuffle(taken), correct = -1;
    var opts = order.map(function (p, i) { if (p === right) correct = i; return { t: p.t, s: p.s, from: r.int(0, p.s - 1) }; });
    return { order: { n: o.n, d: o.d, show: o.show }, options: opts, correct: correct, key: o.n + '/' + o.d + (o.show || '') };
  }

  /* ---------- turns, scoring and the end ---------- */
  /* rounds is the number asked for (5, 10 or 15). Every team gets the same number of orders, so it rounds up to a multiple of the team count. */
  function plan(rounds, teams) { teams = Math.max(1, teams | 0); var per = Math.max(1, Math.ceil(rounds / teams)); return { per: per, total: per * teams }; }
  /* order number n (1, 2, 3 ...) goes to this team (0, 1, ...): the turns rotate */
  function teamFor(n, teams) { return (n - 1) % Math.max(1, teams | 0); }
  /* one team's pick (0 to 2 for A to C) against the right pizza: 1 point or 0 */
  function scoreRound(pick, correct) { return pick === correct ? 1 : 0; }
  /* the teams with the most points (all of them when it is a tie) */
  function decide(scores) {
    var top = Math.max.apply(null, scores), w = [];
    scores.forEach(function (s, i) { if (s === top) w.push(i); });
    return { winners: w, score: top };
  }

  /* ---------- the page ---------- */
  var MG = window.MAMathGames;
  window.MAPizzaPick = { makeRound: makeRound, plan: plan, teamFor: teamFor, scoreRound: scoreRound, decide: decide, LETTERS: LETTERS, same: same, ROUNDS: ROUND_CHOICES };
  if (!MG || !document.getElementById('ppBoard')) return;
  var el = MG.el, $ = function (id) { return document.getElementById(id); };
  function gm() { return window.MAMathGameNow; }
  var rounds = 5, perTeam = 5, total = 5, roundNo = 0, round = null, pick = null, revealed = false, lastKey = '';
  var want = parseInt(new URLSearchParams(location.search).get('rounds'), 10); if (ROUND_CHOICES.indexOf(want) >= 0) rounds = want;

  function s(tag, attrs) { var e = document.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); }); return e; }
  function say(o) { return o.t + ' of ' + o.s + ' slices'; }
  function orderText(rd) { return rd.order.show || rd.order.n + '/' + rd.order.d; }
  function who() { return gm().teamName(gm().team); }
  function turnLabel() { return gm().turnName(); }

  /* one pizza: its topped slices run together, starting at slice o.from */
  function drawPizza(svg, o, hi) {
    var CX = 200, CY = 200, R = 178, n = o.s;
    svg.textContent = '';
    svg.appendChild(s('circle', { cx: CX, cy: CY + 8, r: R + 6, fill: 'rgba(11,37,89,.16)' }));
    svg.appendChild(s('circle', { cx: CX, cy: CY, r: R, fill: '#E39A3B' }));
    svg.appendChild(s('circle', { cx: CX, cy: CY, r: R - 14, fill: '#FFD36B' }));
    var rr = R - 8, outlines = [];
    for (var k = 0; k < n; k++) {
      var a0 = -Math.PI / 2 + k * 2 * Math.PI / n, a1 = a0 + 2 * Math.PI / n;
      var on = ((k - o.from) % n + n) % n < o.t;
      var d = n === 1 ? '' : 'M' + CX + ' ' + CY + ' L' + (CX + rr * Math.cos(a0)).toFixed(1) + ' ' + (CY + rr * Math.sin(a0)).toFixed(1) + ' A' + rr + ' ' + rr + ' 0 0 1 ' + (CX + rr * Math.cos(a1)).toFixed(1) + ' ' + (CY + rr * Math.sin(a1)).toFixed(1) + ' Z';
      svg.appendChild(s('path', { d: d, fill: on ? '#FFC94A' : 'rgba(255,255,255,0)', stroke: '#E3A33F', 'stroke-width': 5, 'stroke-linejoin': 'round' }));
      if (on) {
        var mid = (a0 + a1) / 2, sc = Math.min(1, 0.45 + 2.2 / n), spread = Math.min(0.5, 1.6 / n);
        [[0.62, 0, 0.17], [0.36, spread, 0.12], [0.8, -spread, 0.1]].forEach(function (p) {
          var a = mid + p[1], px = CX + R * p[0] * Math.cos(a), py = CY + R * p[0] * Math.sin(a), pr = R * p[2] * sc;
          svg.appendChild(s('circle', { cx: px.toFixed(1), cy: py.toFixed(1), r: pr.toFixed(1), fill: '#D2452E', stroke: '#A52F1C', 'stroke-width': 3 }));
          svg.appendChild(s('circle', { cx: (px - pr * 0.3).toFixed(1), cy: (py - pr * 0.25).toFixed(1), r: (pr * 0.18).toFixed(1), fill: '#F27A63' }));
        });
        outlines.push(d);
      }
    }
    if (hi) outlines.forEach(function (d) { svg.appendChild(s('path', { d: d, fill: 'none', stroke: '#0B2559', 'stroke-width': 9, 'stroke-linejoin': 'round' })); });   // the right pizza: its topped slices are outlined
  }

  function paintCards() {
    var box = $('ppBoard'); box.textContent = '';
    round.options.forEach(function (o, i) {
      var chosen = pick === i;
      var card = el('div', { class: 'pp-card' + (revealed ? (i === round.correct ? ' right' : ' wrong') : (chosen ? ' chosen' : '')), 'data-opt': String(i) });
      var head = el('div', { class: 'pp-head' }, [el('span', { class: 'pp-badge', 'aria-hidden': 'true', text: LETTERS[i] }), el('span', { class: 'pp-fing', text: (i + 1) + (i ? ' fingers' : ' finger') })]);
      var svg = s('svg', { viewBox: '0 0 400 400', role: 'img', 'aria-label': 'Pizza ' + LETTERS[i] + ': ' + say(o) + ' topped' }); svg.setAttribute('class', 'pp-pizza');
      drawPizza(svg, o, revealed && i === round.correct);
      var foot = el('p', { class: 'pp-foot' });
      if (revealed) {
        foot.appendChild(el('span', { class: 'pp-share', text: say(o) }));
        var note = i === round.correct ? (chosen ? 'Right! ' + who() + ' picked this' : 'This is the right one') : (chosen ? who() + ' picked this' : '');
        if (note) foot.appendChild(el('span', { class: 'pp-who', text: note }));
      } else foot.appendChild(el('span', { class: 'pp-share pp-hide', text: chosen ? who() + ' picked this' : 'Count the topped slices' }));
      card.appendChild(head); card.appendChild(svg); card.appendChild(foot);
      box.appendChild(card);
    });
  }

  function paintOrder() {
    var f = $('ppFrac'); f.textContent = '';
    f.appendChild(round.order.show ? document.createTextNode(round.order.show) : MG.fmt('[[' + round.order.n + '/' + round.order.d + ']]'));
    $('ppOrderNo').textContent = 'Order ' + roundNo + ' of ' + total;
  }

  /* the panel: whose turn it is, and one A, B, C row per team, where only the team on turn can be tapped */
  function paintPicks() {
    var G = gm(), box = $('ppTeams'); box.textContent = '';
    var t0 = $('ppTurn'); t0.textContent = turnLabel() + (G.noTeams ? ' is up' : "'s turn"); t0.style.setProperty('--ct', G.textColors[G.team]); t0.style.setProperty('--c', G.colors[G.team]);
    for (var t = 0; t < G.teams; t++) {
      var on = t === G.team, row = el('div', { class: 'pp-team' + (on ? ' on' : ' off'), role: 'group', 'aria-label': G.teamName(t) + (on ? ', on turn' : ', waiting'), style: '--c:' + G.colors[t] + ';--ct:' + G.textColors[t] });
      row.appendChild(el('span', { class: 'pp-tname' }, [el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', { class: 'nm', title: (G.noTeams ? G.turnName() : G.teamName(t)), text: (G.noTeams ? G.turnName() : G.teamName(t)) })]));
      for (var i = 0; i < 3; i++) {
        var b = el('button', { type: 'button', class: 'pp-pick', 'data-team': String(t), 'data-pick': String(i), 'aria-pressed': String(on && pick === i),
          'aria-label': G.teamName(t) + ': pizza ' + LETTERS[i], text: LETTERS[i] });
        if (!on || revealed) b.disabled = true;
        if (on && i === 0) b.setAttribute('data-first', '');
        row.appendChild(b);
      }
      box.appendChild(row);
    }
    $('ppReveal').disabled = revealed || pick === null;
    $('ppReveal').hidden = revealed;
    $('ppLeft').textContent = revealed ? '' : (pick === null ? 'Tap A, B or C for ' + G.turnName() + '.' : LETTERS[pick] + ' is picked. Tap Reveal, or change the pick.');
  }

  function setPick(t, v) {
    var G = gm(); if (revealed || G.over || t !== G.team) return;
    pick = pick === v ? null : v;
    paintCards(); paintPicks();
    var f = document.querySelector('.pp-pick[data-team="' + t + '"][data-pick="' + v + '"]'); if (f) f.focus({ preventScroll: true });
  }

  /* Sandy's reaction: short and kind, never a scolding */
  function reaction(right) {
    var o = round.options[round.correct], f = orderText(round), nm = who();
    var eq = o.s !== round.order.d && !round.order.show ? ' ' + o.t + ' of ' + o.s + ' is the same share as ' + f + '.' : '';
    if (right) return 'Yes! ' + nm + ' got it. ' + say(o) + ' topped is ' + f + '.' + eq;
    return 'Not this time, ' + nm + '. Pizza ' + LETTERS[round.correct] + ' has ' + say(o) + ' topped, and that is ' + f + '.' + eq + ' Nice try!';
  }

  function reveal() {
    var G = gm(); if (revealed || G.over || pick === null) return;
    revealed = true;
    var right = scoreRound(pick, round.correct) === 1, msg = reaction(right);
    paintCards(); paintPicks();
    $('ppSandy').classList.toggle('happy', right);
    G.finishTurn(right, msg);   // adds the point, shows Next order (or, after the last order, the winner a moment later)
    G.announce('Pizza ' + LETTERS[round.correct] + ' is right. ' + msg);
  }
  function newRound() {
    var G = gm(); roundNo++; revealed = false; pick = null;
    round = makeRound(G.rng, G.grade, lastKey); lastKey = round.key;
    paintOrder(); paintCards(); paintPicks();
    $('ppReveal').hidden = false;
    G.setMsg(G.noTeams ? 'Show 1, 2 or 3 fingers for A, B or C. Then the teacher taps the pick.' : G.teamName(G.team) + ', show 1, 2 or 3 fingers for A, B or C. Then the teacher taps your pick.');
    $('ppSandy').classList.remove('happy'); G.paint();
  }

  /* the Sandy picture beside the order: the shop's own rabbit art */
  function paintSandy() { var svg = $('ppSandy'); if (svg && !svg.firstChild && window.MAMathArt) svg.innerHTML = '<g>' + window.MAMathArt.rabbit + '</g>'; }

  MG.create({
    slug: 'pizza-pick', topics: ['fractions'], gradeHint: 'fractions', target: 0, noBest: true, scoreUnit: 'right',
    titleArt: window.MAMathArt && window.MAMathArt.titlePizza,
    newGame: function (g) {
      var pl = plan(rounds, g.teams); perTeam = pl.per; total = pl.total;
      roundNo = 0; lastKey = ''; revealed = false; pick = null; paintSandy();
      if (!g.ppPaint) {   // the banner names whose turn it is and how far along the game is
        g.ppPaint = true; var basePaint = g.paint;
        g.paint = function () {
          basePaint();
          if (!g.over) { var b = $('turnBanner'); b.textContent = g.turnName() + "'s turn · order " + roundNo + ' of ' + total; }
        };
      }
    },
    newTurn: function () { newRound(); },
    checkWin: function (g) { return g.turns.every(function (n) { return n >= perTeam; }) ? decide(g.scores) : null; },
    winText: function (g, res) {
      if (res.score === 0) return 'No order was right this time. Play again?';
      if (g.teams === 1) return 'The class got ' + res.score + ' of ' + total + ' orders right.';
      return g.scores.map(function (sc, i) { return g.teamName(i) + ': ' + sc; }).join(' · ') + ' (each team had ' + perTeam + ' orders)';
    }
  });
  function paintRounds() { document.querySelectorAll('#roundChips .mg-chip').forEach(function (c) { c.setAttribute('aria-pressed', String(+c.getAttribute('data-rounds') === rounds)); }); }
  document.querySelectorAll('#roundChips .mg-chip').forEach(function (c) { c.addEventListener('click', function () { rounds = +c.getAttribute('data-rounds'); paintRounds(); gm().announce(rounds + ' orders picked'); }); });
  paintRounds();

  $('ppTeams').addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.pp-pick'); if (b) setPick(+b.getAttribute('data-team'), +b.getAttribute('data-pick')); });
  $('ppReveal').addEventListener('click', reveal);
  Object.defineProperty(window.MAPizzaPick, 'state', { get: function () { var G = gm(); return { round: round, pick: pick, team: G.team, revealed: revealed, roundNo: roundNo, total: total, perTeam: perTeam, rounds: rounds, scores: G.scores.slice(), turns: G.turns.slice() }; } });
  window.MAPizzaPick.setPick = setPick; window.MAPizzaPick.reveal = reveal;
})();

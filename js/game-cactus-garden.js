/* Cactus Garden: teams take turns answering. A right answer grows that team's cactus by the piece shown first:
   a flower is 1, a short arm is 10 and a tall arm is 100. Ten flowers trade for a short arm and ten short arms for a
   tall arm, so the cactus always shows its total in hundreds, tens and ones. After 5 turns each, the biggest total wins.
   The class high score is the biggest winning total (a number only). */
(function () {
  'use strict';
  var MG = window.MAMathGames, NS = 'http://www.w3.org/2000/svg';
  var ROUNDS = 5, CW = 380, CH = 700, FOOT = 590;
  var POT = '#C67A4A', POT_D = '#8C4E2A', CACT = '#2F9E6B', CACT_D = '#1F7A50', SUN = '#FFC94A', INK = '#26243A', CORAL = '#F2593F';
  var PIECES = [{ v: 1, name: 'a flower', word: 'flower' }, { v: 10, name: 'a short arm', word: 'short arm' }, { v: 100, name: 'a tall arm', word: 'tall arm' }];
  var piece = null, q = null;

  function flower(x, y, r) {
    var s = '';
    for (var a = 0; a < 5; a++) { var ang = -Math.PI / 2 + a * 2 * Math.PI / 5; s += '<circle cx="' + (x + r * 0.7 * Math.cos(ang)).toFixed(1) + '" cy="' + (y + r * 0.7 * Math.sin(ang)).toFixed(1) + '" r="' + (r * 0.48).toFixed(1) + '" fill="' + SUN + '" stroke="' + INK + '" stroke-width="2.5"/>'; }
    return s + '<circle cx="' + x + '" cy="' + y + '" r="' + (r * 0.38).toFixed(1) + '" fill="' + CORAL + '" stroke="' + INK + '" stroke-width="2.5"/>';
  }
  function arm(d, w) { return '<path d="' + d + '" fill="none" stroke="' + CACT_D + '" stroke-width="' + (w + 12) + '" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="' + CACT + '" stroke-width="' + w + '" stroke-linecap="round"/>'; }
  /* a place-value cactus in a pot (plant only, no face): tall arms = hundreds, short arms = tens, flowers = ones.
     Tens live on the lower body, hundreds higher and further out, with enough space that no two arms ever overlap
     (so 135 always reads as 1 tall + 3 short + 5 flowers, never like 125). */
  var SHORT_W = 22, SHORT_SW = 34, TALL_W = 30, TALL_SW = 42;
  function layout(total) {
    var h = Math.floor(total / 100), t = Math.floor(total / 10) % 10, o = total % 10;
    var shorts = [], talls = [];
    /* same-side short stems share an x, so step must clear the full stem box (36 + stroke) plus a gap */
    var y0 = -78, shortStep = 80;
    for (var k = 0; k < t; k++) {
      var sd = k % 2 === 0 ? -1 : 1, yy = y0 - Math.floor(k / 2) * shortStep - (sd > 0 ? 18 : 0);
      shorts.push({ x0: 30 * sd, y: yy, x1: 30 * sd + 52 * sd, y2: yy - 36, sw: SHORT_SW, w: SHORT_W });
    }
    var shortTop = -120;
    for (var s = 0; s < shorts.length; s++) shortTop = Math.min(shortTop, shorts[s].y2 - shorts[s].sw / 2);
    /* later hundreds sit higher and further out; each bar clears the stem-top of the arm below it on the same side */
    var tallY0 = shortTop - TALL_SW / 2 - 24, stemGap = TALL_SW + 10;
    var nextTallY = { '-1': tallY0, '1': tallY0 };
    for (var i = 0; i < h; i++) {
      var side = i % 2 === 0 ? -1 : 1, lvl = Math.floor(i / 2);
      var y = nextTallY[String(side)], y2 = y - (90 + lvl * 26);
      talls.push({ x0: 36 * side, y: y, x1: 36 * side + (96 + lvl * stemGap) * side, y2: y2, sw: TALL_SW, w: TALL_W });
      nextTallY[String(side)] = y2 - TALL_SW - 16;
    }
    var top = -230;
    talls.forEach(function (a) { top = Math.min(top, a.y2 - a.sw / 2); });
    shorts.forEach(function (a) { top = Math.min(top, a.y2 - a.sw / 2); });
    return { h: h, t: t, o: o, shorts: shorts, talls: talls, body: Math.max(230, -top + 36) };
  }
  /* axis-aligned boxes for every arm, including the outer stroke and round caps, in the cactus local (unscaled) frame */
  /* two tight boxes per L-shaped arm (horizontal bar + vertical stem), including the outer stroke and round caps */
  function segBox(x0, y0, x1, y1, sw) {
    var pad = sw / 2, xLo = Math.min(x0, x1) - pad, xHi = Math.max(x0, x1) + pad;
    var yLo = Math.min(y0, y1) - pad, yHi = Math.max(y0, y1) + pad;
    return { x: xLo, y: yLo, w: xHi - xLo, h: yHi - yLo };
  }
  function armSegs(a) { return [segBox(a.x0, a.y, a.x1, a.y, a.sw), segBox(a.x1, a.y, a.x1, a.y2, a.sw)]; }
  function armBoxes(total) {
    var L = layout(total);
    return L.talls.concat(L.shorts).map(function (a) { return { segs: armSegs(a) }; });
  }
  function boxesOverlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  function overlapAt(total) {
    var arms = armBoxes(total);
    for (var i = 0; i < arms.length; i++) for (var j = i + 1; j < arms.length; j++) {
      var A = arms[i].segs, B = arms[j].segs;
      for (var x = 0; x < A.length; x++) for (var y = 0; y < B.length; y++) if (boxesOverlap(A[x], B[y])) return { total: total, i: i, j: j, a: A[x], b: B[y] };
    }
    return null;
  }
  function cactus(cx, total) {
    var L = layout(total), sc = Math.min(1, 470 / (L.body + 120));
    var g = '<g transform="translate(' + cx + ' ' + FOOT + ') scale(' + sc.toFixed(3) + ')">';
    g += '<path d="M-70 0 L-55 86 L55 86 L70 0 Z" fill="' + POT + '" stroke="' + POT_D + '" stroke-width="6" stroke-linejoin="round"/>';
    g += '<rect x="-80" y="-16" width="160" height="26" rx="8" fill="' + POT + '" stroke="' + POT_D + '" stroke-width="6"/>';
    g += '<ellipse cx="0" cy="-8" rx="62" ry="10" fill="#6B4A2A"/>';
    L.talls.forEach(function (a) { g += arm('M' + a.x0 + ' ' + a.y.toFixed(0) + ' H' + a.x1 + ' V' + a.y2.toFixed(0), a.w); });
    g += '<rect x="-36" y="' + (-L.body) + '" width="72" height="' + (L.body + 8) + '" rx="36" fill="' + CACT + '" stroke="' + CACT_D + '" stroke-width="6"/>';
    g += '<path d="M-12 ' + (-L.body + 20) + ' V-16 M12 ' + (-L.body + 20) + ' V-16" fill="none" stroke="' + CACT_D + '" stroke-width="3" opacity=".5"/>';
    L.shorts.forEach(function (a) { g += arm('M' + a.x0 + ' ' + a.y.toFixed(0) + ' H' + a.x1 + ' V' + a.y2.toFixed(0), a.w); });
    var spots = [[0, -L.body - 16], [-26, -L.body + 8], [26, -L.body + 8], [-16, -L.body + 38], [18, -L.body + 36], [0, -L.body + 24], [-30, -L.body - 6], [30, -L.body - 4], [-6, -L.body + 60]];
    for (var f = 0; f < L.o; f++) g += flower(spots[f][0], spots[f][1], 15);
    return g + '</g>';
  }
  function bg(w) {
    var s = '<defs><linearGradient id="cgSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8E2B0"/><stop offset="1" stop-color="#FFF6E6"/></linearGradient></defs>';
    s += '<rect width="' + w + '" height="' + CH + '" fill="url(#cgSky)"/><circle cx="' + (w * 0.12).toFixed(0) + '" cy="90" r="56" fill="' + SUN + '"/>';
    s += '<rect x="0" y="330" width="' + w + '" height="70" fill="#E2B887"/><rect x="0" y="330" width="' + w + '" height="14" fill="#C9954A"/>';
    for (var i = 0; i < w; i += 90) s += '<rect x="' + (i + 70) + '" y="342" width="12" height="44" fill="#C9954A" opacity=".55"/>';
    return s + '<rect y="400" width="' + w + '" height="' + (CH - 400) + '" fill="#C4A06A"/><rect y="400" width="' + w + '" height="16" fill="#A9844E"/>';
  }
  function draw(g) {
    var w = CW * g.teams, svg = document.getElementById('cgGarden');
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + CH);
    var s = bg(w);
    for (var i = 0; i < g.teams; i++) s += cactus(CW * i + CW / 2, g.scores[i]);
    svg.innerHTML = s;
    var labs = document.getElementById('cgLabels'); labs.textContent = '';
    for (var j = 0; j < g.teams; j++) labs.appendChild(MG.el('span', { class: 'cg-lab', style: '--c:' + g.textColors[j] }, [g.teamName(j)]));   /* the name only: the score is already in the top bar */
    labs.style.gridTemplateColumns = 'repeat(' + g.teams + ',minmax(0,1fr))';
  }

  var game = MG.create({
    slug: 'cactus-garden', topics: ['place-value', 'add-subtract', 'multiplication'], defaultTopic: 'place-value',
    scoreKind: 'points', scoreUnit: 'in the garden', winDelay: 1100,
    titleArt: window.MAMathArt.titleCactus,
    newGame: function (g) { draw(g); },
    newTurn: function (g) {
      var r = g.rng();
      piece = r < 0.5 ? PIECES[0] : r < 0.85 ? PIECES[1] : PIECES[2];
      document.getElementById('cgPiece').textContent = 'This answer grows ' + piece.name + ' (' + piece.v + ').';
      document.getElementById('cgRound').textContent = 'Turn ' + (g.turns[g.team] + 1) + ' of ' + ROUNDS;
      q = g.numberQuestion();
      var qe = document.getElementById('cgQ'); qe.textContent = ''; qe.appendChild(MG.fmt(q.text)); qe.classList.toggle('small', q.text.length > 22);
      MG.answers(document.getElementById('cgAnswers'), q, function (i, right) {
        var before = g.scores[g.team], after = before + piece.v, trade = right && piece.v < 100 && Math.floor(after / (piece.v * 10)) > Math.floor(before / (piece.v * 10));
        var msg = right ? 'Yes! ' + q.answer + ' is right. The cactus grows ' + piece.name + '.' + (trade ? ' Ten of a kind trade up!' : '') : 'Not this time. The answer is ' + q.answer + '.';
        g.finishTurn(right, msg, piece.v);
        draw(g);
      });
    },
    checkWin: function (g) {
      if (g.team !== g.teams - 1 || g.turns[g.team] < ROUNDS) return null;   // everyone has had their turns
      var top = Math.max.apply(null, g.scores), winners = [];
      g.scores.forEach(function (s, i) { if (s === top) winners.push(i); });
      return { winners: winners, score: top };
    },
    winText: function (g, res) { return (res.winners.length > 1 ? 'Their gardens' : 'Their garden') + ' grew to ' + res.score + '.'; }
  });
  window.MACactusGarden = { get piece() { return piece; }, cactus: cactus, armBoxes: armBoxes, overlapAt: overlapAt, ROUNDS: ROUNDS };
})();

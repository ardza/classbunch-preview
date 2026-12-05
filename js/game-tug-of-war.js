/* Tug-of-War Math: two teams take turns answering. A right answer pulls the sun flag one notch toward that team's line.
   First flag over the line wins; the class high score is the fewest turns. A grassy schoolyard with team posts: nobody falls. */
(function () {
  'use strict';
  var MG = window.MAMathGames, NS = 'http://www.w3.org/2000/svg';
  var NOTCHES = 4, W = 1600, H = 560, LEFT = 230, RIGHT = W - 230, MID = W / 2, ROPE_Y = 380, STEP = (RIGHT - LEFT) / (NOTCHES * 2);
  var pos = 0, q = null;

  function s(tag, attrs, parent) { var e = document.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); }); if (parent) parent.appendChild(e); return e; }
  function drawYard() {
    var svg = document.getElementById('twYard'); svg.textContent = '';
    var defs = s('defs', {}, svg), gr = s('linearGradient', { id: 'twSky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    s('stop', { offset: 0, 'stop-color': '#E7F6F2' }, gr); s('stop', { offset: 1, 'stop-color': '#CDEBF7' }, gr);
    s('rect', { width: W, height: H, fill: 'url(#twSky)' }, svg);
    s('circle', { cx: W * 0.86, cy: 90, r: 60, fill: '#FFC94A' }, svg);
    s('ellipse', { cx: W * 0.18, cy: 300, rx: W * 0.28, ry: 70, fill: '#9ECB7C' }, svg);
    s('ellipse', { cx: W * 0.82, cy: 308, rx: W * 0.3, ry: 80, fill: '#8FBF70' }, svg);
    s('rect', { y: 290, width: W, height: H - 290, fill: '#7FBF5A' }, svg);
    s('rect', { y: 290, width: W, height: 18, fill: '#5E9E3E', opacity: '.35' }, svg);
    // team posts with pennants (upright, never tipping over)
    [[LEFT - 70, '#0E6F78', 1], [RIGHT + 70, '#B83A25', -1]].forEach(function (p) {
      var g = s('g', { transform: 'translate(' + p[0] + ' ' + (ROPE_Y + 60) + ')' }, svg), d = p[2];
      s('rect', { x: -16, y: -230, width: 32, height: 230, rx: 10, fill: p[1], stroke: '#26243A', 'stroke-width': 6 }, g);
      s('path', { d: 'M' + 16 * d + ' -220 L' + 110 * d + ' -188 L' + 16 * d + ' -156 Z', fill: '#FFC94A', stroke: '#26243A', 'stroke-width': 5, 'stroke-linejoin': 'round' }, g);
      s('circle', { cy: -230, r: 14, fill: '#FFC94A', stroke: '#26243A', 'stroke-width': 5 }, g);
    });
    // rope and notch scale on the grass
    var rope = 'M' + (LEFT - 60) + ' ' + ROPE_Y + ' Q' + MID + ' ' + (ROPE_Y - 8) + ' ' + (RIGHT + 60) + ' ' + ROPE_Y;
    s('path', { d: rope, fill: 'none', stroke: '#7A5420', 'stroke-width': 26, 'stroke-linecap': 'round' }, svg);
    s('path', { d: rope, fill: 'none', stroke: '#C9954A', 'stroke-width': 16, 'stroke-linecap': 'round' }, svg);
    for (var i = 0; i < 16; i++) { var x = LEFT - 60 + (RIGHT - LEFT + 120) * (i + 0.5) / 16; s('ellipse', { cx: x.toFixed(0), cy: ROPE_Y, rx: 7, ry: 11, fill: 'none', stroke: '#7A5420', 'stroke-width': 3, opacity: '.7' }, svg); }
    for (var k = 0; k <= NOTCHES * 2; k++) {
      var nx = LEFT + k * STEP, major = k === 0 || k === NOTCHES || k === NOTCHES * 2;
      s('line', { x1: nx, y1: ROPE_Y + 24, x2: nx, y2: ROPE_Y + (major ? 60 : 46), stroke: '#26243A', 'stroke-width': major ? 7 : 4, 'stroke-linecap': 'round' }, svg);
    }
    s('rect', { x: LEFT - 6, y: ROPE_Y - 80, width: 12, height: 150, rx: 5, fill: '#0E6F78' }, svg);
    s('rect', { x: RIGHT - 6, y: ROPE_Y - 80, width: 12, height: 150, rx: 5, fill: '#B83A25' }, svg);
    var flag = s('g', { id: 'twFlag', class: 'tw-flag' }, svg);
    s('line', { x1: 0, y1: ROPE_Y, x2: 0, y2: ROPE_Y - 130, stroke: '#26243A', 'stroke-width': 8, 'stroke-linecap': 'round' }, flag);
    s('path', { d: 'M0 ' + (ROPE_Y - 130) + ' L86 ' + (ROPE_Y - 104) + ' L0 ' + (ROPE_Y - 78) + ' Z', fill: '#FFC94A', stroke: '#26243A', 'stroke-width': 5, 'stroke-linejoin': 'round' }, flag);
    s('circle', { cx: 0, cy: ROPE_Y, r: 18, fill: '#F2593F', stroke: '#26243A', 'stroke-width': 5 }, flag);
    placeFlag();
  }
  function placeFlag() {
    var f = document.getElementById('twFlag'); if (f) f.style.transform = 'translateX(' + (MID + pos * STEP) + 'px)';   // SVG user units
    var where = pos === 0 ? 'The flag is in the middle.' : 'The flag is ' + Math.abs(pos) + (Math.abs(pos) === 1 ? ' notch' : ' notches') + ' toward Team ' + (pos < 0 ? '1' : '2') + '.';
    document.getElementById('twWhere').textContent = where;
  }

  var game = MG.create({
    slug: 'tug-of-war', fixedTeams: 2, fixedHint: 'Always two teams',
    topics: ['multiplication', 'division', 'add-subtract', 'place-value', 'decimals', 'measurement', 'money', 'patterns-factors', 'order-of-operations', 'mixed'],
    defaultTopic: 'multiplication', mixedLabel: 'Mixed review', scoreUnit: 'pulls',
    titleArt: window.MAMathArt.titleTug,
    newGame: function () { pos = 0; drawYard(); },
    newTurn: function (g) {
      q = g.numberQuestion();
      var qe = document.getElementById('twQ'); qe.textContent = ''; qe.appendChild(MG.fmt(q.text));
      qe.classList.toggle('small', q.text.length > 22);
      MG.answers(document.getElementById('twAnswers'), q, function (i, right) {
        if (right) { pos += g.team === 0 ? -1 : 1; placeFlag(); }
        g.finishTurn(right, right ? 'Yes! ' + q.answer + ' is right. Team ' + (g.team + 1) + ' pulls the flag one notch.' : 'Not this time. The answer is ' + q.answer + '. The flag stays put.');
      });
    },
    checkWin: function (g) { return Math.abs(pos) >= NOTCHES ? { winners: [pos < 0 ? 0 : 1], score: g.turns[pos < 0 ? 0 : 1] } : null; },
    winText: function (g, res) { return 'They pulled the flag over their line in ' + res.score + ' turns.'; }
  });
  window.MATugOfWar = { get pos() { return pos; }, get q() { return q; }, NOTCHES: NOTCHES };
})();

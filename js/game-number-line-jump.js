/* Lily Pad Leap: teams take turns finding a number on the line and hopping the frog to the lily pad where it sits.
   Every mark on the line has a lily pad. The frog only ever hops between lily pads: on a right answer it stays on the
   pad; on a miss it hops back to its own pad. First team to 5 right hops wins; the class high score is the fewest
   turns that team needed (a number only). Topics: Fractions, Decimals, Place value and rounding. */
(function () {
  'use strict';
  var MG = window.MAMathGames, ART = window.MAMathArt;
  var W = 1000, H = 520, WATER = 200, LINE_Y = 430, PAD_Y = 392, X0 = 70, X1 = 930, HOME = { x: 110, y: 290 };
  var FROG_S = 0.36, FROG_FOOT = 110;               // the frog art's feet sit 110 units below its middle
  var INK = '#26243A', TEAL_D = '#0A545B', CORAL = '#F2593F', SUN = '#FFC94A', CREAM = '#FFF6E6';
  var TARGET = 5;
  var q = null, frogAt = 'home', busy = false;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function gcd(a, b) { while (b) { var t = b; b = a % b; a = t; } return a; }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function dec(x, dp) { return Number(x.toFixed(dp)).toFixed(dp).replace(/\.?0+$/, '') || '0'; }

  /* ---------- questions: each is a line with n equal parts and one right mark ---------- */
  var MAKERS = {
    fractions: [
      function (r) {                                        // count the parts: 3/5 on a line cut in fifths
        var d = r.pick([2, 3, 4, 5, 6, 8, 10]), k = r.int(1, d - 1), labels = [];
        for (var i = 0; i <= d; i++) labels.push(i === 0 ? '0' : i === d ? '1' : '');
        return { kind: 'parts', n: d, labels: labels, answer: k, lead: 'Hop the frog to', target: '[[' + k + '/' + d + ']]', say: k + '/' + d, right: 'Yes! ' + k + '/' + d + ' is ' + k + ' of ' + d + ' equal parts.' };
      },
      function (r) {                                        // fraction on a tenths line: 3/5 = 0.6
        var d = r.pick([2, 5, 10]), k = r.int(1, d - 1), labels = [];
        for (var i = 0; i <= 10; i++) labels.push(i === 0 ? '0' : i === 10 ? '1' : '0.' + i);
        return { kind: 'tenths', n: 10, labels: labels, answer: k * 10 / d, lead: 'Hop the frog to', target: '[[' + k + '/' + d + ']]', say: k + '/' + d, right: 'Yes! ' + k + '/' + d + ' = ' + dec(k / d, 1) + '.' };
      },
      function (r) {                                        // the same amount in smaller parts: 1/2 on a line cut in eighths
        var d = r.pick([2, 3, 4, 5]), m = d === 2 ? r.pick([2, 3, 4, 5]) : 2, n = d * m, k = r.int(1, d - 1), labels = [];
        if (gcd(k, d) !== 1) k = 1;
        for (var i = 0; i <= n; i++) labels.push(i === 0 ? '0' : i === n ? '1' : '');
        return { kind: 'equal', n: n, labels: labels, answer: k * m, lead: 'Hop the frog to', target: '[[' + k + '/' + d + ']]', say: k + '/' + d, right: 'Yes! ' + k + '/' + d + ' = ' + (k * m) + '/' + n + '.' };
      }
    ],
    decimals: [
      function (r) {                                        // tenths between two whole numbers: 2.7 between 2 and 3
        var a = r.int(0, 8), k = r.pick([1, 2, 3, 4, 6, 7, 8, 9]), labels = [];
        for (var i = 0; i <= 10; i++) labels.push(i === 0 ? String(a) : i === 10 ? String(a + 1) : i === 5 ? a + '.5' : '');
        var t = a + '.' + k;
        return { kind: 'tenths-line', n: 10, labels: labels, answer: k, lead: 'Hop the frog to', target: t, say: t, right: 'Yes! ' + t + ' is ' + k + ' tenths past ' + a + '.' };
      },
      function (r) {                                        // hundredths between two tenths: 0.37 between 0.3 and 0.4
        var a = r.int(0, 2), b = r.int(0, 9), k = r.pick([1, 2, 3, 4, 6, 7, 8, 9]), lo = a + b / 10, hi = lo + 0.1, labels = [];
        for (var i = 0; i <= 10; i++) labels.push(i === 0 ? dec(lo, 1) : i === 10 ? dec(hi, 1) : '');
        var t = (a + '.' + b + k);
        return { kind: 'hundredths', n: 10, labels: labels, answer: k, lead: 'Hop the frog to', target: t, say: t, right: 'Yes! ' + t + ' is ' + k + ' hundredths past ' + dec(lo, 1) + '.' };
      }
    ],
    'place-value': [
      function (r) {                                        // round to the nearest ten on a line of tens
        var h = r.int(0, 9) * 100, x; do { x = h + r.int(1, 99); } while (x % 10 === 0);
        var labels = []; for (var i = 0; i <= 10; i++) labels.push(String(h + i * 10));
        var ans = Math.round(x / 10) * 10;
        return { kind: 'round10', n: 10, labels: labels, answer: (ans - h) / 10, mark: (x - h) / 10, lead: 'Round to the nearest ten, then hop to it', target: String(x), say: String(x), right: 'Yes! ' + x + ' rounds to ' + ans + '.', miss: x + ' rounds to ' + ans + '.' };
      },
      function (r) {                                        // round to the nearest hundred on a line of hundreds
        var t = r.int(0, 8) * 1000, x; do { x = t + r.int(1, 999); } while (x % 100 === 0);
        var labels = []; for (var i = 0; i <= 10; i++) labels.push(commas(t + i * 100));
        var ans = Math.round(x / 100) * 100;
        return { kind: 'round100', n: 10, labels: labels, answer: (ans - t) / 100, mark: (x - t) / 100, lead: 'Round to the nearest hundred, then hop to it', target: commas(x), say: commas(x), right: 'Yes! ' + commas(x) + ' rounds to ' + commas(ans) + '.', miss: commas(x) + ' rounds to ' + commas(ans) + '.' };
      }
    ]
  };
  /* ---------- grade levels (js/math-levels.js): MAKERS above is the full set (grade 4 and up) ---------- */
  function countLine(r, lo) {                               // K-1: hop to 7 on a line from 0 to 10 (labels 0, 5, 10)
    var k = r.pick([1, 2, 3, 4, 6, 7, 8, 9]), labels = [];
    for (var i = 0; i <= 10; i++) labels.push(i % 5 === 0 ? String(lo + i) : '');
    var t = String(lo + k);
    return { kind: 'count', n: 10, labels: labels, answer: k, lead: 'Hop the frog to', target: t, say: t, right: 'Yes! ' + t + ' is ' + k + (k === 1 ? ' hop' : ' hops') + ' past ' + lo + '.' };
  }
  function jumpLine(r, lo, by) {                            // 1-2: hop to 340 on a line from 300 to 400 in jumps of 10
    var k = r.pick([1, 2, 3, 4, 6, 7, 8, 9]), labels = [];
    for (var i = 0; i <= 10; i++) labels.push(i % 5 === 0 ? commas(lo + i * by) : '');
    var t = commas(lo + k * by);
    return { kind: by === 10 ? 'tens' : 'hundreds', n: 10, labels: labels, answer: k, lead: 'Hop the frog to', target: t, say: t, right: 'Yes! ' + t + ' is ' + k + (k === 1 ? ' jump' : ' jumps') + ' of ' + by + ' past ' + commas(lo) + '.' };
  }
  function partsMaker(dens) { return function (r) { var q2 = MAKERS.fractions[0](r), d = r.pick(dens), k = r.int(1, d - 1), labels = []; for (var i = 0; i <= d; i++) labels.push(i === 0 ? '0' : i === d ? '1' : ''); q2.n = d; q2.labels = labels; q2.answer = k; q2.target = '[[' + k + '/' + d + ']]'; q2.say = k + '/' + d; q2.right = 'Yes! ' + k + '/' + d + ' is ' + k + ' of ' + d + ' equal parts.'; return q2; }; }
  function equalMaker(dens) { return function (r) { var d = r.pick(dens), m = d === 2 ? r.pick([2, 3, 4]) : 2, n = d * m, k = r.int(1, d - 1), labels = []; if (gcd(k, d) !== 1) k = 1; for (var i = 0; i <= n; i++) labels.push(i === 0 ? '0' : i === n ? '1' : ''); return { kind: 'equal', n: n, labels: labels, answer: k * m, lead: 'Hop the frog to', target: '[[' + k + '/' + d + ']]', say: k + '/' + d, right: 'Yes! ' + k + '/' + d + ' = ' + (k * m) + '/' + n + '.' }; }; }
  /* grades 6-8: negative numbers on the line (6 steps of 1, 7 steps of 2 or 5 and negative tenths), 8 adds square roots */
  function negLine(r, step) {                               // hop to -3 on a line from -5 to 5
    var k = r.pick([-4, -3, -2, -1, 1, 2, 3, 4]), labels = [], t = k * step;
    for (var i = 0; i <= 10; i++) { var v = (i - 5) * step; labels.push(i % 5 === 0 ? (v < 0 ? '\u2212' + commas(-v) : commas(v)) : ''); }
    var tt = t < 0 ? '\u2212' + commas(-t) : commas(t);
    return { kind: 'neg-line', n: 10, labels: labels, answer: k + 5, lead: 'Hop the frog to', target: tt, say: t < 0 ? 'negative ' + (-t) : String(t), right: 'Yes! ' + tt + (t < 0 ? ' is ' + (-t) + ' left of 0.' : ' is ' + t + ' right of 0.') };
  }
  function negTenths(r) {                                   // hop to -0.3 on a line from -1 to 0
    var k = r.pick([1, 2, 3, 4, 6, 7, 8, 9]), labels = [];
    for (var i = 0; i <= 10; i++) labels.push(i === 0 ? '\u22121' : i === 5 ? '\u22120.5' : i === 10 ? '0' : '');
    return { kind: 'neg-tenths', n: 10, labels: labels, answer: 10 - k, lead: 'Hop the frog to', target: '\u22120.' + k, say: 'negative 0.' + k, right: 'Yes! \u22120.' + k + ' is ' + k + ' tenths left of 0.' };
  }
  function rootLine(r) {                                    // hop to the square root of 49 on a line from 0 to 10
    var k = r.int(2, 9), labels = [];
    for (var i = 0; i <= 10; i++) labels.push(i % 5 === 0 ? String(i) : '');
    return { kind: 'root-line', n: 10, labels: labels, answer: k, lead: 'Hop the frog to', target: 'the square root of ' + k * k, say: 'the square root of ' + k * k, right: 'Yes! ' + k + ' \u00d7 ' + k + ' = ' + k * k + ', so the square root of ' + k * k + ' is ' + k + '.' };
  }
  function lateMakers(topic, i) {
    if (topic === 'place-value') {
      var out = [i === 6 ? function (r) { return negLine(r, 1); } : function (r) { return negLine(r, r.pick([2, 5])); }];
      if (i >= 8) out.push(rootLine);
      return out;
    }
    if (topic === 'decimals' && i >= 7) return [negTenths];
    return [];
  }
  function makersFor(topic, grade) {
    var LV = window.MAMathLevels, i = LV && grade ? LV.index(grade) : 99;
    if (LV && grade && !LV.topicOk(grade, topic, 'number-line-jump')) return [];   // fractions on the line start in grade 3
    if (i >= 6) return (MAKERS[topic] || []).concat(lateMakers(topic, i));
    if (i >= 4 || !LV) return MAKERS[topic] || [];
    if (topic === 'fractions') { var F = LV.fractions(grade), list = [partsMaker(F.line)]; if (F.lineEqual) list.push(equalMaker(F.lineEqual)); return list; }
    if (topic === 'place-value') {
      if (i === 0) return [function (r) { return countLine(r, 0); }];
      if (i === 1) return [function (r) { return countLine(r, r.pick([0, 10])); }, function (r) { return jumpLine(r, 0, 10); }];
      if (i === 2) return [function (r) { return jumpLine(r, r.int(0, 9) * 100, 10); }, function (r) { return jumpLine(r, 0, 100); }];
      return [MAKERS['place-value'][0], function (r) {      // grade 3: round to the nearest hundred, within 1,000
        var x; do { x = r.int(1, 999); } while (x % 100 === 0);
        var labels = []; for (var j = 0; j <= 10; j++) labels.push(commas(j * 100));
        var ans = Math.round(x / 100) * 100;
        return { kind: 'round100', n: 10, labels: labels, answer: ans / 100, mark: x / 100, lead: 'Round to the nearest hundred, then hop to it', target: commas(x), say: commas(x), right: 'Yes! ' + commas(x) + ' rounds to ' + commas(ans) + '.', miss: commas(x) + ' rounds to ' + commas(ans) + '.' };
      }];
    }
    return [];
  }
  /* One more label on the line, a landmark in the middle that never gives the answer away: 1/2 on a line cut in even parts (unless
     that is the number to find), and the middle of a hundredths line (the number to find is never exactly in the middle). */
  function landmark(qq) {
    var mid = qq.n / 2;
    if ((qq.kind === 'parts' || qq.kind === 'equal') && qq.n % 2 === 0 && qq.answer !== mid && !qq.labels[mid]) qq.labels[mid] = '1/2';
    else if (qq.kind === 'hundredths' && !qq.labels[5]) qq.labels[5] = (Number(qq.labels[0]) + 0.05).toFixed(2);
  }
  function makeQuestion(g) {
    var ids = g.topicIds().filter(function (id) { return makersFor(id, g.grade).length; });
    var topic = g.rng.pick(ids.length ? ids : ['place-value']), qq = g.rng.pick(makersFor(topic, g.grade))(g.rng);
    qq.topic = topic;
    landmark(qq);
    return qq;
  }
  function tickX(i, n) { return X0 + i * (X1 - X0) / n; }

  /* ---------- drawing ---------- */
  function pond() {
    var s = '<defs><linearGradient id="nlSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFEFEA"/><stop offset="1" stop-color="' + CREAM + '"/></linearGradient>'
      + '<linearGradient id="nlWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FCBCB"/><stop offset="1" stop-color="#3C9FA6"/></linearGradient></defs>';
    s += '<rect width="' + W + '" height="' + H + '" fill="url(#nlSky)"/><circle cx="210" cy="70" r="46" fill="' + SUN + '"/>';
    s += '<g fill="#fff" opacity=".9"><ellipse cx="720" cy="80" rx="80" ry="28"/><ellipse cx="764" cy="60" rx="48" ry="30"/><ellipse cx="680" cy="68" rx="40" ry="24"/></g>';
    s += '<rect y="' + WATER + '" width="' + W + '" height="' + (H - WATER) + '" fill="url(#nlWater)"/>';
    for (var i = 0; i < 5; i++) s += '<path d="M' + ((i * 233) % W + 20) + ' ' + (WATER + 40 + i * 58) + ' q36 -16 72 0 t72 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".45"/>';
    [[24, 150], [54, 110], [W - 28, 160], [W - 62, 118]].forEach(function (rd) {
      var x = rd[0], hh = rd[1];
      s += '<path d="M' + x + ' ' + (WATER + 24) + ' Q' + (x - 8) + ' ' + (WATER - hh / 2) + ' ' + (x + 6) + ' ' + (WATER - hh) + '" stroke="#2F9E6B" stroke-width="10" fill="none" stroke-linecap="round"/><ellipse cx="' + (x + 6) + '" cy="' + (WATER - hh - 20) + '" rx="10" ry="27" fill="#8F5E2A"/>';
    });
    return s;
  }
  function padAt(x, y, sc, cls) { return '<g class="' + cls + '" transform="translate(' + x + ' ' + y + ') scale(' + sc + ')">' + ART.pad + '</g>'; }
  function draw() {
    var n = q.n, gap = (X1 - X0) / n, sc = Math.min(0.42, gap * 0.92 / 180), s = pond();
    s += '<g id="nlGlows"></g>';
    s += padAt(HOME.x, HOME.y, 0.72, 'nl-home');
    for (var i = 0; i <= n; i++) s += padAt(tickX(i, n), PAD_Y, sc, 'nl-pad-art');
    s += '<rect x="' + (X0 - 34) + '" y="' + (LINE_Y - 12) + '" width="' + (X1 - X0 + 68) + '" height="24" rx="12" fill="#fff" stroke="' + INK + '" stroke-width="5"/>';
    var boardW = (document.getElementById('nlScroll') && document.getElementById('nlScroll').clientWidth) || 600;
    var fs = Math.max(32, Math.ceil(17 * W / boardW) + 2);   // at least 16px on screen, even when the line is fitted to a narrow board
    var minGap = fs * 2.2, lastLab = -1e9, keep = {};
    for (var j = 0; j <= n; j++) {
      var lab = q.labels[j], x = tickX(j, n);
      if (!lab) continue;
      var force = j === 0 || j === n || (q.mark !== undefined && Math.abs(j - q.mark) < 0.01) || j === q.answer;
      if (force || x - lastLab >= minGap) { keep[j] = true; lastLab = x; }
    }
    keep[0] = keep[n] = true;
    // if the last label would collide with a forced earlier one, still keep both ends; drop the one just before the end
    if (n > 1 && tickX(n, n) - tickX(n - 1, n) < minGap) { /* ends always win */ }
    for (var j2 = 0; j2 <= n; j2++) {
      var x2 = tickX(j2, n), major = !!keep[j2];
      s += '<line x1="' + x2.toFixed(1) + '" y1="' + (LINE_Y - 12) + '" x2="' + x2.toFixed(1) + '" y2="' + (LINE_Y + (major ? 26 : 18)) + '" stroke="' + INK + '" stroke-width="' + (major ? 6 : 4) + '" stroke-linecap="round"/>';
      if (keep[j2] && q.labels[j2]) s += '<text x="' + x2.toFixed(1) + '" y="' + (LINE_Y + 66) + '" font-size="' + fs + '" font-weight="900" fill="#fff" text-anchor="middle" font-family="Nunito, \'Varela Round\', ui-rounded, system-ui, sans-serif" stroke="' + TEAL_D + '" stroke-width="7" paint-order="stroke">' + q.labels[j2] + '</text>';
    }
    if (q.mark !== undefined) {                              // rounding: show where the number really sits
      var mx = tickX(q.mark, n);
      s += '<circle cx="' + mx.toFixed(1) + '" cy="' + LINE_Y + '" r="13" fill="' + CORAL + '" stroke="' + INK + '" stroke-width="5"/>';
    }
    s += '<g id="nlFrog" transform="translate(' + HOME.x + ' ' + frogY(HOME.y) + ')"><g class="nl-sit">' + scaled(ART.frog) + '</g><g class="nl-air" style="display:none">' + scaled(ART.frogJump) + '</g></g>';
    document.getElementById('nlPond').innerHTML = s;
    // the lily pads are real buttons over the marks
    var box = document.getElementById('nlPads'); box.textContent = '';
    for (var k = 0; k <= n; k++) {
      var b = MG.el('button', { type: 'button', class: 'nl-pad', 'data-i': String(k), style: 'left:' + (tickX(k, n) / W * 100).toFixed(3) + '%', 'aria-label': padName(k) });
      b.addEventListener('click', pick.bind(null, k));
      box.appendChild(b);
    }
    frogAt = 'home';
  }
  function padName(k) { return q.labels[k] ? 'Lily pad at ' + q.labels[k] : 'Lily pad ' + k + ' of ' + q.n; }
  function scaled(art) { return '<g transform="scale(' + FROG_S + ')">' + art + '</g>'; }
  function frogY(padY) { return padY - FROG_FOOT * FROG_S - 4; }
  function spot(where) { return where === 'home' ? { x: HOME.x, y: frogY(HOME.y) } : { x: tickX(where, q.n), y: frogY(PAD_Y) }; }

  /* one hop from lily pad to lily pad along an arc */
  function hop(to, done) {
    var f = document.getElementById('nlFrog'), a = spot(frogAt), b = spot(to), t0 = null, dur = reduce ? 0 : 620;
    var sit = f.querySelector('.nl-sit'), air = f.querySelector('.nl-air'), lift = 90 + Math.abs(b.x - a.x) * 0.18;
    frogAt = to;
    if (!dur) { f.setAttribute('transform', 'translate(' + b.x + ' ' + b.y + ')'); done && done(); return; }
    sit.style.display = 'none'; air.style.display = '';
    function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / dur), x = a.x + (b.x - a.x) * p, y = a.y + (b.y - a.y) * p - lift * 4 * p * (1 - p);
      f.setAttribute('transform', p < 1 ? 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')' : 'translate(' + b.x + ' ' + b.y + ')');
      if (p < 1) requestAnimationFrame(step); else { sit.style.display = ''; air.style.display = 'none'; done && done(); }
    }
    requestAnimationFrame(step);
  }
  function glow(k, cls) {
    var gl = document.getElementById('nlGlows'), x = tickX(k, q.n);
    gl.innerHTML += '<ellipse class="' + cls + '" cx="' + x.toFixed(1) + '" cy="' + PAD_Y + '" rx="' + Math.min(58, (X1 - X0) / q.n * 0.62).toFixed(1) + '" ry="26" fill="' + SUN + '" opacity=".9"/>';
  }
  var game;
  function pick(k) {
    var g = game;
    if (busy || g.over || g.waiting) return;
    busy = true;
    var pads = document.querySelectorAll('#nlPads .nl-pad'); pads.forEach(function (p) { p.disabled = true; });
    pads[k].classList.add('picked');
    var right = k === q.answer;
    hop(k, function () {
      pads[q.answer].classList.add('right'); glow(q.answer, 'nl-glow');
      if (right) { busy = false; g.finishTurn(true, q.right); return; }
      setTimeout(function () {
        hop('home', function () { busy = false; g.finishTurn(false, 'Not this time. ' + (q.miss || q.say + ' is on the glowing pad.') + ' The frog hops back to its pad.'); });
      }, reduce ? 0 : 300);
    });
  }

  game = MG.create({
    slug: 'number-line-jump', gradeHint: 'numberline', topics: ['fractions', 'decimals', 'place-value', 'mixed'], defaultTopic: 'fractions', mixedLabel: 'Mix them up',
    target: TARGET, scoreUnit: 'right', winDelay: 700,
    titleArt: ART.titleNumberLine,
    newGame: function () { busy = false; },
    newTurn: function (g) {
      q = makeQuestion(g);
      document.getElementById('nlLead').textContent = q.lead;
      var t = document.getElementById('nlTarget'); t.textContent = ''; t.appendChild(MG.fmt(q.target));
      t.classList.toggle('long', q.target.length > 5);
      draw();
      MG.current = { correct: q.answer, choices: q.labels, text: q.lead + ' ' + q.say, answer: q.say, typeId: q.topic + '.' + q.kind };
    }
  });
  window.MANumberLineJump = { get q() { return q; }, get frogAt() { return frogAt; }, get busy() { return busy; }, TARGET: TARGET, MAKERS: MAKERS, makersFor: makersFor };
})();

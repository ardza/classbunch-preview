/* Hour Hand Heights: teams take turns reading the big clock on the adobe tower and picking the matching digital time.
   The short teal hand is the hour and the long coral hand is the minutes. Wrong answers are the usual mix-ups:
   hands swapped, hour off by one, minutes off by 15. First team to 5 right answers wins; the class high score is the
   fewest turns that team needed (a number only). Questions come from the Telling time topic's clock types. */
(function () {
  'use strict';
  var MG = window.MAMathGames;
  var TARGET = 5, R = 128, CX = 430, BASE = 700, SC = 0.95;
  var TEAL = '#0E6F78', TEAL_D = '#0A545B', CORAL_D = '#B83A25', SUN = '#FFC94A', INK = '#26243A';
  var ADOBE = '#E2B887', ADOBE_D = '#C9954A';
  var q = null;

  function hm(h, m) { return h + ':' + (m < 10 ? '0' : '') + m; }
  function wrapH(h) { return ((h - 1) % 12 + 12) % 12 + 1; }

  /* the clock face (numbers 1-12, minute ticks) with both hands pointing up; hands turn with CSS rotate */
  function face() {
    var s = '<circle r="' + R + '" fill="#FFFBF3" stroke="' + INK + '" stroke-width="8"/>';
    s += '<circle r="' + (R - 10) + '" fill="none" stroke="' + TEAL + '" stroke-width="4"/>';
    for (var i = 0; i < 60; i++) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / 60, inner = R - (i % 5 === 0 ? 18 : 10);
      s += '<line x1="' + (inner * Math.cos(a)).toFixed(1) + '" y1="' + (inner * Math.sin(a)).toFixed(1) + '" x2="' + ((R - 6) * Math.cos(a)).toFixed(1) + '" y2="' + ((R - 6) * Math.sin(a)).toFixed(1) + '" stroke="' + INK + '" stroke-width="' + (i % 5 === 0 ? 5 : 3) + '" stroke-linecap="round"/>';
    }
    /* numerals: 34 units so kids can read them at 16px+ on a 375-wide phone (B-new3); pulled in to 0.66R so "10"-"12" clear the ticks */
    var NFS = Math.floor(R * 0.27), NR = R * 0.66;
    for (var n = 1; n <= 12; n++) {
      var b = -Math.PI / 2 + n * 2 * Math.PI / 12;
      s += '<text class="ct-num" x="' + (NR * Math.cos(b)).toFixed(1) + '" y="' + (NR * Math.sin(b) + NFS * 0.36).toFixed(1) + '" font-size="' + NFS + '" font-weight="900" fill="' + INK + '" text-anchor="middle" font-family="Nunito, \'Varela Round\', ui-rounded, system-ui, sans-serif">' + n + '</text>';
    }
    s += '<line class="ct-hand" id="ctHour" x1="0" y1="0" x2="0" y2="' + (-R * 0.48).toFixed(1) + '" stroke="' + TEAL_D + '" stroke-width="14" stroke-linecap="round"/>';
    s += '<line class="ct-hand" id="ctMin" x1="0" y1="0" x2="0" y2="' + (-R * 0.72).toFixed(1) + '" stroke="' + CORAL_D + '" stroke-width="8" stroke-linecap="round"/>';
    return s + '<circle r="10" fill="' + SUN + '" stroke="' + INK + '" stroke-width="5"/>';
  }
  function scene() {
    var s = '<title id="ctSceneLab">The big clock on the tower</title>';
    s += '<defs><linearGradient id="ctSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7D48A"/><stop offset="1" stop-color="#FFF6E6"/></linearGradient></defs>';
    s += '<rect width="760" height="760" fill="url(#ctSky)"/><circle cx="212" cy="118" r="56" fill="' + SUN + '"/>';
    s += '<rect y="' + BASE + '" width="760" height="60" fill="#E6C99A"/><rect y="' + BASE + '" width="760" height="14" fill="#C9A46A"/>';
    s += '<path d="M30 ' + BASE + ' V520 H200 V' + BASE + ' Z" fill="' + ADOBE + '" stroke="' + ADOBE_D + '" stroke-width="6"/><path d="M20 520 L115 456 L210 520 Z" fill="' + ADOBE_D + '"/>';
    s += '<rect x="82" y="590" width="56" height="74" rx="6" fill="#8EC5C4" stroke="' + TEAL_D + '" stroke-width="4"/>';
    s += '<path d="M632 ' + BASE + ' V560 H748 V' + BASE + ' Z" fill="' + ADOBE + '" stroke="' + ADOBE_D + '" stroke-width="6"/><path d="M624 560 L690 512 L756 560 Z" fill="' + ADOBE_D + '"/>';
    s += '<rect x="664" y="610" width="50" height="64" rx="6" fill="#8EC5C4" stroke="' + TEAL_D + '" stroke-width="4"/>';
    s += '<g transform="translate(' + CX + ' ' + BASE + ') scale(' + SC + ')">' + window.MAMathArt.tower + '<g transform="translate(0 -430)">' + face() + '</g></g>';
    return s;
  }
  function setHands(h, m) {
    var mh = document.getElementById('ctMin'), hh = document.getElementById('ctHour');
    // keep turning forward so the hands sweep the short way round, like a real clock
    var md = m * 6, hd = ((h % 12) + m / 60) * 30;
    var pm = +(mh.getAttribute('data-deg') || 0), ph = +(hh.getAttribute('data-deg') || 0);
    while (md < pm) md += 360; while (hd < ph) hd += 360;
    mh.setAttribute('data-deg', md); hh.setAttribute('data-deg', hd);
    mh.style.transform = 'rotate(' + md + 'deg)'; hh.style.transform = 'rotate(' + hd + 'deg)';
    var svg = document.getElementById('ctScene'); svg.setAttribute('data-time', hm(h, m));
  }
  /* four digital times: the right one plus the usual mix-ups */
  function question(g) {
    var types = [], t = MG.topicById('time'), LV = window.MAMathLevels, steps = LV && g.grade ? LV.clockSteps(g.grade) : null;
    if (steps) steps.forEach(function (st) { types.push({ id: 'grade.time.clock-' + st, gen: { type: 'clock', step: st } }); });   // K the hour ... 3+ to the minute
    else (t ? t.types : []).forEach(function (ty) { if (ty.gen && ty.gen.type === 'clock') types.push(ty); });
    if (!types.length) types = [{ id: 'time.clock-5', gen: { type: 'clock', step: 5 } }];
    var ty = g.rng.pick(types), p = window.MathEngine.generate(ty.gen, window.MathEngine.makeRng(g.rng.int(1, 2147483646)));
    var h = p.fig.h, m = p.fig.m, right = hm(h, m);
    var cands = [hm(Math.floor(m / 5) || 12, (h % 12) * 5),             // hands swapped
      hm(wrapH(h + 1), m), hm(wrapH(h - 1), m),                          // hour off by one
      hm(h, (m + 15) % 60), hm(h, (m + 45) % 60),                        // minutes off by 15
      hm(h, (m + 30) % 60), hm(wrapH(h + 1), (m + 15) % 60)];
    var minStep = steps ? Math.min.apply(null, steps) : 1;
    if (steps) cands = cands.concat([hm(wrapH(h + 2), m), hm(wrapH(h - 2), m), hm(wrapH(h + 3), m)]);
    var uniq = []; cands.forEach(function (c) { if (c !== right && uniq.indexOf(c) < 0 && +c.split(':')[1] % minStep === 0) uniq.push(c); });   // wrong times use the same steps as the grade
    var wrong = [uniq[0]].concat(g.rng.shuffle(uniq.slice(1, 5)).slice(0, 2));
    var choices = g.rng.shuffle([right].concat(wrong));
    return { text: 'What time is it?', answer: right, h: h, m: m, choices: choices, correct: choices.indexOf(right), typeId: ty.id };
  }

  MG.create({
    slug: 'clock-tower', topics: ['time'], gradeHint: 'time', defaultTopic: 'time', target: TARGET, scoreUnit: 'right',
    titleArt: window.MAMathArt.titleClock,
    newGame: function () { var svg = document.getElementById('ctScene'); svg.setAttribute('viewBox', '150 40 580 680'); svg.innerHTML = scene(); },
    newTurn: function (g) {
      q = question(g);
      setHands(q.h, q.m);
      MG.answers(document.getElementById('ctAnswers'), q, function (i, right) {
        g.finishTurn(right, right ? 'Yes! It is ' + q.answer + '.' : 'Not this time. The clock says ' + q.answer + '.');
      });
    }
  });
  window.MAClockTower = { get q() { return q; }, TARGET: TARGET, hm: hm,
    sample: function (n, grade) { var g = { rng: MG.makeRng(77), grade: grade === undefined ? (window.MAMathGameNow && window.MAMathGameNow.grade) : grade }, out = []; for (var i = 0; i < n; i++) out.push(question(g)); return out; } };
})();

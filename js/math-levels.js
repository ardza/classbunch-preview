/* math-levels.js
   ClassBunch™: grade levels (K and grades 1-8) for every math game. One shared table, no network.
   Works in a browser (window.MAMathLevels) and in Node (require), so tests can sample it.

   Why: the teacher calls on a student and the student answers out loud, in their head. So every grade keeps the
   numbers small enough for mental math. Rules for every grade:
     - Division always has a whole-number answer (it is built as divisor x answer, so it can never leave a remainder).
     - No negative answers in add and subtract before grade 7 (California 7.NS.1). Grade 6 meets negative whole numbers
       on the number line; grade 7 uses -20 to 20 (add, subtract, multiply and divide); grade 8 uses -30 to 30.
     - No multiplication or division at all in K, 1 and 2.
     - Multiplication is facts, or at most a 2-digit number times a 1-digit number. Never 2-digit x 2-digit.
     - Problems are one step. The exceptions are Order of operations (grades 5-8) and the two-step equations of grade 8,
       because those step pairs are the whole topic.
     - Kindergarten has no clock or fraction games: telling time (hour, half hour) starts in grade 1, halves and fourths
       of a shape start in grade 1, and fractions on a number line start in grade 3 (California Common Core).

   THE TABLE (what each grade is asked)
   Grade | Add and subtract                     | Multiply                          | Divide (whole answers) | Place value
   K     | within 10                            | none                              | none                   | 1 more or 1 less, to 10
   1     | within 20                            | none                              | none                   | 10 more or less, tens in a number, to 100
   2     | within 100; hundreds to 1,000        | none                              | none                   | 10 or 100 more or less, digit value, to 1,000
   3     | within 1,000 (tens to 1,000)         | facts to 10 x 10                  | facts to 100 / 10      | round to 10 or 100, to 1,000
   4     | within 200; tens to 1,000            | facts to 12 x 12; 2-digit x 1-digit | facts to 144 / 12    | round to 10, 100 or 1,000, to 10,000
   5     | within 200; hundreds to 10,000       | same as 4                         | same as 4              | same as 4
   6     | within 300                           | same as 4, plus ratios, percents, small powers | same as 4, plus whole / unit fraction | round to 10,000, to 100,000
   7     | within 500; negatives -20 to 20      | plus negative factors, proportions, more percents | plus negatives, whole / fraction | same as 6
   8     | within 1,000; negatives -30 to 30; two-step equations | plus squares to 15, square and cube roots, "what percent" | plus fraction / unit fraction | to 1,000,000

   Other topics, by first grade they appear (the specs below keep each one small):
     Fractions (pizza shop, 1+): 1 halves, fourths; 2 halves, thirds, fourths; 3 adds sixths and eighths and equal
       fractions; 4+ adds fifths, tenths, twelfths (the games' full set); 6 adds percent orders (50%, 25%, 75%);
       7 adds fifths and tenths as percents and decimals (0.25); 8 adds fractions that can be simplified (4/6).
       Fractions on a number line (Lily Pad Leap) start in grade 3. Negative whole numbers on the line start in
       grade 6; negative tenths in 7; square roots in 8.
     Telling time (1+): 1 hour and half hour; 2 quarter hours and 5 minutes; 3+ 5 minutes and 1 minute.
       The clock face has nothing harder than the minute, so grades 3 to 8 share it.
     Patterns (2+): 2 skip counting by 2s, 5s, 10s within 100; 3 any step to 10; 4+ also small times patterns;
       6 steps of 5 to 25; 7 times 2 to 5; 8 also counting down.
     Money (2+): 2 two small amounts under $1; 3 two amounts under $2; 4+ amounts to $10 and change from $5 or $10;
       6 adds three amounts; 7 adds change from $20; 8 adds four amounts.
     Measurement (3+): 3 small kg and L sums; 4 one-step changes from a larger unit to a smaller one (n from 2 to 9);
       5 also smaller to larger and tenths like 1.5 m; 6 tenths both ways; 7 n to 60 both ways; 8 tenths to 60.
     Decimals (4+): 4 tenths under 1; 5 tenths to 5 and rounding; 6 hundredths, tenths x a 1-digit number, decimal
       divided by a whole; 7 tenths x tenths, hundredths quotients; 8 divide by tenths, times 10.
     Order of operations (5+): see the exception above; 6 adds division, 7 brackets inside brackets, 8 two products.

   Default grade when nothing is saved: 5. Today's game content was written for grades 3-5, and grade 5 keeps every
   topic chip and the games' full fraction and clock sets, so it is the closest to how the games behaved before. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MAMathLevels = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var GRADES = ['K', '1', '2', '3', '4', '5', '6', '7', '8'];
  var DEFAULT = '5';

  /* add: plain sums/differences stay within add. big: both numbers are multiples of step, up to max.
     mul: biggest fact factor (0 = none). twoByOne: may ask 2-digit x 1-digit. div: biggest divisor and answer (0 = none).
     neg: biggest size of a negative answer in add and subtract (0 = no negatives). intMul: biggest factor when a factor
     is negative (0 = none). pv: biggest number in place value. cap: biggest answer any topic may have.
     minOp: smallest number in plain add/subtract (keeps upper grades from 0 + 1).
     Grade 6-8 extras (0 = off): pow 1 small squares and cubes, 2 squares to 15 and square and cube roots;
     ratio 1 ratios and some percents, 2 more percents and proportions, 3 also "what percent";
     fracDiv 1 whole / unit fraction, 2 also whole / fraction, 3 also fraction / unit fraction;
     solve 1 one-step equations, 2 also two-step equations. */
  var T = {
    K: { add: 10, big: null, mul: 0, twoByOne: false, div: 0, neg: 0, pv: 10, cap: 10, minOp: 0,
         blurb: 'Numbers to 10: adding, taking away, and 1 more or 1 less.' },
    '1': { add: 20, big: null, mul: 0, twoByOne: false, div: 0, neg: 0, pv: 100, cap: 100, minOp: 1,
         blurb: 'Adding and subtracting within 20, plus tens and ones.' },
    '2': { add: 100, big: { max: 1000, step: 100 }, mul: 0, twoByOne: false, div: 0, neg: 0, pv: 1000, cap: 1000, minOp: 5,
         blurb: 'Adding and subtracting within 100, and 10 or 100 more or less.' },
    '3': { add: 1000, big: { max: 1000, step: 10 }, mul: 10, twoByOne: false, div: 10, neg: 0, pv: 1000, cap: 1000, minOp: 10,
         blurb: 'Adding and subtracting within 1,000, times facts to 10 \u00d7 10, and rounding.' },
    '4': { add: 200, big: { max: 1000, step: 10 }, mul: 12, twoByOne: true, div: 12, neg: 0, pv: 10000, cap: 10000, minOp: 10,
         blurb: 'Facts to 12 \u00d7 12 and a 2-digit number times a 1-digit number, like 23 \u00d7 4.' },
    '5': { add: 200, big: { max: 10000, step: 100 }, mul: 12, twoByOne: true, div: 12, neg: 0, pv: 10000, cap: 10000, minOp: 10,
         blurb: 'Facts to 12 \u00d7 12, 2-digit times 1-digit, and simple decimals.' },
    '6': { add: 300, big: { max: 10000, step: 100 }, mul: 12, twoByOne: true, div: 12, neg: 0, intMul: 0, pv: 100000, cap: 100000, minOp: 10,
         pow: 1, ratio: 1, fracDiv: 1, solve: 0,
         blurb: 'Ratios, percents, decimals, dividing by fractions, and negative numbers on the number line.' },
    '7': { add: 500, big: { max: 10000, step: 50 }, mul: 12, twoByOne: true, div: 12, neg: 20, intMul: 10, pv: 100000, cap: 100000, minOp: 10,
         pow: 1, ratio: 2, fracDiv: 2, solve: 1,
         blurb: 'Negative numbers (add, subtract, times, divide), percents, proportions, and one-step equations.' },
    '8': { add: 1000, big: { max: 10000, step: 25 }, mul: 12, twoByOne: true, div: 12, neg: 30, intMul: 12, pv: 1000000, cap: 1000000, minOp: 10,
         pow: 2, ratio: 3, fracDiv: 3, solve: 2,
         blurb: 'Squares and roots, two-step equations, bigger negatives, and "what percent".' }
  };
  var NEG = 30;   // the biggest negative size any grade uses (grade 8: answers and numbers stay between -30 and 30)

  /* first grade (index into GRADES) where each topic shows up */
  var TOPIC_MIN = { 'add-subtract': 0, 'place-value': 0, 'fractions': 1, 'time': 1, 'mixed': 0,
    'patterns-factors': 2, 'money': 2, 'multiplication': 3, 'division': 3, 'measurement': 3, 'decimals': 4, 'order-of-operations': 5 };
  var OWN = ['add-subtract', 'multiplication', 'division', 'place-value'];   // built here, not by math-engine.js

  /* Games that start above Kindergarten. Hour Hand Heights is all telling time and Sandy's Slice Shop is all fractions
     of a shape, and both begin in grade 1. In Lily Pad Leap the fractions topic (on a number line) begins in grade 3;
     K to 2 get the whole-number line there. A K choice on those games is moved up to the lowest grade they have. */
  var GAME_MIN = { 'clock-tower': '1', 'pizza-shop': '1', 'pizza-pick': '1' };
  var GAME_TOPIC_MIN = { 'number-line-jump': { fractions: 3 } };

  /* Fractions, clocks and the number line, used by Sandy's Slice Shop, Hour Hand Heights and Lily Pad Leap */
  var FRAC = {   // no K row: fractions start in grade 1. line: [] means no fractions on the number line yet (they start in grade 3)
    '1': { dens: [2, 4], equal: { slices: [4, 8], dens: [2, 4] }, line: [], lineEqual: null, lineTenths: false },
    '2': { dens: [2, 3, 4], equal: { slices: [4, 6, 8, 12], dens: [2, 3, 4] }, line: [], lineEqual: null, lineTenths: false },
    '3': { dens: [2, 3, 4, 6, 8], equal: { slices: [4, 6, 8, 12], dens: [2, 3, 4, 6] }, line: [2, 3, 4, 6, 8], lineEqual: [2, 3, 4], lineTenths: false }
  };
  var FRAC_FULL = { dens: [2, 3, 4, 5, 6, 8, 10, 12], equal: { slices: [4, 6, 8, 10, 12], dens: null }, line: [2, 3, 4, 5, 6, 8, 10], lineEqual: [2, 3, 4, 5], lineTenths: true };
  /* grades 6-8 add to the pizza shop: pct = bottoms (denominators) that can be said as a percent, dec = also as a decimal,
     unreduced = some orders are fractions that can be simplified (4/6 of 12 slices) */
  function more(o) { var x = {}; Object.keys(FRAC_FULL).forEach(function (k) { x[k] = FRAC_FULL[k]; }); Object.keys(o).forEach(function (k) { x[k] = o[k]; }); return x; }
  var FRAC_6 = more({ pct: [2, 4] }), FRAC_7 = more({ pct: [2, 4, 5, 10], dec: true }), FRAC_8 = more({ pct: [2, 4, 5, 10], dec: true, unreduced: true });
  var CLOCK = { '1': [60, 30], '2': [15, 5] };   // no K row: telling time starts in grade 1. 3+ : [5, 1]

  function norm(x) {
    if (x === null || x === undefined) return null;
    var s = String(x).trim().toUpperCase().replace(/^GRADE\s*/, '').replace(/^G/, '');
    if (s === '0' || s === 'K' || s === 'KINDER' || s === 'KINDERGARTEN' || s === 'TK') return 'K';
    return GRADES.indexOf(s) >= 0 ? s : null;
  }
  function idx(g) { var i = GRADES.indexOf(norm(g)); return i < 0 ? GRADES.indexOf(DEFAULT) : i; }
  function level(g) { return T[GRADES[idx(g)]]; }
  function label(g) { g = norm(g) || DEFAULT; return g === 'K' ? 'Kindergarten' : 'Grade ' + g; }
  function blurb(g) { return level(g).blurb; }

  /* the one-line hint under the picker, worded for the kind of game. first = the first grade each kind has
     (fractions and time start in grade 1; the number line starts at K), and the list is indexed from there. */
  var HINTS = {
    fractions: ['Halves and fourths.', 'Halves, thirds, and fourths.', 'Halves to eighths, plus equal fractions like 1/2 = 2/4.', 'Halves to twelfths, plus equal fractions.', 'Halves to twelfths, plus equal fractions.', 'Fractions, plus percents like 50% of the pizza.', 'Fractions, percents, and decimals like 0.25.', 'Fractions, percents, decimals, and fractions you can simplify.'],
    time: ['The hour and the half hour, like 3:30.', 'Quarter hours and 5-minute times, like 3:45 and 3:05.', 'Any time to the minute, like 3:07.'],
    numberline: ['Numbers on a line to 10.', 'Numbers to 20, and tens to 100.', 'Tens and hundreds to 1,000.', 'Fractions to eighths, and rounding to 10 or 100.', 'Fractions to tenths, tenths and hundredths, and rounding.', 'Fractions to tenths, tenths and hundredths, and rounding.', 'The same, plus negative numbers on the line, like \u22123.', 'Negative numbers and negative tenths, like \u22120.4.', 'Square roots on the line, plus negative numbers.']
  };
  var HINT_FIRST = { fractions: 1, time: 1, numberline: 0 };
  function hint(g, kind) {
    var h = HINTS[kind]; if (!h) return level(g).blurb;
    var first = HINT_FIRST[kind] || 0, i = Math.max(idx(g), first) - first;
    return h[Math.min(i, h.length - 1)];
  }

  /* slug (optional) is the game: a game can start a topic later than the shared table does */
  function topicOk(g, id, slug) {
    if (id === 'mixed') return true;
    var gt = slug && GAME_TOPIC_MIN[slug];
    if (gt && Object.prototype.hasOwnProperty.call(gt, id)) return idx(g) >= gt[id];
    return Object.prototype.hasOwnProperty.call(TOPIC_MIN, id) && idx(g) >= TOPIC_MIN[id];
  }
  /* the lowest grade a game has ('K' for most games), and a grade moved up to it when it is lower */
  function gameMin(slug) { return GAME_MIN[slug] || 'K'; }
  function clampGrade(slug, g) { g = norm(g) || DEFAULT; return idx(g) < idx(gameMin(slug)) ? gameMin(slug) : g; }

  /* ---------- numbers ---------- */
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function show(n) { return n < 0 ? '\u2212' + commas(-n) : commas(n); }
  function wrapNeg(n) { return n < 0 ? '(' + show(n) + ')' : show(n); }

  function ops(g) {
    var L = level(g), o = ['add', 'sub'];
    if (L.mul) o.push('mul');
    if (L.div) o.push('div');
    return o;
  }

  /* One head-math problem. op: add | sub | mul | div (or omitted for any allowed op). */
  function arith(g, op, r) {
    var L = level(g), a, b, ans, sym, kind = op;
    if (!op) op = r.pick(ops(g));
    if ((op === 'mul' && !L.mul) || (op === 'div' && !L.div)) op = r.pick(['add', 'sub']);
    if ((op === 'add' || op === 'sub') && L.neg && r() < 0.3) {
      var nr = Math.round(L.neg * 0.6);   // each number stays within 60% of the answer limit (7: 12, 8: 18)
      for (var t = 0; t < 200; t++) {
        a = r.int(-nr, nr); b = r.int(-nr, nr);
        if (!a || !b || (a > 0 && b > 0)) continue;
        ans = op === 'add' ? a + b : a - b;
        if (ans >= -L.neg && ans <= L.neg) break;
      }
      sym = op === 'add' ? '+' : '\u2212'; kind = op + '-neg';
      return { op: op, kind: kind, a: a, b: b, answer: ans, text: show(a) + ' ' + sym + ' ' + wrapNeg(b) + ' = ?' };
    }
    if (op === 'add' || op === 'sub') {
      if (L.big && r() < 0.3) {
        var st = L.big.step, units = L.big.max / st;
        if (op === 'add') { var su = r.int(2, units); a = r.int(1, su - 1) * st; b = su * st - a; ans = a + b; }
        else { var au = r.int(2, units); a = au * st; b = r.int(1, au - 1) * st; ans = a - b; }
        kind = op + '-big';
      } else if (op === 'add') {
        var mo = Math.min(L.minOp, Math.floor(L.add / 4));
        a = r.int(mo, L.add - mo); b = r.int(mo, L.add - a); ans = a + b;
      } else {
        var mo2 = Math.min(L.minOp, Math.floor(L.add / 4));
        a = r.int(Math.min(L.add, mo2 * 2), L.add); b = r.int(Math.min(mo2, a), a); ans = a - b;
      }
      sym = op === 'add' ? '+' : '\u2212';
      return { op: op, kind: kind, a: a, b: b, answer: ans, text: show(a) + ' ' + sym + ' ' + show(b) + ' = ?' };
    }
    if (op === 'mul') {
      if (L.twoByOne && r() < 0.25) { a = r.int(11, 99); b = r.int(2, 9); kind = 'mul-2x1'; }
      else { a = r.int(1, L.mul); b = r.int(2, L.mul); if (r() < 0.5) { var x = a; a = b; b = x; } kind = 'mul'; }
      return { op: op, kind: kind, a: a, b: b, answer: a * b, text: show(a) + ' \u00d7 ' + show(b) + ' = ?' };
    }
    /* division: built backwards from a whole answer, so there is never a remainder */
    b = r.int(2, L.div); ans = r.int(1, L.div); a = b * ans;
    return { op: 'div', kind: 'div', a: a, b: b, answer: ans, text: show(a) + ' \u00f7 ' + show(b) + ' = ?' };
  }

  /* Place value, sized to the grade */
  function placeValue(g, r) {
    var i = idx(g), L = level(g), x, n, ans, text, kind;
    if (i === 0) {
      if (r() < 0.5) { n = r.int(0, 9); ans = n + 1; text = 'What is 1 more than ' + n + '?'; kind = 'one-more'; }
      else { n = r.int(1, 10); ans = n - 1; text = 'What is 1 less than ' + n + '?'; kind = 'one-less'; }
      return { kind: kind, n: n, answer: ans, text: text };
    }
    if (i === 1) {
      x = r();
      if (x < 0.35) { n = r.int(1, 89); ans = n + 10; text = 'What is 10 more than ' + n + '?'; kind = 'ten-more'; }
      else if (x < 0.7) { n = r.int(10, 99); ans = n - 10; text = 'What is 10 less than ' + n + '?'; kind = 'ten-less'; }
      else { n = r.int(11, 99); ans = Math.floor(n / 10); text = 'How many tens are in ' + n + '?'; kind = 'tens'; }
      return { kind: kind, n: n, answer: ans, text: text };
    }
    if (i === 2) {
      x = r();
      var by = r() < 0.5 ? 10 : 100;
      if (x < 0.35) { n = r.int(100, 1000 - by - 1); ans = n + by; text = 'What is ' + by + ' more than ' + show(n) + '?'; kind = by + '-more'; }
      else if (x < 0.7) { n = r.int(100 + by, 999); ans = n - by; text = 'What is ' + by + ' less than ' + show(n) + '?'; kind = by + '-less'; }
      else return digitValue(r, 3);
      return { kind: kind, n: n, answer: ans, text: text };
    }
    if (i === 3) {
      x = r();
      if (x < 0.45) { do { n = r.int(11, 994); } while (n % 10 === 0); ans = Math.round(n / 10) * 10; text = 'Round ' + show(n) + ' to the nearest ten.'; kind = 'round-10'; }
      else if (x < 0.8) { do { n = r.int(101, 949); } while (n % 100 === 0); ans = Math.round(n / 100) * 100; text = 'Round ' + show(n) + ' to the nearest hundred.'; kind = 'round-100'; }
      else { n = r.int(100, 899); ans = n + 100; text = 'What is 100 more than ' + show(n) + '?'; kind = '100-more'; }
      return { kind: kind, n: n, answer: ans, text: text };
    }
    x = r();
    if (L.pv > 10000) return bigPlaceValue(r, String(L.pv).length - 1, x);   // grades 6-8: 5 and 6 digit numbers
    if (x < 0.3) { do { n = r.int(101, 9994); } while (n % 10 === 0); ans = Math.round(n / 10) * 10; text = 'Round ' + show(n) + ' to the nearest ten.'; kind = 'round-10'; }
    else if (x < 0.55) { do { n = r.int(101, 9949); } while (n % 100 === 0); ans = Math.round(n / 100) * 100; text = 'Round ' + show(n) + ' to the nearest hundred.'; kind = 'round-100'; }
    else if (x < 0.8) { do { n = r.int(1001, 9499); } while (n % 1000 === 0); ans = Math.round(n / 1000) * 1000; text = 'Round ' + show(n) + ' to the nearest thousand.'; kind = 'round-1000'; }
    else return digitValue(r, 4);
    return { kind: kind, n: n, answer: ans, text: text };
  }
  /* 5 or 6 digit numbers (grades 6-8): round to the nearest hundred, thousand, ten thousand (and hundred thousand), or name a digit's value */
  function bigPlaceValue(r, nd, x) {
    var top = Math.pow(10, nd), n, ans, text, kind, unit;
    if (x < 0.25) { unit = 100; kind = 'round-100'; text = 'hundred'; }
    else if (x < 0.5) { unit = 1000; kind = 'round-1000'; text = 'thousand'; }
    else if (x < 0.75) { unit = 10000; kind = 'round-10000'; text = 'ten thousand'; }
    else if (nd >= 6 && x < 0.85) { unit = 100000; kind = 'round-100000'; text = 'hundred thousand'; }
    else return digitValue(r, nd);
    do { n = r.int(unit * 2 + 1, top - unit - 1); } while (n % unit === 0 || n % unit === unit / 2);
    ans = Math.round(n / unit) * unit;
    return { kind: kind, n: n, answer: ans, text: 'Round ' + show(n) + ' to the nearest ' + text + '.' };
  }
  function digitValue(r, digits) {
    for (var t = 0; t < 500; t++) {
      var n = r.int(Math.pow(10, digits - 1), Math.pow(10, digits) - 1), s = String(n), k = r.int(0, s.length - 1), d = +s[k];
      if (d === 0 || s.split(s[k]).length !== 2) continue;
      return { kind: 'digit-value', n: n, answer: d * Math.pow(10, s.length - 1 - k), text: 'What is the value of the ' + d + ' in ' + show(n) + '?' };
    }
    return { kind: 'digit-value', n: 345, answer: 300, text: 'What is the value of the 3 in 345?' };
  }

  /* three wrong answers near the right one (never negative unless the grade uses negatives) */
  function choices(g, v, r) {
    var L = level(g), lo = L.neg ? -Math.max(L.neg + 10, L.intMul ? 150 : 0) : 0, step = 1;
    if (v >= 10 && v % 10 === 0) { step = 10; while (v % (step * 10) === 0 && step * 10 < v) step *= 10; }
    var offs = step > 1 ? [1, -1, 2, -2, 3, -3] : Math.abs(v) <= 12 ? [1, -1, 2, -2, 3, -3] : [1, -1, 10, -10, 2, -2, 3, -3];
    var cands = [];
    if (step === 1 && v >= 12) { var sw = String(v).split(''); if (sw[sw.length - 1] !== sw[sw.length - 2]) { var t = sw[sw.length - 1]; sw[sw.length - 1] = sw[sw.length - 2]; sw[sw.length - 2] = t; cands.push(+sw.join('')); } }
    offs.forEach(function (o) { cands.push(v + o * step); });
    var uniq = []; cands.forEach(function (c) { if (c !== v && c >= lo && uniq.indexOf(c) < 0) uniq.push(c); });
    for (var k = 4; uniq.length < 3; k++) { if (uniq.indexOf(v + k * step) < 0) uniq.push(v + k * step); }
    var near = r.shuffle(uniq.slice(0, 5)).slice(0, 3);
    return r.shuffle([v].concat(near));
  }

  /* ---------- grades 6-8: the kinds that only these grades see (each answer is a whole number) ---------- */
  function gcd(a, b) { while (b) { var t = b; b = a % b; a = t; } return a; }
  var PAIRS = [['red', 'blue'], ['apples', 'pears'], ['pens', 'pencils'], ['hats', 'scarves'], ['cats', 'dogs']];
  var THINGS = ['notebooks', 'tickets', 'stickers', 'markers', 'cupcakes'];
  var UNITFR = [2, 3, 4, 5, 6, 8];
  function frText(n, d) { return '[[' + n + '/' + d + ']]'; }

  function imul(L, r) {                       // 7-8: a negative factor, answer within -144..144
    var m = L.intMul, a = r.int(2, m), b = r.int(2, m), sg = r.pick([[-1, 1], [1, -1], [-1, -1]]);
    var x = a * sg[0], y = b * sg[1];
    return { kind: 'mul-neg', op: 'mul', a: x, b: y, answer: x * y, text: show(x) + ' \u00d7 ' + wrapNeg(y) + ' = ?' };
  }
  function idiv(L, r) {                       // 7-8: built backwards, so the answer is whole
    var d = r.int(2, Math.min(L.div, L.intMul)), q = r.int(1, Math.min(L.div, L.intMul)), sg = r.pick([[-1, 1], [1, -1], [-1, -1]]);
    var b = d * sg[0], ans = q * sg[1], a = b * ans;
    return { kind: 'div-neg', op: 'div', a: a, b: b, answer: ans, text: show(a) + ' \u00f7 ' + wrapNeg(b) + ' = ?' };
  }
  function fracdiv(L, r) {                    // 6 whole / unit fraction; 7 whole / fraction; 8 fraction / unit fraction too
    var kinds = ['unit']; if (L.fracDiv >= 2) kinds.push('whole'); if (L.fracDiv >= 3) kinds.push('frac');
    var k = r.pick(kinds), d, n, w, ans, a;
    if (k === 'unit') { d = r.pick(UNITFR); w = r.int(2, 6); ans = w * d; return { kind: 'div-frac', op: 'div', a: w, b: null, answer: ans, text: w + ' \u00f7 ' + frText(1, d) + ' = ?' }; }
    if (k === 'whole') {                      // w = n x m, so w / (n/d) = m x d is whole
      do { d = r.pick([3, 4, 5, 6, 8]); n = r.int(2, d - 1); } while (gcd(n, d) !== 1);
      var m = r.int(1, 4); w = n * m; ans = m * d;
      return { kind: 'div-frac', op: 'div', a: w, b: null, answer: ans, text: w + ' \u00f7 ' + frText(n, d) + ' = ?' };
    }
    var d2 = r.pick([2, 3, 4]), mult = r.pick([2, 3, 4]); d = d2 * mult; n = r.int(1, d2 - 1);   // n/d2 / (1/d) = n x mult
    return { kind: 'div-frac', op: 'div', a: null, b: null, answer: n * mult, text: frText(n, d2) + ' \u00f7 ' + frText(1, d) + ' = ?' };
  }
  function power(L, r) {
    var full = L.pow >= 2, k = r.int(0, full ? 3 : 1), b;
    if (k === 0) { b = r.int(2, full ? 15 : 10); return { kind: 'pow-square', op: 'pow', a: b, b: 2, answer: b * b, text: b + '\u00b2 = ?' }; }
    if (k === 1) { b = r.pick(full ? [2, 3, 4, 5, 6, 10] : [2, 3, 4, 5, 10]); return { kind: 'pow-cube', op: 'pow', a: b, b: 3, answer: b * b * b, text: b + '\u00b3 = ?' }; }
    if (k === 2) { b = r.int(2, 15); return { kind: 'root-square', op: 'root', a: b * b, b: 2, answer: b, text: 'What is the square root of ' + b * b + '?' }; }
    b = r.pick([2, 3, 4, 5, 6, 10]); return { kind: 'root-cube', op: 'root', a: b * b * b, b: 3, answer: b, text: 'What is the cube root of ' + b * b * b + '?' };
  }
  function ratio(L, r) {                      // ratio table, percent of a number, unit price, "what percent"
    var kinds = ['ratio', 'percent']; if (L.ratio >= 2) kinds.push('price'); if (L.ratio >= 3) kinds.push('whatpct');
    var k = r.pick(kinds), x, y, kk, pr, base, pct, pc;
    if (k === 'ratio') {
      pr = r.pick(PAIRS); var rt = r.pick([[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [2, 5], [3, 5], [4, 3]]);
      kk = r.int(2, L.ratio >= 2 ? 9 : 6); x = rt[0] * kk; y = rt[1] * kk;
      if (r() < 0.5) return { kind: 'ratio', op: 'ratio', answer: y, text: 'Ratio of ' + pr[0] + ' to ' + pr[1] + ' is ' + rt[0] + ' : ' + rt[1] + '. With ' + x + ' ' + pr[0] + ', how many ' + pr[1] + '?' };
      return { kind: 'ratio', op: 'ratio', answer: x, text: 'Ratio of ' + pr[0] + ' to ' + pr[1] + ' is ' + rt[0] + ' : ' + rt[1] + '. With ' + y + ' ' + pr[1] + ', how many ' + pr[0] + '?' };
    }
    if (k === 'percent') {
      pc = L.ratio >= 2 ? r.pick([5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 90]) : r.pick([10, 20, 25, 50, 75]);
      base = r.int(1, L.ratio >= 3 ? 20 : 10) * 20;
      return { kind: 'percent', op: 'percent', answer: base * pc / 100, text: 'What is ' + pc + '% of ' + base + '?' };
    }
    if (k === 'price') {
      var thing = r.pick(THINGS), u = r.int(2, 12), n1 = r.int(2, 9), n2; do { n2 = r.int(2, 12); } while (n2 === n1);
      return { kind: 'price', op: 'price', answer: n2 * u, text: n1 + ' ' + thing + ' cost ' + n1 * u + ' dollars. How many dollars for ' + n2 + '?' };
    }
    pc = r.pick([10, 20, 25, 50, 75, 5, 40, 60]); base = r.int(1, 10) * 20;   // 15 is what percent of 60?
    return { kind: 'whatpct', op: 'percent', answer: pc, text: base * pc / 100 + ' is what percent of ' + base + '?' };
  }
  function solve(L, r) {                      // n + 9 = 21; 4 x n = 36; grade 8 also 3 x n + 4 = 25
    var n = r.int(2, 12), k = r.int(2, 9), c = r.int(2, 20), two = L.solve >= 2 && r() < 0.65, f;
    if (two) {
      var sign = r.pick(['+', '\u2212']), tot = sign === '+' ? k * n + c : k * n - c;
      if (tot < 1) { sign = '+'; tot = k * n + c; }
      return { kind: 'solve-2', op: 'solve', answer: n, text: k + ' \u00d7 n ' + sign + ' ' + c + ' = ' + tot + '. What is n?' };
    }
    f = r.pick(['add', 'sub', 'mul', 'div']);
    if (f === 'add') return { kind: 'solve-1', op: 'solve', answer: n, text: 'n + ' + c + ' = ' + (n + c) + '. What is n?' };
    if (f === 'sub') { var t2 = r.int(2, 12); return { kind: 'solve-1', op: 'solve', answer: t2 + c, text: 'n \u2212 ' + c + ' = ' + t2 + '. What is n?' }; }
    if (f === 'mul') return { kind: 'solve-1', op: 'solve', answer: n, text: k + ' \u00d7 n = ' + k * n + '. What is n?' };
    var q2 = r.int(2, 12); return { kind: 'solve-1', op: 'solve', answer: k * q2, text: 'n \u00f7 ' + k + ' = ' + q2 + '. What is n?' };
  }
  /* a grade 6-8 kind for this topic, or null to use the usual problem (the usual problems stay about half) */
  function extra(g, topic, r) {
    var L = level(g);
    if (idx(g) < 6) return null;
    if (topic === 'multiplication') {
      var list = []; if (L.intMul) list.push(imul); if (L.pow) list.push(power); if (L.ratio) list.push(ratio);
      return list.length && r() < 0.5 ? r.pick(list)(L, r) : null;
    }
    if (topic === 'division') {
      var dl = []; if (L.fracDiv) dl.push(fracdiv); if (L.intMul) dl.push(idiv);
      return dl.length && r() < 0.5 ? r.pick(dl)(L, r) : null;
    }
    if (topic === 'add-subtract') return L.solve && r() < 0.3 ? solve(L, r) : null;
    return null;
  }

  /* A four-choice question for one of the OWN topics */
  function question(g, topic, r) {
    var p = extra(g, topic, r);
    if (p) { var cv = choices(g, p.answer, r), cl = cv.map(show); return { text: p.text, answer: show(p.answer), value: p.answer, choices: cl, correct: cv.indexOf(p.answer), typeId: topic + '.grade-' + p.kind, parts: p }; }
    if (topic === 'place-value') p = placeValue(g, r);
    else if (topic === 'multiplication') p = arith(g, 'mul', r);
    else if (topic === 'division') p = arith(g, 'div', r);
    else p = arith(g, r() < 0.5 ? 'add' : 'sub', r);
    var vals = choices(g, p.answer, r), list = vals.map(show);
    return { text: p.text, answer: show(p.answer), value: p.answer, choices: list, correct: vals.indexOf(p.answer), typeId: topic + '.grade-' + p.kind, parts: p };
  }

  /* math-engine.js specs for the other topics (small on purpose) */
  function specs(g, topic) {
    var i = idx(g), out = [];
    if (!topicOk(g, topic)) return out;
    if (topic === 'patterns-factors') {
      if (i === 2) out.push({ type: 'seqNext', op: 'add', start: [0, 20], step: { of: [2, 5, 10] }, terms: [4, 4], ask: 'next' });
      else {
        out.push({ type: 'seqNext', op: 'add', start: [0, 30], step: [2, 10], terms: [4, 4], ask: 'next' });
        out.push({ type: 'seqNext', op: 'add', start: [1, 30], step: [2, 10], terms: [5, 5], ask: 'missing' });
        if (i >= 4) out.push({ type: 'seqNext', op: 'multiply', start: [1, 3], step: { of: [2, 3] }, terms: [3, 3], ask: 'next' });
        if (i >= 6) out.push({ type: 'seqNext', op: 'add', start: [0, 60], step: [5, 25], terms: [4, 4], ask: 'next' });
        if (i >= 7) out.push({ type: 'seqNext', op: 'multiply', start: [1, 3], step: { of: [2, 3, 4, 5] }, terms: [3, 3], ask: 'next' });
        if (i >= 8) out.push({ type: 'seqNext', op: 'subtract', start: [60, 200], step: [3, 15], terms: [4, 4], ask: 'next' });
      }
    } else if (topic === 'money') {
      if (i === 2) out.push({ type: 'moneyAdd', count: [2, 2], cents: [5, 45, 5] });
      else if (i === 3) out.push({ type: 'moneyAdd', count: [2, 2], cents: [5, 95, 5] });
      else {
        out.push({ type: 'moneyAdd', count: [2, 2], cents: [25, 500, 25] }); out.push({ type: 'makeChange', cost: [105, 995, 5], pay: [5, 10] });
        if (i >= 6) out.push({ type: 'moneyAdd', count: [3, 3], cents: [25, 500, 25] });
        if (i >= 7) out.push({ type: 'makeChange', cost: [1005, 1995, 5], pay: [20] });
        if (i >= 8) out.push({ type: 'moneyAdd', count: [4, 4], cents: [25, 500, 25] });
      }
    } else if (topic === 'measurement') {
      out.push({ type: 'add', a: [2, 30], b: [2, 30], unit: 'kg', style: 'inline' });
      out.push({ type: 'subtract', a: [20, 90], b: [5, 19], unit: 'L', style: 'inline' });
      if (i >= 4) {
        out.push({ type: 'convert', set: ['ft>in', 'yd>ft', 'm>cm', 'km>m', 'kg>g', 'L>mL'], n: [2, 9] });
        out.push({ type: 'convert', set: ['hr>min', 'min>sec', 'week>day', 'day>hr', 'lb>oz', 'gal>qt', 'qt>pt'], n: [2, 9] });
        /* grade 4 only goes from a larger unit to a smaller one (4.MD.1); small to large starts in grade 5 */
        if (i >= 5) out.push({ type: 'convert', set: ['ft>in', 'yd>ft', 'm>cm', 'lb>oz', 'gal>qt', 'hr>min'], n: [2, 9], dir: 'up' });
      }
      if (i >= 5) out.push({ type: 'convert', set: ['m>cm', 'km>m', 'kg>g', 'L>mL'], n: [1, 9], dir: 'down', dec: true });
      if (i >= 6) out.push({ type: 'convert', set: ['m>cm', 'km>m', 'kg>g', 'L>mL'], n: [1, 9], dir: 'up', dec: true });
      if (i >= 7) {
        out.push({ type: 'convert', set: ['m>cm', 'km>m', 'kg>g', 'L>mL', 'hr>min'], n: [10, 60], dir: 'down' });
        out.push({ type: 'convert', set: ['m>cm', 'km>m', 'kg>g', 'L>mL', 'hr>min'], n: [10, 60], dir: 'up' });
      }
      if (i >= 8) out.push({ type: 'convert', set: ['m>cm', 'km>m', 'kg>g', 'L>mL'], n: [10, 60], dir: 'down', dec: true });
    } else if (topic === 'decimals') {
      if (i === 4) {
        out.push({ type: 'decimal', op: 'add', a: [0.1, 0.9], ap: 1, b: [0.1, 0.9], bp: 1 });
        out.push({ type: 'decimal', op: 'subtract', a: [0.2, 0.9], ap: 1, b: [0.1, 0.8], bp: 1 });
      } else {
        out.push({ type: 'decimal', op: 'add', a: [0.1, 4.9], ap: 1, b: [0.1, 4.9], bp: 1 });
        out.push({ type: 'decimal', op: 'subtract', a: [1.1, 9.9], ap: 1, b: [0.1, 4.9], bp: 1 });
        out.push({ type: 'roundDec', n: [1, 9.99], places: 2, to: [0, 1] });
        if (i >= 6) {
          out.push({ type: 'decimal', op: 'multiply', a: [0.1, 0.9], ap: 1, b: [2, 9], bp: 0 });
          out.push({ type: 'decimal', op: 'add', a: [0.01, 4.99], ap: 2, b: [0.01, 4.99], bp: 2 });
          out.push({ type: 'decimal', op: 'subtract', a: [1.01, 9.99], ap: 2, b: [0.01, 4.99], bp: 2 });
          out.push({ type: 'decimal', op: 'divide', b: [2, 9], bp: 0, q: [0.1, 0.9], qp: 1 });
        }
        if (i >= 7) {
          out.push({ type: 'decimal', op: 'multiply', a: [0.1, 0.9], ap: 1, b: [0.1, 0.9], bp: 1 });
          out.push({ type: 'decimal', op: 'divide', b: [2, 9], bp: 0, q: [0.01, 0.99], qp: 2 });
        }
        if (i >= 8) {
          out.push({ type: 'decimal', op: 'divide', b: [0.2, 0.9], bp: 1, q: [2, 12], qp: 0 });
          out.push({ type: 'decimal', op: 'multiply', a: [1.1, 9.9], ap: 1, b: [10, 10], bp: 0 });
        }
      }
    } else if (topic === 'order-of-operations') {
      if (i === 5) out.push({ type: 'orderOps', templates: ['a + b \u00d7 c', 'a \u00d7 b + c', 'a \u00d7 b \u2212 c', '(a + b) \u00d7 c'], vars: [2, 9], max: 100 });
      else {
        out.push({ type: 'orderOps', templates: ['a + b \u00d7 c', 'a \u00d7 (b + c)', 'a \u00d7 b \u2212 c', 'a + b \u00f7 c', '(a + b) \u00f7 c', 'a \u00d7 b \u00f7 c'], vars: [2, 12], max: 150 });
        if (i >= 7) out.push({ type: 'orderOps', templates: ['a \u00d7 [b + (c \u2212 d)]', '[a + (b \u00d7 c)] \u2212 d', '[(a + b) \u00d7 c] \u2212 d'], vars: [2, 9], max: 200 });
        if (i >= 8) out.push({ type: 'orderOps', templates: ['a \u00d7 b + c \u00d7 d', '(a + b) \u00d7 (c \u2212 d)'], vars: [2, 9], max: 200 });
      }
    }
    return out;
  }

  /* does a math-engine answer fit the grade? ("$4.35", "1,200 g", "36") */
  function answerValue(ans) {
    var m = /^(\u2212|-)?\$?(\d[\d,]*(?:\.\d+)?)/.exec(String(ans).trim());
    if (!m) return NaN;
    var v = Number(m[2].replace(/,/g, ''));
    return m[1] ? -v : v;
  }
  function fits(g, ans) {
    var L = level(g), v = answerValue(ans);
    return isFinite(v) && v <= L.cap && v >= (L.neg ? -L.neg : 0);
  }

  function fractions(g) { var i = Math.max(idx(g), 1); return i <= 3 ? FRAC[GRADES[i]] : i === 6 ? FRAC_6 : i === 7 ? FRAC_7 : i === 8 ? FRAC_8 : FRAC_FULL; }   // K is moved up to grade 1
  function clockSteps(g) { return CLOCK[GRADES[Math.max(idx(g), 1)]] || [5, 1]; }   // K is moved up to grade 1

  return { GRADES: GRADES, DEFAULT: DEFAULT, TABLE: T, TOPIC_MIN: TOPIC_MIN, OWN: OWN, NEG: NEG,
    norm: norm, index: idx, level: level, label: label, blurb: blurb, hint: hint, topicOk: topicOk, ops: ops,
    GAME_MIN: GAME_MIN, GAME_TOPIC_MIN: GAME_TOPIC_MIN, gameMin: gameMin, clampGrade: clampGrade,
    arith: arith, placeValue: placeValue, question: question, choices: choices, specs: specs, fits: fits,
    answerValue: answerValue, fractions: fractions, clockSteps: clockSteps, show: show };
});

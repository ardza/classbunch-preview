/* math-engine.js
   Mrs. Ardagna's Classroom: math problem generator (pure JavaScript, no network, no AI).
   Every problem is BUILT from numbers, so the answer is always right.
   Works in a browser (window.MathEngine) and in Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MathEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- seeded random (same seed = same sheet) ---------- */
  function makeRng(seed) {
    let a = (Number(seed) >>> 0) || 1;
    const f = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
    f.pick = arr => arr[Math.floor(f() * arr.length)];
    f.shuffle = arr => { const x = arr.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
    return f;
  }
  /* A range is a number, [min,max] or [min,max,step]. */
  function rg(spec, r) {
    if (typeof spec === 'number') return spec;
    if (spec && spec.of) return r.pick(spec.of);
    if (!Array.isArray(spec)) throw new Error('bad range ' + JSON.stringify(spec));
    const lo = spec[0], hi = spec[1], st = spec[2] || 1;
    return lo + st * r.int(0, Math.floor((hi - lo) / st));
  }
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a; };
  const lcm = (a, b) => a / gcd(a, b) * b;
  const commaInt = s => String(s).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const num = n => commaInt(n);
  /* value = int / 10^scale */
  function decStr(int, scale, trim, comma) {
    let s = String(Math.abs(int));
    let ip = s, fp = '';
    if (scale > 0) { s = s.padStart(scale + 1, '0'); ip = s.slice(0, -scale); fp = s.slice(-scale); if (trim) fp = fp.replace(/0+$/, ''); }
    if (comma !== false) ip = commaInt(ip);
    return ip + (fp ? '.' + fp : '');
  }
  const F = (n, d) => '[[' + n + '/' + d + ']]';
  const M = (w, n, d) => '[[' + w + ' ' + n + '/' + d + ']]';
  /* "raw = reduced = mixed" chain, always ends in the simplest form */
  function chain(n, d, showRaw) {
    const g = gcd(n, d), rn = n / g, rd = d / g, steps = [];
    if (g > 1 && showRaw) steps.push(F(n, d));
    if (rd === 1) steps.push(String(rn));
    else if (rn > rd) { steps.push(F(rn, rd)); steps.push(M(Math.floor(rn / rd), rn % rd, rd)); }
    else steps.push(F(rn, rd));
    return steps.join(' = ');
  }
  const pyFrac = (n, d) => n + '/' + d;

  /* ---------- tiny exact-fraction expression evaluator (word problems, order of operations) ---------- */
  function mk(n, d) { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d) || 1; return { n: n / g, d: d / g }; }
  function evalExpr(src, vars, strict) {
    const s = String(src).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/[\[{]/g, '(').replace(/[\]}]/g, ')');
    const re = /\s*(\d+\.?\d*|[A-Za-z_][A-Za-z_0-9]*|<=|>=|==|!=|[-+*\/(),<>])/y;
    const toks = []; let m; re.lastIndex = 0;
    while (re.lastIndex < s.length && (m = re.exec(s))) toks.push(m[1]);
    if (re.lastIndex < s.replace(/\s+$/, '').length) throw new Error('bad expression: ' + src);
    let i = 0;
    const bad = () => { throw new Error('bad expression: ' + src); };
    const lit = t => { const p = t.split('.'); return p.length === 1 ? mk(+t, 1) : mk(+(p[0] + p[1]), Math.pow(10, p[1].length)); };
    const toI = v => { if (v.d !== 1) bad(); return v.n; };
    function prim() {
      const t = toks[i++]; if (t === undefined) bad();
      if (t === '(') { const v = cmp(); if (toks[i++] !== ')') bad(); return v; }
      if (t === '-') { const v = prim(); return mk(-v.n, v.d); }
      if (/^\d/.test(t)) return lit(t);
      if (toks[i] === '(') { i++; const args = []; if (toks[i] !== ')') { args.push(cmp()); while (toks[i] === ',') { i++; args.push(cmp()); } } if (toks[i++] !== ')') bad(); return fn(t, args); }
      if (!(t in vars)) throw new Error('unknown name ' + t);
      const v = vars[t]; return typeof v === 'number' ? mk(v, 1) : v;
    }
    function fn(name, a) {
      switch (name) {
        case 'int': return mk(a[0].d === 1 ? 1 : 0, 1);
        case 'quot': return mk(Math.floor(toI(a[0]) / toI(a[1])), 1);
        case 'rem': return mk(toI(a[0]) % toI(a[1]), 1);
        case 'rnd': { const x = a[0], p = toI(a[1]); return mk(Math.floor((2 * x.n + p * x.d) / (2 * p * x.d)) * p, 1); }
        case 'gcd': return mk(gcd(toI(a[0]), toI(a[1])), 1);
        case 'min': return a.reduce((x, y) => x.n * y.d <= y.n * x.d ? x : y);
        case 'max': return a.reduce((x, y) => x.n * y.d >= y.n * x.d ? x : y);
        default: throw new Error('unknown function ' + name);
      }
    }
    function mul() {
      let v = prim();
      while (toks[i] === '*' || toks[i] === '/') {
        const op = toks[i++], w = prim();
        if (op === '*') v = mk(v.n * w.n, v.d * w.d);
        else { if (w.n === 0) throw new Error('divide by zero'); v = mk(v.n * w.d, v.d * w.n); if (strict && v.d !== 1) throw new Error('not whole'); }
      }
      return v;
    }
    function add() {
      let v = mul();
      while (toks[i] === '+' || toks[i] === '-') {
        const op = toks[i++], w = mul();
        v = op === '+' ? mk(v.n * w.d + w.n * v.d, v.d * w.d) : mk(v.n * w.d - w.n * v.d, v.d * w.d);
        if (strict && v.n < 0) throw new Error('negative');
      }
      return v;
    }
    function cmp() {
      const v = add(); const op = toks[i];
      if (['<', '>', '<=', '>=', '==', '!='].indexOf(op) < 0) return v;
      i++; const w = add(); const x = v.n * w.d, y = w.n * v.d;
      return mk({ '<': x < y, '>': x > y, '<=': x <= y, '>=': x >= y, '==': x === y, '!=': x !== y }[op] ? 1 : 0, 1);
    }
    const out = cmp(); if (i < toks.length) bad();
    return out;
  }

  /* ---------- word lists ---------- */
  const NAMES = ['Maya', 'Liam', 'Aisha', 'Mateo', 'Chen', 'Sofia', 'Amir', 'Zoe', 'Kai', 'Priya', 'Noah', 'Lucia', 'Omar', 'Hana', 'Ethan', 'Nia', 'Diego', 'Mei', 'Jamal', 'Elena', 'Theo', 'Amara', 'Ravi', 'Ivy', 'Leo', 'Yara', 'Finn', 'Tara'];
  const ITEMS = ['pencils', 'stickers', 'marbles', 'books', 'crayons', 'erasers', 'seashells', 'buttons', 'stamps', 'beads', 'cookies', 'balloons', 'bookmarks', 'markers', 'blocks', 'flowers', 'apples', 'oranges', 'cards', 'seeds'];

  /* ---------- skill generators: each returns one problem ---------- */
  const G = {};
  const unitTxt = u => (u ? ' ' + u : '');
  const hasCarry = (a, b) => { let c = 0; while (a > 0 || b > 0) { if ((a % 10) + (b % 10) + c > 9) return true; a = Math.floor(a / 10); b = Math.floor(b / 10); c = 0; } return false; };
  const hasBorrow = (a, b) => { while (b > 0) { if ((a % 10) < (b % 10)) return true; a = Math.floor(a / 10); b = Math.floor(b / 10); } return false; };

  G.add = (s, r) => {
    let a, b;
    for (let t = 0; t < 300; t++) {
      a = rg(s.a, r); b = rg(s.b, r);
      if (s.maxSum && a + b > s.maxSum) continue;
      if (!s.regroup || s.regroup === 'any' || (s.regroup === 'yes') === hasCarry(a, b)) break;
    }
    if (useGrid(a, b) && s.style !== 'inline' && !s.unit) {
      return { text: num(a) + ' + ' + num(b) + ' = ___', answer: num(a + b), layout: 'grid', grid: workGrid('+', a, b), v: { k: 'num', calc: a + '+' + b, value: String(a + b) } };
    }
    const big = Math.max(a, b) >= 100 && s.style !== 'inline';
    const p = { text: num(a) + unitTxt(s.unit) + ' + ' + num(b) + unitTxt(s.unit) + ' = ___' + unitTxt(s.unit), answer: num(a + b) + unitTxt(s.unit), layout: big ? 'vertical' : (s.unit ? 'inline' : 'fact'), v: { k: 'num', calc: a + '+' + b, value: String(a + b) } };
    if (big) p.vert = { op: '+', top: num(a), bottom: num(b) };
    return p;
  };
  G.subtract = (s, r) => {
    let a, b;
    for (let t = 0; t < 300; t++) {
      a = rg(s.a, r); b = rg(s.b, r); if (b > a) [a, b] = [b, a];
      if (a === b) continue;
      if (!s.regroup || s.regroup === 'any' || (s.regroup === 'yes') === hasBorrow(a, b)) break;
    }
    if (useGrid(a, b) && s.style !== 'inline' && !s.unit) {
      return { text: num(a) + ' − ' + num(b) + ' = ___', answer: num(a - b), layout: 'grid', grid: workGrid('−', a, b), v: { k: 'num', calc: a + '-' + b, value: String(a - b) } };
    }
    const big = Math.max(a, b) >= 100 && s.style !== 'inline';
    const p = { text: num(a) + unitTxt(s.unit) + ' − ' + num(b) + unitTxt(s.unit) + ' = ___' + unitTxt(s.unit), answer: num(a - b) + unitTxt(s.unit), layout: big ? 'vertical' : (s.unit ? 'inline' : 'fact'), v: { k: 'num', calc: a + '-' + b, value: String(a - b) } };
    if (big) p.vert = { op: '−', top: num(a), bottom: num(b) };
    return p;
  };
  G.multiply = (s, r) => {
    let a = rg(s.a, r), b = rg(s.b, r);
    if (s.order !== 'fixed' && r() < 0.5) [a, b] = [b, a];
    // Layout follows the problem type, not the digits: times-table facts (including 10×7 and 12×12) stay in a row;
    // 2-digit × 1-digit and larger (style: vertical) use the graph-paper box.
    if (s.style === 'vertical') {
      let top = a, bot = b; if (String(top).length < String(bot).length) [top, bot] = [bot, top];
      return { text: num(a) + ' × ' + num(b) + ' = ___', answer: num(a * b), layout: 'grid', grid: workGrid('×', top, bot), v: { k: 'num', calc: a + '*' + b, value: String(a * b) } };
    }
    if (s.style === 'inline') {
      return { text: num(a) + ' × ' + num(b) + ' = ___', answer: num(a * b), layout: 'inline', v: { k: 'num', calc: a + '*' + b, value: String(a * b) } };
    }
    // Times-table facts: stacked (not graph boxes) so there is room to work under the line.
    return { text: num(a) + ' × ' + num(b) + ' = ___', answer: num(a * b), layout: 'fact', vert: { top: num(a), op: '×', bottom: num(b), answer: num(a * b) }, v: { k: 'num', calc: a + '*' + b, value: String(a * b) } };
  };
  G.divide = (s, r) => {
    let b = rg(s.b, r), q, rr = 0;
    if (s.a) {                      // keep the number being divided inside a set range (so "3-digit" really is 3-digit)
      if (s.r) { const lo = s.r[0], hi = Math.min(s.r[1], b - 1); rr = lo > hi ? 0 : r.int(lo, hi); }
      const qlo = Math.max(s.q[0], Math.ceil((s.a[0] - rr) / b)), qhi = Math.min(s.q[1], Math.floor((s.a[1] - rr) / b));
      q = qhi >= qlo ? r.int(qlo, qhi) : Math.max(1, Math.ceil((s.a[0] - rr) / b));
    } else {
      q = rg(s.q, r);
      if (s.r) { const lo = s.r[0], hi = Math.min(s.r[1], b - 1); rr = lo > hi ? 0 : r.int(lo, hi); }
    }
    const a = b * q + rr;
    const long = s.style === 'longdiv';
    const ans = rr ? q + ' R ' + rr : String(q);
    const p = { text: long ? num(a) + ' ÷ ' + num(b) + ' = ___' : num(a) + ' ÷ ' + num(b) + ' = ___' + (rr || (s.r && s.r[1] > 0) ? (rr ? ' R ___' : '') : ''), answer: num(q) + (rr ? ' R ' + rr : ''), layout: long ? 'longdiv' : 'fact', v: { k: 'divrem', a: a, b: b, q: q, r: rr } };
    if (s.r && s.r[1] > 0 && !long) p.text = num(a) + ' ÷ ' + num(b) + ' = ___ R ___';
    if (long) p.div = { divisor: num(b), dividend: num(a) };
    return p;
  };
  G.missing = (s, r) => {
    const op = s.op; let x, y, z, sign;
    if (op === 'multiply') { x = rg(s.a, r); y = rg(s.b, r); z = x * y; sign = '×'; }
    else if (op === 'divide') { y = rg(s.b, r); const q = rg(s.q || s.a, r); x = y * q; z = q; sign = '÷'; }
    else if (op === 'add') { x = rg(s.a, r); y = rg(s.b, r); z = x + y; sign = '+'; }
    else { x = rg(s.a, r); y = rg(s.b, r); if (y > x) [x, y] = [y, x]; z = x - y; sign = '−'; }
    const parts = [x, y, z];
    let hide = s.hide || 'any'; if (hide === 'any') hide = r.pick(['a', 'b', 'result']);
    if (hide === 'factor') hide = r.pick(['a', 'b']);
    const idx = { a: 0, b: 1, result: 2 }[hide];
    const blank = s.sym === 'n' ? 'n' : '___';
    const show = parts.map((v, i) => i === idx ? blank : num(v));
    const hv = parts[idx];
    const pyOp = { multiply: '*', divide: '/', add: '+', subtract: '-' }[op];
    let calc;
    if (idx === 2) calc = x + pyOp + y;
    else if (op === 'multiply') calc = (idx === 0 ? z + '/' + y : z + '/' + x);
    else if (op === 'divide') calc = idx === 0 ? z + '*' + y : x + '/' + z;
    else if (op === 'add') calc = idx === 0 ? z + '-' + y : z + '-' + x;
    else calc = idx === 0 ? z + '+' + y : x + '-' + z;
    return { text: show[0] + ' ' + sign + ' ' + show[1] + ' = ' + show[2], answer: (s.sym === 'n' ? 'n = ' : '') + num(hv), layout: 'fact', v: { k: 'num', calc: calc, value: String(hv) } };
  };
  const PLACE = { 10: 'ten', 100: 'hundred', 1000: 'thousand', 10000: 'ten thousand' };
  G.round = (s, r) => {
    const pl = r.pick(s.places || [10, 100]);
    let n; do { n = rg(s.n, r); } while (n % pl === 0);
    const ans = Math.floor((n + pl / 2) / pl) * pl;
    return { text: 'Round ' + num(n) + ' to the nearest ' + PLACE[pl] + ': ___', answer: num(ans), layout: 'inline', v: { k: 'num', calc: '(' + n + '+' + pl + '/2)//' + pl + '*' + pl, value: String(ans) } };
  };
  const DPL = { 0: 'whole number', 1: 'tenth', 2: 'hundredth' };
  G.roundDec = (s, r) => {
    const ip = s.places || 2, to = r.pick(s.to || [0, 1]);
    let N; do { N = rg([Math.round(s.n[0] * Math.pow(10, ip)), Math.round(s.n[1] * Math.pow(10, ip))], r); } while (N % Math.pow(10, ip - to) === 0);
    const unit = Math.pow(10, ip - to);
    const rounded = Math.floor((N + unit / 2) / unit);
    return { text: 'Round ' + decStr(N, ip, false) + ' to the nearest ' + DPL[to] + ': ___', answer: decStr(rounded, to, false), layout: 'inline', v: { k: 'num', calc: '((' + decStr(N, ip, false, false) + '*' + Math.pow(10, to) + '+1/2)//1)/' + Math.pow(10, to), value: decStr(rounded, to, false, false) } };
  };
  G.digitValue = (s, r) => {
    const dp = s.dp || 0, digits = rg(s.digits, r);
    for (let t = 0; t < 500; t++) {
      let N = r.int(Math.pow(10, digits - 1), Math.pow(10, digits) - 1);
      const str = String(N);
      const idx = r.int(0, str.length - 1); const d = +str[idx];
      if (d === 0 || str.split(d).length !== 2) continue;
      const pos = str.length - 1 - idx - dp;             // power of ten of this digit
      const shown = decStr(N, dp, false);
      const val = d * Math.pow(10, pos);
      const valStr = pos >= 0 ? num(val) : decStr(d, -pos, false);
      return { text: 'What is the value of the ' + d + ' in ' + shown + '? ___', answer: valStr, layout: 'inline', v: { k: 'num', calc: d + '*' + (pos >= 0 ? Math.pow(10, pos) : '1/' + Math.pow(10, -pos)), value: pos >= 0 ? String(val) : decStr(d, -pos, false, false) } };
    }
    throw new Error('digitValue failed');
  };
  G.expanded = (s, r) => {
    const digits = rg(s.digits, r);
    for (let t = 0; t < 200; t++) {
      const N = r.int(Math.pow(10, digits - 1), Math.pow(10, digits) - 1); const str = String(N);
      const parts = []; for (let i = 0; i < str.length; i++) if (str[i] !== '0') parts.push(+str[i] * Math.pow(10, str.length - 1 - i));
      if (parts.length < 3 || str.indexOf('0') < 0 && t < 100) continue;
      return { text: 'Write ' + num(N) + ' in expanded form: ___', answer: parts.map(num).join(' + '), layout: 'inline', v: { k: 'num', calc: parts.join('+'), value: String(N) } };
    }
    throw new Error('expanded failed');
  };
  G.compare = (s, r) => {
    const dp = s.dp || 0, lo = Math.round(s.n[0] * Math.pow(10, dp)), hi = Math.round(s.n[1] * Math.pow(10, dp));
    let A, B;
    for (let t = 0; t < 300; t++) {
      A = r.int(lo, hi);
      if (r() < 0.1) { B = A; break; }
      if (s.near === false) { B = r.int(lo, hi); break; }
      const st = String(A); const i = r.int(Math.max(0, st.length - 3), st.length - 1);
      B = +(st.slice(0, i) + r.int(0, 9) + st.slice(i + 1));
      if (String(B).length === st.length && B >= lo && B <= hi) break;
    }
    const sign = A > B ? '>' : A < B ? '<' : '=';
    return { text: decStr(A, dp, false) + ' {o} ' + decStr(B, dp, false), answer: sign, layout: 'fact', v: { k: 'cmp', l: decStr(A, dp, false, false), r: decStr(B, dp, false, false), value: sign } };
  };
  G.mulPow10 = (s, r) => {
    const dp = s.dp || 0, k = rg(s.pow, r); let N = rg(s.n, r);
    if (N % 10 === 0 && dp > 0) N += 1;
    const op = s.op === 'any' ? r.pick(['multiply', 'divide']) : s.op;
    const sym = op === 'multiply' ? '×' : '÷', factor = Math.pow(10, k);
    const shown = decStr(N, dp, false);
    const res = op === 'multiply' ? decStr(N * factor, dp, true) : decStr(N, dp + k, true);
    const val = op === 'multiply' ? decStr(N * factor, dp, true, false) : decStr(N, dp + k, true, false);
    return { text: shown + ' ' + sym + ' ' + num(factor) + ' = ___', answer: res, layout: 'fact', v: { k: 'num', calc: decStr(N, dp, false, false) + (op === 'multiply' ? '*' : '/') + factor, value: val } };
  };
  G.pow10exp = (s, r) => {
    const k = rg(s.pow, r);
    if (s.times && r() < 0.5) { const m = rg(s.times, r); return { text: m + ' × 10^' + k + ' = ___', answer: num(m * Math.pow(10, k)), layout: 'fact', v: { k: 'num', calc: m + '*10**' + k, value: String(m * Math.pow(10, k)) } }; }
    return { text: '10^' + k + ' = ___', answer: num(Math.pow(10, k)), layout: 'fact', v: { k: 'num', calc: '10**' + k, value: String(Math.pow(10, k)) } };
  };
  /* decimals: a, b are real-number ranges with ap, bp decimal places; divide uses divisor b and quotient q */
  G.decimal = (s, r) => {
    const sc = p => Math.pow(10, p);
    const ap = s.ap || 0, bp = s.bp || 0, qp = s.qp || 0;
    const pick = (spec, p) => { let v; do { v = rg([Math.round(spec[0] * sc(p)), Math.round(spec[1] * sc(p))], r); } while (p > 0 && v % 10 === 0); return v; };
    const D = (v, p) => decStr(v, p, false), Dc = (v, p) => decStr(v, p, false, false);
    const op = s.op;
    if (op === 'add' || op === 'subtract') {
      const p = Math.max(ap, bp); let A = pick(s.a, ap) * sc(p - ap), B = pick(s.b, bp) * sc(p - bp);
      if (op === 'subtract' && B > A) [A, B] = [B, A]; if (A === B) A += 1;
      const res = op === 'add' ? A + B : A - B, sym = op === 'add' ? '+' : '−';
      const big = s.style === 'vertical';
      const pr = { text: D(A, p) + ' ' + sym + ' ' + D(B, p) + ' = ___', answer: decStr(res, p, true), layout: big ? 'vertical' : 'inline', v: { k: 'num', calc: Dc(A, p) + (op === 'add' ? '+' : '-') + Dc(B, p), value: decStr(res, p, true, false) } };
      if (big) pr.vert = { op: sym, top: D(A, p), bottom: D(B, p) };
      return pr;
    }
    if (op === 'multiply') {
      const A = pick(s.a, ap), B = pick(s.b, bp);
      const big = s.style === 'vertical';
      const pr = { text: D(A, ap) + ' × ' + D(B, bp) + ' = ___', answer: decStr(A * B, ap + bp, true), layout: big ? 'vertical' : 'fact', v: { k: 'num', calc: Dc(A, ap) + '*' + Dc(B, bp), value: decStr(A * B, ap + bp, true, false) } };
      if (big) pr.vert = { op: '×', top: D(A, ap), bottom: D(B, bp) };
      return pr;
    }
    // divide: dividend = divisor × quotient, so it always comes out even
    const B = pick(s.b, bp), Q = pick(s.q, qp), A = B * Q, p = bp + qp;
    return { text: D(A, p) + ' ÷ ' + D(B, bp) + ' = ___', answer: decStr(Q, qp, true), layout: 'fact', v: { k: 'num', calc: Dc(A, p) + '/' + Dc(B, bp), value: decStr(Q, qp, true, false) } };
  };

  /* ----- fractions ----- */
  function pickDen(s, r) { return s.dens ? r.pick(s.dens) : rg(s.d, r); }
  function properFrac(d, r, unit) { const n = unit ? 1 : r.int(1, d - 1); return n; }
  G.fracBarName = (s, r) => {
    const d = pickDen(s, r), n = r.int(1, d - 1);
    return { text: 'What fraction of the bar is shaded?', answer: F(n, d), layout: 'fig', fig: { kind: 'fracbar', n: n, d: d }, v: { k: 'num', calc: pyFrac(n, d), value: pyFrac(n, d) } };
  };
  G.fracEquiv = (s, r) => {
    let d, n, k, tries = 0;
    do { d = pickDen(s, r); n = r.int(1, d - 1); k = rg(s.k, r); tries++; } while ((gcd(n, d) !== 1 || (s.allow && s.allow.indexOf(d * k) < 0)) && tries < 500);
    if (s.allow && s.allow.indexOf(d * k) < 0) throw new Error('fracEquiv: no allowed denominator');
    const D = d * k, N = n * k;
    let dir = s.dir || 'up'; if (dir === 'any') dir = r.pick(['up', 'down']);
    let hide = s.hide || 'num'; if (hide === 'any') hide = r.pick(['num', 'den']);
    let a, b; if (dir === 'up') { a = [n, d]; b = [N, D]; } else { a = [N, D]; b = [n, d]; }
    if (hide === 'num') return { text: F(a[0], a[1]) + ' = ' + '[[_/' + b[1] + ']]', answer: String(b[0]), layout: 'frac', v: { k: 'num', calc: a[0] + '*' + b[1] + '/' + a[1], value: String(b[0]) } };
    return { text: F(a[0], a[1]) + ' = ' + '[[' + b[0] + '/_]]', answer: String(b[1]), layout: 'frac', v: { k: 'num', calc: a[1] + '*' + b[0] + '/' + a[0], value: String(b[1]) } };
  };
  G.fracCompare = (s, r) => {
    let n1, d1, n2, d2;
    for (let t = 0; t < 300; t++) {
      d1 = pickDen(s, r); n1 = r.int(1, d1 - 1);
      if (s.mode === 'samedenom') { d2 = d1; n2 = r.int(1, d1 - 1); if (n1 === n2) continue; }
      else if (s.mode === 'samenum') { d2 = pickDen(s, r); n2 = n1; if (d2 === d1 || n1 >= Math.min(d1, d2)) continue; }
      else { d2 = pickDen(s, r); n2 = r.int(1, d2 - 1); if (d2 === d1) continue; if (n1 * d2 === n2 * d1 && r() < 0.8) continue; }
      break;
    }
    const x = n1 * d2, y = n2 * d1, sign = x > y ? '>' : x < y ? '<' : '=';
    return { text: F(n1, d1) + ' {o} ' + F(n2, d2), answer: sign, layout: 'frac', v: { k: 'cmp', l: pyFrac(n1, d1), r: pyFrac(n2, d2), value: sign } };
  };
  function twoFracs(s, r, op) {
    for (let t = 0; t < 500; t++) {
      const d1 = pickDen(s, r); let d2 = d1;
      if (!s.like) { d2 = pickDen(s, r); if (d2 === d1 || lcm(d1, d2) > (s.maxLcm || 24)) continue; }
      const n1 = r.int(1, d1 - 1), n2 = r.int(1, d2 - 1);
      const L = lcm(d1, d2), t1 = n1 * (L / d1), t2 = n2 * (L / d2);
      if (op === 'sub' && t1 <= t2) continue;
      if (op === 'add' && s.improper === 'yes' && t1 + t2 <= L) continue;
      if (op === 'add' && s.improper === 'no' && t1 + t2 >= L) continue;
      if (op === 'add' && s.improper === 'yes' && (t1 + t2) % L === 0) continue;
      return { n1, d1, n2, d2, L, t1, t2 };
    }
    throw new Error('twoFracs failed');
  }
  G.fracAdd = (s, r) => {
    const f = twoFracs(s, r, 'add'); const n = f.t1 + f.t2;
    return { text: F(f.n1, f.d1) + ' + ' + F(f.n2, f.d2) + ' = ___', answer: chain(n, f.L, s.like), layout: 'frac', v: { k: 'num', calc: pyFrac(f.n1, f.d1) + '+' + pyFrac(f.n2, f.d2), value: pyFrac(n, f.L) } };
  };
  G.fracSub = (s, r) => {
    const f = twoFracs(s, r, 'sub'); const n = f.t1 - f.t2;
    return { text: F(f.n1, f.d1) + ' − ' + F(f.n2, f.d2) + ' = ___', answer: chain(n, f.L, s.like), layout: 'frac', v: { k: 'num', calc: pyFrac(f.n1, f.d1) + '-' + pyFrac(f.n2, f.d2), value: pyFrac(n, f.L) } };
  };
  G.fracMulWhole = (s, r) => {
    const d = pickDen(s, r), n = s.unit ? 1 : r.int(1, d - 1), w = rg(s.whole, r);
    const tot = n * w;
    const flip = r() < 0.5;
    return { text: flip ? F(n, d) + ' × ' + w + ' = ___' : w + ' × ' + F(n, d) + ' = ___', answer: chain(tot, d, true), layout: 'frac', v: { k: 'num', calc: w + '*' + pyFrac(n, d), value: pyFrac(tot, d) } };
  };
  G.fracMulFrac = (s, r) => {
    for (let t = 0; t < 300; t++) {
      const d1 = pickDen(s, r), d2 = pickDen(s, r), n1 = r.int(1, d1 - 1), n2 = r.int(1, d2 - 1);
      if (s.mixedFirst) { /* not used */ }
      return { text: F(n1, d1) + ' × ' + F(n2, d2) + ' = ___', answer: chain(n1 * n2, d1 * d2, true), layout: 'frac', v: { k: 'num', calc: pyFrac(n1, d1) + '*' + pyFrac(n2, d2), value: pyFrac(n1 * n2, d1 * d2) } };
    }
  };
  G.fracDiv = (s, r) => {
    const d = pickDen(s, r), w = rg(s.whole, r);
    if (s.mode === 'unit-by-whole') return { text: F(1, d) + ' ÷ ' + w + ' = ___', answer: F(1, d * w), layout: 'frac', v: { k: 'num', calc: '(1/' + d + ')/' + w, value: pyFrac(1, d * w) } };
    return { text: w + ' ÷ ' + F(1, d) + ' = ___', answer: String(w * d), layout: 'frac', v: { k: 'num', calc: w + '/(1/' + d + ')', value: String(w * d) } };
  };
  G.fracOf = (s, r) => {
    const d = pickDen(s, r), n = r.int(1, d - 1), m = rg(s.m, r), t = d * m;
    return { text: F(n, d) + ' of ' + t + ' = ___', answer: num(n * m), layout: 'frac', v: { k: 'num', calc: pyFrac(n, d) + '*' + t, value: String(n * m) } };
  };
  G.divAsFrac = (s, r) => {
    for (let t = 0; t < 200; t++) {
      const b = rg(s.b, r), a = s.mode === 'small' ? r.int(1, b - 1) : r.int(b + 1, b * 4);
      if (gcd(a, b) !== 1 && t < 150) continue;
      return { text: 'Write ' + a + ' ÷ ' + b + ' as a fraction' + (a > b ? ' and a mixed number' : '') + ': ___', answer: chain(a, b, false), layout: 'inline', v: { k: 'num', calc: a + '/' + b, value: pyFrac(a, b) } };
    }
  };
  G.toMixed = (s, r) => {
    const d = pickDen(s, r), w = rg(s.w, r), rem = r.int(1, d - 1), n = w * d + rem;
    return { text: 'Write ' + F(n, d) + ' as a mixed number: ___', answer: M(w, rem, d), layout: 'frac', v: { k: 'num', calc: pyFrac(n, d), value: pyFrac(n, d) } };
  };
  G.toImproper = (s, r) => {
    const d = pickDen(s, r), w = rg(s.w, r), rem = r.int(1, d - 1), n = w * d + rem;
    return { text: 'Write ' + M(w, rem, d) + ' as an improper fraction: ___', answer: F(n, d), layout: 'frac', v: { k: 'num', calc: w + '+' + pyFrac(rem, d), value: pyFrac(n, d) } };
  };
  function mixedPair(s, r, op) {
    for (let t = 0; t < 800; t++) {
      const d1 = pickDen(s, r); let d2 = d1;
      if (!s.like) { d2 = pickDen(s, r); if (d2 === d1 || lcm(d1, d2) > (s.maxLcm || 24)) continue; }
      const w1 = rg(s.w, r), w2 = rg(s.w, r), n1 = r.int(1, d1 - 1), n2 = r.int(1, d2 - 1);
      const L = lcm(d1, d2), a = (w1 * d1 + n1) * (L / d1), b = (w2 * d2 + n2) * (L / d2);
      if (op === 'add') { const fr = n1 * (L / d1) + n2 * (L / d2); if (s.regroup === 'yes' && fr < L) continue; if (s.regroup === 'no' && fr >= L) continue; }
      else { if (a <= b) continue; const f1 = n1 * (L / d1), f2 = n2 * (L / d2); if (s.regroup === 'yes' && f1 >= f2) continue; if (s.regroup === 'no' && f1 < f2) continue; }
      return { w1, n1, d1, w2, n2, d2, L, a, b };
    }
    throw new Error('mixedPair failed');
  }
  G.mixedAdd = (s, r) => {
    const m = mixedPair(s, r, 'add'); const tot = m.a + m.b;
    return { text: M(m.w1, m.n1, m.d1) + ' + ' + M(m.w2, m.n2, m.d2) + ' = ___', answer: chain(tot, m.L, false).split(' = ').slice(-1)[0], layout: 'frac', v: { k: 'num', calc: '(' + m.w1 + '+' + pyFrac(m.n1, m.d1) + ')+(' + m.w2 + '+' + pyFrac(m.n2, m.d2) + ')', value: pyFrac(tot, m.L) } };
  };
  G.mixedSub = (s, r) => {
    const m = mixedPair(s, r, 'sub'); const tot = m.a - m.b;
    return { text: M(m.w1, m.n1, m.d1) + ' − ' + M(m.w2, m.n2, m.d2) + ' = ___', answer: chain(tot, m.L, false).split(' = ').slice(-1)[0], layout: 'frac', v: { k: 'num', calc: '(' + m.w1 + '+' + pyFrac(m.n1, m.d1) + ')-(' + m.w2 + '+' + pyFrac(m.n2, m.d2) + ')', value: pyFrac(tot, m.L) } };
  };
  G.fracDec = (s, r) => {
    const mode = s.mode === 'any' ? r.pick(['fracToDec', 'decToFrac']) : s.mode;
    if (mode === 'tenthsToHundredths') { const n = r.int(1, 9); return { text: F(n, 10) + ' = ' + '[[_/100]]', answer: String(n * 10), layout: 'frac', v: { k: 'num', calc: n + '/10*100', value: String(n * 10) } }; }
    if (mode === 'add10100') { const a = r.int(1, 9), b = r.int(1, 99); return { text: F(a, 10) + ' + ' + F(b, 100) + ' = ___', answer: F(a * 10 + b, 100) + ' = ' + decStr(a * 10 + b, 2, false), layout: 'frac', v: { k: 'num', calc: pyFrac(a, 10) + '+' + pyFrac(b, 100), value: pyFrac(a * 10 + b, 100) } }; }
    const d = r.pick(s.dens || [10, 100]); let n; do { n = r.int(1, d - 1); } while (d === 100 && n % 10 === 0);
    const sc = d === 10 ? 1 : 2;
    if (mode === 'fracToDec') return { text: 'Write ' + F(n, d) + ' as a decimal: ___', answer: decStr(n, sc, false), layout: 'frac', v: { k: 'num', calc: pyFrac(n, d), value: decStr(n, sc, false, false) } };
    return { text: 'Write ' + decStr(n, sc, false) + ' as a fraction: ___', answer: F(n, d), layout: 'frac', v: { k: 'num', calc: decStr(n, sc, false, false), value: pyFrac(n, d) } };
  };

  /* ----- measurement ----- */
  const UNITS = {
    'ft>in': ['feet', 'foot', 'inches', 'inch', 12], 'yd>ft': ['yards', 'yard', 'feet', 'foot', 3], 'yd>in': ['yards', 'yard', 'inches', 'inch', 36],
    'm>cm': ['meters', 'meter', 'centimeters', 'centimeter', 100], 'km>m': ['kilometers', 'kilometer', 'meters', 'meter', 1000], 'cm>mm': ['centimeters', 'centimeter', 'millimeters', 'millimeter', 10],
    'lb>oz': ['pounds', 'pound', 'ounces', 'ounce', 16], 'kg>g': ['kilograms', 'kilogram', 'grams', 'gram', 1000],
    'gal>qt': ['gallons', 'gallon', 'quarts', 'quart', 4], 'qt>pt': ['quarts', 'quart', 'pints', 'pint', 2], 'pt>cup': ['pints', 'pint', 'cups', 'cup', 2], 'qt>cup': ['quarts', 'quart', 'cups', 'cup', 4], 'L>mL': ['liters', 'liter', 'milliliters', 'milliliter', 1000],
    'hr>min': ['hours', 'hour', 'minutes', 'minute', 60], 'min>sec': ['minutes', 'minute', 'seconds', 'second', 60], 'week>day': ['weeks', 'week', 'days', 'day', 7], 'day>hr': ['days', 'day', 'hours', 'hour', 24]
  };
  G.convert = (s, r) => {
    const key = r.pick(s.set), u = UNITS[key], f = u[4];
    let dir = s.dir || 'down'; if (dir === 'any') dir = r.pick(['down', 'up']);
    const dec = !!s.dec && f >= 100;
    if (dir === 'down') {
      let N, sc = 0; if (dec) { sc = 1; N = rg([Math.round(s.n[0] * 10) + 1, s.n[1] * 10 - 1], r); if (N % 10 === 0) N += 1; } else N = rg(s.n, r);
      const val = N * f, shown = decStr(N, sc, false);
      const bigName = (sc === 0 && N === 1) ? u[1] : u[0];
      return { text: shown + ' ' + bigName + ' = ___ ' + u[2], answer: decStr(val, sc, true) + ' ' + u[2], layout: 'inline', v: { k: 'num', calc: decStr(N, sc, false, false) + '*' + f, value: decStr(val, sc, true, false) } };
    }
    // up: start with a whole number of the small unit that converts neatly
    let big, small, sc = 0;
    if (dec) { const k = r.int(1, 9 * 10 - 1); small = k * f / 10; if (k % 10 === 0) return G.convert(s, r); big = k; sc = 1; }
    else { big = rg(s.n, r); if (big < 2) big = 2; small = big * f; }
    return { text: num(small) + ' ' + u[2] + ' = ___ ' + u[0], answer: decStr(big, sc, true) + ' ' + u[0], layout: 'inline', v: { k: 'num', calc: small + '/' + f, value: decStr(big, sc, true, false) } };
  };
  const sq = (u) => u === 'units' ? 'square units' : u + '²';
  const cu = (u) => u === 'units' ? 'cubic units' : u + '³';
  const lenU = u => u === 'units' ? 'units' : u;
  G.area = (s, r) => {
    const w = rg(s.w, r), h = rg(s.h, r), u = r.pick(s.units || ['cm']);
    if (s.mode === 'square') { const a = rg(s.w, r); return { text: 'A square has sides of ' + a + ' ' + lenU(u) + '. What is its area?', answer: (a * a) + ' ' + sq(u), layout: 'fig', fig: { kind: 'rect', w: a, h: a, lw: a + ' ' + lenU(u), lh: a + ' ' + lenU(u) }, v: { k: 'num', calc: a + '*' + a, value: String(a * a) } }; }
    if (s.grid) return { text: 'How many square units cover the rectangle?', answer: (w * h) + ' square units', layout: 'fig', fig: { kind: 'rect', w, h, grid: true }, v: { k: 'num', calc: w + '*' + h, value: String(w * h) } };
    return { text: 'Find the area of the rectangle.', answer: (w * h) + ' ' + sq(u), layout: 'fig', fig: { kind: 'rect', w, h, lw: w + ' ' + lenU(u), lh: h + ' ' + lenU(u) }, v: { k: 'num', calc: w + '*' + h, value: String(w * h) } };
  };
  G.perimeter = (s, r) => {
    const w = rg(s.w, r), h = rg(s.h, r), u = r.pick(s.units || ['cm']);
    return { text: 'Find the perimeter of the rectangle.', answer: (2 * (w + h)) + ' ' + lenU(u), layout: 'fig', fig: { kind: 'rect', w, h, lw: w + ' ' + lenU(u), lh: h + ' ' + lenU(u) }, v: { k: 'num', calc: '2*(' + w + '+' + h + ')', value: String(2 * (w + h)) } };
  };
  G.missingSide = (s, r) => {
    const w = rg(s.w, r), h = rg(s.h, r), u = r.pick(s.units || ['cm']);
    if (s.mode === 'perimeter') { const P = 2 * (w + h); return { text: 'The perimeter is ' + P + ' ' + lenU(u) + '. What is the missing side?', answer: h + ' ' + lenU(u), layout: 'fig', fig: { kind: 'rect', w, h, lw: w + ' ' + lenU(u), lh: '?' }, v: { k: 'num', calc: '(' + P + '-2*' + w + ')/2', value: String(h) } }; }
    const A = w * h; return { text: 'The area is ' + A + ' ' + sq(u) + '. What is the missing side?', answer: h + ' ' + lenU(u), layout: 'fig', fig: { kind: 'rect', w, h, lw: w + ' ' + lenU(u), lh: '?' }, v: { k: 'num', calc: A + '/' + w, value: String(h) } };
  };
  G.volume = (s, r) => {
    const l = rg(s.l, r), w = rg(s.w, r), h = rg(s.h, r), u = r.pick(s.units || ['cm']);
    if (s.mode === 'missing') { const V = l * w * h; return { text: 'The volume is ' + V + ' ' + cu(u) + '. What is the missing height?', answer: h + ' ' + lenU(u), layout: 'fig', fig: { kind: 'prism', l, w, h, ll: l + ' ' + lenU(u), lw: w + ' ' + lenU(u), lh: '?' }, v: { k: 'num', calc: V + '/(' + l + '*' + w + ')', value: String(h) } }; }
    return { text: 'Find the volume of the rectangular prism.', answer: (l * w * h) + ' ' + cu(u), layout: 'fig', fig: { kind: 'prism', l, w, h, ll: l + ' ' + lenU(u), lw: w + ' ' + lenU(u), lh: h + ' ' + lenU(u) }, v: { k: 'num', calc: l + '*' + w + '*' + h, value: String(l * w * h) } };
  };
  const angType = d => d < 90 ? 'acute' : d === 90 ? 'right' : d < 180 ? 'obtuse' : 'straight';
  G.angleClassify = (s, r) => {
    const pool = []; for (let d = 10; d <= 170; d += 5) pool.push(d); if (s.straight) pool.push(180);
    const d = r.pick(pool.filter(x => s.right !== false || x !== 90)); const t = angType(d);
    return { text: 'Is this angle acute, right, or obtuse?' + (s.straight ? ' (or straight)' : '') + ' Measure: ' + d + '°', answer: t, layout: 'fig', fig: { kind: 'angle', deg: d }, v: { k: 'angleType', deg: d, value: t } };
  };
  G.angleRead = (s, r) => {
    let d; do { d = r.int(2, 34) * 5; } while (d % 30 === 0);
    return { text: 'Use the protractor. What is the measure of the angle?', answer: d + '°', layout: 'fig', fig: { kind: 'protractor', deg: d }, v: { k: 'num', calc: String(d), value: String(d) } };
  };
  G.angleAdd = (s, r) => {
    const a = r.int(2, 15) * 5, b = r.int(2, 15) * 5;
    return { text: 'Two angles share a side and sit side by side: ' + a + '° and ' + b + '°. How big is the angle they make together?', answer: (a + b) + '°', layout: 'inline', v: { k: 'num', calc: a + '+' + b, value: String(a + b) } };
  };
  G.angleMissing = (s, r) => {
    const whole = r.pick(s.wholes || [90, 180]); const a = r.int(2, whole / 5 - 2) * 5;
    const what = whole === 90 ? 'make a right angle (90°)' : whole === 180 ? 'make a straight line (180°)' : 'make a full turn (360°)';
    return { text: 'Two angles ' + what + '. One angle is ' + a + '°. How big is the other?', answer: (whole - a) + '°', layout: 'inline', v: { k: 'num', calc: whole + '-' + a, value: String(whole - a) } };
  };
  G.lookup = (s, r) => {
    const it = r.pick(s.items);
    return { text: it[0], answer: it[1], layout: 'inline', v: { k: 'fact', fact: it[2] || null, value: it[1] } };
  };

  /* ----- time & money ----- */
  const hm = (h, m) => h + ':' + String(m).padStart(2, '0');
  const clock12 = mins => { const mod = ((mins % 1440) + 1440) % 1440, h24 = Math.floor(mod / 60), m = mod % 60; const ap = h24 < 12 ? 'a.m.' : 'p.m.'; const h12 = h24 % 12 === 0 ? 12 : h24 % 12; return hm(h12, m) + ' ' + ap; };
  G.clock = (s, r) => {
    const h = r.int(1, 12), m = rg([0, 59, s.step || 1], r);
    return { text: 'What time does the clock show?', answer: hm(h, m), layout: 'fig', fig: { kind: 'clock', h, m }, v: { k: 'clock', h, m, value: hm(h, m) } };
  };
  G.elapsed = (s, r) => {
    const start = r.int(7 * 60, 14 * 60 + 30), step = s.step || 5, e = rg([s.minutes[0], s.minutes[1], step], r);
    const st = Math.round(start / step) * step;
    const what = r.pick(['A music lesson', 'A science activity', 'A story time', 'An art project', 'A reading block', 'A puzzle challenge']);
    if (s.mode === 'end') return { text: what + ' starts at ' + clock12(st) + ' and lasts ' + e + ' minutes. What time does it finish?', answer: clock12(st + e), layout: 'inline', v: { k: 'timeEnd', start: st, add: e, value: clock12(st + e) } };
    return { text: what + ' starts at ' + clock12(st) + ' and finishes at ' + clock12(st + e) + ' How many minutes does it last?', answer: e + ' minutes', layout: 'inline', v: { k: 'timeElapsed', start: st, end: st + e, value: String(e) } };
  };
  const cents = c => '$' + decStr(c, 2, false);
  G.makeChange = (s, r) => {
    const cost = rg(s.cost, r);
    const bills = (s.pay || [5, 10, 20]).map(b => b * 100).filter(p => p > cost).sort((a, b) => a - b);
    const pay = bills[0];
    if (!pay) return G.makeChange(s, r);            // try a new cost if no bill in the list covers it
    return { text: 'An item costs ' + cents(cost) + '. You pay with ' + cents(pay) + '. How much change do you get?', answer: cents(pay - cost), layout: 'inline', v: { k: 'num', calc: (pay / 100) + '-' + decStr(cost, 2, false, false), value: decStr(pay - cost, 2, false, false) } };
  };
  G.moneyAdd = (s, r) => {
    const n = rg(s.count, r), vals = []; for (let i = 0; i < n; i++) vals.push(rg(s.cents, r));
    const tot = vals.reduce((a, b) => a + b, 0);
    return { text: vals.map(cents).join(' + ') + ' = ___', answer: cents(tot), layout: n > 2 ? 'inline' : 'fact', v: { k: 'num', calc: vals.map(v => decStr(v, 2, false, false)).join('+'), value: decStr(tot, 2, false, false) } };
  };
  G.coins = (s, r) => {
    const co = [['quarter', 'quarters', 25], ['dime', 'dimes', 10], ['nickel', 'nickels', 5], ['penny', 'pennies', 1]];
    const use = co.slice(0, s.kinds || 3);
    const cnt = use.map(() => r.int(1, s.max || 4));
    const tot = cnt.reduce((a, c, i) => a + c * use[i][2], 0);
    const txt = cnt.map((c, i) => c + ' ' + (c === 1 ? use[i][0] : use[i][1])).join(', ');
    const ans = tot < 100 ? tot + '¢' : cents(tot);
    return { text: txt + ' = ___', answer: ans, layout: 'inline', v: { k: 'num', calc: cnt.map((c, i) => c + '*' + (use[i][2] / 100)).join('+'), value: decStr(tot, 2, false, false) } };
  };

  /* ----- patterns, expressions, factors, coordinates ----- */
  G.seqNext = (s, r) => {
    const op = s.op || 'add', terms = rg(s.terms || [4, 5], r);
    let start = rg(s.start, r), step = rg(s.step, r);
    const seq = [start]; for (let i = 1; i <= terms; i++) seq.push(op === 'add' ? seq[i - 1] + step : op === 'subtract' ? seq[i - 1] - step : seq[i - 1] * step);
    if (seq.some(x => x < 0)) { start = (terms + 1) * step + rg(s.start, r); seq.length = 0; seq.push(start); for (let i = 1; i <= terms; i++) seq.push(seq[i - 1] - step); }
    const shown = seq.slice(0, terms), next = seq[terms];
    const ask = s.ask === 'any' ? r.pick(['next', 'missing', 'rule']) : (s.ask || 'next');
    const ruleTxt = (op === 'add' ? 'add ' : op === 'subtract' ? 'subtract ' : 'multiply by ') + step;
    if (ask === 'rule') return { text: 'What is the rule? ' + shown.map(num).join(', ') + ', …', answer: ruleTxt, layout: 'inline', v: { k: 'rule', seq: shown, value: ruleTxt } };
    if (ask === 'missing' && terms >= 4) { const hole = r.int(1, terms - 2); const disp = shown.map((x, i) => i === hole ? '___' : num(x)); return { text: disp.join(', '), answer: num(shown[hole]), layout: 'inline', v: { k: 'seqHole', seq: shown, hole: hole, value: String(shown[hole]) } }; }
    return { text: shown.map(num).join(', ') + ', ___', answer: num(next), layout: 'inline', v: { k: 'seqNext', seq: shown, value: String(next) } };
  };
  G.ruleTable = (s, r) => {
    const op = s.op === 'any' ? r.pick(['add', 'multiply']) : s.op, k = rg(s.k, r);
    const ins = []; while (ins.length < 3) { const x = rg(s.input, r); if (ins.indexOf(x) < 0) ins.push(x); }
    const f = x => op === 'add' ? x + k : x * k;
    const sign = op === 'add' ? '+' : '×';
    return { text: 'Rule: ' + (op === 'add' ? 'add ' : 'multiply by ') + k + '. Inputs: ' + ins.join(', ') + '. Outputs: ___, ___, ___', answer: ins.map(f).join(', '), layout: 'inline', v: { k: 'rule2', op: op, k2: k, ins: ins, value: ins.map(f).join(', ') } };
  };
  G.orderOps = (s, r) => {
    const tmpl = r.pick(s.templates);
    for (let t = 0; t < 1000; t++) {
      const vars = {}; ['a', 'b', 'c', 'd'].forEach(k => { vars[k] = rg(s.vars, r); });
      let val; try { val = evalExpr(tmpl, vars, true); } catch (e) { continue; }
      if (val.d !== 1 || val.n < 0 || val.n > (s.max || 999)) continue;
      const shown = tmpl.replace(/\b([a-d])\b/g, (m, k) => vars[k]);
      const py = shown.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/[\[{]/g, '(').replace(/[\]}]/g, ')');
      return { text: shown + ' = ___', answer: num(val.n), layout: 'inline', v: { k: 'num', calc: py, value: String(val.n) } };
    }
    throw new Error('orderOps failed');
  };
  const WORDEXPR = [
    ['Add {a} and {b}, then multiply by {c}.', '({a} + {b}) × {c}'],
    ['Subtract {b} from {a}, then divide by {c}.', '({a} − {b}) ÷ {c}'],
    ['Multiply {a} by {b}, then add {c}.', '{a} × {b} + {c}'],
    ['Add {a} and {b}, then divide by {c}.', '({a} + {b}) ÷ {c}'],
    ['Subtract {b} from {a}, then multiply by {c}.', '({a} − {b}) × {c}']
  ];
  G.exprWords = (s, r) => {
    for (let t = 0; t < 1000; t++) {
      const w = r.pick(WORDEXPR); const vars = { a: rg(s.vars, r), b: rg(s.vars, r), c: rg(s.small || [2, 9], r) };
      const fill = str => str.replace(/\{([abc])\}/g, (m, k) => vars[k]);
      const expr = fill(w[1]);
      let val; try { val = evalExpr(expr, {}, true); } catch (e) { continue; }
      if (val.d !== 1 || vars.a === vars.b) continue;
      const py = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
      return { text: fill(w[0]) + ' Write the expression and solve: ___', answer: expr + ' = ' + val.n, layout: 'inline', v: { k: 'num', calc: py, value: String(val.n) } };
    }
    throw new Error('exprWords failed');
  };
  const COMP = [12, 16, 18, 20, 24, 28, 30, 32, 36, 40, 42, 45, 48, 54, 56, 60, 64, 72, 81, 90, 96];
  G.factorPairs = (s, r) => {
    const n = r.pick(s.from || COMP), pairs = [];
    for (let i = 1; i * i <= n; i++) if (n % i === 0) pairs.push(i + ' × ' + n / i);
    return { text: 'List all the factor pairs of ' + n + ': ___', answer: pairs.join(', '), layout: 'inline', v: { k: 'factorPairs', n: n, value: pairs.join(', ') } };
  };
  G.primeComposite = (s, r) => {
    const n = rg(s.n, r); let prime = n > 1; for (let i = 2; i * i <= n; i++) if (n % i === 0) prime = false;
    return { text: 'Is ' + n + ' prime or composite? ___', answer: prime ? 'prime' : 'composite', layout: 'fact', v: { k: 'prime', n: n, value: prime ? 'prime' : 'composite' } };
  };
  G.multipleCheck = (s, r) => {
    const d = rg(s.d, r), m = rg(s.m, r); let n = d * m; const yes = r() < 0.5; if (!yes) n += r.int(1, d - 1);
    return { text: 'Is ' + n + ' a multiple of ' + d + '? Yes or No: ___', answer: yes ? 'Yes' : 'No', layout: 'inline', v: { k: 'multiple', n: n, d: d, value: yes ? 'Yes' : 'No' } };
  };
  G.listMultiples = (s, r) => {
    const d = rg(s.d, r), k = s.count || 5, out = []; for (let i = 1; i <= k; i++) out.push(d * i);
    return { text: 'Write the first ' + k + ' multiples of ' + d + ': ___', answer: out.join(', '), layout: 'inline', v: { k: 'multiples', d: d, count: k, value: out.join(', ') } };
  };
  G.coordRead = (s, r) => {
    const max = s.max || 10, x = r.int(1, max), y = r.int(1, max);
    return { text: 'What is the ordered pair for point A?', answer: '(' + x + ', ' + y + ')', layout: 'fig', fig: { kind: 'grid', max, points: [{ x, y, label: 'A' }] }, v: { k: 'pair', x, y, value: '(' + x + ', ' + y + ')' } };
  };
  G.coordPlot = (s, r) => {
    const max = s.max || 10, x = r.int(1, max), y = r.int(1, max);
    return { text: 'Plot and label the point B at (' + x + ',\u00A0' + y + ').', answer: '(' + x + ', ' + y + ')', layout: 'fig', fig: { kind: 'grid', max, points: [] }, ansFig: { kind: 'grid', max, points: [{ x, y, label: 'B' }] }, v: { k: 'pair', x, y, value: '(' + x + ', ' + y + ')' } };
  };
  G.coordStep = (s, r) => {
    const max = s.max || 10, x = r.int(1, max), y = r.int(1, max);
    return { text: 'Start at (0,\u00A00). Move ' + x + (x === 1 ? ' unit' : ' units') + ' right and ' + y + (y === 1 ? ' unit' : ' units') + ' up. Where do you land?', answer: '(' + x + ', ' + y + ')', layout: 'inline', v: { k: 'pair', x, y, value: '(' + x + ', ' + y + ')' } };
  };
  G.coordDist = (s, r) => {
    const max = s.max || 10, horizontal = r() < 0.5; let a, b, c;
    do { a = r.int(1, max); b = r.int(1, max); } while (a === b);
    c = r.int(1, max);
    const P = horizontal ? [[a, c], [b, c]] : [[c, a], [c, b]]; const dist = Math.abs(a - b);
    return { text: 'Point A is at (' + P[0][0] + ',\u00A0' + P[0][1] + ') and point B is at (' + P[1][0] + ',\u00A0' + P[1][1] + '). How far apart are they?', answer: dist + (dist === 1 ? ' unit' : ' units'), layout: 'inline', v: { k: 'dist', p1: P[0], p2: P[1], value: String(dist) } };
  };

  /* ---------- word problems ---------- */
  function fillText(t, vals) { return t.replace(/\{(\w+)\}/g, (m, k) => { if (!(k in vals)) throw new Error('missing placeholder ' + k); return vals[k]; }); }
  function wordProblem(t, r) {
    for (let tries = 0; tries < 500; tries++) {
      const vars = {}, show = {}; const usedNames = [], usedItems = [];
      let ok = true;
      Object.keys(t.vars || {}).forEach(k => {
        if (!ok) return;
        const spec = t.vars[k];
        if (spec === 'name') { let nm; do { nm = r.pick(NAMES); } while (usedNames.indexOf(nm) >= 0); usedNames.push(nm); show[k] = nm; return; }
        if (spec === 'item') { let it; do { it = r.pick(ITEMS); } while (usedItems.indexOf(it) >= 0); usedItems.push(it); show[k] = it; return; }
        if (spec.pick) { show[k] = r.pick(spec.pick); return; }
        if (spec.of) { const pv = mk(r.pick(spec.of), 1); vars[k] = pv; show[k] = num(pv.n); return; }
        let places = 0, v;
        if (Array.isArray(spec)) {
          const lo = typeof spec[0] === 'string' ? evalExpr(spec[0], vars).n : spec[0], hi = typeof spec[1] === 'string' ? evalExpr(spec[1], vars).n : spec[1];
          if (hi < lo) { ok = false; return; }
          v = mk(rg([lo, hi, spec[2] || 1], r), 1);
        } else if (spec.expr) { v = evalExpr(spec.expr, vars); places = spec.places || 0; }
        else if (spec.range) { places = spec.places || 0; const f = Math.pow(10, places); v = mk(rg([Math.round(spec.range[0] * f), Math.round(spec.range[1] * f), spec.range[2] ? Math.round(spec.range[2] * f) : 1], r), f); }
        vars[k] = v;
        show[k] = places ? decStr(v.n * Math.pow(10, places) / v.d, places, false) : (v.d === 1 ? num(v.n) : String(v.n) + '/' + v.d);
      });
      if (!ok) continue;
      let good = true;
      (t.where || []).forEach(c => { try { if (evalExpr(c, vars).n === 0) good = false; } catch (e) { good = false; } });
      if (!good) continue;
      let val; try { val = evalExpr(t.answer, vars); } catch (e) { continue; }
      let ans, value, calc = t.answer;
      Object.keys(vars).forEach(k => { const v = vars[k]; calc = calc.replace(new RegExp('\\b' + k + '\\b', 'g'), '(' + (v.d === 1 ? v.n : v.n + '/' + v.d) + ')'); });
      const fmt = t.fmt || 'int';
      if (fmt === 'int') { if (val.d !== 1 || val.n < 0) continue; ans = num(val.n); value = String(val.n); }
      else if (fmt === 'money') { const c = val.n * 100; if (c % val.d !== 0) continue; ans = '$' + decStr(c / val.d, 2, false); value = decStr(c / val.d, 2, false, false); }
      else if (fmt === 'dec') { let sc = -1; for (let q = 0; q <= 4; q++) if ((val.n * Math.pow(10, q)) % val.d === 0) { sc = q; break; } if (sc < 0) continue; ans = decStr(val.n * Math.pow(10, sc) / val.d, sc, true); value = decStr(val.n * Math.pow(10, sc) / val.d, sc, true, false); }
      else if (fmt === 'dec1') { const c = val.n * 10; if (c % val.d !== 0) continue; ans = decStr(c / val.d, 1, false); value = decStr(c / val.d, 1, false, false); }
      else if (fmt === 'frac') { if (val.n <= 0) continue; ans = chain(val.n, val.d, false).split(' = ').slice(-1)[0]; value = val.n + '/' + val.d; }
      else throw new Error('bad fmt ' + fmt);
      let unit = t.unit ? fillText(t.unit, show) : '';
      if (unit && ((fmt === 'int' && val.n === 1 && val.d === 1) || (fmt === 'frac' && val.n <= val.d))) unit = singular(unit);
      unit = unit ? ' ' + unit : '';
      const text = fillText(t.text, show);
      const work = t.work ? fillText(t.work, show) : null;
      return { id: t.id, text: text, answer: ans + (fmt === 'frac' && t.unit ? '' : '') + unit, work: work, v: { k: 'num', calc: calc.replace(/×/g, '*'), value: value } };
    }
    throw new Error('word template failed: ' + t.id);
  }

  /* one unit, not "1 units": give the unit its singular form when the amount is exactly 1 (or a fraction below 1) */
  const IRREG = { cookies: 'cookie', feet: 'foot', inches: 'inch', glasses: 'glass', boxes: 'box', brushes: 'brush', dishes: 'dish', peaches: 'peach' };
  function singular(u) {
    return u.replace(/[A-Za-z]+$/, w => {
      const lw = w.toLowerCase(); if (IRREG[lw]) return IRREG[lw];
      if (/ies$/.test(lw)) return w.slice(0, -3) + 'y';
      if (/(ch|sh|ss|x)es$/.test(lw)) return w.slice(0, -2);
      if (/s$/.test(lw) && !/ss$/.test(lw)) return w.slice(0, -1);
      return w;
    });
  }

  /* Worked arithmetic in a place-value grid (multi-digit ×, +, −). */
  function carryAdd(topStr, botStr, cols) {
    const out = Array(cols).fill('');
    let c = 0;
    for (let i = 0; i < cols; i++) {
      const ti = +((topStr[topStr.length - 1 - i]) || 0), bi = +((botStr[botStr.length - 1 - i]) || 0);
      const t = ti + bi + c;
      c = t >= 10 ? 1 : 0;
      if (c && i + 1 < cols) out[cols - 2 - i] = '1';
    }
    return out;
  }
  function mulParts(top, bot) {
    const tDigs = String(top).split('').map(Number), bStr = String(bot), parts = [];
    for (let p = 0; p < bStr.length; p++) {
      const d = +bStr[bStr.length - 1 - p];
      let carry = 0, digs = [], carr = Array(tDigs.length).fill('');
      for (let j = tDigs.length - 1; j >= 0; j--) {
        if (carry) carr[j] = String(carry);          // real incoming carries only; never the leading product digit
        const t = tDigs[j] * d + carry;
        digs.unshift(t % 10);
        carry = Math.floor(t / 10);
      }
      if (carry) digs.unshift(carry);               // leftover becomes a digit of this partial, not a carry-row mark
      const shown = digs.join('') + (p ? '0'.repeat(p) : ''); // placeholder zeros in vacated place-value boxes
      parts.push({ digits: shown, shift: 0, carries: carr });
    }
    return { parts, topLen: tDigs.length };
  }
  function alignCarr(carr, cols, topLen) {
    const off = cols - topLen, a = Array(cols).fill('');
    (carr || []).forEach((ch, i) => { if (ch) a[off + i] = ch; });
    return a;
  }
  function workGrid(op, top, bot) {
    const topStr = String(top), botStr = String(bot);
    let answer, parts = [], carries = [];
    if (op === '×') {
      answer = String(top * bot);
      const m = mulParts(top, bot);
      const cols = Math.max(topStr.length, botStr.length, answer.length, ...m.parts.map(p => p.digits.length));
      parts = m.parts.map(p => ({ digits: p.digits, shift: 0, carries: alignCarr(p.carries, cols, m.topLen) }));
      carries = parts[0] ? parts[0].carries.slice() : Array(cols).fill('');
      return { op, top: topStr, bot: botStr, cols, parts, answer, carries, showPartials: botStr.length >= 2 };
    }
    if (op === '+') answer = String(top + bot);
    else answer = String(top - bot);
    const cols = Math.max(topStr.length, botStr.length, answer.length);
    carries = op === '+' ? carryAdd(topStr, botStr, cols) : Array(cols).fill('');
    return { op, top: topStr, bot: botStr, cols, parts, answer, carries, showPartials: false };
  }
  function useGrid(a, b) { return String(Math.abs(a)).length >= 2 || String(Math.abs(b)).length >= 2; }

  /* A problem's identity on a sheet: 2×6 and 6×2 are the same, as are 3+5 and 5+3. Never print a repeat. */
  function uniqKey(p) {
    const v = p.v || {}, text = p.text || '';
    const stem = text.replace(/\s*=\s*(___|n)\s*$/, '');
    const blank = /___/.test(stem) || /(^|[^A-Za-z0-9])n([^A-Za-z0-9]|$)/.test(stem);
    if (v.k === 'num' && v.calc && !blank) {
      const m = String(v.calc).match(/^(-?[\d.]+)\s*([+*])\s*(-?[\d.]+)$/);
      if (m) { const a = +m[1], b = +m[3]; return m[2] + ':' + Math.min(a, b) + ':' + Math.max(a, b); }
    }
    if (v.k === 'divrem') return 'div:' + v.a + '/' + v.b + 'r' + (v.r || 0);
    if (p.grid) {
      if (p.grid.op === '×' || p.grid.op === '+') {
        const a = +p.grid.top, b = +p.grid.bot; return p.grid.op + ':' + Math.min(a, b) + ':' + Math.max(a, b);
      }
      return p.grid.op + ':' + p.grid.top + ':' + p.grid.bot;
    }
    if (p.div) return 'ld:' + String(p.div.dividend).replace(/,/g, '') + '/' + String(p.div.divisor).replace(/,/g, '');
    if (p.fig) return 'fig:' + JSON.stringify(p.fig) + '|' + text;
    if (p.vert) {
      const a = String(p.vert.top).replace(/,/g, ''), b = String(p.vert.bottom).replace(/,/g, '');
      if (p.vert.op === '+' || p.vert.op === '×') return p.vert.op + ':' + Math.min(+a, +b) + ':' + Math.max(+a, +b);
      return p.vert.op + ':' + a + ':' + b;
    }
    return 't:' + text;
  }

  /* ---------- building a worksheet ---------- */
  function generate(spec, r) {
    const g = G[spec.type]; if (!g) throw new Error('unknown generator type: ' + spec.type);
    const p = g(spec, r); p.type = spec.type; return p;
  }
  function generateSet(spec, count, seed, seen) {
    const r = makeRng(seed), out = []; seen = seen || {};
    let guard = 0;
    while (out.length < count && guard++ < Math.max(80, count * 80)) {
      const p = generate(spec, r), k = uniqKey(p);
      if (seen[k]) continue;
      seen[k] = 1; out.push(p);
    }
    return out;
  }
  /* opts: {seed, count, skills:[ids], words:n}. Problems are split fairly across the chosen skills. */
  function buildWorksheet(cat, opts) {
    const seed = opts.seed >>> 0 || 1, count = opts.count || 12, seen = {};
    const skills = (opts.skills && opts.skills.length ? cat.skills.filter(s => opts.skills.indexOf(s.id) >= 0) : cat.skills);
    const per = Math.floor(count / skills.length), extra = count - per * skills.length;
    const sections = skills.map((sk, i) => {
      const n = per + (i < extra ? 1 : 0);
      return { skillId: sk.id, label: sk.label, problems: n ? generateSet(sk.generator, n, seed * 131 + i * 7919 + 17, seen) : [] };
    }).filter(s => s.problems.length);
    const words = [];
    const wr = makeRng(seed * 977 + 5), tm = cat.wordTemplates || [];
    const wn = tm.length ? (opts.words || 0) : 0;
    const order = wr.shuffle(tm.map((t, i) => i));
    for (let i = 0; i < wn; i++) {
      const t = tm[order[i % tm.length]]; let w, tries = 0;
      do { w = wordProblem(t, wr); tries++; } while (words.some(x => x.text === w.text) && tries < 30);
      words.push(w);
    }
    return { sections, words };
  }

  /* A worksheet for a topic (a mix of problem types from different categories).
     data = the parsed math-categories.json; opts: seed, count, types (type ids), words (how many word problems). */
  const MAX_SECTIONS = 4;
  function buildTopicWorksheet(data, topic, opts) {
    const seed = opts.seed >>> 0 || 1, count = opts.count || 10;
    const cats = {}; data.grades.forEach(g => g.categories.forEach(c => { cats[c.id] = c; }));
    const all = topic.types;
    const rawWant = opts.types && opts.types.length ? opts.types : null;
    const want = rawWant && rawWant.map(id => {
      if (all.some(t => t.id === id)) return id;
      const hit = all.find(t => (t.aliases || []).indexOf(id) >= 0);
      return hit ? hit.id : id;
    });
    const chosen = want ? all.filter(t => want.indexOf(t.id) >= 0) : all;
    const sel = chosen.length ? chosen : all;
    const pr = makeRng(seed * 31 + 3);
    function templatesFor(catIds) { let l = []; catIds.forEach(id => { l = l.concat(cats[id].wordTemplates || []); }); return l; }
    function wordSet(groups, n, rr) {                    // groups: arrays of templates; take turns so the stories are mixed
      const lists = groups.map(g => rr.shuffle(g.map((t, i) => i)).map(i => g[i])), out = [];
      let guard = 0;
      while (out.length < n && lists.length && guard++ < n * 40) {
        const g = lists[out.length % lists.length], t = g[(guard - 1) % g.length]; let w, tries = 0;
        do { w = wordProblem(t, rr); tries++; } while (out.some(x => x.text === w.text) && tries < 30);
        out.push(w);
      }
      return out;
    }
    if (topic.kind === 'words') {
      const groups = sel.map(t => templatesFor(data.topics.filter(x => x.id === t.topic)[0].categories)).filter(g => g.length);
      return { sections: [], words: wordSet(groups, count, makeRng(seed * 977 + 5)) };
    }
    let picked = sel;
    if (sel.length > MAX_SECTIONS) {                      // too many ticked: one from each easy-to-hard band, a new mix each version
      picked = [];
      for (let j = 0; j < MAX_SECTIONS; j++) {
        const lo = Math.floor(j * sel.length / MAX_SECTIONS), hi = Math.floor((j + 1) * sel.length / MAX_SECTIONS);
        picked.push(sel[lo + pr.int(0, hi - lo - 1)]);
      }
    }
    const seen = {};
    const per = Math.floor(count / picked.length), extra = count - per * picked.length;
    const sections = picked.map((t, i) => {
      const sk = cats[t.cat].skills.filter(x => x.id === t.skill)[0], n = per + (i < extra ? 1 : 0);
      return { typeId: t.id, label: t.label, problems: n ? generateSet(sk.generator, n, seed * 131 + i * 7919 + 17, seen) : [] };
    }).filter(x => x.problems.length);
    const catIds = Array.from(new Set(picked.map(t => t.cat))), tm = templatesFor(catIds);
    const words = tm.length && opts.words ? wordSet([tm], opts.words, makeRng(seed * 977 + 5)) : [];
    return { sections, words };
  }

  return { makeRng, generate, generateSet, buildWorksheet, buildTopicWorksheet, wordProblem, evalExpr, uniqKey, NAMES, ITEMS, generators: Object.keys(G), chain };
});

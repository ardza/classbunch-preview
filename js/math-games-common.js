/* Shared engine for the math games: title screen (topic chips + Teams stepper), turns, team scores, win, class high score.
   Teacher runs it at the board: teams take turns, no timer, no student picker, no class list.
   The class high score is one number per game, kept on this device (localStorage 'ma:mathgames:best:v1'). It never holds a name.
   Topics come from js/math-topics.js. Grade levels (K, 1-8) come from js/math-levels.js: the teacher picks a grade on the
   title screen and every problem fits it (kids answer in their heads). The grade is remembered per game in the per-game
   options ("ma:games:opts:v1", field mathGrade: { <game slug>: '3', last: '3' }), which follow a signed-in teacher's account.
   Default order: ?grade= in the URL, the grade saved for this game, a grade saved in Settings (ma:settings:v1 field grade,
   read only), the grade last picked in another math game, then MAMathLevels.DEFAULT.
   URL helpers for links and tests: ?topic= ?teams= ?seed= ?start=1 ?grade= */
(function () {
  'use strict';
  var BEST_KEY = 'ma:mathgames:best:v1', OPTS_KEY = 'ma:games:opts:v1', SETTINGS_KEY = 'ma:settings:v1';
  var LV = window.MAMathLevels || null;
  var TEAM_COLORS = ['#0E6F78', '#B83A25', '#5B3FA8', '#7A5A00'];
  var qs = new URLSearchParams(location.search);

  function $(id) { return document.getElementById(id); }
  function sizeStage() {
    var hd = $('siteHeader');
    var h = (hd && !document.body.classList.contains('game-present')) ? hd.offsetHeight : 0;
    document.documentElement.style.setProperty('--hdrh', h + 'px');
  }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else if (k === 'style') e.setAttribute('style', attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function announce(msg) { var a = $('announce'); if (a) { a.textContent = ''; setTimeout(function () { a.textContent = msg; }, 30); } }

  /* seeded random: the same ?seed= gives the same game (tests); otherwise a new game every time */
  function makeRng(seed) {
    var a = (Number(seed) >>> 0) || 1;
    var f = function () { a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.int = function (lo, hi) { return lo + Math.floor(f() * (hi - lo + 1)); };
    f.pick = function (arr) { return arr[Math.floor(f() * arr.length)]; };
    f.shuffle = function (arr) { var x = arr.slice(); for (var i = x.length - 1; i > 0; i--) { var j = Math.floor(f() * (i + 1)); var t = x[i]; x[i] = x[j]; x[j] = t; } return x; };
    return f;
  }

  /* ---------- class high score (a number only) ---------- */
  function readBest() { try { var v = JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }
  function getBest(slug) { var v = readBest()[slug]; return typeof v === 'number' && isFinite(v) && v > 0 ? v : null; }
  function setBest(slug, n) { var all = readBest(), out = {}; Object.keys(all).forEach(function (k) { if (typeof all[k] === 'number') out[k] = all[k]; }); out[slug] = Math.round(n); try { localStorage.setItem(BEST_KEY, JSON.stringify(out)); } catch (e) {} }

  /* ---------- grade level (remembered per game, per teacher) ---------- */
  function readObj(k) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch (e) { return null; } }
  function gradeMap() { var o = readObj(OPTS_KEY), m = o && o.mathGrade; return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; }
  function settingsGrade() { var s = readObj(SETTINGS_KEY); return s && LV ? LV.norm(s.grade) : null; }   // read only: Settings owns this field
  function startGrade(slug) {
    if (!LV) return null;
    var m = gradeMap();
    return LV.norm(qs.get('grade')) || LV.norm(m[slug]) || settingsGrade() || LV.norm(m.last) || LV.DEFAULT;
  }
  function saveGrade(slug, grade) {
    var o = readObj(OPTS_KEY) || {}, m = gradeMap(), out = {};
    Object.keys(m).forEach(function (k) { var v = LV.norm(m[k]); if (/^[a-z-]+$/.test(k) && v) out[k] = v; });
    out[slug] = grade; out.last = grade; o.mathGrade = out;
    try { localStorage.setItem(OPTS_KEY, JSON.stringify(o)); } catch (e) {}
  }

  /* ---------- topics ---------- */
  function topicList() { return (window.MAMathTopics && window.MAMathTopics.topics) || []; }
  function topicById(id) { var l = topicList(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }

  /* "[[3/4]]" and "[[1 3/4]]" become stacked fractions; everything else is plain text */
  function fmt(text) {
    var frag = document.createDocumentFragment(), re = /\[\[(?:(\d+) )?(\d+|_)\/(\d+|_)\]\]/g, last = 0, m;
    text = String(text);
    while ((m = re.exec(text))) {
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      var fr = el('span', { class: 'mg-frac' }, [el('span', { text: m[2] === '_' ? '?' : m[2] }), el('span', { text: m[3] === '_' ? '?' : m[3] })]);
      var srt = el('span', { class: 'sr', text: (m[1] ? m[1] + ' and ' : '') + (m[2] === '_' ? '?' : m[2]) + ' over ' + (m[3] === '_' ? '?' : m[3]) });
      fr.setAttribute('aria-hidden', 'true');
      if (m[1]) frag.appendChild(el('span', { class: 'mg-mixed' }, [el('span', { text: m[1], 'aria-hidden': 'true' }), fr, srt]));
      else { frag.appendChild(fr); frag.appendChild(srt); }
      last = re.lastIndex;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    return frag;
  }

  /* A four-choice question with a plain number answer, made by math-engine.js from one topic */
  var PLAIN = /^(\$?)(\d[\d,]*(?:\.\d+)?)( [a-zA-Z²³]+)?$/;
  function numberQuestion(topicIds, rng, grade) {
    if (LV && grade) return gradeQuestion(topicIds, rng, grade);
    var types = [];
    topicIds.forEach(function (id) { var t = topicById(id); if (t) t.types.forEach(function (ty) { if (ty.mc) types.push(ty); }); });
    if (!types.length || !window.MathEngine) return null;
    for (var tries = 0; tries < 30; tries++) {
      var ty = rng.pick(types), p;
      try { p = window.MathEngine.generate(ty.gen, window.MathEngine.makeRng(rng.int(1, 2147483646))); } catch (e) { continue; }
      var q = plainChoices(p, rng, ty.id); if (q) return q;
    }
    return null;
  }
  /* four choices for a math-engine problem with a plain number answer (null when the answer is not a plain number) */
  function plainChoices(p, rng, typeId) {
    {
      var m = PLAIN.exec(String(p.answer)); if (!m) return null;
      var pre = m[1], digits = m[2], unit = m[3] || '', dp = (digits.split('.')[1] || '').length, v = Number(digits.replace(/,/g, '')), step = Math.pow(10, -dp);
      if (dp === 0 && v >= 10 && v % 10 === 0) { var tz = 0; while (v % Math.pow(10, tz + 1) === 0 && Math.pow(10, tz + 1) < v) tz++; step = Math.pow(10, tz); }   // 780 -> wrong answers 770, 790... ; 9,000 -> 8,000, 10,000...
      var comma = digits.indexOf(',') >= 0 || v >= 10000;
      var show = function (x) { var s = x.toFixed(dp), parts = s.split('.'); if (comma || parts[0].length > 3) parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); return pre + parts.join('.') + unit; };
      var cands = [], offs = step > Math.pow(10, -dp) ? [1, -1, 2, -2, 3, -3] : [1, -1, 2, -2, 10, -10, 5, -5, 100, -100, 3, -3, 20, -20];
      offs.forEach(function (o) { var x = Math.round((v + o * step) / step) * step; if (x > 0 && Math.abs(x - v) > step / 2) cands.push(Number(x.toFixed(dp))); });
      if (v >= 10 && dp === 0) { var sw = String(v).split(''); if (sw.length >= 2 && sw[sw.length - 1] !== sw[sw.length - 2]) { var t = sw[sw.length - 1]; sw[sw.length - 1] = sw[sw.length - 2]; sw[sw.length - 2] = t; cands.unshift(Number(sw.join(''))); } }
      var uniq = []; cands.forEach(function (c) { if (uniq.indexOf(c) < 0 && c !== v && c > 0) uniq.push(c); });
      if (uniq.length < 3) return null;
      var near = rng.shuffle(uniq.slice(0, 6)).slice(0, 3);
      var choices = rng.shuffle([v].concat(near)).map(show);
      var text = String(p.text);
      if (/:\s*___\s*$/.test(text)) text = text.replace(/:\s*___\s*$/, '.');          // 'Round 775 to the nearest ten: ___' -> 'Round 775 to the nearest ten.'
      else if (/\?\s*___\s*$/.test(text)) text = text.replace(/\s*___\s*$/, '');      // 'What is the value of the 9 in 795? ___'
      else text = text.replace(/___/g, '?');                                         // '9 × 7 = ___' -> '9 × 7 = ?'
      return { text: text, answer: show(v), value: v, choices: choices, correct: choices.indexOf(show(v)), typeId: typeId };
    }
  }
  /* A question sized to the grade: add/subtract, times, divide and place value are built by math-levels.js;
     the other topics use math-levels.js's small math-engine specs, and the answer must fit the grade. */
  function gradeUsable(grade, id) { return LV.topicOk(grade, id) && (LV.OWN.indexOf(id) >= 0 || LV.specs(grade, id).length > 0); }
  function gradeQuestion(topicIds, rng, grade) {
    var ids = topicIds.filter(function (id) { return gradeUsable(grade, id); });
    if (!ids.length) ids = ['add-subtract'];
    for (var tries = 0; tries < 40; tries++) {
      var id = rng.pick(ids), q;
      if (LV.OWN.indexOf(id) >= 0) q = LV.question(grade, id, rng);
      else {
        var specs = LV.specs(grade, id), k = rng.int(0, specs.length - 1), p;
        try { p = window.MathEngine.generate(specs[k], window.MathEngine.makeRng(rng.int(1, 2147483646))); } catch (e) { continue; }
        if (!LV.fits(grade, p.answer)) continue;
        q = plainChoices(p, rng, id + '.grade-' + k);
      }
      if (q) { q.grade = grade; q.topic = id; return q; }
    }
    var f = LV.question(grade, 'add-subtract', rng); f.grade = grade; f.topic = 'add-subtract'; return f;
  }

  /* ---------- the game shell ---------- */
  function create(cfg) {
    var minT = cfg.fixedTeams || 2, maxT = cfg.fixedTeams || 4;
    var g = {
      cfg: cfg, slug: cfg.slug, teams: Math.max(minT, Math.min(maxT, parseInt(qs.get('teams'), 10) || minT)),
      team: 0, turns: [], scores: [], over: false, waiting: false, topic: null, rng: makeRng(1),
      el: el, fmt: fmt, announce: announce, colors: TEAM_COLORS, numberQuestion: function (ids) { return numberQuestion(ids || g.topicIds(), g.rng, g.grade); }
    };
    var topics = cfg.topics.filter(function (id) { return id === 'mixed' || topicById(id); });
    if (!topics.length) topics = cfg.topics.slice(0, 1);
    var want = qs.get('topic');
    g.topic = topics.indexOf(want) >= 0 ? want : (cfg.defaultTopic && topics.indexOf(cfg.defaultTopic) >= 0 ? cfg.defaultTopic : topics[0]);
    g.grade = startGrade(cfg.slug);
    /* Some games start above Kindergarten (clock and pizza start in grade 1). A K choice there, from ?grade= or a saved pick,
       is moved up to the lowest grade the game has, and a short note on the title screen says so. */
    g.minGrade = LV ? LV.gameMin(cfg.slug) : 'K';
    g.clamped = false;
    if (LV && g.grade && LV.index(g.grade) < LV.index(g.minGrade)) { g.grade = g.minGrade; g.clamped = true; }
    /* the topics that fit the picked grade (Mixed needs at least two) */
    g.shownTopics = function () {
      if (!LV || !g.grade) return topics.slice();
      var fit = topics.filter(function (id) { return id !== 'mixed' && LV.topicOk(g.grade, id, cfg.slug); });
      if (!fit.length) fit = topics.filter(function (id) { return id !== 'mixed'; }).slice(0, 1);
      if (topics.indexOf('mixed') >= 0 && fit.length >= 2) fit.push('mixed');
      return topics.filter(function (id) { return fit.indexOf(id) >= 0; });
    };
    g.topicIds = function () { return g.topic === 'mixed' ? g.shownTopics().filter(function (t) { return t !== 'mixed'; }) : [g.topic]; };
    g.topicTitle = function (id) { if (id === 'mixed') return cfg.mixedLabel || 'Mixed review'; var t = topicById(id); return t ? t.title : id; };
    g.teamName = function (i) { return 'Team ' + (i + 1); };
    g.best = function () { return getBest(cfg.slug); };
    g.lowerIsBetter = cfg.scoreKind !== 'points';
    g.bestText = function (n) { return n === null ? 'none yet' : (g.lowerIsBetter ? n + (n === 1 ? ' turn' : ' turns') : String(n)); };

    /* title screen */
    var chips = $('topicChips');
    function paintTopics() {
      var shown = g.shownTopics();
      if (shown.indexOf(g.topic) < 0) g.topic = cfg.defaultTopic && shown.indexOf(cfg.defaultTopic) >= 0 ? cfg.defaultTopic : shown[0];
      chips.textContent = '';
      shown.forEach(function (id) {
        var b = el('button', { type: 'button', class: 'mg-chip', 'data-topic': id, 'aria-pressed': String(id === g.topic), text: g.topicTitle(id) });
        b.addEventListener('click', function () { g.topic = id; chips.querySelectorAll('.mg-chip').forEach(function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-topic') === id)); }); announce(g.topicTitle(id) + ' picked'); });
        chips.appendChild(b);
      });
    }
    /* grade picker: K and 1-8, above the topics (topics depend on the grade) */
    var topicH = $('topicH');
    if (LV && g.grade && topicH && !$('gradeChips')) {
      var gc = el('div', { class: 'mg-chips mg-grades', id: 'gradeChips', role: 'group', 'aria-labelledby': 'gradeH' });
      LV.GRADES.forEach(function (gr) {
        if (LV.index(gr) < LV.index(g.minGrade)) return;   // this game has no chip for grades it does not have
        var kids = gr === 'K' ? [el('span', { class: 'sr', text: 'Kindergarten' }), el('span', { 'aria-hidden': 'true', text: 'K' })] : [el('span', { class: 'sr', text: 'Grade ' }), gr];
        var b = el('button', { type: 'button', class: 'mg-chip mg-grade', 'data-grade': gr, 'aria-pressed': 'false' }, kids);
        b.addEventListener('click', function () { g.setGrade(gr, true); announce(LV.label(gr) + ' picked'); });
        gc.appendChild(b);
      });
      var pick = el('div', { class: 'mg-grade-pick', id: 'gradePick' }, [el('h2', { class: 'mg-h2', id: 'gradeH', text: 'Pick a grade' }), gc, el('p', { class: 'mg-grade-hint', id: 'gradeHint' }), el('p', { class: 'mg-grade-hint mg-grade-note', id: 'gradeNote', hidden: true })]);
      topicH.parentNode.insertBefore(pick, topicH);
    }
    g.setGrade = function (gr, save) {
      gr = LV && LV.norm(gr); if (!gr) return;
      if (LV.index(gr) < LV.index(g.minGrade)) { gr = g.minGrade; g.clamped = true; } else if (save) g.clamped = false;
      g.grade = gr;
      if (save) saveGrade(cfg.slug, gr);
      var gcs = $('gradeChips');
      if (gcs) gcs.querySelectorAll('.mg-grade').forEach(function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-grade') === gr)); });
      var hint = $('gradeHint'); if (hint) hint.textContent = LV.label(gr) + ': ' + LV.hint(gr, cfg.gradeHint || 'numbers');
      var note = $('gradeNote');
      if (note) { note.hidden = !g.clamped; note.textContent = g.clamped ? 'This game starts at ' + LV.label(g.minGrade) + ', so ' + LV.label(g.minGrade) + ' is picked for you.' : ''; }
      paintTopics();
    };
    if (LV && g.grade) g.setGrade(g.grade, false); else paintTopics();
    function paintTeams() {
      $('teamCount').textContent = g.teams;
      if ($('teamMinus')) $('teamMinus').disabled = g.teams <= minT;
      if ($('teamPlus')) $('teamPlus').disabled = g.teams >= maxT;
    }
    if (cfg.fixedTeams) { ['teamMinus', 'teamPlus'].forEach(function (id) { var b = $(id); if (b) b.remove(); }); var h = document.querySelector('.mg-teams .mg-hint'); if (h) h.textContent = cfg.fixedHint || 'Always two teams'; }
    else {
      $('teamMinus').addEventListener('click', function () { if (g.teams > minT) { g.teams--; paintTeams(); announce(g.teams + ' teams'); } });
      $('teamPlus').addEventListener('click', function () { if (g.teams < maxT) { g.teams++; paintTeams(); announce(g.teams + ' teams'); } });
    }
    paintTeams();
    function paintBest() {
      var n = g.best();
      document.querySelectorAll('[data-mg-best]').forEach(function (p) { p.textContent = ''; p.appendChild(el('span', { class: 'tr', 'aria-hidden': 'true', text: '🏆' })); p.appendChild(document.createTextNode('Class high score: ')); p.appendChild(el('b', { text: g.bestText(n) })); });
    }
    paintBest();
    var art = $('titleArt'); if (art && cfg.titleArt) art.innerHTML = cfg.titleArt;

    /* play screen */
    function paintScores() {
      var bar = $('teamBar'); bar.textContent = '';
      for (var i = 0; i < g.teams; i++) {
        var s = el('div', { class: 'mg-score' + (i === g.team && !g.over ? ' on' : ''), style: '--c:' + TEAM_COLORS[i] }, [el('span', { class: 'dot', 'aria-hidden': 'true' }), g.teamName(i), el('b', { text: String(cfg.scoreShown ? cfg.scoreShown(g, i) : g.scores[i]) })]);
        s.setAttribute('aria-label', g.teamName(i) + ': ' + (cfg.scoreShown ? cfg.scoreShown(g, i) : g.scores[i]) + (cfg.scoreUnit ? ' ' + cfg.scoreUnit : ''));
        bar.appendChild(s);
      }
    }
    function paintBanner() {
      var b = $('turnBanner'); b.style.setProperty('--c', TEAM_COLORS[g.team]);
      b.textContent = g.teamName(g.team) + "'s turn!";
    }
    g.paint = function () { paintScores(); paintBanner(); paintBest(); };

    g.start = function () {
      var seed = parseInt(qs.get('seed'), 10); g.rng = makeRng(seed > 0 ? seed : (Date.now() ^ Math.floor(Math.random() * 1e9)));
      g.team = 0; g.over = false; g.waiting = false; g.turns = []; g.scores = [];
      for (var i = 0; i < g.teams; i++) { g.turns.push(0); g.scores.push(0); }
      $('vPick').hidden = true; $('vPlay').hidden = false; $('win').hidden = true; document.body.setAttribute('data-view', 'play'); sizeStage();
      if (window.MAUsage) MAUsage.track('game', cfg.slug);
      cfg.newGame(g); g.paint(); g.setMsg(''); hideNext(); cfg.newTurn(g);
      announce(g.teamName(0) + "'s turn. " + g.topicTitle(g.topic) + (LV && g.grade ? ', ' + LV.label(g.grade) : '') + '.');
      var focus = document.querySelector('#stage .mg-ans, #stage [data-first]'); if (focus) focus.focus({ preventScroll: true });
    };
    g.setMsg = function (text, miss) { var m = $('mgMsg'); if (!m) return; m.textContent = text; m.classList.toggle('miss', !!miss); };
    function hideNext() { var n = $('nextBtn'); if (n) n.hidden = true; }

    /* The game calls this once per turn. right: did the team get it? gain: points to add (default 1 when right). */
    g.finishTurn = function (right, msg, gain) {
      if (g.over || g.waiting) return;
      g.waiting = true;
      g.turns[g.team]++;
      if (right) g.scores[g.team] += (gain === undefined ? 1 : gain);
      g.setMsg(msg, !right); announce(msg);
      paintScores();
      var res = cfg.checkWin ? cfg.checkWin(g) : (g.scores[g.team] >= cfg.target ? { winners: [g.team], score: g.turns[g.team] } : null);
      if (res) { g.over = true; setTimeout(function () { win(res); }, cfg.winDelay === undefined ? 900 : cfg.winDelay); return; }
      var n = $('nextBtn'); if (n) { n.hidden = false; n.focus({ preventScroll: true }); }
    };
    g.nextTurn = function () {
      if (g.over) return;
      g.waiting = false; hideNext(); g.setMsg('');
      g.team = (g.team + 1) % g.teams;
      g.paint(); cfg.newTurn(g);
      announce(g.teamName(g.team) + "'s turn.");
      var focus = document.querySelector('#stage .mg-ans:not(:disabled), #stage [data-first]'); if (focus) focus.focus({ preventScroll: true });
    };
    function win(res) {
      var old = g.best(), score = res.score, isNew = score > 0 && (old === null || (g.lowerIsBetter ? score < old : score > old));
      if (isNew) setBest(cfg.slug, score);
      var names = res.winners.map(g.teamName);
      $('winTitle').textContent = names.length > 1 ? 'It\'s a tie: ' + names.join(' and ') + '!' : names[0] + ' wins!';
      $('winSub').textContent = cfg.winText ? cfg.winText(g, res) : (names.length > 1 ? 'They won' : 'They won') + ' in ' + score + (score === 1 ? ' turn.' : ' turns.');
      $('winBest').textContent = isNew ? 'New class high score!' : 'Class high score: ' + g.bestText(old);
      paintBest(); paintScores();
      $('win').hidden = false; $('winAgain').focus();
      announce($('winTitle').textContent + ' ' + $('winSub').textContent + ' ' + $('winBest').textContent);
    }
    function toSetup() { $('win').hidden = true; $('vPlay').hidden = true; $('vPick').hidden = false; document.body.setAttribute('data-view', 'pick'); sizeStage(); g.over = true; paintBest(); var s = $('startBtn'); if (s) s.focus({ preventScroll: true }); }
    $('startBtn').addEventListener('click', g.start);
    $('backBtn').addEventListener('click', toSetup);
    $('winAgain').addEventListener('click', g.start);
    $('winSetup').addEventListener('click', toSetup);
    if ($('nextBtn')) $('nextBtn').addEventListener('click', g.nextTurn);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('win').hidden) toSetup(); });
    window.MAMathGameNow = g;
    sizeStage();
    window.addEventListener('resize', sizeStage);
    if (qs.get('start') === '1') g.start();
    return g;
  }

  /* Four answer buttons. onPick(index, isRight) is called once. */
  function answers(box, q, onPick) {
    box.textContent = ''; window.MAMathGames.current = q;
    q.choices.forEach(function (c, i) {
      var b = el('button', { type: 'button', class: 'mg-ans', 'data-i': String(i) }); b.appendChild(fmt(c));
      b.addEventListener('click', function () {
        if (box.getAttribute('data-done')) return; box.setAttribute('data-done', '1');
        box.querySelectorAll('.mg-ans').forEach(function (x, j) { x.disabled = true; if (j === q.correct) x.classList.add('right'); });
        b.classList.add('picked');
        onPick(i, i === q.correct);
      });
      box.appendChild(b);
    });
    box.removeAttribute('data-done');
  }

  window.MAMathGames = { create: create, gradeQuestion: gradeQuestion, startGrade: startGrade, answers: answers, numberQuestion: numberQuestion, makeRng: makeRng, topicById: topicById, fmt: fmt, el: el, getBest: getBest, BEST_KEY: BEST_KEY, TEAM_COLORS: TEAM_COLORS };
})();

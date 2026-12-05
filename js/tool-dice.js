/* Dice: d4 to d20, custom sides or custom faces, 1 to 8 dice, a color for every die, and a Teams mode where each team rolls its own colored dice.
   Settings are kept in localStorage (ma:dice:v1); rolls are not. For tests: ?seed=N makes rolls repeatable and window.MADice exposes the state
   (MADice.fast = true makes the roll animation almost instant). */
(function () {
  'use strict';
  var $ = MATools.$, KEY = 'ma:dice:v1', MAXD = 8, MAXT = 6;
  var COLORS = [['Red', '#D64531'], ['Orange', '#E8821C'], ['Yellow', '#EDBE1C'], ['Green', '#2E9E55'], ['Teal', '#0E8A8F'], ['Blue', '#2F6BDC'], ['Purple', '#7A4FC2'], ['Pink', '#D6498E']];
  var HEX = COLORS.map(function (c) { return c[1]; });
  var KINDS = ['4', '6', '8', '10', '12', '20', 'custom'];
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  var rng = Math.random, pendingRolls = 0;
  var reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function seed(n) { var a = (n >>> 0) || 1; rng = function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var m = /[?&]seed=(\d+)/.exec(location.search); if (m) seed(+m[1]);

  function fresh() {
    var teams = []; for (var i = 0; i < MAXT; i++) teams.push({ name: 'Team ' + (i + 1), color: HEX[[0, 5, 3, 2, 6, 1][i]] });
    return { v: 1, mode: 'free', kind: '6', cmode: 'nums', sides: 6, list: '0,1,2,3,4,5,6,7,8,9', count: 2, colors: [HEX[5], HEX[0], HEX[3], HEX[2], HEX[6], HEX[1], HEX[4], HEX[7]], nt: 2, teams: teams, hist: false, dots: false };
  }
  function hexOk(c, d) { return typeof c === 'string' && HEX.indexOf(c) >= 0 ? c : d; }
  function load() {
    var s = fresh(), r = null;
    try { r = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { r = null; }
    if (!r || typeof r !== 'object') return s;
    if (r.mode === 'teams') s.mode = 'teams';
    if (KINDS.indexOf(String(r.kind)) >= 0) s.kind = String(r.kind);
    if (r.cmode === 'vals') s.cmode = 'vals';
    s.sides = Math.max(2, Math.min(100, Math.round(+r.sides) || 6));
    if (typeof r.list === 'string') s.list = r.list.slice(0, 400);
    s.count = Math.max(1, Math.min(MAXD, Math.round(+r.count) || 2));
    s.nt = Math.max(2, Math.min(MAXT, Math.round(+r.nt) || 2));
    if (Array.isArray(r.colors)) s.colors = s.colors.map(function (d, i) { return hexOk(r.colors[i], d); });
    if (Array.isArray(r.teams)) s.teams = s.teams.map(function (t, i) { var o = r.teams[i] || {}; return { name: typeof o.name === 'string' && o.name.trim() ? o.name.replace(/\s+/g, ' ').trim().slice(0, 20) : t.name, color: hexOk(o.color, t.color) }; });
    s.hist = !!r.hist; s.dots = !!r.dots; return s;
  }
  var S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage blocked: still works */ } }
  /* Console switch edit-dice (Premium / Off): your own faces (Custom die) and the team names. Without the accounts scripts nothing is blocked. */
  function blk(show) { return !!(window.MAFeatures && MAFeatures.blocked && MAFeatures.blocked('edit-dice', show)); }
  ['#cNums', '#cVals', '#cSides', '#cList', '#quickFaces'].forEach(function (q) { var e = document.querySelector(q); if (e) { e.setAttribute('data-ma-edit', 'edit-dice'); e.setAttribute('data-ma-edit-badge', 'no'); } });
  var customDie = document.querySelector('#kinds [data-k="custom"]'); if (customDie) customDie.setAttribute('data-ma-edit', 'edit-dice');
  function lum(hex) { var c = [1, 3, 5].map(function (k) { var v = parseInt(hex.substr(k, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
  function textOn(hex) { var l = lum(hex); return (1.05 / (l + .05)) >= (l + .05) / (lum('#26243A') + .05) ? '#FFFFFF' : '#26243A'; }
  function colorName(hex) { for (var i = 0; i < COLORS.length; i++) if (COLORS[i][1] === hex) return COLORS[i][0]; return 'colored'; }

  /* ---- faces ---- */
  var listHint = false;
  function faces() {
    var out = [], i;
    if (S.kind !== 'custom') { for (i = 1; i <= +S.kind; i++) out.push(String(i)); listHint = false; return out; }
    if (S.cmode === 'nums') { for (i = 1; i <= S.sides; i++) out.push(String(i)); listHint = false; return out; }
    out = S.list.split(/[,\n;]+/).map(function (x) { return x.replace(/\s+/g, ' ').trim().slice(0, 12); }).filter(function (x) { return x !== ''; }).slice(0, 100);
    listHint = out.length < 2; if (listHint) { out = ['1', '2', '3', '4', '5', '6']; }
    return out;
  }
  function numeric(vals) { return vals.length > 0 && vals.every(function (v) { return v !== null && /^-?\d+(\.\d+)?$/.test(v); }); }
  function sum(vals) { return Math.round(vals.reduce(function (a, v) { return a + parseFloat(v); }, 0) * 1000) / 1000; }
  function words(vals) { return numeric(vals) ? (vals.length > 1 ? vals.join(' + ') + ' = ' + sum(vals) : String(vals[0])) : vals.join(' · '); }

  /* ---- state of rolls ---- */
  var V = { free: [], teams: [] }, last = [], history = [], rolling = {};
  function ensure() {
    while (V.free.length < S.count) V.free.push(null); V.free.length = S.count;
    for (var t = 0; t < MAXT; t++) { V.teams[t] = V.teams[t] || []; while (V.teams[t].length < S.count) V.teams[t].push(null); V.teams[t].length = S.count; }
  }

  /* ---- drawing dice ---- */
  function faceHTML(v) {
    if (v === null) return '?';
    if (S.dots && S.kind === '6' && PIPS[v]) { var h = '<span class="dc-pips">', i; for (i = 0; i < 9; i++) h += PIPS[v].indexOf(i) >= 0 ? '<i></i>' : '<b></b>'; return h + '</span>'; }
    return null;
  }
  function setFace(btn, v) {
    var html = faceHTML(v), el = btn.firstChild;
    el.className = 'dc-face';
    if (html !== null && v !== null) { el.innerHTML = html; el.style.fontSize = ''; return; }
    el.textContent = v === null ? '?' : v;
    var L = String(v === null ? '?' : v).length; el.style.fontSize = 'calc(var(--d) * ' + (L <= 1 ? .56 : L === 2 ? .46 : L === 3 ? .34 : L <= 5 ? .26 : .17) + ')';
  }
  function mkDie(group, i, color) {
    var cell = document.createElement('div'); cell.className = 'dc-cell';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'dc-die'; b.style.background = color; b.style.color = textOn(color); b.dataset.group = group; b.dataset.i = i;
    b.appendChild(document.createElement('span')); cell.appendChild(b);
    var sw = document.createElement('button'); sw.type = 'button'; sw.className = 'dc-sw'; sw.dataset.group = group; sw.dataset.i = i; sw.style.background = color; sw.innerHTML = '<span>Color</span>';
    sw.setAttribute('aria-label', 'Change color of die ' + (i + 1) + ' (now ' + colorName(color) + ')');
    if (group !== 'free') sw.hidden = true;
    cell.appendChild(sw); return cell;
  }
  function fitDice(area, n) {
    var W = area.clientWidth - 6, H = area.clientHeight - 4, g = Math.max(8, Math.min(18, W * .02)), swH = area.parentNode.id === 'free' ? 54 : 0, best = 40, c;
    if (W < 20 || H < 20) return;
    for (c = 1; c <= n; c++) { var r = Math.ceil(n / c), d = Math.min((W - (c - 1) * g) / c, (H - r * swH - (r - 1) * g) / r); if (d > best) best = d; }
    area.style.setProperty('--d', Math.floor(Math.min(best, 260)) + 'px'); area.style.setProperty('--g', g + 'px');
  }
  function freeColor(i) { return S.colors[i % S.colors.length]; }
  function drawFree() {
    var box = $('#dice'); box.textContent = '';
    for (var i = 0; i < S.count; i++) { var c = mkDie('free', i, freeColor(i)); box.appendChild(c); setFace(c.firstChild, V.free[i]); labelDie(c.firstChild, 'free', i); }
    fitDice($('#area'), S.count); showTotal('free');
  }
  function labelDie(btn, group, i) { var v = group === 'free' ? V.free[i] : V.teams[+group][i]; var who = group === 'free' ? 'Die ' + (i + 1) : S.teams[+group].name + ', die ' + (i + 1); btn.setAttribute('aria-label', who + ', ' + (v === null ? 'not rolled yet' : 'shows ' + v) + '. Tap to roll it.'); }
  function drawTeams() {
    var box = $('#teams'); box.textContent = ''; box.dataset.n = S.nt;
    for (var t = 0; t < S.nt; t++) {
      var card = document.createElement('div'); card.className = 'dc-team'; card.dataset.t = t; card.style.setProperty('--tc', S.teams[t].color); card.style.setProperty('--tt', textOn(S.teams[t].color));
      var head = document.createElement('div'); head.className = 'dc-thead';
      var inp = document.createElement('input'); inp.className = 'dc-tname'; inp.type = 'text'; inp.maxLength = 20; inp.value = S.teams[t].name; inp.setAttribute('aria-label', 'Team ' + (t + 1) + ' name'); inp.dataset.t = t; head.appendChild(inp);
      var sw = document.createElement('button'); sw.type = 'button'; sw.className = 'dc-sw dc-tsw'; sw.dataset.group = 't'; sw.dataset.t = t; sw.style.background = S.teams[t].color; sw.innerHTML = '<span>Color</span>'; sw.setAttribute('aria-label', S.teams[t].name + ' color (now ' + colorName(S.teams[t].color) + ')'); head.appendChild(sw);
      card.appendChild(head);
      var area = document.createElement('div'); area.className = 'dc-area dc-tarea'; var dd = document.createElement('div'); dd.className = 'dc-dice'; area.appendChild(dd); card.appendChild(area);
      for (var i = 0; i < S.count; i++) { var c = mkDie(String(t), i, S.teams[t].color); dd.appendChild(c); setFace(c.firstChild, V.teams[t][i]); labelDie(c.firstChild, String(t), i); }
      var tot = document.createElement('div'); tot.className = 'dc-total dc-ttotal'; tot.id = 'tt' + t; tot.setAttribute('aria-live', 'polite'); card.appendChild(tot);
      var rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tbtn dc-troll'; rb.dataset.t = t; rb.textContent = 'Roll'; rb.setAttribute('aria-label', 'Roll for ' + S.teams[t].name); card.appendChild(rb);
      box.appendChild(card);
    }
    fitAll(); requestAnimationFrame(fitAll); for (t = 0; t < S.nt; t++) showTotal(String(t));
  }
  function fitAll() { if (S.mode === 'free') fitDice($('#area'), S.count); else $('#teams').querySelectorAll('.dc-tarea').forEach(function (a) { fitDice(a, S.count); }); }
  function showTotal(group) {
    var el = group === 'free' ? $('#total') : $('#tt' + group); if (!el) return;
    var vals = group === 'free' ? V.free : V.teams[+group];
    if (vals.some(function (v) { return v === null; })) { el.textContent = group === 'free' ? 'Tap a die or press Roll' : 'Press Roll'; el.classList.remove('has'); return; }
    el.classList.add('has');
    var main = numeric(vals) ? 'Total <b>' + sum(vals) + '</b>' : '<b>' + vals.join(' · ') + '</b>';
    var sub = numeric(vals) && vals.length > 1 ? '<span class="dc-eq">' + vals.join(' + ') + '</span>' : '';
    var prev = group === 'free' ? '' : (last[+group] ? '<span class="dc-last">Last roll: ' + last[+group] + '</span>' : '');
    el.innerHTML = main + sub + prev;
  }

  /* ---- rolling ---- */
  function rollGroup(group, only) {
    var key = group, vals = group === 'free' ? V.free : V.teams[+group];
    if (rolling[key]) return;
    var f = faces(), n = vals.length, dur = MADice.fast ? 60 : reduced.matches ? 300 : 900, stag = MADice.fast ? 10 : reduced.matches ? 0 : 110;
    var idx = []; if (only === undefined) { for (var i = 0; i < n; i++) idx.push(i); } else idx.push(only);
    if (group !== 'free' && vals.every(function (v) { return v !== null; })) last[+group] = numeric(vals) ? String(sum(vals)) : vals.join(' · ');
    idx.forEach(function (i) { vals[i] = f[Math.floor(rng() * f.length)]; });
    rolling[key] = true; pendingRolls++;
    var root = group === 'free' ? $('#dice') : $('#teams').querySelector('.dc-team[data-t="' + group + '"] .dc-dice');
    var btns = root ? Array.prototype.slice.call(root.querySelectorAll('.dc-die')) : [], done = 0;
    var t0 = Date.now(), timer = setInterval(function () {
      idx.forEach(function (i) { var b = btns[i]; if (b && !b.dataset.settled) setFace(b, f[Math.floor(Math.random() * f.length)]); });
    }, 70);
    idx.forEach(function (i, k) {
      var b = btns[i]; if (b) { b.classList.add('rolling'); delete b.dataset.settled; }
      setTimeout(function () {
        if (b) { b.dataset.settled = '1'; b.classList.remove('rolling'); b.classList.add('landed'); setFace(b, vals[i]); labelDie(b, group, i); setTimeout(function () { b.classList.remove('landed'); }, 400); }
        if (++done === idx.length) { clearInterval(timer); rolling[key] = false; pendingRolls--; finish(group, vals); }
      }, dur + k * stag);
    });
    if (!btns.length) { clearInterval(timer); rolling[key] = false; pendingRolls--; }
    setBusy();
  }
  function setBusy() { var b = Object.keys(rolling).some(function (k) { return rolling[k]; }); $('#rollBtn').disabled = !!rolling.free; document.querySelectorAll('.dc-troll').forEach(function (x) { x.disabled = !!rolling[x.dataset.t]; }); return b; }
  function finish(group, vals) {
    setBusy(); showTotal(group);
    var who = group === 'free' ? '' : S.teams[+group].name + ': ';
    history.unshift(who + words(vals)); history = history.slice(0, 12); drawHist();
    MATools.announce(who + 'rolled ' + words(vals));
    MADice.lastRoll = vals.slice(); MADice.lastGroup = group;
  }
  function drawHist() {
    var ol = $('#hist'); ol.hidden = !S.hist; ol.textContent = '';
    if (!S.hist) return;
    if (!history.length) { var e = document.createElement('li'); e.className = 'empty'; e.textContent = 'No rolls yet'; ol.appendChild(e); return; }
    history.forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ol.appendChild(li); });
  }

  /* ---- color picker ---- */
  var palFor = null;
  function openPal(sw) {
    var pal = $('#pal'); if (palFor === sw && !pal.hidden) { closePal(); return; }
    palFor = sw; pal.textContent = '';
    var cur = sw.dataset.group === 't' ? S.teams[+sw.dataset.t].color : freeColor(+sw.dataset.i);
    COLORS.forEach(function (c) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'dc-pc'; b.style.background = c[1]; b.dataset.c = c[1]; b.setAttribute('aria-label', c[0]); b.setAttribute('aria-pressed', c[1] === cur);
      if (c[1] === cur) b.textContent = '✓'; b.style.color = textOn(c[1]); pal.appendChild(b);
    });
    pal.hidden = false;
    var st = $('.dc-stage').getBoundingClientRect(), r = sw.getBoundingClientRect(), pw = pal.offsetWidth, ph = pal.offsetHeight;
    var x = Math.max(8, Math.min(st.width - pw - 8, r.left - st.left + r.width / 2 - pw / 2)), y = r.top - st.top - ph - 8; if (y < 8) y = r.bottom - st.top + 8;
    pal.style.left = x + 'px'; pal.style.top = y + 'px';
    pal.firstChild.focus();
  }
  function closePal() { var pal = $('#pal'); if (pal.hidden) return; pal.hidden = true; var f = palFor; palFor = null; if (f && document.body.contains(f)) f.focus(); }
  $('#pal').addEventListener('click', function (e) {
    var b = e.target.closest('.dc-pc'); if (!b || !palFor) return; var c = b.dataset.c, sw = palFor;
    if (sw.dataset.group === 't') S.teams[+sw.dataset.t].color = c; else S.colors[+sw.dataset.i] = c;
    save(); palFor = null; $('#pal').hidden = true; render(sw.dataset.group === 't' ? 't' + sw.dataset.t : 'f' + sw.dataset.i);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePal(); });
  document.addEventListener('pointerdown', function (e) { if (!$('#pal').hidden && !e.target.closest('#pal') && !e.target.closest('.dc-sw')) closePal(); });

  /* ---- rendering the page ---- */
  function render(refocus) {
    ensure(); var teams = S.mode === 'teams';
    $('#free').hidden = teams; $('#teams').hidden = !teams;
    $('#modeFree').setAttribute('aria-pressed', !teams); $('#modeTeams').setAttribute('aria-pressed', teams);
    $('#teamCount').hidden = !teams; $('#tOut').textContent = S.nt; $('#tDown').disabled = S.nt <= 2; $('#tUp').disabled = S.nt >= MAXT;
    $('#nOut').textContent = S.count; $('#nDown').disabled = S.count <= 1; $('#nUp').disabled = S.count >= MAXD;
    $('#countLab').textContent = teams ? 'Dice per team' : 'How many dice';
    KINDS.forEach(function (k) { var b = document.querySelector('#kinds [data-k="' + k + '"]'); b.setAttribute('aria-pressed', S.kind === k); });
    var cu = S.kind === 'custom'; $('#custom').hidden = !cu;
    $('#cNums').setAttribute('aria-pressed', S.cmode === 'nums'); $('#cVals').setAttribute('aria-pressed', S.cmode === 'vals');
    $('#sidesWrap').hidden = S.cmode !== 'nums'; $('#valsWrap').hidden = S.cmode !== 'vals'; $('#quickFaces').hidden = S.cmode !== 'vals';
    if (document.activeElement !== $('#cSides')) $('#cSides').value = S.sides; if (document.activeElement !== $('#cList')) $('#cList').value = S.list;
    faces(); $('#cList').classList.toggle('bad', listHint && S.cmode === 'vals' && cu);
    $('#dotsOpt').hidden = S.kind !== '6'; $('#dotsOpt').setAttribute('aria-pressed', S.dots); $('#histOpt').setAttribute('aria-pressed', S.hist);
    if (teams) drawTeams(); else drawFree(); drawHist(); setBusy();
    if (refocus) { var el = null; if (refocus.charAt(0) === 'f') el = document.querySelector('#dice .dc-sw[data-i="' + refocus.slice(1) + '"]'); else if (refocus.charAt(0) === 't') el = document.querySelector('.dc-tsw[data-t="' + refocus.slice(1) + '"]'); if (el) el.focus(); }
  }
  function resetRolls() { V.free = []; V.teams = []; last = []; history = []; ensure(); }

  /* ---- events ---- */
  $('#rollBtn').addEventListener('click', function () { rollGroup('free'); });
  $('#dice').addEventListener('click', function (e) {
    var sw = e.target.closest('.dc-sw'); if (sw) { openPal(sw); return; }
    var d = e.target.closest('.dc-die'); if (d) rollGroup('free', +d.dataset.i);
  });
  $('#teams').addEventListener('click', function (e) {
    var sw = e.target.closest('.dc-sw'); if (sw) { openPal(sw); return; }
    var r = e.target.closest('.dc-troll'); if (r) { rollGroup(r.dataset.t); return; }
    var d = e.target.closest('.dc-die'); if (d) rollGroup(d.dataset.group, +d.dataset.i);
  });
  $('#teams').addEventListener('input', function (e) { var i = e.target.closest('.dc-tname'); if (!i || blk(false)) return; var t = +i.dataset.t; S.teams[t].name = i.value.replace(/\s+/g, ' ').slice(0, 20) || 'Team ' + (t + 1); save(); });
  $('#teams').addEventListener('change', function (e) { var i = e.target.closest('.dc-tname'); if (!i) return; if (blk(true)) { render(); return; } var t = +i.dataset.t; i.value = S.teams[t].name = i.value.replace(/\s+/g, ' ').trim().slice(0, 20) || 'Team ' + (t + 1); save(); });
  $('#teams').addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.classList.contains('dc-tname')) e.target.blur(); });
  $('#modeFree').addEventListener('click', function () { S.mode = 'free'; save(); render(); });
  $('#modeTeams').addEventListener('click', function () { S.mode = 'teams'; save(); render(); });
  $('#kinds').addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (!b) return; if (b.dataset.k === 'custom' && blk(true)) return; S.kind = b.dataset.k; save(); resetRolls(); render(); });
  $('#cNums').addEventListener('click', function () { if (blk(true)) return; S.cmode = 'nums'; save(); resetRolls(); render(); });
  $('#cVals').addEventListener('click', function () { if (blk(true)) return; S.cmode = 'vals'; save(); resetRolls(); render(); });
  $('#cSides').addEventListener('change', function () { if (blk(true)) { this.value = S.sides; return; } S.sides = Math.max(2, Math.min(100, Math.round(+this.value) || 6)); this.value = S.sides; save(); resetRolls(); render(); });
  $('#cList').addEventListener('change', function () { if (blk(true)) { this.value = S.list; return; } S.list = this.value.slice(0, 400); save(); resetRolls(); render(); });
  $('#cList').addEventListener('input', function () { if (blk(false)) return; S.list = this.value.slice(0, 400); save(); faces(); this.classList.toggle('bad', listHint); });
  $('#quickFaces').addEventListener('click', function (e) { var b = e.target.closest('[data-q]'); if (!b) return; if (blk(true)) return; S.list = b.dataset.q; save(); resetRolls(); render(); });
  function step(btn, fn) { $(btn).addEventListener('click', function () { fn(); save(); resetRolls(); render(); }); }
  step('#nDown', function () { S.count = Math.max(1, S.count - 1); }); step('#nUp', function () { S.count = Math.min(MAXD, S.count + 1); });
  $('#tDown').addEventListener('click', function () { S.nt = Math.max(2, S.nt - 1); save(); render(); }); $('#tUp').addEventListener('click', function () { S.nt = Math.min(MAXT, S.nt + 1); save(); render(); });
  $('#dotsOpt').addEventListener('click', function () { S.dots = !S.dots; save(); render(); });
  $('#histOpt').addEventListener('click', function () { S.hist = !S.hist; save(); render(); });
  $('#resetBtn').addEventListener('click', function () { var keep = S.hist; S = fresh(); S.hist = keep; save(); resetRolls(); render(); MATools.announce('Dice reset'); });
  if (window.ResizeObserver) new ResizeObserver(function () { fitAll(); }).observe($('#main2')); else window.addEventListener('resize', fitAll);
  window.addEventListener('load', fitAll); setTimeout(fitAll, 120);

  window.MADice = { fast: false, seed: seed, lastRoll: null, lastGroup: null,
    get rolling() { return Object.keys(rolling).some(function (k) { return rolling[k]; }); },
    get state() { return JSON.parse(JSON.stringify(S)); }, get faces() { return faces(); },
    get values() { return V.free.slice(); }, teamValues: function (t) { return V.teams[t].slice(); },
    get history() { return history.slice(); }, roll: function (g) { rollGroup(g === undefined ? 'free' : String(g)); } };
  ensure(); render();
})();

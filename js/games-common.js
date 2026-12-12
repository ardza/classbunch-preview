/* Shared helpers for classroom Games: unit lists live in js/games-data.js and in this browser
   (localStorage key "ma:games:v1", same as Matching). When the teacher is signed in, that key is saved to the account so it follows them.
   Per-game options (timer, team count, …) are stored in "ma:games:opts:v1" so Matching's own fields stay intact. */
(function () {
  'use strict';
  var KEY = 'ma:games:v1', OPTS = 'ma:games:opts:v1';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function h(tag, attrs) {
    var e = document.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v === false || v == null) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i]; if (c == null || c === false) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) e.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
      else e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return e;
  }
  var params = new URLSearchParams(location.search);
  var seedN = params.has('seed') ? (parseInt(params.get('seed'), 10) || 1) : 0;
  function rand() {
    if (seedN) { seedN = (seedN + 0x6D2B79F5) | 0; var t = Math.imul(seedN ^ (seedN >>> 15), 1 | seedN); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    if (window.crypto && crypto.getRandomValues) { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; }
    return Math.random();
  }
  function shuffle(arr) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function announce(m) { var a = $('#announce'); if (a) a.textContent = m; }
  function fmtSec(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60), r = s % 60; return m + ':' + (r < 10 ? '0' : '') + r; }
  function sizeStage() { var hd = $('#siteHeader'); document.documentElement.style.setProperty('--hdrh', (hd ? hd.offsetHeight : 64) + 'px'); }

  var DEFAULTS = (window.MAGamesData || []).map(function (u) { return { id: u.id, name: u.name, icon: u.icon || '📚', pairs: u.pairs.map(function (p) { return [p[0], p[1]]; }), builtin: true }; });
  var RETIRED = {}; (window.MAGamesRetired || []).forEach(function (id) { RETIRED[id] = 1; });
  var OLD_NAMES = { 'states-all': ['States & Capitals: all 50'] };
  var MAXU = 40, MAXP = 200;
  var TEAMS = [['Red', '#C62828'], ['Blue', '#1E5BC6'], ['Green', '#2E7D32'], ['Purple', '#7B3FA8']];
  var UC = ['#0E6F78', '#B83A25', '#5B3FA8', '#2E7D32', '#1E5BC6', '#A15C00'];

  function cleanPairs(ps) {
    var out = []; (Array.isArray(ps) ? ps : []).forEach(function (p) {
      if (!Array.isArray(p) || out.length >= MAXP) return;
      var a = String(p[0] == null ? '' : p[0]).trim().slice(0, 80), b = String(p[1] == null ? '' : p[1]).trim().slice(0, 160); if (a && b) out.push([a, b]);
    }); return out;
  }
  function migrateName(u) {
    var d = DEFAULTS.filter(function (x) { return x.id === u.id; })[0], old = OLD_NAMES[u.id];
    if (u.builtin && d && old && old.indexOf(u.name) >= 0) u.name = d.name;
    return u;
  }
  function loadUnits() {
    var raw = null; try { raw = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    var S = { units: [], deleted: [] };
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.deleted)) S.deleted = raw.deleted.filter(function (x) { return typeof x === 'string' && !RETIRED[x]; });
      (Array.isArray(raw.units) ? raw.units : []).slice(0, MAXU).forEach(function (u) {
        if (!u || typeof u.id !== 'string' || typeof u.name !== 'string') return;
        if (RETIRED[u.id]) return;
        S.units.push(migrateName({ id: u.id.slice(0, 40), name: u.name.trim().slice(0, 60) || 'My unit', icon: typeof u.icon === 'string' ? u.icon.slice(0, 8) : '📚', pairs: cleanPairs(u.pairs), builtin: !!u.builtin && DEFAULTS.some(function (d) { return d.id === u.id; }) }));
      });
    }
    var have = {}; S.units.forEach(function (u) { have[u.id] = 1; });
    var missing = DEFAULTS.filter(function (d) { return !have[d.id] && S.deleted.indexOf(d.id) < 0; }).map(function (d) { return { id: d.id, name: d.name, icon: d.icon, pairs: d.pairs.map(function (p) { return p.slice(); }), builtin: true }; });
    S.units = missing.concat(S.units); if (!raw) S.units = missing;
    return S;
  }
  var pack = loadUnits();
  /* Unit editing is Premium (switch "unit-editing"; admins and Premium plans always may). Pages without the account scripts
     (window.MAFeatures / window.MASwitches) are not gated. A switch that is Off blocks it for everybody. Returns true when blocked;
     with showDialog it opens the Premium dialog for a locked person. */
  function editBlocked(showDialog) {
    var F = window.MAFeatures, Sw = window.MASwitches;
    if (Sw && typeof Sw.isOff === 'function' && Sw.isOff('unit-editing')) return true;
    if (Sw && typeof Sw.isSoon === 'function' && Sw.isSoon('unit-editing')) { if (showDialog && typeof Sw.showSoon === 'function') Sw.showSoon('unit-editing'); return true; }
    if (F && typeof F.locked === 'function' && F.locked('unit-editing')) { if (showDialog && typeof F.showModal === 'function') F.showModal('unit-editing'); return true; }
    return false;
  }
  /* ?edit=1 while the plan check is still out: a short "Checking your plan…" note instead of the picker (no picker flash).
     stuck: the check has taken about 10s or failed and is being retried, so say so and offer a way back to the games. */
  function planWait(on, stuck) {
    var note = document.getElementById('gxPlanWait'), pick = document.getElementById('vPick');
    if (!on) { if (note) note.remove(); return; }
    ['vPick', 'vPlay', 'vEdit'].forEach(function (id) { var v = document.getElementById(id); if (v) v.hidden = true; });
    document.body.setAttribute('data-view', 'checking');
    if (!note && pick) { note = h('div', { id: 'gxPlanWait', class: 'gx-plan-wait', role: 'status' }); pick.parentNode.insertBefore(note, pick); }
    if (!note || note.getAttribute('data-stuck') === String(!!stuck)) return;
    note.setAttribute('data-stuck', String(!!stuck)); note.textContent = '';
    note.appendChild(h('p', { class: 'gx-plan-msg', text: stuck ? 'We could not check your plan yet. Still trying\u2026' : 'Checking your plan\u2026' }));
    if (stuck) note.appendChild(h('a', { class: 'tbtn gx-plan-back', href: '../', text: 'Back to games' }));
  }
  /* ?edit=1 opens the editor while the page is still loading, before the sign-in check is back. With a remembered sign-in that
     allows editing, open now (and close again if the answer comes back different). Otherwise show a short "Checking your plan" note, wait for the answer,
     then open the editor or show the picker and the Premium dialog. Free and signed-out people still get the dialog; saving is blocked either way. */
  /* openEditLink checks the lock itself before every show('edit') (Y1, premium-bypass hunt): when blocked it stays on the picker
     and shows the Premium dialog. show() keeps its own check too, so a change to either one alone cannot open the editor. */
  function openEditLink(show) {
    var A = window.MAAccounts;
    document.documentElement.classList.remove('gx-edit-link');   /* set by theme.js so the picker cannot flash before this runs */
    if (!A || typeof A.whenReady !== 'function' || !A.pending) { if (editBlocked(true)) { show('pick'); return; } show('edit'); return; }
    if (!editBlocked(false)) { show('edit'); A.whenReady().then(function () { if (editBlocked(false)) { show('pick'); editBlocked(true); } }); return; }
    /* wait as long as it takes: about 10s in, or if the check came back unanswered (a remembered sign-in the server has not
       confirmed yet), say we are still trying; the editor or the Premium dialog only comes once the server has answered */
    planWait(true);
    var finished = false, timer = setTimeout(function () { if (!finished) planWait(true, true); }, 10000);
    var finish = function () {
      if (finished) return; finished = true; clearTimeout(timer); window.removeEventListener('ma-acc-state', check); planWait(false);
      if (editBlocked(true)) { show('pick'); return; } show('edit');
    };
    var check = function () { if (A.pending) return; if (A.confirmed === false && A.user) { planWait(true, true); return; } finish(); };
    window.addEventListener('ma-acc-state', check);
    A.whenReady().then(check, check);
  }
  function writeUnits() {
    if (editBlocked(false)) return false;
    var raw = {}; try { raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { raw = {}; }
    raw.v = 1; raw.units = pack.units; raw.deleted = pack.deleted;
    try { localStorage.setItem(KEY, JSON.stringify(raw)); } catch (e) { return false; }
    return true;
  }
  function unitById(id) { return pack.units.filter(function (u) { return u.id === id; })[0]; }
  function newId() { return 'u' + Date.now().toString(36) + Math.floor(rand() * 1e4).toString(36); }
  function loadOpts() { try { var o = JSON.parse(localStorage.getItem(OPTS) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function saveOpts(partial) {
    var o = loadOpts(); Object.keys(partial).forEach(function (k) { o[k] = partial[k]; });
    try { localStorage.setItem(OPTS, JSON.stringify(o)); } catch (e) {}
  }

  function parseLines(text) {
    var pairs = [], bad = [];
    String(text).split(/\r?\n/).forEach(function (line, k) {
      var t = line.trim(); if (!t) return; var a, b, m;
      if (t.indexOf('|') >= 0) { m = t.indexOf('|'); a = t.slice(0, m); b = t.slice(m + 1); }
      else if (t.indexOf('\t') >= 0) { m = t.indexOf('\t'); a = t.slice(0, m); b = t.slice(m + 1); }
      else if ((m = t.search(/\s[=–—-]\s/)) >= 0) { a = t.slice(0, m); b = t.slice(m + 3); }
      else { bad.push(k + 1); return; }
      a = a.trim(); b = b.trim(); if (!a || !b) { bad.push(k + 1); return; } pairs.push([a.slice(0, 80), b.slice(0, 160)]);
    });
    return { pairs: pairs.slice(0, MAXP), bad: bad, over: pairs.length > MAXP };
  }
  function pairsText(u) { return u.pairs.map(function (p) { return p[0] + ' | ' + p[1]; }).join('\n'); }

  /* Words to guess. States & Capitals: both the state and the capital are playable words. */
  function deck(u, bothSides) {
    var d = [];
    (u.pairs || []).forEach(function (p) {
      d.push({ word: p[0], hint: p[1] });
      if (bothSides || u.id === 'states-all') d.push({ word: p[1], hint: p[0] });
    });
    return d;
  }

  function renderUnitGrid(el, opts) {
    opts = opts || {};
    var min = opts.minPairs == null ? 1 : opts.minPairs;
    el.textContent = '';
    pack.units.forEach(function (u, i) {
      var ok = u.pairs.length >= min;
      el.append(h('button', { type: 'button', class: 'mt-unit', 'data-unit': u.id, style: '--uc:' + UC[i % UC.length], disabled: !ok, onclick: function () { if (ok && opts.onPick) opts.onPick(u.id); } },
        h('span', { class: 'ui', 'aria-hidden': 'true', text: u.icon || '📚' }), h('span', { class: 'un', text: u.name }),
        h('span', { class: 'uc', text: ok ? u.pairs.length + ' pairs' : 'Add at least ' + min + (min === 1 ? ' pair' : ' pairs') + ' to play' })));
    });
    el.append(h('button', { type: 'button', class: 'mt-unit mt-new', id: 'createUnit', onclick: function () { if (opts.onCreate) opts.onCreate(); } },
      h('span', { class: 'ui', 'aria-hidden': 'true', text: '✏️' }), h('span', { class: 'un', text: 'Create your own' }), h('span', { class: 'uc', text: 'Make a custom unit' })));
  }

  function renderTeamBar(el, teams, turn, student) {
    el.textContent = '';
    if ((!teams || !teams.length) && student) {   // No teams: the student whose turn it is
      el.hidden = false;
      el.append(h('div', { class: 'mt-team on mt-student', style: '--tc:#0B2559', 'data-student': student, title: student + "'s turn" }, h('span', { class: 'tt', text: student + "'s turn" })));
      return;
    }
    if (!teams || !teams.length) { el.hidden = true; return; }
    el.hidden = false;
    teams.forEach(function (t, i) {
      el.append(h('div', { class: 'mt-team' + (i === turn ? ' on' : ''), style: '--tc:' + t.color, 'data-team': String(i) },
        h('span', { class: 'tt', text: t.name }), h('span', { class: 'ts', text: String(t.score) })));
    });
  }

  /* Shared unit editor (same storage and wording as Matching). */
  var editId = null, saveT = 0, editorHooks = null;
  function mountEditor(root, hooks) {
    editorHooks = hooks || {};
    root.innerHTML = '';
    root.append(
      h('div', { class: 'tool-head compact' },
        h('div', null, h('h1', { id: 'edH', text: 'Edit units and words' }), h('p', { class: 'tool-sub', text: 'Changes save by themselves on this computer. Custom units are shared with every game.' })),
        h('div', { class: 'tool-actions' }, h('button', { type: 'button', class: 'tbtn primary', id: 'edDone', text: '✓ Done', onclick: function () { flushSave(); if (editorHooks.onDone) editorHooks.onDone(); } }))),
      h('div', { class: 'mt-editor' },
        h('div', { class: 'mt-edside' },
          h('ul', { class: 'mt-edlist', id: 'edList', 'aria-label': 'Units' }),
          h('button', { type: 'button', class: 'tbtn', id: 'edNew', text: '+ New unit', onclick: startCustom })),
        h('div', { class: 'mt-edmain' },
          h('p', { id: 'edNone', class: 'mt-empty', hidden: true, text: 'No unit selected. Choose “+ New unit”, or reset to the starter units.' }),
          h('div', { id: 'edForm' },
            h('label', { class: 'mt-field' }, h('span', { text: 'Unit name' }), h('input', { id: 'edName', type: 'text', maxlength: '60', autocomplete: 'off' })),
            h('label', { class: 'mt-field' }, h('span', { html: 'Words and meanings: one pair on each line, like <code>sum | the answer when you add</code>. You can paste a whole list.' }), h('textarea', { id: 'edText', rows: '12', spellcheck: 'false', placeholder: 'word | meaning' })),
            h('p', { class: 'mt-count', id: 'edCount', 'aria-live': 'polite' }),
            h('p', { class: 'mt-warn', id: 'edWarn', role: 'status', hidden: true }),
            h('div', { class: 'mt-edbtns' },
              h('button', { type: 'button', class: 'tbtn primary', id: 'edPlay', text: '▶ Play this unit', onclick: function () { flushSave(); if (editorHooks.onPlay) editorHooks.onPlay(editId); } }),
              h('button', { type: 'button', class: 'tbtn', id: 'edReset', hidden: true, text: 'Reset this unit to the starter words', onclick: resetUnit }),
              h('button', { type: 'button', class: 'tbtn warn', id: 'edDel', text: 'Delete this unit', onclick: function () { $('#edDel').hidden = true; $('#edDelPanel').hidden = false; $('#edDelYes').focus(); } }),
              h('span', { class: 'mt-confirm', id: 'edDelPanel', role: 'group', 'aria-label': 'Delete this unit?', hidden: true },
                'Delete this unit? ',
                h('button', { type: 'button', class: 'tbtn warn', id: 'edDelYes', text: 'Yes, delete', onclick: deleteUnit }),
                h('button', { type: 'button', class: 'tbtn', id: 'edDelNo', text: 'Keep it', onclick: function () { $('#edDelPanel').hidden = true; $('#edDel').hidden = false; } })))),
          h('div', { class: 'mt-edall' },
            h('button', { type: 'button', class: 'tbtn warn', id: 'edAll', text: 'Reset all units to the starter units', onclick: function () { $('#edAll').hidden = true; $('#edAllPanel').hidden = false; $('#edAllNo').focus(); } }),
            h('span', { class: 'mt-confirm', id: 'edAllPanel', role: 'group', 'aria-label': 'Reset everything?', hidden: true },
              'This removes your own units and edits. ',
              h('button', { type: 'button', class: 'tbtn warn', id: 'edAllYes', text: 'Yes, reset all', onclick: resetAll }),
              h('button', { type: 'button', class: 'tbtn', id: 'edAllNo', text: 'Keep my units', onclick: function () { $('#edAllPanel').hidden = true; $('#edAll').hidden = false; } })))))
    );
    $('#edText').addEventListener('input', queueSave); $('#edName').addEventListener('input', queueSave);
    if (window.MADefine) MADefine.wirePairEditor();

    if (!editId && pack.units[0]) editId = pack.units[0].id;
    renderEdit();
  }
  function showStats(r, saved) {
    var msg = r.pairs.length + (r.pairs.length === 1 ? ' pair' : ' pairs') + (r.pairs.length < 1 ? ' (add at least 1 to play)' : '') + (saved ? ' · Saved ✓' : '');
    $('#edCount').textContent = msg;
    var w = $('#edWarn'); w.textContent = r.bad.length ? 'Line' + (r.bad.length > 1 ? 's ' : ' ') + r.bad.slice(0, 8).join(', ') + (r.bad.length > 1 ? ' need' : ' needs') + ' a “|” between the word and its meaning, so ' + (r.bad.length > 1 ? 'they are' : 'it is') + ' not saved.' : (r.over ? 'Only the first ' + MAXP + ' pairs are kept.' : ''); w.hidden = !w.textContent;
  }
  function renderEdit() {
    var list = $('#edList'); if (!list) return; list.textContent = '';
    pack.units.forEach(function (u) { list.append(h('li', null, h('button', { type: 'button', class: 'mt-edit-unit', 'data-unit': u.id, 'aria-current': u.id === editId ? 'true' : null, onclick: function () { flushSave(); editId = u.id; renderEdit(); } }, h('span', { 'aria-hidden': 'true', text: (u.icon || '📚') + ' ' }), u.name, h('small', { text: ' · ' + u.pairs.length })))); });
    var u = unitById(editId), form = $('#edForm'); form.hidden = !u; $('#edNone').hidden = !!u;
    if (u) {
      $('#edName').value = u.name; $('#edText').value = pairsText(u); $('#edReset').hidden = !u.builtin; $('#edPlay').disabled = u.pairs.length < 1; $('#edDelPanel').hidden = true; $('#edDel').hidden = false; showStats(parseLines($('#edText').value), true);
    }
    $('#edAllPanel').hidden = true; $('#edAll').hidden = false;
  }
  /* Kid-safe save check: every meaning (auto-filled, typed or pasted) is checked with the list in js/define.js.
     A line whose meaning is not classroom-friendly is left out of the saved unit, and a note says which lines. */
  function kidSafeSplit(r) {
    var keep = [], bad = [];
    var can = window.MADefine && typeof MADefine.meaningBlocked === 'function';
    (r.pairs || []).forEach(function (p) {
      if (can && MADefine.meaningBlocked(p[1])) bad.push(p[0]); else keep.push(p);
    });
    return { keep: keep, bad: bad };
  }
  function kidSafeNote(bad) {
    return (bad.length ? ' ' : '') + 'Not saved: ' + (bad.length > 1 ? 'the meanings for ' : 'the meaning for ') + bad.slice(0, 6).map(function (w) { return '“' + w + '”'; }).join(', ') + (bad.length > 6 ? ' and more' : '') + ' ' + (bad.length > 1 ? 'need' : 'needs') + ' classroom-friendly words. Please change ' + (bad.length > 1 ? 'them' : 'it') + '.';
  }
  function doSave() {
    saveT = 0; var u = unitById(editId); if (!u) return; var r = parseLines($('#edText').value);
    if (editBlocked(true)) return;
    u.name = $('#edName').value.trim().slice(0, 60) || 'My unit'; var ks = kidSafeSplit(r); u.pairs = ks.keep; writeUnits(); showStats(r, true); if (ks.bad.length) { var wn = $('#edWarn'); wn.textContent = (wn.textContent || '') + kidSafeNote(ks.bad); wn.hidden = false; } $('#edPlay').disabled = u.pairs.length < 1;
    var btn = $('.mt-edit-unit[data-unit="' + u.id + '"]'); if (btn) { btn.textContent = ''; btn.append(h('span', { 'aria-hidden': 'true', text: (u.icon || '📚') + ' ' }), u.name, h('small', { text: ' · ' + u.pairs.length })); }
  }
  function flushSave() { if (saveT) { clearTimeout(saveT); doSave(); } }
  function queueSave() { showStats(parseLines($('#edText').value), false); clearTimeout(saveT); saveT = setTimeout(doSave, 350); }
  function startCustom() {
    if (editBlocked(true)) return null;
    flushSave(); if (pack.units.length >= MAXU) { announce('That is the most units this page keeps.'); return; }
    var u = { id: newId(), name: 'My new unit', icon: '📝', pairs: [], builtin: false }; pack.units.push(u); writeUnits(); editId = u.id;
    if (editorHooks && editorHooks.onEdit) editorHooks.onEdit(); else if (document.getElementById("edList")) renderEdit();
    var n = $('#edName'); if (n) { n.focus(); n.select(); }
    return u;
  }
  function deleteUnit() {
    if (editBlocked(true)) return;
    var u = unitById(editId); if (!u) return; clearTimeout(saveT); saveT = 0;
    if (u.builtin && pack.deleted.indexOf(u.id) < 0) pack.deleted.push(u.id);
    pack.units = pack.units.filter(function (x) { return x !== u; }); editId = pack.units[0] ? pack.units[0].id : null; writeUnits(); renderEdit(); announce('Unit deleted.');
  }
  function resetUnit() {
    if (editBlocked(true)) return;
    var u = unitById(editId), d = DEFAULTS.filter(function (x) { return x.id === editId; })[0]; if (!u || !d) return;
    clearTimeout(saveT); saveT = 0; u.name = d.name; u.pairs = d.pairs.map(function (p) { return p.slice(); }); writeUnits(); renderEdit(); announce('This unit is back to the starter words.');
  }
  function resetAll() {
    if (editBlocked(true)) return;
    clearTimeout(saveT); saveT = 0;
    pack.units = DEFAULTS.map(function (d) { return { id: d.id, name: d.name, icon: d.icon, pairs: d.pairs.map(function (p) { return p.slice(); }), builtin: true }; });
    pack.deleted = []; writeUnits(); editId = pack.units[0].id; renderEdit(); announce('All units are back to the starter units.');
  }
  window.addEventListener('pagehide', flushSave);

  window.MAGames = {
    KEY: KEY, OPTS: OPTS, TEAMS: TEAMS, UC: UC, DEFAULTS: DEFAULTS,
    $: $, $$: $$, h: h, rand: rand, shuffle: shuffle, announce: announce, fmtSec: fmtSec, sizeStage: sizeStage,
    params: params,
    seed: function (n) { seedN = n; },
    units: function () { return pack.units; },
    unitById: unitById,
    editBlocked: editBlocked,
    openEditLink: openEditLink,
    reload: function () { pack = loadUnits(); },
    parseLines: parseLines,
    deck: deck,
    renderUnitGrid: renderUnitGrid,
    renderTeamBar: renderTeamBar,
    mountEditor: mountEditor,
    startCustom: startCustom,
    renderEdit: renderEdit,
    flushSave: flushSave,
    loadOpts: loadOpts,
    saveOpts: saveOpts,
    makeTeams: function (n) { return TEAMS.slice(0, Math.max(2, Math.min(4, n || 2))).map(function (t) { return { name: t[0], color: t[1], score: 0 }; }); }
  };
})();

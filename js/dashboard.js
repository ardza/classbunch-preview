/* Mrs. Ardagna's classroom dashboard.
   Plain JavaScript, no libraries, no network calls. Everything typed here is saved in this browser only (localStorage). */
(function () {
  'use strict';
  var KEY = 'ma:dashboard:v1';
  var WIDGETS = [
    { id: 'focus', title: "Today's focus" },
    { id: 'agenda', title: "Today's schedule" },
    { id: 'timer', title: 'Timer' },
    { id: 'countdown', title: 'Countdown' },
    { id: 'notes', title: 'Message board' },
    { id: 'picker', title: 'Student picker' },
    { id: 'jobs', title: 'Class jobs' },
    { id: 'quiet', title: 'Quiet Water' },
    { id: 'pages', title: 'My pages' }
  ];
  var NOTE_COLORS = ['yellow', 'mint', 'pink', 'blue'];

  /* ---------- tiny helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function h(tag, attrs) {
    var e = document.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === false || v == null) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null || c === false) continue; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
    return e;
  }
  var uidN = 0;
  function uid() { uidN++; return 'i' + Date.now().toString(36) + uidN + Math.random().toString(36).slice(2, 5); }
  function rnd(n) {
    if (window.crypto && crypto.getRandomValues) { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }
    return Math.floor(Math.random() * n);
  }
  function shuffle(arr) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- state ---------- */
  function defaults() {
    return {
      v: 1, hidden: {}, order: WIDGETS.map(function (w) { return w.id; }),
      focus: '', agenda: [], message: '', notes: [], jobs: [], helper: '', roster: [], noRepeat: true, used: [], last: '',
      timer: { mins: 5, sound: true, endAt: 0, rem: 5 * 60000, running: false, done: false },
      countdown: { label: '', date: '' }
    };
  }
  var state = load();
  function load() {
    var d = defaults();
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          Object.keys(d).forEach(function (k) { if (s[k] !== undefined && typeof s[k] === typeof d[k]) d[k] = s[k]; });
          d.timer = Object.assign({}, defaults().timer, s.timer || {});
          d.countdown = Object.assign({}, defaults().countdown, s.countdown || {});
          WIDGETS.forEach(function (w) { if (d.order.indexOf(w.id) < 0) d.order.push(w.id); });
          d.order = d.order.filter(function (id) { return WIDGETS.some(function (w) { return w.id === id; }); });
        }
      }
    } catch (e) { /* blocked or corrupt storage: start fresh */ }
    return d;
  }
  var saveT;
  function save() { clearTimeout(saveT); saveT = setTimeout(saveNow, 150); }
  function saveNow() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ } }
  window.addEventListener('pagehide', saveNow);

  var editing = {};       // widget id -> true while its pencil is on
  var present = false;
  var grid = $('#grid');

  /* ---------- clock, date, greeting ---------- */
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var lastMinute = -1;
  function tickClock() {
    var n = new Date(), hr = n.getHours(), mi = n.getMinutes(), se = n.getSeconds();
    var h12 = hr % 12 || 12;
    $('#clockHM').textContent = h12 + ':' + (mi < 10 ? '0' : '') + mi;
    $('#clockAP').textContent = hr < 12 ? 'AM' : 'PM';
    $('#clockSec').textContent = ':' + (se < 10 ? '0' : '') + se;
    if (mi !== lastMinute) {
      lastMinute = mi;
      $('#weekday').textContent = WD[n.getDay()] + ',';
      $('#dateRest').textContent = MO[n.getMonth()] + ' ' + n.getDate() + ', ' + n.getFullYear();
      $('#greeting').textContent = hr < 12 ? 'Good morning, class!' : hr < 17 ? 'Good afternoon, class!' : 'Good evening!';
      document.title = h12 + ':' + (mi < 10 ? '0' : '') + mi + ' ' + (hr < 12 ? 'AM' : 'PM') + ' · Mrs. Ardagna\'s Classroom';
      updateCountdown();
    }
    updateTimer();
  }

  /* ---------- widget card shell ---------- */
  var TITLES = {}; WIDGETS.forEach(function (w) { TITLES[w.id] = w.title; });
  var EDITABLE = { focus: 1, agenda: 1, countdown: 1, notes: 1, picker: 1, jobs: 1 };
  function card(id, body, extraClass) {
    var isEd = !!editing[id];
    var title = TITLES[id];
    var actions = h('div', { class: 'card-actions' });
    actions.appendChild(h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Move ' + title + ' earlier', title: 'Move earlier', text: '↑', onclick: function () { move(id, -1); } }));
    actions.appendChild(h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Move ' + title + ' later', title: 'Move later', text: '↓', onclick: function () { move(id, 1); } }));
    if (EDITABLE[id]) actions.appendChild(h('button', { type: 'button', class: 'icon-btn edit' + (isEd ? ' on' : ''), 'aria-pressed': isEd ? 'true' : 'false', 'aria-label': 'Edit ' + title, title: isEd ? 'Done editing' : 'Edit', text: isEd ? '✓' : '✎', onclick: function () { editing[id] = !editing[id]; rerender(id, isEd ? null : '.edit-first'); } }));
    return h('section', { class: 'card card-' + id + (extraClass ? ' ' + extraClass : '') + (isEd ? ' is-editing' : ''), 'data-widget': id, 'aria-labelledby': 'h-' + id },
      h('div', { class: 'card-head' }, h('h2', { id: 'h-' + id, text: title }), actions), body);
  }
  function move(id, dir) {
    var vis = state.order.filter(function (x) { return !state.hidden[x]; });
    var i = vis.indexOf(id), j = i + dir; if (j < 0 || j >= vis.length) return;
    var a = state.order.indexOf(vis[i]), b = state.order.indexOf(vis[j]);
    var t = state.order[a]; state.order[a] = state.order[b]; state.order[b] = t;
    save(); renderGrid();
    var btn = $('.card-' + id + ' .card-actions .icon-btn:nth-child(' + (dir < 0 ? 1 : 2) + ')'); if (btn) btn.focus();
  }
  function empty(text) { return h('p', { class: 'hint', text: text }); }
  function ta(label, value, oninput, cls, ph) {
    var t = h('textarea', { class: cls || '', rows: '3', 'aria-label': label, placeholder: ph || '', maxlength: '600' });
    t.value = value; t.addEventListener('input', function () { oninput(t.value); save(); }); return t;
  }
  function rerender(id, focusSel) {
    var old = $('.card-' + id, grid); if (!old) return;
    var ae = document.activeElement;
    if (ae && ae !== document.body && old.contains(ae)) { ae.blur(); old = $('.card-' + id, grid); if (!old) return; }   // blur can fire a change event that re-renders
    var fresh = build(id); grid.replaceChild(fresh, old);
    if (focusSel) { var f = $(focusSel, fresh); if (f) f.focus(); }
    else { var eb = $('.edit', fresh); if (eb) eb.focus(); }
    if (id === 'timer') updateTimer(); if (id === 'countdown') updateCountdown();
  }

  /* ---------- widgets ---------- */
  var BUILD = {};
  BUILD.focus = function () {
    var body = h('div', { class: 'body' });
    if (editing.focus) body.appendChild(ta("Today's focus or objective", state.focus, function (v) { state.focus = v; }, 'edit-first big-text', 'What are we learning or doing today?'));
    else body.appendChild(state.focus.trim() ? h('p', { class: 'focus-text', text: state.focus }) : empty("Press ✎ to write today's focus or objective."));
    return card('focus', body);
  };

  BUILD.agenda = function () {
    var body = h('div', { class: 'body' });
    var list = h('ul', { class: 'agenda' });
    state.agenda.forEach(function (it, idx) {
      var li = h('li', { class: it.done ? 'done' : '' });
      if (editing.agenda) {
        var ti = h('input', { type: 'text', class: 'time-in' + (idx === 0 ? ' edit-first' : ''), 'aria-label': 'Time for item ' + (idx + 1), placeholder: '8:30', maxlength: '14', value: it.time || '' });
        ti.addEventListener('input', function () { it.time = ti.value; save(); });
        var tx = h('input', { type: 'text', class: 'text-in', 'aria-label': 'What happens at item ' + (idx + 1), placeholder: 'What is happening?', maxlength: '80', value: it.text || '' });
        tx.addEventListener('input', function () { it.text = tx.value; save(); });
        li.append(ti, tx, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove item ' + (idx + 1), title: 'Remove', text: '✕', onclick: function () { state.agenda.splice(idx, 1); save(); rerender('agenda'); } }));
      } else {
        var cb = h('input', { type: 'checkbox', id: 'ag-' + it.id, 'aria-label': 'Done: ' + (it.text || 'item ' + (idx + 1)) });
        cb.checked = !!it.done;
        cb.addEventListener('change', function () { it.done = cb.checked; li.className = it.done ? 'done' : ''; save(); });
        li.append(cb, h('label', { for: 'ag-' + it.id, class: 'ag-label' }, it.time ? h('span', { class: 'ag-time', text: it.time }) : null, h('span', { class: 'ag-text', text: it.text || '(untitled)' })));
      }
      list.appendChild(li);
    });
    if (!state.agenda.length) body.appendChild(empty('No schedule yet. Press ✎ to add what is happening today.'));
    else body.appendChild(list);
    if (editing.agenda) body.appendChild(h('button', { type: 'button', class: 'btn small', text: '+ Add item', onclick: function () { state.agenda.push({ id: uid(), time: '', text: '', done: false }); save(); rerender('agenda'); var ins = grid.querySelectorAll('.card-agenda .text-in'); if (ins.length) ins[ins.length - 1].focus(); } }));
    else if (state.agenda.some(function (x) { return x.done; })) body.appendChild(h('button', { type: 'button', class: 'btn small ghost', text: 'Clear checkmarks', onclick: function () { state.agenda.forEach(function (x) { x.done = false; }); save(); rerender('agenda'); } }));
    return card('agenda', body);
  };

  /* timer */
  var audioCtx;
  function chime() {
    if (!state.timer.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var t0 = audioCtx.currentTime;
      [660, 880, 1100].forEach(function (f, i) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(audioCtx.destination);
        var s = t0 + i * 0.45; g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.25, s + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.4);
        o.start(s); o.stop(s + 0.42);
      });
    } catch (e) { /* no audio: the visual alert still shows */ }
  }
  function fmt(ms) { var s = Math.ceil(ms / 1000), m = Math.floor(s / 60); s = s % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  var RING = 2 * Math.PI * 54;
  BUILD.timer = function () {
    var T = state.timer;
    var presets = h('div', { class: 'chips', role: 'group', 'aria-label': 'Timer length in minutes' });
    [1, 2, 3, 5, 10, 15, 20].forEach(function (m) {
      presets.appendChild(h('button', { type: 'button', class: 'chip' + (T.mins === m ? ' on' : ''), 'aria-pressed': T.mins === m ? 'true' : 'false', text: m + ' min', onclick: function () { setMins(m); } }));
    });
    var custom = h('input', { type: 'number', id: 'tMinsIn', min: '1', max: '180', value: String(T.mins), 'aria-label': 'Custom timer minutes' });
    custom.addEventListener('change', function () { var m = Math.max(1, Math.min(180, parseInt(custom.value, 10) || 5)); setMins(m); });
    var body = h('div', { class: 'body timer-body' },
      h('div', { class: 'ring-wrap' }, h('div', { class: 'ring-art', 'aria-hidden': 'true' }),
        h('div', { class: 'ring-text', id: 'tText', text: fmt(T.rem) })),
      h('p', { class: 'timer-status', id: 'tStatus', role: 'status' }),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn primary', id: 'tGo', onclick: toggleTimer, text: T.running ? 'Pause' : 'Start' }),
        h('button', { type: 'button', class: 'btn ghost', onclick: resetTimer, text: 'Reset' })),
      presets,
      h('div', { class: 'timer-opts' },
        h('label', { class: 'inline', for: 'tMinsIn', text: 'Custom minutes' }), custom,
        h('label', { class: 'check' }, (function () { var c = h('input', { type: 'checkbox' }); c.checked = !!T.sound; c.addEventListener('change', function () { T.sound = c.checked; save(); if (c.checked) chime(); }); return c; })(), h('span', { text: 'Chime' }))));
    var svg = $('.ring-art', body);
    svg.innerHTML = '<svg class="ring" viewBox="0 0 120 120" focusable="false"><circle class="ring-bg" cx="60" cy="60" r="54"/><circle class="ring-fg" id="tRing" cx="60" cy="60" r="54" transform="rotate(-90 60 60)" stroke-dasharray="' + RING.toFixed(2) + '"/></svg>';
    return card('timer', body);
  };
  function setMins(m) { var T = state.timer; T.mins = m; T.running = false; T.done = false; T.rem = m * 60000; save(); rerender('timer', '#tGo'); }
  function toggleTimer() {
    var T = state.timer;
    if (T.running) { T.rem = Math.max(0, T.endAt - Date.now()); T.running = false; }
    else { if (T.rem <= 0) T.rem = T.mins * 60000; T.endAt = Date.now() + T.rem; T.running = true; T.done = false;
      try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) {} }
    save(); updateTimer();
  }
  function resetTimer() { var T = state.timer; T.running = false; T.done = false; T.rem = T.mins * 60000; save(); updateTimer(); }
  function updateTimer() {
    var T = state.timer, txt = $('#tText'); if (!txt) return;
    if (T.running) {
      T.rem = T.endAt - Date.now();
      if (T.rem <= 0) { T.rem = 0; T.running = false; T.done = true; save(); chime(); }
    }
    txt.textContent = fmt(Math.max(0, T.rem));
    var ring = $('#tRing'); if (ring) ring.setAttribute('stroke-dashoffset', (RING * (1 - Math.max(0, T.rem) / (T.mins * 60000))).toFixed(2));
    var go = $('#tGo'); if (go) go.textContent = T.running ? 'Pause' : (T.rem > 0 && T.rem < T.mins * 60000 ? 'Resume' : 'Start');
    var st = $('#tStatus'), msg = T.done ? "Time's up!" : '';
    if (st && st.textContent !== msg) st.textContent = msg;
    var c = $('.card-timer'); if (c) c.classList.toggle('alarm', !!T.done);
  }

  /* countdown to a date */
  function daysUntil(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return null;
    var then = new Date(+m[1], +m[2] - 1, +m[3]), n = new Date(), today = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    return Math.round((then - today) / 86400000);
  }
  BUILD.countdown = function () {
    var C = state.countdown, body = h('div', { class: 'body' });
    if (editing.countdown) {
      var lab = h('input', { type: 'text', class: 'edit-first', id: 'cdLabel', 'aria-label': 'What are we counting down to?', placeholder: 'Winter break, field trip, test…', maxlength: '40', value: C.label });
      lab.addEventListener('input', function () { C.label = lab.value; save(); });
      var dt = h('input', { type: 'date', id: 'cdDate', 'aria-label': 'Date of the event', value: C.date });
      dt.addEventListener('input', function () { C.date = dt.value; save(); });
      body.append(h('label', { class: 'field' }, h('span', { text: 'Counting down to' }), lab), h('label', { class: 'field' }, h('span', { text: 'Date' }), dt));
    } else {
      body.appendChild(h('div', { class: 'cd-view', id: 'cdView' }));
    }
    var c = card('countdown', body); setTimeout(updateCountdown, 0); return c;
  };
  function updateCountdown() {
    var v = $('#cdView'); if (!v) return;
    var C = state.countdown, d = daysUntil(C.date); v.textContent = '';
    if (d == null) { v.appendChild(empty('Press ✎ to count down to a day.')); return; }
    var label = C.label.trim() || 'the big day';
    if (d < 0) { v.append(h('p', { class: 'cd-num', text: '✓' }), h('p', { class: 'cd-label', text: label + ' has passed' })); return; }
    if (d === 0) { v.append(h('p', { class: 'cd-num', text: 'Today!' }), h('p', { class: 'cd-label', text: label })); return; }
    v.append(h('p', { class: 'cd-num', text: String(d) }), h('p', { class: 'cd-label', text: (d === 1 ? 'day until ' : 'days until ') + label }));
  }

  /* message board + notes */
  BUILD.notes = function () {
    var body = h('div', { class: 'body' });
    if (editing.notes) {
      body.appendChild(h('label', { class: 'field' }, h('span', { text: 'Daily message' }), (function () { var t = ta('Daily message', state.message, function (v) { state.message = v; }, 'edit-first', 'A message for the class today'); t.rows = 2; return t; })()));
    } else {
      if (state.message.trim()) body.appendChild(h('p', { class: 'message', text: state.message }));
    }
    var wall = h('ul', { class: 'notes' });
    state.notes.forEach(function (n, idx) {
      var li = h('li', { class: 'note ' + (n.color || 'yellow') });
      if (editing.notes) {
        var t = ta('Note ' + (idx + 1), n.text, function (v) { n.text = v; }, 'note-in', 'Write a note'); t.rows = 2;
        li.append(t, h('div', { class: 'note-tools' },
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Change color of note ' + (idx + 1), title: 'Change color', text: '🎨', onclick: function () { n.color = NOTE_COLORS[(NOTE_COLORS.indexOf(n.color) + 1) % NOTE_COLORS.length]; save(); li.className = 'note ' + n.color; } }),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Delete note ' + (idx + 1), title: 'Delete', text: '✕', onclick: function () { state.notes.splice(idx, 1); save(); rerender('notes'); } })));
      } else li.appendChild(h('p', { text: n.text || '' }));
      wall.appendChild(li);
    });
    if (state.notes.length) body.appendChild(wall);
    if (!state.notes.length && !state.message.trim() && !editing.notes) body.appendChild(empty('Press ✎ to post a daily message or sticky notes.'));
    if (editing.notes) body.appendChild(h('button', { type: 'button', class: 'btn small', text: '+ Add note', onclick: function () { state.notes.push({ id: uid(), text: '', color: NOTE_COLORS[state.notes.length % NOTE_COLORS.length] }); save(); rerender('notes'); var ins = grid.querySelectorAll('.card-notes .note-in'); if (ins.length) ins[ins.length - 1].focus(); } }));
    return card('notes', body);
  };

  /* student picker */
  var spinning = false;
  BUILD.picker = function () {
    var body = h('div', { class: 'body' });
    var privacy = h('p', { class: 'privacy', text: 'Names stay on this device only. Nothing is sent anywhere.' });
    if (editing.picker) {
      var t = h('textarea', { class: 'edit-first roster-in', id: 'rosterIn', rows: '6', 'aria-label': 'Student names, one per line', placeholder: 'One name per line', maxlength: '4000' });
      t.value = state.roster.join('\n');
      t.addEventListener('input', function () { state.roster = t.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 60); state.used = state.used.filter(function (n) { return state.roster.indexOf(n) >= 0; }); save(); });
      var nr = h('input', { type: 'checkbox' }); nr.checked = !!state.noRepeat; nr.addEventListener('change', function () { state.noRepeat = nr.checked; if (!nr.checked) state.used = []; save(); });
      body.append(h('label', { class: 'field' }, h('span', { text: 'Student names (one per line)' }), t), h('label', { class: 'check' }, nr, h('span', { text: 'Everyone gets a turn before names repeat' })), privacy);
    } else {
      body.append(
        h('div', { class: 'picked', id: 'pickedBox', 'aria-hidden': 'true', text: state.last || '?' }),
        h('p', { class: 'sr', id: 'pickedLive', role: 'status' }),
        h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn primary big', id: 'pickBtn', onclick: pickStudent, text: 'Pick a student' })),
        h('p', { class: 'hint', id: 'pickInfo', text: state.roster.length ? (state.noRepeat ? (state.roster.length - state.used.length) + ' of ' + state.roster.length + ' still waiting for a turn' : state.roster.length + ' students') : 'Press ✎ to add your class list.' }),
        privacy);
    }
    return card('picker', body);
  };
  function pickStudent() {
    if (spinning || !state.roster.length) { if (!state.roster.length) { var i = $('#pickInfo'); if (i) i.textContent = 'Press ✎ to add your class list first.'; } return; }
    var pool = state.roster.filter(function (n) { return !state.noRepeat || state.used.indexOf(n) < 0; });
    var note = '';
    if (!pool.length) { state.used = []; pool = state.roster.slice(); note = 'Everyone has had a turn. Starting a new round. '; }
    var choice = pool[rnd(pool.length)];
    var box = $('#pickedBox'), live = $('#pickedLive'), btn = $('#pickBtn');
    function finish() {
      spinning = false; if (btn) btn.disabled = false;
      state.last = choice; if (state.noRepeat) state.used.push(choice); save();
      if (box) { box.textContent = choice; box.classList.add('pop'); setTimeout(function () { box.classList.remove('pop'); }, 700); }
      if (live) live.textContent = 'Picked: ' + choice;
      var info = $('#pickInfo'); if (info) info.textContent = note + (state.noRepeat ? (state.roster.length - state.used.length) + ' of ' + state.roster.length + ' still waiting for a turn' : state.roster.length + ' students');
    }
    if (reduceMotion || state.roster.length < 2) { finish(); return; }
    spinning = true; if (btn) btn.disabled = true;
    var steps = 0, total = 14;
    (function step() {
      if (!box || !box.isConnected) { spinning = false; return; }
      steps++;
      if (steps >= total) { finish(); return; }
      box.textContent = state.roster[rnd(state.roster.length)];
      setTimeout(step, 60 + steps * 12);
    })();
  }

  /* class jobs / helper of the day */
  BUILD.jobs = function () {
    var body = h('div', { class: 'body' });
    var helperRow = h('div', { class: 'helper' },
      h('span', { class: 'helper-label', text: 'Helper of the day' }),
      h('span', { class: 'helper-name', id: 'helperName', text: state.helper || '–' }),
      editing.jobs ? null : h('button', { type: 'button', class: 'btn small', onclick: pickHelper, text: 'Pick' }));
    body.appendChild(helperRow);
    var list = h('ul', { class: 'jobs' });
    state.jobs.forEach(function (j, idx) {
      var li = h('li');
      if (editing.jobs) {
        var n = h('input', { type: 'text', class: 'job-in' + (idx === 0 ? ' edit-first' : ''), 'aria-label': 'Job ' + (idx + 1) + ' name', placeholder: 'Job (for example Door holder)', maxlength: '40', value: j.name || '' });
        n.addEventListener('input', function () { j.name = n.value; save(); });
        var w = h('input', { type: 'text', class: 'who-in', 'aria-label': 'Who has job ' + (idx + 1), placeholder: 'Who?', maxlength: '40', value: j.who || '' });
        w.addEventListener('input', function () { j.who = w.value; save(); });
        li.append(n, w, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove job ' + (idx + 1), title: 'Remove', text: '✕', onclick: function () { state.jobs.splice(idx, 1); save(); rerender('jobs'); } }));
      } else li.append(h('span', { class: 'job-name', text: j.name || '(untitled)' }), h('span', { class: 'job-who', text: j.who || '–' }));
      list.appendChild(li);
    });
    if (state.jobs.length) body.appendChild(list); else body.appendChild(empty('Press ✎ to list your class jobs.'));
    if (editing.jobs) {
      body.appendChild(h('button', { type: 'button', class: 'btn small', text: '+ Add job', onclick: function () { state.jobs.push({ id: uid(), name: '', who: '' }); save(); rerender('jobs'); var ins = grid.querySelectorAll('.card-jobs .job-in'); if (ins.length) ins[ins.length - 1].focus(); } }));
    } else if (state.jobs.length) {
      body.append(h('button', { type: 'button', class: 'btn small ghost', text: 'Shuffle helpers', onclick: shuffleJobs }), h('p', { class: 'hint', id: 'jobsMsg', role: 'status' }));
    }
    return card('jobs', body);
  };
  function pickHelper() {
    if (!state.roster.length) { say('Add your class list in the Student picker first.'); return; }
    state.helper = state.roster[rnd(state.roster.length)]; save(); var e = $('#helperName'); if (e) e.textContent = state.helper;
  }
  function shuffleJobs() {
    if (!state.roster.length) { say('Add your class list in the Student picker first.'); return; }
    var names = shuffle(state.roster);
    state.jobs.forEach(function (j, i) { j.who = names[i % names.length]; });
    save(); rerender('jobs', '.card-jobs .btn.ghost'); say(state.jobs.length > names.length ? 'More jobs than students, so some names repeat.' : 'Helpers shuffled.');
  }
  function say(m) { var e = $('#jobsMsg'); if (!e) { var c = $('.card-jobs .body'); if (c) { e = h('p', { class: 'hint', id: 'jobsMsg', role: 'status' }); c.appendChild(e); } } if (e) e.textContent = m; }

  /* links */
  BUILD.quiet = function () {
    var art = h('div', { class: 'wave', 'aria-hidden': 'true' });
    art.innerHTML = '<svg viewBox="0 0 200 70" preserveAspectRatio="none" focusable="false"><path d="M0 30 Q25 10 50 30 T100 30 T150 30 T200 30 V70 H0Z" fill="#ffffff" opacity=".35"/><path d="M0 42 Q25 24 50 42 T100 42 T150 42 T200 42 V70 H0Z" fill="#ffffff" opacity=".55"/><path d="M0 54 Q25 38 50 54 T100 54 T150 54 T200 54 V70 H0Z" fill="#ffffff"/></svg>';
    return card('quiet', h('div', { class: 'body' }, art,
      h('p', { class: 'quiet-text', text: 'Noise-level monitor. While the room stays quiet, shy water words come out and show what they mean.' }),
      h('a', { class: 'btn primary', href: 'quiet-water/', text: 'Open Quiet Water' })));
  };
  BUILD.pages = function () {
    return card('pages', h('div', { class: 'body' }, h('ul', { class: 'links' },
      h('li', null, h('a', { href: 'quiet-water/', text: 'Quiet Water' }), h('span', { text: 'classroom noise monitor' })),
      h('li', { class: 'soon' }, h('span', { text: 'Coming soon: more classroom tools' })))));
  };
  function build(id) { return BUILD[id](); }

  /* ---------- grid + widgets panel ---------- */
  function renderGrid() {
    grid.textContent = '';
    state.order.forEach(function (id) { if (!state.hidden[id]) grid.appendChild(build(id)); });
    if (!grid.children.length) grid.appendChild(h('p', { class: 'hint wide', text: 'All widgets are hidden. Press "Widgets" to show some.' }));
    updateTimer(); updateCountdown();
  }
  function renderPanel() {
    var list = $('#widgetList'); list.textContent = '';
    WIDGETS.forEach(function (w) {
      var c = h('input', { type: 'checkbox', id: 'wp-' + w.id }); c.checked = !state.hidden[w.id];
      c.addEventListener('change', function () { if (c.checked) delete state.hidden[w.id]; else state.hidden[w.id] = true; save(); renderGrid(); });
      list.appendChild(h('label', { class: 'check', for: 'wp-' + w.id }, c, h('span', { text: w.title })));
    });
  }
  var panel = $('#widgetPanel'), wbtn = $('#widgetsBtn');
  function openPanel(o) {
    panel.hidden = !o; wbtn.setAttribute('aria-expanded', o ? 'true' : 'false');
    if (o) { renderPanel(); var f = $('input', panel); if (f) f.focus(); } else { wbtn.focus(); }
  }
  wbtn.addEventListener('click', function () { openPanel(panel.hidden); });
  $('#panelDone').addEventListener('click', function () { openPanel(false); });
  panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); openPanel(false); } });

  var sampleArmed = false, resetArmed = false;
  function note(m) { $('#panelNote').textContent = m; }
  function hasContent() { return !!(state.focus || state.agenda.length || state.notes.length || state.message || state.roster.length || state.jobs.length); }
  $('#sampleBtn').addEventListener('click', function () {
    if (hasContent() && !sampleArmed) { sampleArmed = true; $('#sampleBtn').textContent = 'Click again to replace what is there'; note('This will replace your current dashboard content.'); return; }
    sampleArmed = false; $('#sampleBtn').textContent = 'Load sample content';
    var s = defaults();
    s.hidden = state.hidden; s.order = state.order;
    s.focus = 'Sample: I can explain why water matters to people, plants and animals.';
    s.agenda = [['8:30', 'Morning meeting'], ['9:00', 'Reading'], ['10:15', 'Math'], ['11:30', 'Lunch and recess'], ['12:30', 'Science: our water unit'], ['2:15', 'Pack up']].map(function (a) { return { id: uid(), time: a[0], text: a[1], done: false }; });
    s.message = 'Sample message: Remember your water bottle today!';
    s.notes = [{ id: uid(), text: 'Sample note: library books are due Friday.', color: 'yellow' }, { id: uid(), text: 'Sample note: quiet voices in the hallway.', color: 'mint' }];
    s.roster = 'Student A,Student B,Student C,Student D,Student E,Student F,Student G,Student H'.split(',');
    s.jobs = ['Line leader', 'Door holder', 'Paper passer', 'Plant waterer'].map(function (n) { return { id: uid(), name: n, who: '' }; });
    var d = new Date(); d.setDate(d.getDate() + 14); s.countdown = { label: 'Sample: field trip', date: d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) };
    s.timer = state.timer;
    state = s; editing = {}; saveNow(); renderGrid(); note('Sample content loaded. Everything is editable with the ✎ buttons, and Reset dashboard clears it.');
  });
  $('#resetBtn').addEventListener('click', function () {
    if (!resetArmed) { resetArmed = true; $('#resetBtn').textContent = 'Click again to erase everything'; note('This clears the schedule, notes, student names and all other dashboard content on this device.'); return; }
    resetArmed = false; $('#resetBtn').textContent = 'Reset dashboard';
    try { localStorage.removeItem(KEY); } catch (e) {}
    state = defaults(); editing = {}; renderGrid(); renderPanel(); note('Dashboard reset.');
  });

  /* ---------- present mode ---------- */
  var wake;
  function setPresent(on) {
    present = on; document.body.classList.toggle('present', on);
    $('#presentBtn').setAttribute('aria-pressed', on ? 'true' : 'false'); $('#presentBtn').textContent = on ? 'Exit present' : 'Present';
    $('#exitPresent').hidden = !on;
    if (on) { editing = {}; renderGrid(); openPanelSafe(); }
    fitSoon();
    try {
      if (on && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { wake = l; }).catch(function () {});
      if (!on && wake) { wake.release(); wake = null; }
    } catch (e) {}
  }
  function openPanelSafe() { if (!panel.hidden) { panel.hidden = true; wbtn.setAttribute('aria-expanded', 'false'); } }
  function enterPresent() {
    setPresent(true);
    var el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (rq) { try { var p = rq.call(el); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    $('#exitPresent').focus();
  }
  function exitPresent() {
    setPresent(false);
    if (document.fullscreenElement || document.webkitFullscreenElement) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} }
    $('#presentBtn').focus();
  }
  $('#presentBtn').addEventListener('click', function () { present ? exitPresent() : enterPresent(); });
  $('#exitPresent').addEventListener('click', exitPresent);
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && present) setPresent(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && present) exitPresent(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && present && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { wake = l; }).catch(function () {}); tickClock(); });

  /* ---------- fit to the projector: in present mode shrink text a little until nothing scrolls ---------- */
  var fitT;
  function fit() {
    var r = document.documentElement; r.style.fontSize = '';
    if (!present || window.innerWidth < 1000) return;
    var fs = parseFloat(getComputedStyle(r).fontSize), doc = document.scrollingElement || document.documentElement;
    while (doc.scrollHeight > window.innerHeight + 1 && fs > 10) { fs *= 0.96; r.style.fontSize = fs.toFixed(2) + 'px'; }
  }
  function fitSoon() { clearTimeout(fitT); fitT = setTimeout(fit, 120); }
  window.addEventListener('resize', fitSoon);
  document.addEventListener('input', function () { if (present) fitSoon(); });
  document.addEventListener('change', function () { if (present) fitSoon(); });
  document.addEventListener('click', function () { if (present) fitSoon(); });

  /* ---------- go ---------- */
  renderGrid(); tickClock(); setInterval(tickClock, 250);
  if (window.location.search.indexOf('present=1') >= 0) setPresent(true);  // handy for tests and bookmarks
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && window.location.search.indexOf('nosw=1') < 0) navigator.serviceWorker.register('sw.js').catch(function () {});
  window.MA = { get state() { return state; }, save: saveNow };
})();

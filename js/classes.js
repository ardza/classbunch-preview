/* Class list: one or more classes of student names, used by Class jobs and the Games
   'No teams' picker. Saved in this browser as "ma:classes:v1" (a ma:* key, so on
   the test site it follows the signed-in account). An older list stored inside
   the dashboard (ma:dashboard:v2 roster) is copied in the first time. */
(function (root) {
  'use strict';
  var KEY = 'ma:classes:v1', DASH_KEY = 'ma:dashboard:v2', DASH_OLD = 'ma:dashboard:v1';
  var NAME_MAX = 60, CLASS_NAME_MAX = 40, STUDENT_MAX = 80, CLASS_MAX = 12;
  var DEFAULT_NAME = 'My class';

  function uid() { return 'c' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
  function cleanName(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, NAME_MAX); }
  function cleanClassName(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, CLASS_NAME_MAX); }
  function unique(arr) {
    var out = [], seen = {};
    (arr || []).forEach(function (n) { var k = n.toLowerCase(); if (n && !seen[k]) { seen[k] = true; out.push(n); } });
    return out;
  }
  function parseList(text) {
    return unique(String(text || '').split(/[\n,;]+/).map(cleanName).filter(Boolean)).slice(0, STUDENT_MAX);
  }
  function readRaw(k) { try { var s = JSON.parse(localStorage.getItem(k) || 'null'); return s && typeof s === 'object' ? s : null; } catch (e) { return null; } }

  function rosterFromDashboard() {
    var d = readRaw(DASH_KEY);
    if (d && Array.isArray(d.roster) && d.roster.length) return unique(d.roster.map(cleanName).filter(Boolean)).slice(0, STUDENT_MAX);
    var o = readRaw(DASH_OLD);
    if (o && Array.isArray(o.roster) && o.roster.length) return unique(o.roster.map(cleanName).filter(Boolean)).slice(0, STUDENT_MAX);
    return [];
  }

  function normalize(s) {
    var classes = [];
    (s && Array.isArray(s.classes) ? s.classes : []).forEach(function (c) {
      if (!c || typeof c !== 'object') return;
      var id = typeof c.id === 'string' && /^[a-z0-9]{3,24}$/i.test(c.id) ? c.id : uid();
      if (classes.some(function (x) { return x.id === id; })) id = uid();
      classes.push({
        id: id,
        name: cleanClassName(c.name) || ('Class ' + (classes.length + 1)),
        students: unique((Array.isArray(c.students) ? c.students : []).map(cleanName).filter(Boolean)).slice(0, STUDENT_MAX)
      });
    });
    if (!classes.length) classes.push({ id: uid(), name: 'My class', students: [] });
    if (classes.length > CLASS_MAX) classes = classes.slice(0, CLASS_MAX);
    var cur = s && typeof s.current === 'string' ? s.current : '';
    if (!classes.some(function (c) { return c.id === cur; })) cur = classes[0].id;
    return { v: 1, current: cur, classes: classes };
  }

  function loadFromStore() {
    var raw = readRaw(KEY);
    if (raw && Array.isArray(raw.classes) && raw.classes.length) return { state: normalize(raw), existed: true };
    var migrated = rosterFromDashboard();
    var id = uid();
    return { state: normalize({ v: 1, current: id, classes: [{ id: id, name: 'My class', students: migrated }] }), existed: false };
  }

  var initial = loadFromStore();
  var state = initial.state;
  var saveT = 0;

  function emit() {
    try { document.dispatchEvent(new CustomEvent('ma:classes', { detail: snapshot() })); } catch (e) {}
  }
  function saveNow() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage blocked */ }
    emit();
  }
  function save() { clearTimeout(saveT); saveT = setTimeout(saveNow, 80); }
  if (!initial.existed && initial.state.classes.some(function (c) { return c.students.length; })) saveNow();

  function snapshot() { return JSON.parse(JSON.stringify(state)); }
  function current() { return state.classes.filter(function (c) { return c.id === state.current; })[0] || state.classes[0]; }
  function students() { return current().students.slice(); }
  function classes() { return snapshot().classes; }
  function currentId() { return state.current; }

  /* Console switch for editing class lists (Premium / Off). Without the accounts scripts nothing is blocked. */
  function blk(show) { return !!(root.MAFeatures && root.MAFeatures.blocked && root.MAFeatures.blocked('edit-class-lists', show)); }
  function setCurrent(id) {
    if (!state.classes.some(function (c) { return c.id === id; })) return false;
    state.current = id; saveNow(); return true;
  }
  function setStudents(arr, classId) {
    if (blk(false)) return students();
    var c = classId ? state.classes.filter(function (x) { return x.id === classId; })[0] : current();
    if (!c) return students();
    c.students = unique((arr || []).map(cleanName).filter(Boolean)).slice(0, STUDENT_MAX);
    saveNow(); return c.students.slice();
  }
  function addStudent(name, classId) {
    if (blk(false)) return { ok: false, reason: 'locked' };
    var n = cleanName(name); if (!n) return { ok: false, reason: 'empty' };
    var c = classId ? state.classes.filter(function (x) { return x.id === classId; })[0] : current();
    if (!c) return { ok: false, reason: 'no-class' };
    if (c.students.some(function (x) { return x.toLowerCase() === n.toLowerCase(); })) return { ok: false, reason: 'duplicate', name: n };
    if (c.students.length >= STUDENT_MAX) return { ok: false, reason: 'full' };
    c.students.push(n); saveNow(); return { ok: true, name: n, students: c.students.slice() };
  }
  function renameStudent(index, name, classId) {
    if (blk(false)) return false;
    var c = classId ? state.classes.filter(function (x) { return x.id === classId; })[0] : current();
    if (!c || index < 0 || index >= c.students.length) return false;
    var n = cleanName(name);
    if (!n) { c.students.splice(index, 1); saveNow(); return true; }
    if (c.students.some(function (x, i) { return i !== index && x.toLowerCase() === n.toLowerCase(); })) return false;
    c.students[index] = n; saveNow(); return true;
  }
  function removeStudent(index, classId) {
    if (blk(false)) return false;
    var c = classId ? state.classes.filter(function (x) { return x.id === classId; })[0] : current();
    if (!c || index < 0 || index >= c.students.length) return false;
    c.students.splice(index, 1); saveNow(); return true;
  }
  function addFromText(text, replace, classId) {
    if (blk(false)) return students();
    var incoming = parseList(text);
    var c = classId ? state.classes.filter(function (x) { return x.id === classId; })[0] : current();
    if (!c) return [];
    c.students = unique((replace ? [] : c.students).concat(incoming)).slice(0, STUDENT_MAX);
    saveNow(); return c.students.slice();
  }
  function addClass(name) {
    if (blk(false)) return null;
    if (state.classes.length >= CLASS_MAX) return null;
    var c = { id: uid(), name: cleanClassName(name) || ('Class ' + (state.classes.length + 1)), students: [] };
    state.classes.push(c); state.current = c.id; saveNow(); return c.id;
  }
  function renameClass(id, name) {
    if (blk(false)) return false;
    var c = state.classes.filter(function (x) { return x.id === id; })[0];
    if (!c) return false;
    c.name = cleanClassName(name) || c.name; saveNow(); return true;
  }
  function removeClass(id) {
    if (blk(false)) return false;
    if (state.classes.length < 2) return false;
    state.classes = state.classes.filter(function (x) { return x.id !== id; });
    if (state.current === id) state.current = state.classes[0].id;
    saveNow(); return true;
  }

  window.addEventListener('storage', function (e) {
    if (e.key === KEY) { state = loadFromStore().state; emit(); }
  });
  function reloadIfChanged() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { return; }
    if (raw && raw !== JSON.stringify(state)) {
      try { state = loadFromStore().state; emit(); } catch (e) {}
    }
  }
  window.addEventListener('ma-acc-state', reloadIfChanged);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') reloadIfChanged(); });
  setInterval(reloadIfChanged, 1500);

  /* ---------- Settings page editor ---------- */
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (k === 'class') e.className = attrs[k]; else if (k === 'for') e.htmlFor = attrs[k]; else if (attrs[k] === false || attrs[k] == null) return; else e.setAttribute(k, attrs[k] === true ? '' : String(attrs[k])); });
    if (text != null && text !== '') e.appendChild(document.createTextNode(text));
    return e;
  }
  function announce(box, msg) { if (!box) return; box.textContent = ''; setTimeout(function () { box.textContent = msg || ''; }, 20); }

  function mount(rootEl) {
    if (!rootEl || rootEl.getAttribute('data-ma-classes') === 'on') return;
    rootEl.setAttribute('data-ma-classes', 'on');
    var status = el('p', { class: 'panel-note', id: 'classListNote', role: 'status' });
    /* Compact by default (Zach, 2026-12-04): a short row per saved class plus "Add a class".
       Edit / Add opens the full editor inline; Save keeps the changes (they already saved as you typed),
       Cancel puts the class lists back the way they were when the editor opened. */
    var editing = false, snap = null;
    function isBlank(c) { return !c.students.length && (!c.name || c.name === DEFAULT_NAME); }
    function openEditor(id, isNew) {
      if (blk(true)) return;
      snap = JSON.stringify(state);
      if (isNew) { var nid = (state.classes.length === 1 && isBlank(state.classes[0])) ? state.classes[0].id : addClass(''); if (!nid) { announce(status, 'You already have ' + CLASS_MAX + ' classes, the most you can keep.'); snap = null; return; } id = nid; }
      if (id) setCurrent(id);
      editing = true; paint();
      var f = document.getElementById(isNew ? 'className' : 'studentAdd'); if (f) { f.focus(); if (isNew) f.select(); }
    }
    function closeEditor(keep) {
      if (!keep && snap) { state = JSON.parse(snap); saveNow(); emit(); }
      editing = false; snap = null; paint();
      announce(status, keep ? 'Class list saved.' : 'No changes were kept.');
      var b = document.getElementById('classAdd'); if (b) b.focus();
    }
    function paintCompact() {
      var ui = el('div', { 'data-cl-ui': '1', class: 'class-list-ui class-list-compact' });
      var shown = state.classes.filter(function (c) { return !(state.classes.length === 1 && isBlank(c)); });
      if (shown.length) {
        var ul = el('ul', { class: 'class-list-summary', id: 'classSummary', 'aria-label': 'Saved classes' });
        shown.forEach(function (c) {
          var li = el('li', { class: 'class-sum-item' });
          var b = el('button', { type: 'button', class: 'class-sum-row', 'aria-expanded': 'false', 'data-class-id': c.id });
          b.append(el('span', { class: 'class-sum-name' }, c.name), el('span', { class: 'class-sum-count' }, c.students.length + (c.students.length === 1 ? ' student' : ' students')), el('span', { class: 'class-sum-edit', 'aria-hidden': 'true' }, 'Edit'));
          b.setAttribute('aria-label', 'Edit ' + c.name + ', ' + c.students.length + (c.students.length === 1 ? ' student' : ' students'));
          b.setAttribute('data-ma-edit', 'edit-class-lists'); b.setAttribute('data-ma-edit-badge', 'no');
          b.addEventListener('click', function () { openEditor(c.id, false); });
          li.appendChild(b); ul.appendChild(li);
        });
        ui.appendChild(ul);
      }
      var acts = el('div', { class: 'class-list-actions class-list-compact-actions' });
      var add = el('button', { type: 'button', class: 'btn primary', id: 'classAdd', 'aria-expanded': 'false' }, 'Add a class');
      add.disabled = state.classes.length >= CLASS_MAX && !(state.classes.length === 1 && isBlank(state.classes[0]));
      add.setAttribute('data-ma-edit', 'edit-class-lists');
      add.addEventListener('click', function () { openEditor(null, true); });
      acts.appendChild(add); ui.appendChild(acts);
      ui.appendChild(status);
      rootEl.appendChild(ui);
    }
    function paint() {
      rootEl.querySelectorAll('[data-cl-ui]').forEach(function (n) { n.remove(); });
      if (!editing) { paintCompact(); return; }
      var cur = current();
      var ui = el('div', { 'data-cl-ui': '1', class: 'class-list-ui class-list-open' });

      var row = el('div', { class: 'class-list-row' });
      var field = el('label', { class: 'field class-list-field', for: 'classSelect' });
      field.append(el('span', null, 'Class'), el('select', { id: 'classSelect', 'aria-label': 'Which class' }));
      var sel = field.querySelector('select');
      state.classes.forEach(function (c) {
        var o = el('option', { value: c.id }, c.name + ' (' + c.students.length + ')');
        if (c.id === state.current) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', function () { setCurrent(sel.value); paint(); announce(status, 'Showing ' + current().name + '.'); });
      row.appendChild(field);
      var renameI = el('input', { id: 'className', type: 'text', maxlength: String(CLASS_NAME_MAX), value: cur.name, 'aria-label': 'Class name', autocomplete: 'off' });
      var nameField = el('label', { class: 'field class-list-field', for: 'className' });
      nameField.append(el('span', null, 'Class name'), renameI);
      renameI.addEventListener('change', function () { renameClass(state.current, renameI.value); paint(); announce(status, 'Class renamed.'); });
      row.appendChild(nameField);
      var btns = el('div', { class: 'class-list-actions' });
      var addC = el('button', { type: 'button', class: 'btn', id: 'classAddMore' }, 'Add another class');
      addC.disabled = state.classes.length >= CLASS_MAX;
      addC.addEventListener('click', function () { var id = addClass(''); if (id) { paint(); document.getElementById('className').focus(); announce(status, 'New class added. Type a name for it.'); } });
      var delC = el('button', { type: 'button', class: 'btn ghost', id: 'classRemove' }, 'Remove this class');
      delC.disabled = state.classes.length < 2;
      delC.addEventListener('click', function () {
        var name = current().name;
        if (!removeClass(state.current)) return;
        paint(); announce(status, 'Removed “' + name + '.”');
      });
      btns.append(addC, delC); row.appendChild(btns);
      ui.appendChild(row);

      ui.appendChild(el('h3', { class: 'class-list-sub', id: 'classStudentsTitle' }, 'Students in ' + cur.name));
      ui.appendChild(el('p', { class: 'hint' }, 'Add one name at a time, or paste a list (one name per line, or separated by commas).'));

      var addRow = el('div', { class: 'class-list-row' });
      var addField = el('label', { class: 'field class-list-field', for: 'studentAdd' });
      var addI = el('input', { id: 'studentAdd', type: 'text', maxlength: String(NAME_MAX), autocomplete: 'off', 'aria-label': 'New student name' });
      addField.append(el('span', null, 'Add a student'), addI);
      var addB = el('button', { type: 'button', class: 'btn primary', id: 'studentAddBtn' }, 'Add');
      function doAdd() {
        var r = addStudent(addI.value);
        if (r.ok) { addI.value = ''; paint(); document.getElementById('studentAdd').focus(); announce(status, r.name + ' was added.'); }
        else if (r.reason === 'duplicate') announce(status, r.name + ' is already on this list.');
        else if (r.reason === 'full') announce(status, 'This class already has ' + STUDENT_MAX + ' students, the maximum.');
        else announce(status, 'Type a name to add.');
      }
      addB.addEventListener('click', doAdd);
      addI.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doAdd(); } });
      addRow.append(addField, addB);
      ui.appendChild(addRow);

      var list = el('ul', { class: 'class-list-names', id: 'classStudentList', 'aria-labelledby': 'classStudentsTitle' });
      if (!cur.students.length) list.appendChild(el('li', { class: 'class-list-empty' }, 'No students in this class yet.'));
      cur.students.forEach(function (n, i) {
        var li = el('li', { class: 'class-list-item' });
        var inp = el('input', { type: 'text', value: n, maxlength: String(NAME_MAX), 'aria-label': 'Student ' + (i + 1), autocomplete: 'off' });
        inp.addEventListener('change', function () {
          if (!renameStudent(i, inp.value)) { announce(status, 'That name is already on this list.'); paint(); return; }
          paint(); announce(status, 'Name saved.');
        });
        var rm = el('button', { type: 'button', class: 'btn ghost', 'aria-label': 'Remove ' + n }, 'Remove');
        rm.addEventListener('click', function () { removeStudent(i); paint(); announce(status, n + ' was removed.'); });
        li.append(inp, rm); list.appendChild(li);
      });
      ui.appendChild(list);
      ui.appendChild(el('p', { class: 'hint', id: 'classCount' }, cur.students.length ? (cur.students.length + (cur.students.length === 1 ? ' student' : ' students') + ' in ' + cur.name + '.') : ''));

      var pasteLabel = el('label', { class: 'field class-list-field', for: 'classPaste' });
      pasteLabel.append(el('span', null, 'Paste a list'), el('textarea', { id: 'classPaste', rows: '6', 'aria-label': 'Paste student names, one per line or separated by commas' }));
      ui.appendChild(pasteLabel);
      var pasteBtns = el('div', { class: 'class-list-actions' });
      var addP = el('button', { type: 'button', class: 'btn primary', id: 'classPasteAdd' }, 'Add these names');
      var repP = el('button', { type: 'button', class: 'btn', id: 'classPasteReplace' }, 'Replace this class with the pasted list');
      function pasted(replace) {
        var t = document.getElementById('classPaste').value;
        if (!parseList(t).length) { announce(status, 'Paste one or more names first.'); return; }
        addFromText(t, replace); paint(); announce(status, replace ? 'This class now has the pasted list.' : 'Names were added.');
      }
      addP.addEventListener('click', function () { pasted(false); });
      repP.addEventListener('click', function () { pasted(true); });
      pasteBtns.append(addP, repP); ui.appendChild(pasteBtns);

      var done = el('div', { class: 'class-list-actions class-list-done' });
      var saveB = el('button', { type: 'button', class: 'btn primary', id: 'classSave' }, 'Save');
      var cancelB = el('button', { type: 'button', class: 'btn ghost', id: 'classCancel' }, 'Cancel');
      saveB.addEventListener('click', function () { closeEditor(true); });
      cancelB.addEventListener('click', function () { closeEditor(false); });
      done.append(saveB, cancelB); ui.appendChild(done);
      ui.appendChild(status);
      rootEl.appendChild(ui);
    }
    paint();
    document.addEventListener('ma:classes', function () {
      var ae = document.activeElement;
      if (ae && rootEl.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
      paint();
    });
  }

  function boot() {
    var host = document.getElementById('classListSettings');
    if (host) mount(host);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', boot);
  setTimeout(boot, 0);

  root.MAClasses = {
    KEY: KEY, NAME_MAX: NAME_MAX, STUDENT_MAX: STUDENT_MAX, CLASS_MAX: CLASS_MAX,
    load: function () { return snapshot(); },
    students: students, classes: classes, currentId: currentId, current: function () { return JSON.parse(JSON.stringify(current())); },
    setCurrent: setCurrent, setStudents: setStudents,
    addStudent: addStudent, renameStudent: renameStudent, removeStudent: removeStudent, addFromText: addFromText,
    addClass: addClass, renameClass: renameClass, removeClass: removeClass,
    parseList: parseList, mount: mount, reloadIfChanged: reloadIfChanged
  };
})(window);

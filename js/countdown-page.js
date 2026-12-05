/* Countdown page. Dates live in js/calendar-data.js (one calendar per district); when you are signed in, edits are saved to your account so they follow you; when you are signed out, they stay on this device. */
(function () {
  'use strict';
  var C = window.MACount, CV = window.MACountView;
  function BASE() { return (window.MADistrict && window.MADistrict.calendar()) || window.MA_CALENDAR; }
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function announce(m) { var a = $('#announce'); a.textContent = ''; setTimeout(function () { a.textContent = m; }, 30); }
  var user = C.loadUser(), cal, res, lastToday = '', editing = false;
  var uidN = 0; function uid() { uidN++; return 'e' + Date.now().toString(36) + uidN; }
  var LONG_WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], LONG_MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function longDate(s) { var d = new Date(C.num(s) * 86400000); return LONG_WD[d.getUTCDay()] + ', ' + LONG_MO[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear(); }
  function range(a, b) { return b && b !== a ? C.fmt(a) + ' – ' + C.fmt(b) : C.fmt(a); }

  function recompute() { cal = C.build(BASE(), user); lastToday = C.todayPT(); res = C.compute(cal, lastToday); }
  /* Console switch edit-countdown-dates (Premium / Off): changing the district dates. Without the accounts scripts nothing is blocked. */
  function blk(show) { return !!(window.MAFeatures && MAFeatures.blocked && MAFeatures.blocked('edit-countdown-dates', show)); }
  function persist() { C.saveUser(user); }

  /* ---------- results ---------- */
  function renderAll() {
    recompute();
    $('#cdpSub').textContent = BASE().district + ' · ' + BASE().place + ' · ' + BASE().schoolYear + ' school year';
    $('#cdpToday').textContent = 'Today is ' + longDate(lastToday) + ' (Pacific time).';
    CV.render($('#bigBlocks'), res, { compact: false });
    renderProgress(); renderBreaks(); renderHolidays(); renderMine(); renderMineBlocks(); renderSource();
    document.title = 'Countdown · ' + (window.MATeacher ? MATeacher.school() : "Mrs. Ardagna's Classroom");
  }
  function renderProgress() {
    var box = $('#progress'); box.textContent = '';
    if (!res.progress) {
      box.appendChild(el('p', 'cdp-line', res.beforeYear ? 'School has not started yet. The first day is ' + C.fmt(cal.firstDay, true) + ', in ' + C.plural(res.beforeYear.cal, 'day') + '.' : 'The school year is over. ' + C.plural(res.totalSchoolDays, 'school day') + ' were on the calendar.'));
      return;
    }
    var p = res.progress, pr = el('progress', 'cdp-progress'); pr.max = p.total; pr.value = p.done; pr.setAttribute('aria-label', 'School days finished');
    box.append(el('p', 'cdp-line', 'Day ' + p.done + ' of ' + p.total + ': ' + C.plural(p.left, 'school day') + ' left until the last day (not counting today).'), pr);
  }
  function breakRow(b) {
    var li = el('li', 'cdp-item' + (b.state === 'over' ? ' is-over' : '') + (b.state === 'on' || b.state === 'weekend' ? ' is-on' : '')); li.setAttribute('data-break', b.id);
    var left = el('div', 'cdp-item-main'), right = el('div', 'cdp-item-num');
    left.appendChild(el('h3', 'cdp-item-name', b.name + (b.edited ? ' (edited)' : '')));
    if (b.summer) left.appendChild(el('p', 'cdp-item-dates', 'Starts after ' + C.fmt(b.lastSchoolDay, true)));
    else left.appendChild(el('p', 'cdp-item-dates', 'Days off: ' + range(b.start, b.end) + ' · Last school day before: ' + C.fmt(b.lastSchoolDay) + ' · Back at school: ' + (b.firstBack ? C.fmt(b.firstBack) : '—')));
    if (b.note && !b.summer) left.appendChild(el('p', 'cdp-item-note', b.note));
    if (b.state === 'over') right.appendChild(el('span', 'cdp-done', 'Done ✓'));
    else if (b.state === 'on' || b.state === 'weekend') right.appendChild(el('span', 'cdp-now', b.firstBack ? 'On break now · back in ' + C.plural(b.backIn, 'day') : 'On break now'));
    else if (b.state === 'today') right.appendChild(el('span', 'cdp-now', 'Today is the last school day!'));
    else { right.append(el('span', 'cdp-n', String(b.cal)), el('span', 'cdp-u', C.daysWord(b.cal)), el('span', 'cdp-s', C.plural(b.school, 'school day'))); }
    li.append(left, right); return li;
  }
  function renderBreaks() {
    var ul = $('#breaksList'); ul.textContent = '';
    res.breaks.forEach(function (b) { ul.appendChild(breakRow(b)); });
    document.querySelectorAll('input[name=target]').forEach(function (r) { r.checked = r.value === res.mode; });
  }
  function renderHolidays() {
    var ul = $('#holidaysList'); ul.textContent = '';
    if (!res.holidays.length) ul.appendChild(el('li', 'cdp-item', 'No more single days off on the calendar.'));
    res.holidays.forEach(function (h) {
      var li = el('li', 'cdp-item'), left = el('div', 'cdp-item-main'), right = el('div', 'cdp-item-num');
      left.append(el('h3', 'cdp-item-name', h.name + (h.edited ? ' (edited)' : '')), el('p', 'cdp-item-dates', h.label));
      if (h.cal === 0) right.appendChild(el('span', 'cdp-now', 'Today'));
      else right.append(el('span', 'cdp-n sm', String(h.cal)), el('span', 'cdp-u', C.daysWord(h.cal)));
      li.append(left, right); ul.appendChild(li);
    });
  }
  function renderSource() {
    var s = $('#sourceText'); s.textContent = '';
    s.append('Dates for the ', BASE().schoolYear, ' school year come from the district’s board-approved calendar: ');
    var a = el('a', null, BASE().sourceTitle); a.href = BASE().sourceUrl; a.rel = 'noopener'; s.append(a, '. The district’s own calendar page is ');
    var b = el('a', null, BASE().districtPageUrl.replace('https://', '')); b.href = BASE().districtPageUrl; b.rel = 'noopener'; s.append(b, '. These dates were last checked on ' + longDate(BASE().asOf) + '. ');
    s.append('The district can change its calendar, so please confirm anything important with the school.');
    $('#changeNote').textContent = BASE().changeNote || '';
    $('#minDayNote').hidden = !BASE().mondayMinimum; /* only shown for a district whose official calendar says so */
  }

  /* ---------- my events ---------- */
  function renderMine() {
    var ul = $('#mineList'); ul.textContent = '';
    if (!user.custom.length) ul.appendChild(el('li', 'cdp-item hint', 'No countdowns of your own yet.'));
    var byId = {}; res.custom.forEach(function (c) { byId[c.id] = c; });
    user.custom.slice().sort(function (a, b) { return C.num(a.date) - C.num(b.date); }).forEach(function (ev) {
      var c = byId[ev.id], li = el('li', 'cdp-item cdp-mine'); li.setAttribute('data-event', ev.id);
      var name = el('input'); name.type = 'text'; name.value = ev.name; name.maxLength = 60; name.setAttribute('aria-label', 'Event name');
      name.addEventListener('input', function () { ev.name = name.value; persist(); recompute(); renderMineBlocks(); updateCount(); });
      var date = el('input'); date.type = 'date'; date.value = ev.date; date.setAttribute('aria-label', 'Date of ' + ev.name);
      date.addEventListener('input', function () { if (C.isIso(date.value)) { ev.date = date.value; persist(); refreshResults(); updateCount(); } });
      var off = el('input'); off.type = 'checkbox'; off.checked = !!ev.noSchool; off.addEventListener('change', function () { ev.noSchool = off.checked; persist(); refreshResults(); });
      var cnt = el('span', 'cdp-count');
      function updateCount() { var d = C.diff(lastToday, ev.date); cnt.textContent = d < 0 ? 'passed' : d === 0 ? 'Today!' : d + (d === 1 ? ' day' : ' days'); }
      updateCount();
      var del = el('button', 'icon-btn', '✕'); del.type = 'button'; del.setAttribute('aria-label', 'Delete ' + ev.name); del.title = 'Delete';
      del.addEventListener('click', function () { user.custom = user.custom.filter(function (x) { return x !== ev; }); persist(); refreshResults(); renderMine(); announce('Deleted the countdown ' + ev.name); $('#mineName').focus(); });
      var lab = el('label', 'check'); lab.append(off, el('span', null, 'No school'));
      li.append(name, date, lab, cnt, del); ul.appendChild(li);
    });
  }
  function renderMineBlocks() {
    var box = $('#mineBlocks'); if (!box) return;
    CV.renderRefs(box, res, res.custom.map(function (c) { return 'event:' + c.id; }), { compact: true }); box.hidden = !box.children.length;
  }
  function refreshResults() { recompute(); CV.render($('#bigBlocks'), res); renderProgress(); renderBreaks(); renderHolidays(); renderMineBlocks(); }
  $('#mineForm').addEventListener('submit', function (e) {
    e.preventDefault(); var n = $('#mineName').value.trim(), d = $('#mineDate').value;
    if (!n || !C.isIso(d)) { $('#mineNote').textContent = 'Please type a name and pick a date.'; return; }
    user.custom.push({ id: uid(), name: n.slice(0, 60), date: d, noSchool: $('#mineOff').checked }); persist();
    $('#mineName').value = ''; $('#mineDate').value = ''; $('#mineOff').checked = false; $('#mineNote').textContent = 'Added “' + n + '”.';
    refreshResults(); renderMine(); $('#mineName').focus();
  });

  /* ---------- edit district dates ---------- */
  function setOverride(id, field, value, baseValue) {
    if (blk(true)) { renderEditPanel(); return; }
    var o = user.overrides[id] || (user.overrides[id] = {});
    if (C.isIso(value) && value !== baseValue) o[field] = value; else delete o[field];
    if (!Object.keys(o).length) delete user.overrides[id];
    persist(); refreshResults(); markEdited();
  }
  function dateRow(label, id, fields) {
    var row = el('div', 'edit-row'); row.setAttribute('data-edit', id);
    row.appendChild(el('strong', 'edit-name', label));
    fields.forEach(function (f) {
      var lab = el('label', 'edit-field'); lab.appendChild(el('span', null, f.label));
      var inp = el('input'); inp.type = 'date'; inp.value = f.current; inp.setAttribute('data-field', f.key); inp.setAttribute('aria-label', label + ': ' + f.label);
      inp.addEventListener('change', function () { if (!C.isIso(inp.value)) { inp.value = f.current; return; } f.current = inp.value; setOverride(id, f.key, inp.value, f.base); });
      lab.appendChild(inp); row.appendChild(lab);
    });
    var rs = el('button', 'btn small ghost', 'Use district date'); rs.type = 'button'; rs.setAttribute('aria-label', 'Reset ' + label + ' to the district date'); rs.hidden = !user.overrides[id];
    rs.addEventListener('click', function () { if (blk(true)) return; delete user.overrides[id]; persist(); refreshResults(); renderEditPanel(); announce(label + ' reset to the district date'); });
    row.appendChild(rs); return row;
  }
  function markEdited() { document.querySelectorAll('#editDates [data-edit]').forEach(function (r) { var b = r.querySelector('button'); if (b) b.hidden = !user.overrides[r.getAttribute('data-edit')]; }); }
  function renderEditPanel() {
    var box = $('#editDates'); box.textContent = '';
    var B = BASE(), ov = user.overrides;
    box.appendChild(dateRow('First day of school', 'firstDay', [{ key: 'date', label: 'Date', current: cal.firstDay, base: B.firstDay }]));
    box.appendChild(dateRow('Last day of school', 'lastDay', [{ key: 'date', label: 'Date', current: cal.lastDay, base: B.lastDay }]));
    cal.breaks.forEach(function (b, i) { var bb = B.breaks[i]; box.appendChild(dateRow(b.name, b.id, [{ key: 'start', label: 'First day off', current: b.start, base: bb.start }, { key: 'end', label: 'Last day off', current: b.end, base: bb.end }])); });
    cal.holidays.forEach(function (h, i) { box.appendChild(dateRow(h.name, h.id, [{ key: 'date', label: 'Date', current: h.date, base: B.holidays[i].date }])); });
    var all = el('button', 'btn ghost', 'Reset all dates to the district’s'); all.type = 'button';
    all.addEventListener('click', function () { if (blk(true)) return; user.overrides = {}; persist(); refreshResults(); renderEditPanel(); announce('All dates reset to the district calendar'); });
    box.appendChild(all);
  }
  $('#editToggle').setAttribute('data-ma-edit', 'edit-countdown-dates');
  $('#editToggle').addEventListener('click', function () {
    if (!editing && blk(true)) return;
    editing = !editing; this.setAttribute('aria-expanded', editing ? 'true' : 'false'); this.textContent = editing ? 'Done' : 'Edit dates'; $('#editDates').hidden = !editing;
    if (editing) { renderEditPanel(); var f = $('#editDates input'); if (f) f.focus(); }
  });
  document.querySelectorAll('input[name=target]').forEach(function (r) { r.addEventListener('change', function () { if (r.checked) { user.target = r.value; persist(); refreshResults(); announce('Counting to ' + (r.value === 'firstOff' ? 'the first day off' : 'the last school day')); } }); });

  /* ---------- go ---------- */
  function onDistrictChange() { renderAll(); if (editing) renderEditPanel(); }
  document.addEventListener('ma:district', onDistrictChange);
  window.addEventListener('storage', function (e) { if (e.key === 'ma:settings:v1') onDistrictChange(); });
  renderAll();
  setInterval(function () { if (C.todayPT() !== lastToday) { renderAll(); if (editing) renderEditPanel(); } }, 15000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && C.todayPT() !== lastToday) renderAll(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && location.search.indexOf('nosw=1') < 0) navigator.serviceWorker.register('../sw.js').then(function (r) { r.update(); }).catch(function () {});
  window.MACountPage = { get res() { return res; }, get cal() { return cal; } };
})();

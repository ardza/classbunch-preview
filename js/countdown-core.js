/* Countdown logic shared by the Countdown page and the dashboard widget. Pure functions, no network, no DOM.
   Everything is calendar-date arithmetic in Pacific time: "today" is the date in America/Los_Angeles right now. */
(function (root) {
  'use strict';
  var TZ = 'America/Los_Angeles';
  var KEY = 'ma:countdown:v1';
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var dtf;
  function todayPT(now) {
    try { dtf = dtf || new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }); } catch (e) { dtf = null; }
    var d = now || new Date();
    if (dtf) { var p = dtf.formatToParts(d), o = {}; p.forEach(function (x) { o[x.type] = x.value; }); return o.year + '-' + o.month + '-' + o.day; }
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function isIso(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(num(s)); }
  function num(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 : NaN; }
  function iso(n) { var d = new Date(n * 86400000); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
  function dow(s) { return new Date(num(s) * 86400000).getUTCDay(); }
  function fmt(s, withYear) { var d = new Date(num(s) * 86400000); return WD[d.getUTCDay()] + ' ' + MO[d.getUTCMonth()] + ' ' + d.getUTCDate() + (withYear ? ', ' + d.getUTCFullYear() : ''); }
  function diff(a, b) { return num(b) - num(a); }   // whole calendar days from a to b

  /* ---------- user edits (saved to the account when signed in; on this device when signed out) ---------- */
  var idN = 0;
  function newId() { idN++; return 'c' + Math.random().toString(36).slice(2, 7) + Date.now().toString(36).slice(-3) + idN; }
  function loadUser() {
    var u = { target: 'lastDay', overrides: {}, custom: [] };
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && typeof s === 'object') {
        if (s.target === 'firstOff' || s.target === 'lastDay') u.target = s.target;
        if (s.overrides && typeof s.overrides === 'object') u.overrides = s.overrides;
        if (Array.isArray(s.custom)) {
          var seen = {};
          u.custom = s.custom.filter(function (c) { return c && typeof c.name === 'string' && isIso(c.date); }).slice(0, 60).map(function (c) {
            var id = typeof c.id === 'string' && /^[a-z0-9]{3,24}$/i.test(c.id) && !seen[c.id] ? c.id : newId(); seen[id] = 1;
            return { id: id, name: c.name.slice(0, 60), date: c.date, noSchool: !!c.noSchool };
          });
        }
      }
    } catch (e) { /* blocked or corrupt: ignore */ }
    return u;
  }
  function saveUser(u) { try { localStorage.setItem(KEY, JSON.stringify(u)); } catch (e) { /* storage blocked */ } }

  /* ---------- calendar model: apply edits, list days off, school-day helpers ---------- */
  function build(base, user) {
    user = user || { target: 'lastDay', overrides: {}, custom: [] };
    var ov = user.overrides || {};
    function pick(id, key, dflt) { var o = ov[id]; return o && isIso(o[key]) ? o[key] : dflt; }
    var cal = {
      base: base, user: user,
      firstDay: pick('firstDay', 'date', base.firstDay),
      lastDay: pick('lastDay', 'date', base.lastDay),
      breaks: base.breaks.map(function (b) {
        var s = pick(b.id, 'start', b.start), e = pick(b.id, 'end', b.end); if (num(e) < num(s)) e = s;
        return { id: b.id, name: b.name, start: s, end: e, note: b.note || '', edited: !!(ov[b.id] && (isIso(ov[b.id].start) || isIso(ov[b.id].end))) };
      }),
      holidays: base.holidays.map(function (h) { return { id: h.id, name: h.name, date: pick(h.id, 'date', h.date), edited: !!(ov[h.id] && isIso(ov[h.id].date)) }; }),
      custom: user.custom.slice()
    };
    cal.edited = { firstDay: !!(ov.firstDay && isIso(ov.firstDay.date)), lastDay: !!(ov.lastDay && isIso(ov.lastDay.date)) };
    var off = {};
    cal.breaks.forEach(function (b) { for (var d = num(b.start); d <= num(b.end); d++) off[d] = b.name; });
    cal.holidays.forEach(function (h) { off[num(h.date)] = h.name; });
    cal.custom.forEach(function (c) { if (c.noSchool) off[num(c.date)] = c.name; });
    cal.off = off;
    cal.isSchoolDay = function (s) {
      var n = num(s), w = dow(s);
      return w !== 0 && w !== 6 && n >= num(cal.firstDay) && n <= num(cal.lastDay) && !off[n];
    };
    cal.prevSchoolDay = function (s) { for (var n = num(s) - 1, k = 0; k < 400; n--, k++) { if (cal.isSchoolDay(iso(n))) return iso(n); } return null; };
    cal.nextSchoolDay = function (s) { for (var n = num(s) + 1, k = 0; k < 400; n++, k++) { if (cal.isSchoolDay(iso(n))) return iso(n); } return null; };
    /* school days d with a < d <= b (not counting a, counting b) */
    cal.schoolDaysAfter = function (a, b) { var c = 0; for (var n = num(a) + 1; n <= num(b); n++) if (cal.isSchoolDay(iso(n))) c++; return c; };
    cal.totalSchoolDays = (function () { var c = 0; for (var n = num(cal.firstDay); n <= num(cal.lastDay); n++) if (cal.isSchoolDay(iso(n))) c++; return c; })();
    // derived break facts
    cal.breaks.forEach(function (b) { b.lastSchoolDay = cal.prevSchoolDay(b.start); b.firstBack = cal.nextSchoolDay(b.end); });
    return cal;
  }

  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  /* ---------- everything the page and widget show, for one "today" ---------- */
  function compute(cal, today) {
    var mode = cal.user.target === 'firstOff' ? 'firstOff' : 'lastDay';
    var r = { today: today, mode: mode, totalSchoolDays: cal.totalSchoolDays };

    // last day of school
    var L = { date: cal.lastDay, label: fmt(cal.lastDay, true) };
    if (today > cal.lastDay) { L.state = 'over'; L.cal = 0; L.school = 0; }
    else if (today < cal.firstDay) { L.state = 'before'; L.cal = diff(today, cal.lastDay); L.school = cal.schoolDaysAfter(today, cal.lastDay) + 0; }
    else { L.cal = diff(today, cal.lastDay); L.school = cal.schoolDaysAfter(today, cal.lastDay); L.state = L.cal === 0 ? 'today' : 'counting'; }
    r.last = L;
    if (today >= cal.firstDay && today <= cal.lastDay) {
      var done = 0; for (var n = num(cal.firstDay); n <= num(today); n++) if (cal.isSchoolDay(iso(n))) done++;
      r.progress = { done: done, total: cal.totalSchoolDays, left: cal.schoolDaysAfter(today, cal.lastDay) };
    }
    r.beforeYear = today < cal.firstDay ? { firstDay: cal.firstDay, cal: diff(today, cal.firstDay) } : null;

    // breaks (with a countdown for each one that has not finished)
    var list = cal.breaks.map(function (b) {
      var target = mode === 'firstOff' ? b.start : (b.lastSchoolDay || b.start);
      var item = { id: b.id, name: b.name, start: b.start, end: b.end, lastSchoolDay: b.lastSchoolDay, firstBack: b.firstBack, target: target, note: b.note, edited: b.edited };
      item.onBreak = today >= b.start && today <= b.end;
      item.over = today > b.end;
      item.passedLastDay = !!b.lastSchoolDay && today > b.lastSchoolDay;   // break has begun (or is about to) for kids
      if (b.lastSchoolDay && today > b.lastSchoolDay && today < b.start) item.weekendBefore = true;
      item.cal = diff(today, target);
      item.school = b.lastSchoolDay ? cal.schoolDaysAfter(today, b.lastSchoolDay) : 0;
      item.state = item.over ? 'over' : item.onBreak ? 'on' : (today > b.lastSchoolDay) ? 'weekend' : item.cal === 0 ? 'today' : 'counting';
      item.backIn = b.firstBack ? diff(today, b.firstBack) : null;
      item.label = mode === 'firstOff' ? 'Break starts ' + fmt(b.start) : 'Break starts after ' + fmt(b.lastSchoolDay || b.start);
      return item;
    }).sort(function (a, b) { return num(a.start) - num(b.start); });
    // summer: starts the day after the last day of school
    var sumStart = iso(num(cal.lastDay) + 1);
    var sm = { id: 'summer', name: 'Summer Break', start: sumStart, end: '', lastSchoolDay: cal.lastDay, firstBack: null, note: 'Starts after the last day of school', edited: false, summer: true };
    sm.target = mode === 'firstOff' ? sm.start : sm.lastSchoolDay;
    sm.onBreak = today >= sm.start; sm.over = false;
    sm.cal = diff(today, sm.target); sm.school = cal.schoolDaysAfter(today, cal.lastDay); sm.backIn = null;
    sm.state = sm.onBreak ? 'on' : (today > sm.lastSchoolDay) ? 'weekend' : sm.cal === 0 ? 'today' : 'counting';
    sm.label = mode === 'firstOff' ? 'Break starts ' + fmt(sm.start) : 'Break starts after ' + fmt(sm.lastSchoolDay);
    list.push(sm);
    r.breaks = list;
    r.currentBreak = list.filter(function (b) { return b.state === 'on' || b.state === 'weekend'; })[0] || null;
    // next break = the first one still ahead (its last school day has not passed); summer comes last
    // a real break that an edit pushed past the last day of school is skipped: summer comes first
    var nb = list.filter(function (b) { return (b.state === 'today' || b.state === 'counting') && (b.summer || num(b.start) <= num(cal.lastDay)); })[0];
    r.nextBreak = nb || null;

    // other days off: every one (for pickers) and the ones still to come (for lists)
    r.allHolidays = cal.holidays.map(function (h) { return { id: h.id, name: h.name, date: h.date, cal: diff(today, h.date), edited: h.edited, label: fmt(h.date, true) }; })
      .sort(function (a, b) { return num(a.date) - num(b.date); });
    r.holidays = r.allHolidays.filter(function (h) { return h.cal >= 0; }).sort(function (a, b) { return a.cal - b.cal; });

    // user's own events (soonest first; past ones last)
    r.custom = cal.custom.map(function (c) { return { id: c.id, name: c.name, date: c.date, noSchool: !!c.noSchool, cal: diff(today, c.date), label: fmt(c.date, true) }; })
      .sort(function (a, b) { var pa = a.cal < 0, pb = b.cal < 0; return pa !== pb ? (pa ? 1 : -1) : (pa ? b.cal - a.cal : a.cal - b.cal); });
    return r;
  }

  /* every countdown she can show: refs are 'last', 'next', 'break:<id>', 'holiday:<id>', 'event:<id>' */
  var REF = /^(last|next|(break|holiday|event):[a-z0-9]{1,24})$/i;
  function isRef(s) { return typeof s === 'string' && REF.test(s); }
  function cleanRefs(a) { var out = []; (Array.isArray(a) ? a : []).forEach(function (x) { if (isRef(x) && out.indexOf(x) < 0 && out.length < 40) out.push(x); }); return out; }
  function catalog(r) {
    var o = [{ ref: 'last', group: 'School year', name: 'Last day of school' }, { ref: 'next', group: 'School year', name: 'Next break (switches by itself)' }];
    r.breaks.forEach(function (b) { o.push({ ref: 'break:' + b.id, group: 'Breaks', name: b.name }); });
    r.allHolidays.forEach(function (h) { o.push({ ref: 'holiday:' + h.id, group: 'Days off', name: h.name + ' (' + fmt(h.date) + ')' }); });
    r.custom.slice().sort(function (a, b) { return num(a.date) - num(b.date); }).forEach(function (c) { o.push({ ref: 'event:' + c.id, group: 'My countdowns', name: c.name + ' (' + fmt(c.date) + ')' }); });
    return o;
  }

  /* short human text for a number of calendar days */
  function daysWord(n) { return n === 1 ? 'day' : 'days'; }

  root.MACount = { TZ: TZ, KEY: KEY, todayPT: todayPT, isIso: isIso, num: num, iso: iso, fmt: fmt, diff: diff, dow: dow, loadUser: loadUser, saveUser: saveUser, build: build, compute: compute, plural: plural, daysWord: daysWord, isRef: isRef, cleanRefs: cleanRefs, catalog: catalog, newId: newId };
})(window);

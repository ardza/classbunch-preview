/* School lunch for the dashboard. Fetched in the browser from Cajon Valley USD's
   public MealViewer feed (CORS is *), no account, no API key, no cookies:
     GET https://api.mealviewer.com/api/v4/school/ElemSchools/YYYY-MM-DD/YYYY-MM-DD/0
   We ask only for today; if today has no Lunch menu we also ask for the next two
   calendar days (never more than three days in total) to find the next school day.
   The last good answer is cached in localStorage with the date so the widget can
   still show something offline. */
(function (root) {
  'use strict';
  var SCHOOL = 'ElemSchools';
  var HOST = 'api.mealviewer.com';
  var PAGE = 'https://schools.mealviewer.com/school/ElemSchools';
  var CREDIT = 'Menu from Cajon Valley Child Nutrition via MealViewer';
  var TTL = 60 * 60 * 1000;   // refresh about once an hour
  var KEY = 'ma:lunch:v1';
  var TZ = 'America/Los_Angeles';
  var MAX_SPAN = 3;           // never request a range longer than this many days

  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function todayISO(d) {
    d = d || new Date();
    var parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
    var g = {}; parts.forEach(function (p) { g[p.type] = p.value; });
    return g.year + '-' + g.month + '-' + g.day;
  }
  function addDays(iso, n) {
    var p = iso.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2] + n);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function daysApart(a, b) {
    var pa = a.split('-').map(Number), pb = b.split('-').map(Number);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
  }
  function urlFor(start, end) {
    return 'https://' + HOST + '/api/v4/school/' + SCHOOL + '/' + start + '/' + end + '/0';
  }
  function prettyDate(iso, weekday) {
    var p = iso.split('-').map(Number);
    var months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var name = weekday || days[new Date(p[0], p[1] - 1, p[2]).getDay()];
    return name + ', ' + months[p[1] - 1] + ' ' + p[2];
  }

  /* menuSchedules[] -> dateInformation.dateFull + Lunch block -> cafeteria lines -> foodItem names */
  function parse(j) {
    var out = [];
    if (!j || !Array.isArray(j.menuSchedules)) return out;
    j.menuSchedules.forEach(function (ms) {
      var di = ms.dateInformation || {};
      var date = di.dateFull ? String(di.dateFull).slice(0, 10) : '';
      var lunch = (ms.menuBlocks || []).filter(function (b) { return b && b.blockName === 'Lunch' && !b.blackedOut; })[0];
      var items = [], seen = {};
      if (lunch) {
        (((lunch.cafeteriaLineList || {}).data) || []).forEach(function (line) {
          (((line.foodItemList || {}).data) || []).forEach(function (it) {
            if (!it || it.object !== 'foodItem') return;
            var name = String(it.item_Name || '').trim();
            if (!name || seen[name]) return;
            seen[name] = true;
            items.push({ name: name, type: it.item_Type ? String(it.item_Type) : '' });
          });
        });
      }
      if (date) out.push({ date: date, weekday: di.weekDayName || '', items: items });
    });
    return out;
  }

  /* ENTREES are mains; everything else is a side. If types are missing, the widget shows a plain list. */
  function groups(items) {
    var mains = [], sides = [];
    var typed = (items || []).some(function (i) { return i.type; });
    if (!typed) return null;
    items.forEach(function (i) {
      if (String(i.type).toUpperCase() === 'ENTREES') mains.push(i.name);
      else sides.push(i.name);
    });
    if (!mains.length || !sides.length) return null;
    return { mains: mains, sides: sides };
  }

  function read() { try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && typeof s.at === 'number' && Array.isArray(s.days) && s.date ? s : null; } catch (e) { return null; } }
  function write(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked */ } }

  function fetchRange(start, end) {
    var span = daysApart(start, end) + 1;
    if (span < 1 || span > MAX_SPAN) return Promise.reject(new Error('range'));
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, 10000);
    return fetch(urlFor(start, end), { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (j) { clearTimeout(t); return parse(j); })
      .catch(function (e) { clearTimeout(t); throw e; });
  }

  function pick(days, iso) {
    for (var i = 0; i < days.length; i++) if (days[i].date === iso) return days[i];
    return null;
  }

  var inflight = null;
  /* resolves {ok, stale, at, today, lunch, next} or {ok:false}; never rejects */
  function get(opts) {
    var force = opts && opts.force, today = todayISO(), cached = read();
    if (!force && cached && cached.date === today && Date.now() - cached.at < TTL) return Promise.resolve(shape(cached, false));
    if (inflight) return inflight;
    inflight = new Promise(function (resolve) {
      function fail() { inflight = null; resolve(cached ? shape(cached, true) : { ok: false }); }
      fetchRange(today, today).then(function (days) {
        var tod = pick(days, today) || { date: today, weekday: '', items: [] };
        if (tod.items.length) {
          var s = { at: Date.now(), date: today, days: [tod] };
          write(s); inflight = null; resolve(shape(s, false)); return;
        }
        var d1 = addDays(today, 1), d2 = addDays(today, 2);
        fetchRange(d1, d2).then(function (more) {
          var next = null;
          more.forEach(function (d) { if (!next && d.items.length) next = d; });
          var stored = [tod]; if (next) stored.push(next);
          var s = { at: Date.now(), date: today, days: stored };
          write(s); inflight = null; resolve(shape(s, false));
        }).catch(function () {
          /* today loaded (empty) but the next-day fetch failed: still a usable "no lunch today" answer */
          var s = { at: Date.now(), date: today, days: [tod] };
          write(s); inflight = null; resolve(shape(s, false));
        });
      }).catch(fail);
    });
    return inflight;
  }

  function shape(s, stale) {
    var lunch = null, next = null;
    (s.days || []).forEach(function (d) {
      if (d.date === s.date && d.items && d.items.length) lunch = d;
      else if (!lunch && d.date !== s.date && d.items && d.items.length && !next) next = d;
    });
    /* if the cached record is for a previous calendar day, treat its menu as "next" so we can label the date */
    if (!lunch && !next) {
      (s.days || []).forEach(function (d) { if (!next && d.items && d.items.length) next = d; });
    }
    return { ok: true, stale: stale, at: s.at, today: s.date, lunch: lunch, next: lunch ? null : next };
  }

  function cachedAge() { var c = read(); return c ? Date.now() - c.at : Infinity; }
  function cachedDate() { var c = read(); return c ? c.date : ''; }

  root.MALunch = {
    SCHOOL: SCHOOL, HOST: HOST, PAGE: PAGE, CREDIT: CREDIT, TTL: TTL, KEY: KEY, MAX_SPAN: MAX_SPAN,
    todayISO: todayISO, addDays: addDays, urlFor: urlFor, prettyDate: prettyDate, parse: parse, groups: groups,
    get: get, cachedAge: cachedAge, cachedDate: cachedDate
  };
})(window);

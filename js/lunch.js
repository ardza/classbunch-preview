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

  /* ENTREES are the mains we show (first two in feed order). If the feed omits types, items are treated as mains. */
  function mains(items) {
    var list = items || [], typed = list.some(function (i) { return i && i.type; }), out = [];
    list.forEach(function (i) {
      var name = tidy(typeof i === 'string' ? i : (i && i.name));
      if (!name) return;
      if (!typed || String(i.type).toUpperCase() === 'ENTREES') out.push(name);
    });
    return out.slice(0, 2);
  }

  /* Drop district tags and flatten "Chicken, Drumstick Breaded, CVUSD" → "Chicken Drumstick Breaded". */
  function tidy(name) {
    var n = String(name || '').replace(/\s+/g, ' ').trim();
    n = n.replace(/\s*[,;:\-–—]?\s*\b(CVUSD|CUSD|USD|Cajon Valley)\b\.?\s*/gi, ' ');
    n = n.replace(/\s*,\s*/g, ' ');
    return n.replace(/\s+/g, ' ').trim();
  }

  /* Serving temperature. MealViewer has no hot/cold flag, so we classify by name.
     Edit COLD and HOT_OVERRIDE here — this is the only place. A dish is cold if
     its name contains a COLD phrase (any case), unless it also contains a
     HOT_OVERRIDE phrase. Everything else, including chicken, pizza, burger,
     pasta, tacos, breakfast, and nuggets, is hot.
     COLD: Munch A Lunch, Uncrustable, Power Up, Snack Pack, Combo Sandwich,
     sandwich, salad, wrap, yogurt.
     HOT_OVERRIDE: "Patty Sandwich" (e.g. Veggie Patty Sandwich) is a cooked
     burger-style sandwich and is hot, even though the name includes "sandwich".
     "Grilled Cheese" (Ramona elementary) is a cooked sandwich and is also hot. */
  var COLD = ['munch a lunch', 'uncrustable', 'power up', 'snack pack', 'combo sandwich', 'sandwich', 'salad', 'wrap', 'yogurt'];
  var HOT_OVERRIDE = ['patty sandwich', 'grilled cheese'];
  function isCold(name) {
    var n = String(name || '').toLowerCase(), i;
    for (i = 0; i < HOT_OVERRIDE.length; i++) if (n.indexOf(HOT_OVERRIDE[i]) !== -1) return false;
    for (i = 0; i < COLD.length; i++) if (n.indexOf(COLD[i]) !== -1) return true;
    return false;
  }
  function tempOf(name) { return isCold(name) ? 'cold' : 'hot'; }

  /* Original icons: a flame (hot) and a snowflake (cold). Dark outlines so the shape reads without the color. */
  function iconHot() {
    return '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M16 3.5C16 3.5 8.5 13 8.5 19.2a7.5 7.5 0 1 0 15 0C23.5 13 16 3.5 16 3.5Z" fill="#E25A12" stroke="#6B2200" stroke-width="2.2" stroke-linejoin="round"/><path d="M16 14.5c-2.2 3.2-2.1 5.6 0 8 2.1-2.4 2.2-4.8 0-8Z" fill="#FFD056" stroke="#6B2200" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  }
  function iconCold() {
    return '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><g fill="none" stroke="#0B4F8A" stroke-width="2.3" stroke-linecap="round"><path d="M16 3v26M5.7 9.5l20.6 13M5.7 22.5l20.6-13"/><path d="M16 7.2l-3.1-3.1M16 7.2l3.1-3.1M16 24.8l-3.1 3.1M16 24.8l3.1 3.1M8.8 11l-3.8.1M8.8 11l-1.8 3.3M23.2 11l3.8.1M23.2 11l1.8 3.3M8.8 21l-3.8-.1M8.8 21l-1.8-3.3M23.2 21l3.8-.1M23.2 21l1.8-3.3"/></g><circle cx="16" cy="16" r="2.3" fill="#0B4F8A"/></svg>';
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

  function districtId() { return (root.MADistrict && root.MADistrict.id()) || 'cajon'; }
  function credit() {
    if (districtId() === 'ramona' && root.MALunchRamona) return root.MALunchRamona.CREDIT;
    return CREDIT;
  }
  function page() {
    if (districtId() === 'ramona' && root.MALunchRamona) return root.MALunchRamona.PAGE;
    return PAGE;
  }

  var inflight = null;
  /* resolves {ok, stale, at, today, lunch, next, district, credit, page, status?} or {ok:false}; never rejects */
  function get(opts) {
    if (districtId() === 'ramona' && root.MALunchRamona) {
      return root.MALunchRamona.get(opts).then(function (r) { r.district = 'ramona'; r.credit = r.credit || credit(); r.page = r.page || page(); return r; });
    }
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
    return { ok: true, stale: stale, at: s.at, today: s.date, lunch: lunch, next: lunch ? null : next, district: 'cajon', credit: CREDIT, page: PAGE };
  }

  function cachedAge() { var c = read(); return c ? Date.now() - c.at : Infinity; }
  function cachedDate() { var c = read(); return c ? c.date : ''; }

  root.MALunch = {
    SCHOOL: SCHOOL, HOST: HOST, PAGE: PAGE, CREDIT: CREDIT, TTL: TTL, KEY: KEY, MAX_SPAN: MAX_SPAN,
    todayISO: todayISO, addDays: addDays, urlFor: urlFor, prettyDate: prettyDate, parse: parse, mains: mains, tidy: tidy, COLD: COLD, HOT_OVERRIDE: HOT_OVERRIDE, tempOf: tempOf, iconHot: iconHot, iconCold: iconCold,
    get: get, cachedAge: cachedAge, cachedDate: cachedDate, credit: credit, page: page, districtId: districtId
  };
})(window);

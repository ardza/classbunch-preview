/* Ramona Unified elementary lunch for December 2026.
   There is no live MealViewer/Nutrislice/SchoolCafe feed for this district (verified empty).
   Menus are public Google Drive PDFs linked from the district School Menus page. Only
   the December 2026 elementary menu was posted as of 2026-12-03; every Ramona elementary
   school shares that menu. Dates and entrees were copied from the PDF (downloaded and
   checked by eye), not invented. Later months show "Menu not posted yet". */
(function (root) {
  'use strict';
  var PAGE = 'https://www.ramonausd.net/en-US/food-services-d500f71f/school-menus-23384436';
  var CREDIT = 'December menu from Ramona Unified School District Food & Nutrition Services';
  var PDF = 'https://drive.google.com/file/d/10jvzqTjqG2C-RIUGuJPFOBRYd575HNkj/view';
  /* Two entrees per school day, in the order printed (hot choice, then cold choice). */
  var MENU = {
    '2026-12-01': ['Chili Cheese Nachos', 'Bean & Cheese Burrito'],
    '2026-12-02': ['Stuffed Crust Pepperoni Pizza', 'Yogurt, Fruit and Granola Parfait'],
    '2026-12-03': ['French Toast w/Sausage', 'Grilled Cheese Sandwich'],
    '2026-12-04': ['Cheeseburger', 'Yogurt, String Cheese & Cracker'],
    '2026-12-07': ['Pizza Stick', 'PB&J Sandwich'],
    '2026-12-08': ['Crunchy Beef Tacos', 'Bean & Cheese Burrito'],
    '2026-12-09': ['Pepperoni Pan Pizza', 'Yogurt, Fruit and Granola Parfait'],
    '2026-12-10': ['Mac & Cheese', 'Grilled Cheese Sandwich'],
    '2026-12-11': ['Hot Dogs w/Tater Tots', 'Yogurt, String Cheese & Cracker'],
    '2026-12-14': ['Chicken Tenders', 'PB&J Sandwich'],
    '2026-12-15': ['Chili Cheese Nachos', 'Bean & Cheese Burrito'],
    '2026-12-16': ['Stuffed Crust Pepperoni Pizza', 'Yogurt, Fruit and Granola Parfait'],
    '2026-12-17': ['Crispy Chicken Drumstick with Mashed Potatoes', 'Grilled Cheese Sandwich'],
    '2026-12-18': ['Chicken Patty Sandwich', 'Yogurt, String Cheese & Cracker']
  };
  var TZ = 'America/Los_Angeles';

  function todayISO(d) {
    d = d || new Date();
    var parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
    var g = {}; parts.forEach(function (p) { g[p.type] = p.value; });
    return g.year + '-' + g.month + '-' + g.day;
  }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function addDays(iso, n) {
    var p = iso.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2] + n);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function weekdayName(iso) {
    var p = iso.split('-').map(Number);
    return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(p[0], p[1] - 1, p[2]).getDay()];
  }
  function isWeekend(iso) {
    var p = iso.split('-').map(Number);
    var w = new Date(p[0], p[1] - 1, p[2]).getDay();
    return w === 0 || w === 6;
  }
  function isSchoolDay(iso) {
    if (isWeekend(iso)) return false;
    var cal = (root.MADistrict && root.MADistrict.calendar && root.MADistrict.id() === 'ramona')
      ? root.MADistrict.calendar()
      : (root.MA_CALENDARS && root.MA_CALENDARS.ramona);
    if (cal && root.MACount) {
      var built = root.MACount.build(cal, { target: 'lastDay', overrides: {}, custom: [] });
      return built.isSchoolDay(iso);
    }
    return !!MENU[iso];
  }
  function asDay(iso, names) {
    return {
      date: iso,
      weekday: weekdayName(iso),
      items: (names || []).map(function (n) { return { name: n, type: 'ENTREES' }; })
    };
  }
  /* { kind: 'menu'|'no-school'|'not-posted', day? } */
  function lookup(iso) {
    if (MENU[iso]) return { kind: 'menu', day: asDay(iso, MENU[iso]) };
    if (!isSchoolDay(iso)) return { kind: 'no-school' };
    return { kind: 'not-posted' };
  }
  function nextMenu(iso) {
    var d = iso, i, hit;
    for (i = 0; i < 21; i++) {
      d = addDays(d, 1);
      hit = lookup(d);
      if (hit.kind === 'menu') return hit.day;
      if (hit.kind === 'not-posted') return null; /* a later school day has no posted menu; stop */
    }
    return null;
  }
  function get(opts) {
    var today = (opts && opts.today) || todayISO();
    var hit = lookup(today), lunch = null, next = null, status = '';
    if (hit.kind === 'menu') lunch = hit.day;
    else {
      status = hit.kind === 'no-school' ? 'no-school' : 'not-posted';
      next = nextMenu(today);
    }
    return Promise.resolve({
      ok: true, stale: false, at: Date.now(), today: today,
      lunch: lunch, next: next, status: status,
      district: 'ramona', credit: CREDIT, page: PAGE
    });
  }

  root.MALunchRamona = {
    PAGE: PAGE, CREDIT: CREDIT, PDF: PDF, MENU: MENU,
    todayISO: todayISO, addDays: addDays, lookup: lookup, get: get, isSchoolDay: isSchoolDay
  };
})(window);

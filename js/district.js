/* School district: saved in the same settings object as the theme and teacher name
   (localStorage "ma:settings:v1", field district). Default is Cajon Valley so existing
   behavior is unchanged. Switching dispatches "ma:district" and is heard across tabs. */
(function (root) {
  'use strict';
  var KEY = 'ma:settings:v1';
  var CAJON = 'cajon', RAMONA = 'ramona';
  var OPTIONS = [
    { id: CAJON, label: 'Cajon Valley Unified School District' },
    { id: RAMONA, label: 'Ramona Unified School District' }
  ];
  function readAll() { try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } }
  function idFrom(v) {
    var s = String(v == null ? '' : v).trim();
    if (s === RAMONA || s === OPTIONS[1].label) return RAMONA;
    return CAJON;
  }
  function option(n) { return OPTIONS.filter(function (o) { return o.id === n; })[0] || OPTIONS[0]; }
  function id() { return idFrom(readAll().district); }
  function label() { return option(id()).label; }
  function isDefault() { return id() === CAJON; }
  function calendar() {
    var all = root.MA_CALENDARS, n = id();
    if (all && all[n]) return all[n];
    return root.MA_CALENDAR;
  }
  function save(v) {
    var s = readAll(), n = idFrom(v); s.v = 1;
    if (n !== CAJON) s.district = n; else delete s.district;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked: still applies until the page closes */ }
    return n;
  }
  function set(v) {
    var n = save(v);
    try { document.dispatchEvent(new CustomEvent('ma:district', { detail: { id: n, label: option(n).label } })); } catch (e) { }
    return n;
  }
  root.MADistrict = { KEY: KEY, DEFAULT: CAJON, OPTIONS: OPTIONS, id: id, label: label, set: set, get: label, isDefault: isDefault, calendar: calendar };
})(window);

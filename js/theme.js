/* Site theme. Loaded in <head> (no defer) so the saved theme is on the page before anything is painted: no flash.
   The choice is saved in this browser only (localStorage "ma:settings:v1"). Themes are plain CSS variables in css/site.css. */
(function (root) {
  'use strict';
  var KEY = 'ma:settings:v1';
  var THEMES = [
    { id: 'default', name: 'Default', blurb: 'The original warm cream and teal.', color: '#0E6F78' },
    { id: 'fall', name: 'Fall', blurb: 'Pumpkin orange, maple red and a little pumpkin.', color: '#9A4A12' },
    { id: 'winter', name: 'Winter', blurb: 'A dusky winter night, snowflakes and falling snow.', color: '#15233A' },
    { id: 'spring', name: 'Spring', blurb: 'Fresh green with pink blossoms.', color: '#2C7A43' },
    { id: 'summer', name: 'Summer', blurb: 'Sunny yellow and sky blue.', color: '#00708F' }
  ];
  function valid(id) { return THEMES.some(function (t) { return t.id === id; }); }
  function readAll() { try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } }
  function get() { var t = readAll().theme; return valid(t) ? t : 'default'; }
  function snowOn() { return readAll().snow !== false; }   // default on
  function save(partial) {
    var s = readAll(); s.v = 1;
    if (partial.theme != null) s.theme = partial.theme;
    if (partial.snow != null) s.snow = !!partial.snow;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked: still applies until the page closes */ }
  }
  function paint(id) {
    var r = document.documentElement;
    if (id === 'default') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', id);
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', THEMES.filter(function (t) { return t.id === id; })[0].color);
    try { document.dispatchEvent(new CustomEvent('ma:theme', { detail: { theme: id, snow: snowOn() } })); } catch (e) { /* very old browsers */ }
  }
  function set(id) { if (!valid(id)) return false; save({ theme: id }); paint(id); return true; }
  function setSnow(on) { save({ snow: !!on }); paint(get()); return true; }
  paint(get());
  document.addEventListener('DOMContentLoaded', function () { paint(get()); });
  window.addEventListener('storage', function (e) { if (e.key === KEY) paint(get()); });   // another tab changed it
  root.MATheme = { THEMES: THEMES, KEY: KEY, valid: valid, get: get, set: set, readAll: readAll, snowOn: snowOn, setSnow: setSnow };
})(window);

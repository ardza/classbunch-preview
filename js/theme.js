/* Site theme. Loaded in <head> (no defer) so the saved theme is on the page before anything is painted: no flash.
   The choice is saved in localStorage ("ma:settings:v1"). When you are signed in, it is saved to your account so it follows you. Themes are plain CSS variables in css/site.css. */
(function (root) {
  'use strict';
  var KEY = 'ma:settings:v1';
  var THEMES = [
    { id: 'default', name: 'Default', blurb: 'The original warm cream and teal.', color: '#0E6F78' },
    { id: 'fall', name: 'Fall', blurb: 'Pumpkin orange, maple red, a little pumpkin and falling leaves.', color: '#9A4A12' },
    { id: 'winter', name: 'Winter', blurb: 'A dusky winter night, snowflakes and falling snow.', color: '#15233A' },
    { id: 'spring', name: 'Spring', blurb: 'Fresh green, pink blossoms, butterflies and bees.', color: '#2C7A43' },
    { id: 'summer', name: 'Summer', blurb: 'Sunny yellow and sky blue.', color: '#00708F' },
    { id: 'ocean', name: 'Ocean', blurb: 'Sandy sun and sea blue, with waves, shells, starfish, seagulls and a little crab.', color: '#0A7C94' },
    { id: 'western', name: 'Western', blurb: 'Leather, wood and desert tones under a dusty sunset, with hats, boots, horseshoes, stars and cacti.', color: '#8A4B1F' },
    { id: 'lava', name: 'Lava Lamp', blurb: 'A bubbling lava-lamp background you can color and tune, with the same looks as the Quiet Time lamp.', color: '#5B2A7A' }
  ];
  function valid(id) { return THEMES.some(function (t) { return t.id === id; }); }
  function readAll() { try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } }
  function get() { var t = readAll().theme; return valid(t) ? t : 'default'; }
  function fxOn() {
    var s = readAll();
    if (typeof s.fx === 'boolean') return s.fx;
    if (s.snow === false) return false;   // migrate the older "Snow effect" flag
    return true;
  }
  function snowOn() { return fxOn(); }
  function save(partial) {
    var s = readAll(); s.v = 1;
    if (partial.theme != null) s.theme = partial.theme;
    if (partial.fx != null) { s.fx = !!partial.fx; s.snow = s.fx; }
    else if (partial.snow != null) { s.fx = !!partial.snow; s.snow = s.fx; }
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked: still applies until the page closes */ }
  }
  function paint(id) {
    var cur = readAll();
    if (typeof cur.fx !== 'boolean' && cur.snow === false) save({ fx: false });
    var r = document.documentElement;
    if (id === 'default') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', id);
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', THEMES.filter(function (t) { return t.id === id; })[0].color);
    try { document.dispatchEvent(new CustomEvent('ma:theme', { detail: { theme: id, fx: fxOn(), snow: fxOn() } })); } catch (e) { /* very old browsers */ }
  }
  function set(id) { if (!valid(id)) return false; save({ theme: id }); paint(id); return true; }
  function setFx(on) { save({ fx: !!on }); paint(get()); return true; }
  function setSnow(on) { return setFx(on); }
  paint(get());
  document.addEventListener('DOMContentLoaded', function () { paint(get()); });
  window.addEventListener('storage', function (e) { if (e.key === KEY) paint(get()); });   // another tab changed it
  root.MATheme = { THEMES: THEMES, KEY: KEY, valid: valid, get: get, set: set, readAll: readAll, fxOn: fxOn, setFx: setFx, snowOn: snowOn, setSnow: setSnow };
  /* Load the Lava Lamp background on every page that already loads theme.js. */
  (function () {
    if (root.MALavaBg) return;
    var tag = document.currentScript || document.querySelector('script[src*="theme.js"]');
    if (!tag || !tag.src) return;
    var s = document.createElement('script');
    var q = tag.src.indexOf('?');
    s.src = tag.src.replace(/theme\.js[^/]*$/, 'lava-bg.js' + (q >= 0 ? tag.src.slice(q) : ''));
    tag.parentNode.insertBefore(s, tag.nextSibling);
  })();
  /* ?edit=1 on a unit game: keep the picker hidden until the game script decides (games-common.js planWait), so it never flashes */
  try { if (new URLSearchParams(location.search).get('edit') === '1' && /\/games\/(matching|hangman|password|scramble)\//.test(location.pathname)) document.documentElement.classList.add('gx-edit-link'); } catch (e) {}
})(window);

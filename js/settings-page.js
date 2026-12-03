/* Settings page: theme picker. Themes are CSS variables (css/site.css); js/theme.js saves and applies the choice. */
(function () {
  'use strict';
  var T = window.MATheme, grid = document.getElementById('themeGrid'), note = document.getElementById('themeNote');
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var HINTS = {
    fall: 'Gentle falling leaves, and a little leaf drift on top of the widgets. Off if you prefer less motion.',
    winter: 'Gentle falling snow, and a little snow on top of the widgets. Off if you prefer less motion.',
    spring: 'A few butterflies and bees wander the page and sometimes land on a widget. Off if you prefer less motion.',
    ocean: 'Gentle waves along the bottom, a few seagulls, bubbles and a little crab. Off if you prefer less motion.',
    western: 'A tumbleweed rolls slowly along the bottom and a little dust drifts by. Off if you prefer less motion.'
  };
  function syncToggles() {
    var on = T.fxOn();
    Array.prototype.forEach.call(grid.querySelectorAll('.fx-toggle input[type=checkbox]'), function (cb) { cb.checked = on; });
  }
  var cur = T.get();
  T.THEMES.forEach(function (t) {
    var lab = el('label', 'theme-opt tp-' + t.id), inp = el('input'); inp.type = 'radio'; inp.name = 'theme'; inp.value = t.id; inp.checked = t.id === cur;
    inp.setAttribute('aria-describedby', 'tb-' + t.id);
    var name = el('span', 'theme-name'); name.append(el('span', null, t.name), el('span', 'theme-check', 'In use'));
    var sw = el('span', 'theme-swatch'); sw.setAttribute('aria-hidden', 'true'); ['s1', 's2', 's3', 's4'].forEach(function (c) { sw.appendChild(el('i', c)); });
    var strip = el('span', 'theme-strip'); strip.setAttribute('aria-hidden', 'true'); strip.style.display = 'block';
    var bl = el('span', 'theme-blurb', t.blurb); bl.id = 'tb-' + t.id; bl.style.display = 'block';
    lab.append(inp, name, bl, sw, strip);
    inp.addEventListener('change', function () {
      if (!inp.checked) return; T.set(t.id); note.textContent = t.name + ' theme is on.';
      var a = document.getElementById('announce'); a.textContent = ''; setTimeout(function () { a.textContent = t.name + ' theme is on'; }, 30);
    });
    if (HINTS[t.id]) {
      var wrap = el('span', 'fx-toggle snow-toggle');
      var cb = el('input'); cb.type = 'checkbox'; cb.id = 'fxToggle-' + t.id; cb.checked = T.fxOn();
      cb.setAttribute('aria-describedby', 'fxHint-' + t.id);
      if (t.id === 'winter') cb.id = 'fxToggle';   // stable id used by tests; the others stay unique
      var labt = el('span', null, 'Seasonal effects');
      var hint = el('span', 'hint'); hint.id = 'fxHint-' + t.id; hint.textContent = HINTS[t.id];
      wrap.append(cb, labt, hint);
      cb.addEventListener('click', function (e) { e.stopPropagation(); });
      cb.addEventListener('change', function () {
        T.setFx(cb.checked);
        syncToggles();
        var msg = cb.checked ? 'Seasonal effects are on.' : 'Seasonal effects are off.';
        note.textContent = msg;
        var a = document.getElementById('announce'); a.textContent = ''; setTimeout(function () { a.textContent = msg; }, 30);
      });
      lab.appendChild(wrap);
    }
    grid.appendChild(lab);
  });
  /* teacher name: saved as you type, applied to this page's header right away */
  (function () {
    var N = window.MATeacher, inp = document.getElementById('teacherName'); if (!N || !inp) return;
    var prev = document.getElementById('namePreview'), nn = document.getElementById('nameNote');
    function show() { prev.textContent = N.school(); }
    inp.value = N.isDefault() ? '' : N.get(); show();
    inp.addEventListener('input', function () {
      var used = N.set(inp.value); show();
      nn.textContent = inp.value.trim() ? 'Saved. The header now says “' + N.school() + '”.' : 'Empty, so the default name is used.';
    });
    document.getElementById('nameReset').addEventListener('click', function () { inp.value = ''; N.set(''); show(); nn.textContent = 'Back to the default name.'; inp.focus(); });
    window.addEventListener('storage', function (e) { if (e.key === T.KEY) { inp.value = N.isDefault() ? '' : N.get(); show(); } });
  })();
  window.addEventListener('storage', function (e) {
    if (e.key !== T.KEY) return;
    var c = T.get(); Array.prototype.forEach.call(grid.querySelectorAll('input[name=theme]'), function (i) { i.checked = i.value === c; });
    syncToggles();
  });
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && location.search.indexOf('nosw=1') < 0) {
    navigator.serviceWorker.register('../sw.js').then(function (r) { r.update(); }).catch(function () {});
  }
})();

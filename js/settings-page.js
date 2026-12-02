/* Settings page: theme picker. Themes are CSS variables (css/site.css); js/theme.js saves and applies the choice. */
(function () {
  'use strict';
  var T = window.MATheme, grid = document.getElementById('themeGrid'), note = document.getElementById('themeNote');
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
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
    if (t.id === 'winter') {
      var wrap = el('span', 'snow-toggle');
      var cb = el('input'); cb.type = 'checkbox'; cb.id = 'snowToggle'; cb.checked = T.snowOn();
      cb.setAttribute('aria-describedby', 'snowHint');
      var labt = el('span', null, 'Snow effect');
      var hint = el('span', 'hint'); hint.id = 'snowHint'; hint.textContent = 'Gentle falling snow, and a little snow on top of the widgets. Off if you prefer less motion.';
      wrap.append(cb, labt, hint);
      cb.addEventListener('click', function (e) { e.stopPropagation(); });   // don't also select the theme card
      cb.addEventListener('change', function () {
        T.setSnow(cb.checked);
        var msg = cb.checked ? 'Snow effect is on.' : 'Snow effect is off.';
        note.textContent = msg;
        var a = document.getElementById('announce'); a.textContent = ''; setTimeout(function () { a.textContent = msg; }, 30);
      });
      lab.appendChild(wrap);
    }
    grid.appendChild(lab);
  });
  window.addEventListener('storage', function (e) {
    if (e.key !== T.KEY) return;
    var c = T.get(); Array.prototype.forEach.call(grid.querySelectorAll('input[name=theme]'), function (i) { i.checked = i.value === c; });
    var st = document.getElementById('snowToggle'); if (st) st.checked = T.snowOn();
  });
})();

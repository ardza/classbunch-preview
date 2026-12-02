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
    grid.appendChild(lab);
  });
  window.addEventListener('storage', function (e) { if (e.key === T.KEY) { var c = T.get(); Array.prototype.forEach.call(grid.querySelectorAll('input'), function (i) { i.checked = i.value === c; }); } });
})();

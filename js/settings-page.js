/* Settings page: theme picker, teacher name, lava lamp options. Themes are CSS variables (css/site.css); js/theme.js saves and applies the choice. */
(function () {
  'use strict';
  var T = window.MATheme, grid = document.getElementById('themeGrid'), note = document.getElementById('themeNote');
  var toggleBtn = document.getElementById('themeToggle'), panel = document.getElementById('themePanel');
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function themeMeta(id) { return T.THEMES.filter(function (x) { return x.id === id; })[0] || T.THEMES[0]; }
  function themesOpen() { return panel && !panel.hidden; }
  function setThemesOpen(open) {
    if (!panel || !toggleBtn) return;
    panel.hidden = !open;
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    var caret = document.getElementById('themeCurrentCaret');
    if (caret) caret.textContent = open ? 'Hide' : 'Change';
  }
  function paintThemeToggle() {
    if (!toggleBtn) return;
    var meta = themeMeta(T.get()), nameEl = document.getElementById('themeCurrentName'), sw = document.getElementById('themeCurrentSwatch');
    if (nameEl) nameEl.textContent = meta.name;
    toggleBtn.className = 'theme-current tp-' + meta.id;
    if (sw) {
      sw.textContent = '';
      ['s1', 's2', 's3', 's4'].forEach(function (c) { sw.appendChild(el('i', c)); });
    }
  }
  var HINTS = {
    fall: 'Leaves fall slowly, with a few drifting over the boxes. Turn off for a calmer page.',
    winter: 'Snow falls slowly, with a little snow on top of the boxes. Turn off for a calmer page.',
    spring: 'A few butterflies and bees wander around and sometimes land on a box. Turn off for a calmer page.',
    ocean: 'Waves, seagulls, bubbles and a little crab move along the bottom. Turn off for a calmer page.',
    western: 'A tumbleweed rolls along the bottom and a little dust drifts by. Turn off for a calmer page.',
    lava: 'Lava lamp blobs move in the background. Turn off for a still page; your colors stay.'
  };
  function syncToggles() {
    var on = T.fxOn();
    Array.prototype.forEach.call(grid.querySelectorAll('.fx-toggle input[type=checkbox]'), function (cb) { cb.checked = on; });
  }
  var cur = T.get();
  T.THEMES.forEach(function (t) {
    var lab = el('label', 'theme-opt tp-' + t.id), inp = el('input'); inp.type = 'radio'; inp.name = 'theme'; inp.value = t.id; inp.checked = t.id === cur;
    inp.setAttribute('aria-describedby', 'tb-' + t.id);
    var name = el('span', 'theme-name'); name.append(el('span', null, t.name), el('span', 'theme-check', '✓ Selected'));
    var sw = el('span', 'theme-swatch'); sw.setAttribute('aria-hidden', 'true'); ['s1', 's2', 's3', 's4'].forEach(function (c) { sw.appendChild(el('i', c)); });
    var bl = el('span', 'theme-blurb', t.blurb); bl.id = 'tb-' + t.id; bl.style.display = 'block';
    lab.append(inp, name, bl, sw);
    /* Default and Lava have no decorative tile — an empty strip would show as a blank white bar. */
    if (t.id !== 'default' && t.id !== 'lava') {
      var strip = el('span', 'theme-strip'); strip.setAttribute('aria-hidden', 'true');
      lab.appendChild(strip);
    }
    inp.addEventListener('change', function () {
      if (!inp.checked) return; T.set(t.id); note.textContent = 'Theme changed to ' + t.name + '.'; if (window.renderLavaThemePanel) window.renderLavaThemePanel();
      var a = document.getElementById('announce'); a.textContent = ''; setTimeout(function () { a.textContent = 'Theme changed to ' + t.name; }, 30);
      paintThemeToggle(); setThemesOpen(false);
    });
    /* Clicking the already-selected card also closes the list. */
    lab.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.fx-toggle')) return;
      if (inp.checked && t.id === T.get()) setThemesOpen(false);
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
  paintThemeToggle();
  setThemesOpen(false);
  if (toggleBtn) toggleBtn.addEventListener('click', function () { setThemesOpen(!themesOpen()); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && themesOpen()) { setThemesOpen(false); toggleBtn && toggleBtn.focus(); }
  });
  /* school district: saved as soon as you pick one; lunch and countdown listen for the change */
  (function () {
    var D = window.MADistrict, sel = document.getElementById('districtSelect'); if (!D || !sel) return;
    var nn = document.getElementById('districtNote');
    sel.value = D.id();
    sel.addEventListener('change', function () {
      var id = D.set(sel.value);
      var name = D.label();
      nn.textContent = 'Saved. Countdown and Today’s Lunch now use ' + name + '.';
      var a = document.getElementById('announce'); a.textContent = ''; setTimeout(function () { a.textContent = 'District changed to ' + name; }, 30);
    });
    window.addEventListener('storage', function (e) { if (e.key === D.KEY) sel.value = D.id(); });
  })();
  /* teacher name: saved as you type, applied to this page's header right away */
  (function () {
    var N = window.MATeacher, inp = document.getElementById('teacherName'); if (!N || !inp) return;
    var prev = document.getElementById('namePreview'), nn = document.getElementById('nameNote');
    function show() { prev.textContent = N.school(); }
    inp.value = N.isDefault() ? '' : N.get(); show();
    inp.setAttribute('data-ma-edit', 'edit-teacher-name'); inp.setAttribute('data-ma-edit-badge', 'no'); document.getElementById('nameReset').setAttribute('data-ma-edit', 'edit-teacher-name');
    function nameBlocked() { var F = window.MAFeatures; return !!(F && F.blocked && F.blocked('edit-teacher-name', false)); }
    inp.addEventListener('input', function () {
      if (nameBlocked()) { inp.value = N.isDefault() ? '' : N.get(); show(); return; }
      var used = N.set(inp.value); show();
      nn.textContent = inp.value.trim() ? 'Saved. The top bar now reads “' + N.school() + '”.' : 'Blank, so the default name is used.';
    });
    document.getElementById('nameReset').addEventListener('click', function () { inp.value = ''; N.set(''); show(); nn.textContent = 'Using the default name again.'; inp.focus(); });
    window.addEventListener('storage', function (e) { if (e.key === T.KEY) { inp.value = N.isDefault() ? '' : N.get(); show(); } });
  })();
  window.addEventListener('storage', function (e) {
    if (e.key !== T.KEY) return;
    var c = T.get(); Array.prototype.forEach.call(grid.querySelectorAll('input[name=theme]'), function (i) { i.checked = i.value === c; });
    syncToggles(); paintThemeToggle();
  });
  function el2(tag, attrs) {
    var e = document.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
    return e;
  }
  var lavaBox = el2('div', { class: 'lava-theme-panel', id: 'lavaThemePanel', hidden: true });
  note.parentNode.insertBefore(lavaBox, note);
  function swatchBg(p) {
    if (p.rainbow) return 'linear-gradient(135deg,#ff4e50,#ffd000,#2cdc7c,#4facfe,#a45cff)';
    return 'radial-gradient(circle at 32% 74%,' + p.wax1 + ' 0 18%,transparent 20%),radial-gradient(circle at 66% 42%,' + p.wax2 + ' 0 15%,transparent 17%),linear-gradient(180deg,' + p.glow + '55,' + p.liquid + ')';
  }
  function renderLavaThemePanel() {
    var show = T.get() === 'lava';
    lavaBox.hidden = !show;
    if (!show) return;
    var Bg = window.MALavaBg;
    if (!Bg) { lavaBox.textContent = 'Loading lava lamp settings…'; setTimeout(renderLavaThemePanel, 50); return; }
    var L = Bg.settings();
    lavaBox.textContent = '';
    lavaBox.append(el2('h3', { id: 'lavaTuneH', text: 'Lava lamp colors and intensity' }),
      el2('p', { class: 'panel-note', text: 'These are the same looks and sliders as the Quiet Time lava lamp. When you are signed in, they are saved to your account with your theme. When you are signed out, they stay on this device. They do not change the Quiet Time lamp.' }));
    var sw = el2('div', { class: 'slt-swatches', role: 'group', 'aria-label': 'Lamp looks' });
    Bg.PRESETS.forEach(function (p) {
      sw.append(el2('button', { type: 'button', class: 'slt-swatch' + (L.preset === p.id ? ' on' : ''), 'data-preset': p.id, 'aria-pressed': String(L.preset === p.id), onclick: function () { Bg.setPreset(p.id); renderLavaThemePanel(); } },
        el2('span', { class: 'slt-art' }), el2('span', { class: 'slt-name', text: (L.preset === p.id ? '✓ ' : '') + p.name })));
      sw.lastChild.querySelector('.slt-art').style.background = swatchBg(p);
    });
    lavaBox.append(el2('h4', { text: 'Pick a look' }), sw);
    function colorRow(k, label) {
      var inp = el2('input', { type: 'color', id: 'slt_' + k, value: L.rainbow ? Bg.colors()[{ wax1: 'w1', wax2: 'w2', liquid: 'liq', glow: 'glow' }[k]] : L[k], 'aria-label': label, oninput: function (e) { Bg.set(k, e.target.value); renderLavaThemePanel(); } });
      return el2('label', { class: 'slt-color' }, el2('span', { text: label }), inp);
    }
    lavaBox.append(el2('h4', { text: 'Make your own' }),
      colorRow('wax1', 'Wax color 1'), colorRow('wax2', 'Wax color 2'), colorRow('liquid', 'Liquid color'), colorRow('glow', 'Room glow'));
    if (L.rainbow) lavaBox.append(el2('p', { class: 'panel-note', text: 'Rainbow is on. Pick a color to switch it off.' }));
    function slider(k, label, min, max, fmt) {
      var out = el2('output', { id: 'slt_' + k + 'Out', text: fmt(L[k]) });
      var r = el2('input', { type: 'range', id: 'slt_' + k, min: String(min), max: String(max), step: '1', value: String(L[k]), 'aria-label': label, oninput: function (e) { Bg.set(k, +e.target.value); out.textContent = fmt(+e.target.value); } });
      return el2('div', { class: 'slt-slide' }, el2('span', { text: label }), r, out);
    }
    var spark = el2('label', { class: 'slt-switch', id: 'sltSparkleLab' }, el2('input', { type: 'checkbox', id: 'slt_sparkle' }), el2('span', { text: '✨ Sparkle' }));
    spark.querySelector('input').checked = !!L.sparkle;
    spark.querySelector('input').addEventListener('change', function (e) { Bg.set('sparkle', e.target.checked); });
    lavaBox.append(el2('h4', { text: 'Fine tune' }), spark,
      slider('glowStr', 'Glow', 0, 100, function (v) { return v + '%'; }),
      slider('size', 'Blob size', 0, 100, function (v) { return v + '%'; }),
      slider('count', 'Blobs', 4, 14, function (v) { return String(v); }),
      slider('speed', 'Speed', 0, 100, function (v) { return v + '%'; }),
      slider('heat', 'Heat', 0, 100, function (v) { return v + '%'; }),
      el2('button', { type: 'button', class: 'tbtn', id: 'sltReset', text: 'Reset to Sunset', onclick: function () { Bg.reset(); renderLavaThemePanel(); } }));
  }
  window.renderLavaThemePanel = renderLavaThemePanel;
  renderLavaThemePanel();
  document.addEventListener('ma:theme', renderLavaThemePanel);

  if ('serviceWorker' in navigator && location.protocol !== 'file:' && location.search.indexOf('nosw=1') < 0) {
    navigator.serviceWorker.register('../sw.js').then(function (r) { r.update(); }).catch(function () {});
  }
})();

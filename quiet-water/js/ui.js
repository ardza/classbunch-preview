/* User interface part 1: helpers, top bar, start screen, meter, settings, calibration, dialogs, definition card */
(function () {
  const $ = s => document.querySelector(s);
  const t = (k, v) => I18N.t(k, v);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const k in (attrs || {})) {
      const v = attrs[k]; if (v == null || v === false) continue;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(kid));
    return e;
  }
  const UI = window.UI = { el, t };

  /* ---------- tiny helpers ---------- */
  let toastTimer;
  UI.toast = function (msg) { const e = $('#toast'); e.textContent = msg; e.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('show'), 2600); };

  const modals = [];
  UI.modal = function (title, body, o) {
    o = o || {};
    const root = $('#modal-root');
    const x = el('button', { class: 'x', 'aria-label': t('close'), onclick: () => api.close() }, '×');
    const modal = el('div', { class: 'modal' + (o.narrow ? ' narrow' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, el('div', { class: 'mh' }, el('h2', { text: title }), x), el('div', { class: 'mb' }, body), o.footer ? el('div', { class: 'mf' }, o.footer) : null);
    const scrim = el('div', { class: 'scrim' + (o.side ? ' side' : ''), onpointerdown: e => { if (e.target === scrim && !o.sticky) api.close(); } }, modal);
    root.append(scrim); $('#app').classList.add('modal-open');
    const prev = document.activeElement;
    const api = { el: modal, body: modal.querySelector('.mb'), scrim, close() { if (!scrim.isConnected) return; scrim.remove(); const i = modals.indexOf(api); if (i >= 0) modals.splice(i, 1); if (!modals.length) $('#app').classList.remove('modal-open'); o.onClose && o.onClose(); try { prev && prev.focus && prev.focus(); } catch (e) {} } };
    modals.push(api); setTimeout(() => x.focus(), 30);
    return api;
  };
  UI.closeAll = () => { while (modals.length) modals[modals.length - 1].close(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (modals.length) modals[modals.length - 1].close(); else UI.hideCard(false); } });

  UI.confirm = function (title, text, yesLabel, onYes, danger) {
    const m = UI.modal(title, el('p', { text }), { narrow: true, footer: [el('button', { class: 'btn', onclick: () => m.close(), text: t('keepGoing') }), el('button', { class: 'btn pri' + (danger ? ' danger on' : ''), onclick: () => { m.close(); onYes(); }, text: yesLabel })] });
    return m;
  };

  /* ---------- idle top bar ---------- */
  let idleT;
  UI.kickIdle = function () { const a = $('#app'); a.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if (!document.querySelector('#topbar:hover, #topbar:focus-within')) a.classList.add('idle'); }, 4500); };
  ['pointermove', 'pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => UI.kickIdle(), { passive: true }));

  /* ---------- top bar ---------- */
  UI.renderTopbar = function () {
    const bar = $('#topbar'); bar.textContent = '';
    const A = App, b = (ic, key, fn, extra) => el('button', Object.assign({ class: 'tb', onclick: fn, title: t(key), 'aria-label': t(key) }, extra || {}), el('span', { class: 'ic', text: ic }), el('span', { class: 'lbl', text: t(key) }));
    const fun = A.isFun;
    bar.append(...[
      b('🧭', 'backChoose', () => A.showChooser(), { id: 'tbChoose' }),
      b('🏠', 'menu', () => A.leave()),
      el('a', { class: 'tb', href: '../', title: t('dashboard'), 'aria-label': t('dashboard') }, el('span', { class: 'ic', text: '🏫' }), el('span', { class: 'lbl', text: t('dashboard') })),
      fun ? null : b('📖', 'wordWall', () => UI.wordWall()),
      b('⏱️', 'timer', () => UI.toggleTimer()),
      b('✏️', 'addText', () => UI.notesMode(true), { id: 'tbText', 'data-ma-edit': 'edit-qt-notes', 'data-ma-edit-badge': 'no' }),
      b('🖼️', 'addPicture', () => Pics.pick(), { id: 'tbPic', 'data-ma-edit': 'edit-qt-pictures', 'data-ma-edit-badge': 'no' }),
      fun ? (function () { const m = A.funMeta(); return b(m.optionsIcon, m.tbKey, m.options, { id: m.tbId }); })() : null,
      b(A.paused ? '▶️' : '⏸️', A.paused ? 'resume' : 'pause', () => { A.paused = !A.paused; UI.syncOverlays(); UI.renderTopbar(); }, { title: t('pauseHint') }),
      fun ? null : b('↺', 'reset', () => UI.confirm(t('reset'), t('resetQuestion'), t('resetYes'), () => { A.engine.resetScene(); A.engine.resetLoud(); UI.hideCard(true); UI.syncCounter(); UI.toast(t('sceneEmptied')); })),
      b('⚙️', 'settings', () => UI.settings()),
      b(document.fullscreenElement ? '🗗' : '⛶', document.fullscreenElement ? 'exitFull' : 'fullScreen', () => UI.toggleFull(), { class: 'tb opt', 'aria-pressed': document.fullscreenElement ? 'true' : 'false' }),
      window.documentPictureInPicture ? b('🪟', 'floatBtn', () => UI.floatScene(), { class: 'tb opt', title: t('floatHint') }) : null,
      fun ? null : el('button', { class: 'tb', onclick: () => UI.classesDialog(), 'aria-label': t('changeClass') + ': ' + A.className, title: t('changeClass') }, el('span', { class: 'ic', text: '👥' }), el('span', { class: 'lbl', text: A.className }))
    ].filter(Boolean));
    UI.placeSimPanel();
  };
  /* Sit the demo noise bar just under the controls row, even when that row wraps (1024x768). */
  UI.placeSimPanel = function () {
    const sim = $('#simPanel');
    if (!sim) return;
    const tb = $('#topbar');
    const topbarOn = tb && getComputedStyle(tb).display !== 'none';
    const top = topbarOn ? Math.ceil(tb.getBoundingClientRect().bottom) : 0;
    sim.style.top = (top + 8) + 'px';
    if (window.Balloons && Balloons.placeChrome) Balloons.placeChrome();
  };
  /* The site footer (privacy line + legal links) is taller on phones. Above 600px it stays pinned and --qw-foot pads the scroll area; below 600px the footer scrolls with the page (see style.css). */
  (function () {
    const set = UI.syncFoot = function () {
      const f = document.getElementById('sitefoot'); if (!f) return;
      const h = f.offsetHeight;
      if (h) document.documentElement.style.setProperty('--qw-foot', h + 'px');
      const ch = document.getElementById('chooser');
      const narrow = window.matchMedia('(max-width: 600px)').matches;
      if (ch) {
        if (narrow) ch.style.paddingBottom = '';
        else if (ch.classList.contains('lib-open') && h) ch.style.paddingBottom = (h + 12) + 'px';
        else ch.style.paddingBottom = '';
      }
      if (UI.placeStartLinks) UI.placeStartLinks();
      if (UI.syncStartPreview) UI.syncStartPreview();
    };
    if (window.ResizeObserver) { const f = document.getElementById('sitefoot'); if (f) new ResizeObserver(set).observe(f); }
    window.addEventListener('resize', set); set();
  })();
  UI.toggleFull = function () {
    const d = document; if (d.fullscreenElement) d.exitFullscreen(); else (d.documentElement.requestFullscreen || d.documentElement.webkitRequestFullscreen || (() => {})).call(d.documentElement);
  };
  document.addEventListener('fullscreenchange', () => { UI.renderTopbar(); UI.applyMeterPos && UI.applyMeterPos(); });
  window.addEventListener('resize', () => { UI.applyMeterPos && UI.applyMeterPos(); UI.placeSimPanel && UI.placeSimPanel(); });

  /* ---------- overlays that depend on state ---------- */
  UI.syncOverlays = function () {
    const A = App, run = A.running;
    $('#meterbar').hidden = !(run && A.S.showMeter && !A.paused);
    UI.syncAllView && UI.syncAllView();
    $('#meterbar').hidden = !(run && A.S.showMeter && !A.paused && !A.S.showAll);
    $('#pausedBadge').hidden = !(run && A.paused && !A.S.showAll); $('#pausedBadge').textContent = t('pausedStatus');
    $('#simPanel').hidden = !(run && QAudio.mode === 'sim' && !A.S.showAll);
    UI.syncCounter();
    if (!$('#meterbar').hidden && !$('#meterbar').firstChild) UI.buildBarMeter();
    if (!$('#meterbar').hidden) UI.applyMeterPos();
    UI.placeSimPanel();
  };
  UI.syncCounter = function () {
    const A = App, c = $('#counter'); c.hidden = !(A.running && A.S.showCounter && !A.S.showAll);
    if (c.hidden) return;
    const S = A.engine.S; const here = S.present.filter(p => p.state !== 'fleeing').length;
    c.textContent = A.S.counterMode === 'present' ? t('counterPresent', { n: here }) : t('counterArrived', { n: S.arrived });
  };

  /* ---------- meter widget ---------- */
  const meters = [];
  UI.makeMeter = function (opts) {
    opts = opts || {};
    const fill = el('div', { class: 'fill' }, el('div', { class: 'fill-grad' })), goal = el('div', { class: 'goal' });
    const root = el('div', { class: 'meter', role: 'slider', tabindex: '0', 'aria-label': t('goalLine'), 'aria-valuemin': 5, 'aria-valuemax': 95 }, fill, goal);
    let down = false;
    const setFrom = e => { const r = root.getBoundingClientRect(); App.setGoal((e.clientX - r.left) / r.width * 100); };
    root.addEventListener('pointerdown', e => { e.stopPropagation(); down = true; try { root.setPointerCapture(e.pointerId); } catch (err) {} setFrom(e); });
    root.addEventListener('pointermove', e => { if (down) setFrom(e); });
    root.addEventListener('pointerup', () => { down = false; });
    root.addEventListener('pointercancel', () => { down = false; });
    root.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { App.setGoal(App.S.goal - 1); e.preventDefault(); } if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { App.setGoal(App.S.goal + 1); e.preventDefault(); } });
    const ticks = el('div', { class: 'ticks' }, ...[['silent', 15], ['independent', 30], ['partner', 50]].map(([k, v]) => el('span', { style: `left:${v}%`, text: t('goal_' + k) })));
    const m = { root, ticks, update(level, goalV, over) { fill.style.width = level + '%'; goal.style.left = goalV + '%'; root.style.setProperty('--mw', root.clientWidth + 'px'); root.classList.toggle('over', over); root.setAttribute('aria-valuenow', goalV); } };
    meters.push(m); return m;
  };
  UI.buildBarMeter = function () {
    const bar = $('#meterbar'); bar.textContent = '';
    const icon = el('span', { class: 'meter-icon', 'aria-hidden': 'true' });
    icon.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10v4h3l4 4V6L6 10H3z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.5 7a7 7 0 0 1 0 10"/></svg>';
    const m = UI.makeMeter();
    const reset = el('button', { type: 'button', class: 'meter-reset', id: 'meterReset', 'aria-label': t('resetMeterPos'), text: t('reset'), hidden: 'hidden', onclick: () => UI.resetMeterPos() });
    bar.append(icon, m.root, reset);
    UI.bindMeterDrag(bar);
    UI.applyMeterPos();
  };
  function meterBounds(bar) {
    const stage = $('#stage');
    const tb = $('#topbar');
    const topbarOn = tb && getComputedStyle(tb).display !== 'none' && getComputedStyle(tb).pointerEvents !== 'none';
    const minY = topbarOn ? (tb.offsetHeight || 0) : 0;
    const w = bar.offsetWidth || 0, h = bar.offsetHeight || 0;
    return { minX: 0, minY, maxX: Math.max(0, stage.clientWidth - w), maxY: Math.max(minY, stage.clientHeight - h) };
  }
  UI.resetMeterPos = function () {
    App.S.meterX = null; App.S.meterY = null; App.save(); UI.applyMeterPos();
  };
  UI.applyMeterPos = function () {
    const bar = $('#meterbar'); if (!bar) return;
    const stage = $('#stage'); if (!stage) return;
    const moved = App.S.meterX != null && App.S.meterY != null;
    const reset = bar.querySelector('.meter-reset');
    bar.classList.toggle('moved', moved);
    if (!moved) {
      bar.style.left = bar.style.top = bar.style.right = bar.style.bottom = bar.style.transform = '';
      if (reset) reset.hidden = true;
      return;
    }
    bar.style.transform = 'none'; bar.style.bottom = 'auto'; bar.style.right = 'auto';
    const bds = meterBounds(bar);
    const x = Math.max(bds.minX, Math.min(App.S.meterX, bds.maxX));
    const y = Math.max(bds.minY, Math.min(App.S.meterY, bds.maxY));
    if (x !== App.S.meterX || y !== App.S.meterY) { App.S.meterX = x; App.S.meterY = y; App.save(); }
    bar.style.left = x + 'px'; bar.style.top = y + 'px';
    if (reset) reset.hidden = false;
  };
  UI.bindMeterDrag = function (bar) {
    if (bar.dataset.dragBound === '1') return;
    bar.dataset.dragBound = '1';
    let drag = null;
    bar.addEventListener('pointerdown', e => {
      if (e.button != null && e.button !== 0) return;
      if (e.target.closest('.meter, button, input, select, a')) return;
      const stage = $('#stage').getBoundingClientRect(), r = bar.getBoundingClientRect();
      drag = { sx: e.clientX, sy: e.clientY, ox: r.left - stage.left, oy: r.top - stage.top };
      try { bar.setPointerCapture(e.pointerId); } catch (err) {} bar.classList.add('dragging'); e.preventDefault();
    });
    bar.addEventListener('pointermove', e => {
      if (!drag) return;
      const bds = meterBounds(bar);
      const x = Math.max(bds.minX, Math.min(drag.ox + e.clientX - drag.sx, bds.maxX));
      const y = Math.max(bds.minY, Math.min(drag.oy + e.clientY - drag.sy, bds.maxY));
      bar.classList.add('moved'); bar.style.transform = 'none'; bar.style.bottom = 'auto'; bar.style.right = 'auto';
      bar.style.left = x + 'px'; bar.style.top = y + 'px';
      App.S.meterX = x; App.S.meterY = y;
      const reset = bar.querySelector('.meter-reset'); if (reset) reset.hidden = false;
    });
    const up = () => { if (!drag) return; drag = null; bar.classList.remove('dragging'); App.save(); UI.applyMeterPos(); };
    bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  };
  function captionText() { const A = App; return A.engine.tooLoud ? t('meterTooLoud') : t('meterArriving') + ' - ' + t('meterGoal', { goal: A.S.goal }); }
  UI.tick = function (level) {
    const A = App;
    for (let i = meters.length - 1; i >= 0; i--) { const m = meters[i]; if (!m.root.isConnected) { if (m.root.dataset.keep !== '1') meters.splice(i, 1); continue; } m.update(level, A.S.goal, A.engine.tooLoud || level > A.S.goal); }
    const cap = $('#barcap'); if (cap) cap.textContent = captionText();
    const sc = document.getElementById('setcap'); if (sc) sc.textContent = captionText();
    const sl = document.getElementById('simlvl'); if (sl && document.activeElement !== sl) sl.value = QAudio.simLevel;
    UI.tickTimer && UI.tickTimer();
    if (A.running && A.S.showCounter) UI.syncCounter();
    UI.calibTick && UI.calibTick(level);
    if (UI._cardRefresh) UI._cardRefresh();
  };

  /* ---------- definition card ---------- */
  let cardTimer;
  UI.showCard = function (w, fromClick) {
    const card = $('#defcard'); clearTimeout(cardTimer);
    card.hidden = false; card.className = w.rarity === 'rare' ? 'rare' : ''; card.textContent = '';
    const cv = el('canvas', { width: 340, height: 340 }); UI.drawArtTo(cv, w.art, false);
    card.append(cv, el('div', {}, el('div', { class: 'dc-word' }, w.term, el('span', { class: 'dc-tier ' + w.rarity, text: t('tier_' + w.rarity) })), el('div', { class: 'dc-def', text: w.def })),
      el('button', { class: 'dc-x', 'aria-label': t('close'), onclick: () => UI.hideCard(false) }, '×'));
    card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
    const secs = App.S.cardSecs; if (secs > 0) cardTimer = setTimeout(() => UI.hideCard(false), secs * 1000);
    if (App.S.speak && window.speechSynthesis) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(w.term + '. ' + w.def); u.lang = ({ en: 'en-US', es: 'es-US', fr: 'fr-FR' })[App.S.lang] || 'en-US'; u.rate = 0.9; speechSynthesis.speak(u); } catch (e) {} }
  };
  UI.hideCard = function (instant) {
    const card = $('#defcard'); clearTimeout(cardTimer); if (card.hidden) return;
    if (instant) { card.hidden = true; return; }
    card.classList.add('gone'); setTimeout(() => { if (card.classList.contains('gone')) { card.hidden = true; card.classList.remove('gone'); } }, 350);
  };
  /* draw a word's picture on a small canvas; silhouette = not spotted yet */
  UI.drawArtTo = function (cv, id, silhouette, tt) {
    const c = cv.getContext('2d'), s = cv.width; c.clearRect(0, 0, s, s);
    if (!silhouette) { Art.draw(c, id, s / 2, s / 2, s * 0.92, tt == null ? 1.2 : tt, { halo: false }); return; }
    const o = document.createElement('canvas'); o.width = o.height = s; const oc = o.getContext('2d');
    Art.draw(oc, id, s / 2, s / 2, s * 0.92, 1.2, { halo: false });
    oc.globalCompositeOperation = 'source-in'; oc.fillStyle = '#8fa3bd'; oc.fillRect(0, 0, s, s);
    c.globalAlpha = 0.55; c.drawImage(o, 0, 0); c.globalAlpha = 1;
    c.fillStyle = '#fff'; c.font = `800 ${s * 0.4}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', s / 2, s / 2 + 4);
  };

  /* ---------- blocked mic ---------- */
  UI.showBlocked = function (code) {
    const msg = { denied: t('blockedDenied'), missing: t('blockedMissing'), unsupported: t('blockedUnsupported') }[code] || t('blockedDenied');
    const s = $('#start'); let e = s.querySelector('.start-err'); if (e) e.remove();
    const box = el('div', { class: 'start-err', role: 'alert' }, el('b', { text: t('blockedTitle') }), el('br'), msg, el('br'),
      el('button', { class: 'btn pri sm', style: 'margin:8px 6px 0 0', onclick: () => App.start('mic') }, t('tryAgain')), el('button', { class: 'btn sm', style: 'margin-top:8px', onclick: () => App.start('sim') }, t('useDemo')));
    s.querySelector('.start-in').append(box);
    if (App.running) { UI.toast(msg); }
  };

  /* ---------- start screen ---------- */
  /* One short line under the unit title. Water keeps the original glacier-to-the-sea
     caption; every other built-in unit has its own. Custom units use a generic line. */
  UI.journeyHintKey = function () {
    const ch = window.Chapters && Chapters.current && Chapters.current();
    if (!ch || ch.custom) return 'journeyHint_custom';
    let id = String(ch.id || '');
    if (id === 'water' || id === 'water-p2' || id === 'water-both' || id === 'g5-water' || id.indexOf('g5-water-') === 0) {
      return 'journeyHint_water';
    }
    id = id.replace(/-(?:1|2|both)$/, '');
    const key = 'journeyHint_' + id;
    if (window.I18N && I18N.dicts && I18N.dicts.en && I18N.dicts.en[key]) return key;
    return 'journeyHint_custom';
  };
  UI.journeyHint = function () { return t(UI.journeyHintKey()); };
  /* "Chapter: Water" / "Chapter: Grade 3: Helping Others" / a teacher's own unit. Names only, never unit numbers or part labels. */
  UI.chapterLine = function () {
    const ch = Chapters.current();
    let name;
    if (I18N.dicts.en['chapter_' + ch.id]) name = t('chapter_' + ch.id);
    else if (ch.custom) name = ch.name;
    else if (ch.unitName) name = t('gradeUnitName', { g: ch.grade, name: ch.unitName });
    else name = ch.name;
    return t('chapterLabel', { name });
  };
  UI.renderStart = function () {
    const s = $('#start'); s.textContent = '';
    const A = App;
    const preview = el('canvas', { class: 'start-preview', width: 960, height: 540, 'aria-label': UI.journeyHint() });
    requestAnimationFrame(() => {
      const c = preview.getContext('2d'); const k = 960 / Scenes.W;
      c.setTransform(k, 0, 0, k, 0, 0); c.beginPath(); c.rect(0, 0, Scenes.W, Scenes.H); c.clip();
      Scenes.draw(c, 2);
      const sceneId = (window.Chapters && Chapters.current() && Chapters.current().scene) || 'water';
      if (sceneId === 'water') {
        const prefer = ['watershed', 'atmosphere', 'condensation', 'runoff', 'evaporation', 'fresh-water', 'aquifer', 'climate', 'canal', 'channel', 'region', 'course', 'capacity', 'scarcity', 'function', 'supply'];
        const show = prefer.filter(id => A.data.words.some(w => w.id === id));
        for (const w of A.data.words) if (show.includes(w.id) && w.x != null) Art.draw(c, w.art, w.x, w.y, 200, 1, { halo: false });
      }
    });
    const langSel = el('select', { class: 'langsel', 'aria-label': t('language'), onchange: e => A.setLang(e.target.value) }, ...I18N.langs.map(l => el('option', { value: l.id, selected: A.S.lang === l.id ? 'selected' : null, text: l.name })));
    const links = el('div', { class: 'start-links' },
      el('button', { onclick: () => UI.wordWall() }, t('wordWall')), Chapters.current().custom ? el('button', { id: 'editUnitBtn', class: 'ue-lock', 'data-ma-edit': 'edit-qt-units', onclick: () => Units.openEditor(Chapters.current().customId) }, t('editThisUnit')) : el('button', { id: 'editWordsBtn', class: 'ue-lock', 'data-ma-edit': 'edit-qt-words', onclick: () => UI.editor() }, t('editWords')),
      el('button', { onclick: () => UI.classesDialog() }, t('changeClass') + ': ' + A.className), el('button', { onclick: () => UI.settings() }, t('settings')),
      el('button', { onclick: () => UI.help() }, t('howItWorks')));
    const slot = el('div', { class: 'start-preview-slot' }, preview);
    s.append(el('div', { class: 'start-in' },
      el('div', { class: 'start-top' }, el('button', { class: 'sec back', id: 'backChoose', onclick: () => App.showChooser() }, '← ' + (window.Hub && Hub.wantLibrary ? t('backToUnits') : t('backChoose'))), links, langSel),
      el('h1', { text: t('appTitle') }),
      el('div', { class: 'chapter-line', id: 'chapterStart', text: UI.chapterLine() }),
      el('p', { class: 'sub', text: t('appSub') }),
      (() => {   // after the word picker (units-tab.js): "Using 12 of 33 words" + Change words, on the same row as the title so Start stays on screen
        const title = el('div', { class: 'unit-title', text: A.data.title }), note = window.Units && Units.pickNote ? Units.pickNote() : null;
        return note ? el('div', { class: 'unit-row' }, title, note) : title;
      })(),
      el('p', { class: 'journey', text: UI.journeyHint() }),
      slot,
      el('button', { class: 'big', id: 'startBtn', onclick: () => A.start('mic') }, '▶ ' + t('start')),
      el('p', { class: 'micnote', text: t('micNote') }),
      el('button', { class: 'sec', id: 'demoBtn', onclick: () => A.start('sim') }, t('tryNoMic'))
    ));
    UI.placeStartLinks();
    requestAnimationFrame(() => { UI.syncStartPreview(); requestAnimationFrame(() => UI.syncStartPreview()); });
  };
  /* On phones, keep the teacher links under the demo button (unchanged).
     From 601px up they sit in the top row with Back and the language select. */
  UI.placeStartLinks = function () {
    const inn = document.querySelector('#start .start-in');
    const links = inn && inn.querySelector('.start-links');
    const top = inn && inn.querySelector('.start-top');
    const demo = inn && inn.querySelector('#demoBtn');
    if (!inn || !links || !top) return;
    if (window.matchMedia('(max-width: 600px)').matches) {
      if (demo) demo.after(links);
    } else {
      const lang = top.querySelector('.langsel');
      if (lang) top.insertBefore(links, lang);
      else top.appendChild(links);
    }
  };
  /* Desktop: the preview fills leftover space between the caption and Start/demo,
     up to the base 420px height, and hides when that space is under 200px (no postage-stamp thumbnail).
     Mobile keeps the in-flow preview. */
  UI.syncStartPreview = function () {
    const start = document.getElementById('start');
    const inn = start && start.querySelector('.start-in');
    const slot = inn && inn.querySelector('.start-preview-slot');
    if (!start || !inn || !slot) return;
    if (window.matchMedia('(max-width: 600px)').matches || start.offsetParent === null) {
      slot.hidden = false;
      slot.style.height = '';
      slot.style.flex = '';
      return;
    }
    slot.hidden = true;
    slot.style.height = '';
    slot.style.flex = '';
    const cs = getComputedStyle(start);
    const avail = start.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    const gap = parseFloat(getComputedStyle(inn).rowGap || getComputedStyle(inn).gap) || 0;
    const kids = [...inn.children].filter(el => el !== slot && getComputedStyle(el).display !== 'none');
    let used = 0;
    kids.forEach(el => {
      const s = getComputedStyle(el);
      used += el.offsetHeight + (parseFloat(s.marginTop) || 0) + (parseFloat(s.marginBottom) || 0);
    });
    used += gap * Math.max(0, kids.length - 1);
    const leftover = avail - used - gap;
    const maxByWidth = Math.floor(Math.min(inn.clientWidth * 0.92, 840) * 9 / 16);
    const h = Math.floor(Math.min(leftover, 420, maxByWidth));
    if (h >= 200) {
      slot.hidden = false;
      slot.style.flex = '0 0 auto';
      slot.style.height = h + 'px';
    } else {
      slot.hidden = true;
      slot.style.flex = '';
      slot.style.height = '';
    }
  };
  UI.refreshStart = function () { if (App.running) return; UI.renderStart(); };
  UI.renderAll = function () { UI._allKey = ''; UI.renderStart(); UI.renderTopbar(); UI.syncOverlays(); document.title = t('pageTitle'); if (UI._settingsM && UI._settingsM.scrim.isConnected) UI.refreshSettings(true); };


  /* ---------- classes ---------- */
  UI.classesDialog = function () {
    const A = App; const body = el('div');
    const m = UI.modal(t('classes'), body, { narrow: true });
    function draw() {
      body.textContent = ''; body.append(el('p', { class: 'status', text: t('classesHint') }));
      for (const c of A.classes.list) {
        const cur = c.id === A.classes.current;
        const name = el('input', { type: 'text', value: c.name, 'aria-label': t('rename'), style: 'flex:1;min-width:120px' });
        body.append(el('div', { class: 'row' },
          el('button', { class: 'btn sm' + (cur ? ' pri' : ''), onclick: () => { A.classes.current = c.id; Store.saveClasses(A.classes); UI.renderTopbar(); UI.refreshStart(); UI.syncCounter(); draw(); } }, cur ? '✓ ' + t('onScreen') : t('use')),
          name,
          el('button', { class: 'btn sm', 'data-ma-edit': 'edit-qt-classes', 'data-ma-edit-badge': 'no', onclick: () => { if (Store.editBlocked(true, 'edit-qt-classes')) return; c.name = name.value.trim() || c.name; Store.saveClasses(A.classes); UI.renderTopbar(); UI.refreshStart(); draw(); } }, t('save')),
          el('button', { class: 'btn sm danger', 'data-ma-edit': 'edit-qt-classes', 'data-ma-edit-badge': 'no', onclick: () => { if (Store.editBlocked(true, 'edit-qt-classes')) return; if (A.classes.list.length < 2) { UI.toast(t('deleteOnly')); return; } UI.confirm(t('areYouSure'), t('deleteBody', { name: c.name }), t('deleteYes'), () => { A.classes.list = A.classes.list.filter(x => x.id !== c.id); Store.deleteClassData(c.id); if (A.classes.current === c.id) A.classes.current = A.classes.list[0].id; Store.saveClasses(A.classes); UI.renderTopbar(); UI.refreshStart(); draw(); }, true); } }, t('delete'))));
      }
      const nn = el('input', { type: 'text', placeholder: t('classPlaceholder'), 'aria-label': t('newClassName'), id: 'newClass', style: 'flex:1' });
      body.append(el('div', { class: 'row', style: 'margin-top:12px' }, nn, el('button', { class: 'btn pri', 'data-ma-edit': 'edit-qt-classes', 'data-ma-edit-badge': 'no', onclick: () => { if (Store.editBlocked(true, 'edit-qt-classes')) return; const n = nn.value.trim(); if (!n) return; const id = 'c' + Date.now().toString(36); A.classes.list.push({ id, name: n }); A.classes.current = id; Store.saveClasses(A.classes); UI.renderTopbar(); UI.refreshStart(); draw(); } }, t('addClass'))));
    }
    draw();
  };

  /* ---------- help ---------- */
  UI.help = function () {
    const h = el('div', { class: 'help' },
      el('p', { text: t('help1') }),
      el('h3', { text: t('helpUseT') }), el('ol', {}, ...['helpUse1', 'helpUse2', 'helpUse3'].map(k => el('li', { text: t(k) }))),
      el('h3', { text: t('helpLoudT') }), el('p', { text: t('helpLoud') }),
      el('h3', { text: t('helpTooLoudT') }), el('ul', {}, el('li', { text: t('helpFlee') }), el('li', { text: t('helpPause') })),
      el('h3', { text: t('helpEditT') }), el('p', { text: t('helpEdit') }),
      el('h3', { text: t('helpDemoT') }), el('p', { text: t('helpDemo') }),
      el('h3', { text: t('privacyT') }), el('p', { text: t('privacy') }));
    UI.modal(t('howItWorks'), h);
  };

  /* ---------- calibration ---------- */
  UI.calibrate = function () {
    const A = App;
    if (QAudio.mode === 'none') { UI.toast(t('needMic')); return; }
    const state = { step: 'intro', quiet: [], talk: [], t0: 0, err: null };
    const body = el('div'); let timerRef = null;
    const m = UI.modal(t('calTitle'), body, { onClose: () => { UI.calibTick = null; } });
    const secs = 5;
    function stepsBar() { const s = ['calQuiet', 'calTalk', 'calDone'], idx = { intro: 0, quiet: 0, ready: 1, talk: 1, done: 2, retry: 0 }[state.step]; return el('div', { class: 'cal-steps' }, s.map((k, i) => el('div', { class: i < idx ? 'done' : i === idx ? 'on' : '', text: (i < idx ? '✓ ' : '') + t(k) }))); }
    const hears = () => el('div', {}, el('div', { class: 'status', text: t('calHears') }), (() => { const mm = UI.makeMeter(); mm.root.dataset.keep = '0'; mm.root.style.cursor = 'default'; mm.root.style.pointerEvents = 'none'; return el('div', { class: 'meterbox' }, mm.root); })());
    function draw() {
      body.textContent = ''; body.append(stepsBar());
      if (state.step === 'intro') body.append(el('p', {}, el('b', { text: t('calS1') + ' ' }), t('calIntro')), hears(), el('button', { class: 'btn pri', id: 'calQuietBtn', onclick: () => record('quiet') }, t('calQuietBtn')));
      else if (state.step === 'quiet' || state.step === 'talk') body.append(el('p', { text: t(state.step === 'quiet' ? 'calQuietLeft' : 'calTalkLeft', { s: Math.max(0, Math.ceil(secs - (performance.now() - state.t0) / 1000)) }), id: 'calLeft' }), el('div', { class: 'cal-prog' }, el('i', { id: 'calBar' })), hears());
      else if (state.step === 'ready') body.append(el('p', {}, el('b', { text: t('calS2') + ' ' }), t('calReady')), hears(), el('button', { class: 'btn pri', id: 'calTalkBtn', onclick: () => record('talk') }, t('calTalkBtn')));
      else if (state.step === 'retry') body.append(el('p', {}, el('b', { text: t('calRetryLead') + ' ' }), t('calRetry')), el('button', { class: 'btn pri', onclick: () => { state.step = 'intro'; state.quiet = []; state.talk = []; draw(); } }, t('startAgain')));
      else body.append(el('p', {}, el('b', { text: t('calDoneLead') + ' ' }), t('calDoneText')), el('button', { class: 'btn pri', id: 'calFinish', onclick: () => m.close() }, t('done')));
    }
    function record(which) { state.step = which; state.t0 = performance.now(); state[which] = []; draw(); }
    UI.calibTick = function () {
      if (state.step !== 'quiet' && state.step !== 'talk') return;
      const el_ = (performance.now() - state.t0) / 1000;
      state[state.step].push(QAudio.rawDb);
      const bar = document.getElementById('calBar'); if (bar) bar.style.width = Math.min(100, el_ / secs * 100) + '%';
      const left = document.getElementById('calLeft'); if (left) left.textContent = t(state.step === 'quiet' ? 'calQuietLeft' : 'calTalkLeft', { s: Math.max(0, Math.ceil(secs - el_)) });
      if (el_ >= secs) {
        if (state.step === 'quiet') { state.step = 'ready'; draw(); }
        else {
          const pct = (arr, p) => { const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * p))]; };
          const quietDb = pct(state.quiet, 0.9), talkDb = pct(state.talk, 0.75);
          if (!isFinite(quietDb) || !isFinite(talkDb) || talkDb - quietDb < 6) { state.step = 'retry'; draw(); }
          else { A.S.calibration = { quietDb, talkDb, at: Date.now() }; QAudio.cal = A.S.calibration; A.save(); state.step = 'done'; draw(); UI.refreshSettings && UI.refreshSettings(); }
        }
      }
    };
    draw();
  };
})();

(window.QWParts = window.QWParts || []).push('ui');   // build stamp: States & Capitals checks that these files are all the current version

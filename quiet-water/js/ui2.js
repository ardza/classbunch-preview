/* User interface part 2: settings, word wall, word editor, timer, notes, float window, demo panel */
(function () {
  const $ = s => document.querySelector(s);
  const UI = window.UI, el = UI.el, t = (k, v) => I18N.t(k, v);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ======================= SETTINGS ======================= */
  UI.settings = function () {
    if (UI._settingsM && UI._settingsM.scrim.isConnected) return;
    const body = el('div');
    UI._settingsM = UI.modal(t('settings'), body, { side: true, onClose: () => { UI._settingsM = null; } });
    UI._settingsBody = body; UI.refreshSettings(true);
  };
  UI.refreshSettings = function (force) {
    const body = UI._settingsBody; if (!body || !UI._settingsM || !UI._settingsM.scrim.isConnected) return;
    // don't rebuild while a text/number box inside has focus (unless forced)
    if (!force && body.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName) && document.activeElement.type !== 'range') return;
    const scrollTop = UI._settingsM.el.querySelector('.mb').scrollTop;
    build(body); UI._settingsM.el.querySelector('.mb').scrollTop = scrollTop;
  };
  function seg(items, current, onPick, role) {
    return el('div', { class: 'seg', role: 'radiogroup' }, items.map(it => el('button', { role: 'radio', 'aria-checked': String(current === it.key), onclick: () => { onPick(it.key); } }, it.label, it.hint ? el('small', { text: it.hint }) : null)));
  }
  UI.syncGoalSeg = function () { const g = document.getElementById('goalSeg'); if (!g) return; const keys = ['silent', 'independent', 'partner']; g.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-checked', String(App.S.goalPreset === keys[i]))); };
  function sw(label, checked, fn, id) { return el('label', { class: 'switch' }, el('input', { type: 'checkbox', id, checked: checked ? 'checked' : null, onchange: e => fn(e.target.checked) }), label); }
  function build(body) {
    const A = App, S = A.S; body.textContent = '';
    const again = () => { A.save(); UI.refreshSettings(true); UI.syncOverlays(); };

    const fun = A.isFun;
    const fm = fun ? A.funMeta() : null;
    body.append(el('p', { class: 'chapter-line', id: 'chapterSettings', text: fun ? fm.name : UI.chapterLine() }));
    if (fun) body.append(el('div', { class: 'set-sec' }, el('button', { class: 'btn pri', id: fm.setBtnId, onclick: () => { UI.closeAll(); fm.options(); } }, fm.optionsIcon + ' ' + fm.optionsLabel)));
    /* microphone */
    const devSel = el('select', { id: 'micSel', 'aria-label': t('microphone'), onchange: async e => { const ok = await A.connectMic(e.target.value); UI.toast(ok ? t('micConnected') : t('blockedDenied')); UI.refreshSettings(true); } }, el('option', { value: '', text: t('micDefault') }));
    QAudio.listDevices().then(ds => { ds.forEach((d, i) => devSel.append(el('option', { value: d.deviceId, text: d.label || t('micNumbered', { n: i + 1 }), selected: S.deviceId === d.deviceId ? 'selected' : null }))); });
    const micStatus = QAudio.mode === 'mic' ? el('span', { class: 'status ok', text: '● ' + t('micOn') }) : QAudio.mode === 'sim' ? el('span', { class: 'status', text: t('demoOn') }) : el('span', { class: 'status', text: t('micOff') });
    body.append(el('div', { class: 'set-sec' }, el('h3', { text: t('microphone') }), el('div', { class: 'row' }, devSel, el('button', { class: 'btn sm', id: 'micConnect', onclick: async () => { const ok = await A.connectMic(devSel.value); if (ok) { UI.toast(t('micConnected')); if (!A.running) A.enter(); } else UI.toast(t(({ missing: 'blockedMissing', unsupported: 'blockedUnsupported' })[A.lastBlock] || 'blockedDenied')); UI.refreshSettings(true); UI.syncOverlays(); } }, t('connectMic'))), micStatus,
      QAudio.mode === 'sim' ? null : el('p', { class: 'hint', text: t('micPrivacy') })));

    /* meter + goal */
    const mm = UI.makeMeter(); mm.root.dataset.keep = '0';
    const cal = S.calibration;
    body.append(el('div', { class: 'set-sec meterbox' }, el('h3', { text: t('noiseMeter') }),
      sw(t('showOnScreen'), S.showMeter, v => { S.showMeter = v; again(); }, 'swMeter'),
      el('p', { class: 'hint', text: t('showMeterHint') }),
      el('button', { class: 'btn sm', id: 'resetMeterPos', type: 'button', onclick: () => { UI.resetMeterPos(); UI.toast(t('resetMeterPosHint')); } }, t('resetMeterPos')),
      el('p', { class: 'hint', text: t('resetMeterPosHint') }),
      el('div', { style: 'margin:18px 4px 4px' }, mm.root, mm.ticks), el('div', { class: 'status', id: 'setcap', style: 'text-align:center' }),
      el('div', { style: 'margin-top:8px', id: 'goalSeg' }, seg(['silent', 'independent', 'partner'].map(k => ({ key: k, label: t('goal_' + k), hint: t('goalHint_' + k) })), S.goalPreset, k => { A.setGoal(Store.GOALS[k]); })),
      el('div', { class: 'row', style: 'margin-top:10px' }, el('span', { class: 'status' + (cal ? ' ok' : ''), text: cal ? '✓ ' + t('calibrated') : t('calFit') }), el('button', { class: 'btn sm', id: 'calBtn', onclick: () => UI.calibrate() }, cal ? t('recalibrate') : t('calibrate')),
        cal ? el('button', { class: 'btn sm', onclick: () => { S.calibration = null; QAudio.cal = null; again(); } }, t('clear')) : null)));

    /* demo volume: same segment style as the goal presets */
    body.append(el('div', { class: 'set-sec', id: 'demoVolSec' }, el('h3', { text: t('demoVolume') }),
      el('div', { style: 'margin-top:8px', id: 'demoVolSeg' }, seg(UI.DEMO_VOLUMES.map(([k, v, lab]) => ({ key: k, label: t(lab) })), S.demoVolume, k => {
        S.demoVolume = k; A.save();
        const lvl = UI.demoVolumeLevel(); if (lvl != null) QAudio.simLevel = lvl;
        const sl = document.getElementById('simlvl'); if (sl && lvl != null) sl.value = lvl;
        UI.refreshSettings(true);
      }))));

    if (fun) {
      body.append(el('div', { class: 'set-sec' }, el('div', { class: 'row' }, el('label', { for: 'speedSel', text: t('demoSpeed') }), el('select', { id: 'speedSel', onchange: e => { A.speed = +e.target.value; } }, [1, 5, 10, 30, 60].map(v => el('option', { value: v, selected: A.speed === v ? 'selected' : null, text: v + '×' })))), el('p', { class: 'hint', text: t('demoSpeedHint') })),
        el('p', { class: 'status', text: t('savedNote') }));
      return;
    }
    /* preview: show all words at once */
    body.append(el('div', { class: 'set-sec' }, sw(t('showAllWords'), S.showAll, v => { S.showAll = v; A.save(); UI.syncOverlays(); UI.refreshSettings(true); if (v && !A.running) UI.toast(t('showAllStartHint')); }, 'swShowAll'), el('p', { class: 'hint', text: t('showAllHint') })));

    /* too loud */
    body.append(el('div', { class: 'set-sec' }, el('h3', { text: t('whenTooLoud') }), seg([{ key: 'flee', label: t('loudFlee'), hint: t('loudFleeHint') }, { key: 'pause', label: t('loudPause'), hint: t('loudPauseHint') }], S.loudMode, k => { S.loudMode = k; again(); })));

    /* pace */
    const minIn = el('input', { type: 'number', class: 'num', id: 'paceMin', min: '0.5', max: '60', step: '0.5', value: S.paceMin, 'aria-label': t('minutes'), onchange: e => { const v = clamp(parseFloat(e.target.value) || 5, 0.5, 60); S.paceKey = Object.keys(Store.PACES).find(k => Store.PACES[k] === v) || 'custom'; S.paceMin = v; again(); } });
    body.append(el('div', { class: 'set-sec' }, el('h3', { text: t('howOften') }),
      seg(['relaxed', 'normal', 'lively'].map(k => ({ key: k, label: t('pace_' + k), hint: t('paceHint', { m: Store.PACES[k] }) })), S.paceKey, k => { S.paceKey = k; S.paceMin = Store.PACES[k]; again(); }),
      el('div', { class: 'row' }, el('label', { for: 'paceMin', text: t('aboutEvery') }), minIn, el('span', { text: t('minutes') })),
      el('p', { class: 'hint', text: t('firstWord') })));

    /* counter */
    body.append(el('div', { class: 'set-sec' }, sw(t('showCounter'), S.showCounter, v => { S.showCounter = v; again(); }, 'swCounter'),
      S.showCounter ? seg([{ key: 'arrived', label: t('cntArrived'), hint: t('cntArrivedHint') }, { key: 'present', label: t('cntPresent'), hint: t('cntPresentHint') }], S.counterMode, k => { S.counterMode = k; again(); }) : null));

    /* definitions */
    const secSel = el('select', { id: 'cardSecs', onchange: e => { S.cardSecs = +e.target.value; A.save(); } }, [[8, '8'], [15, '15'], [30, '30'], [0, t('untilClosed')]].map(([v, l]) => el('option', { value: v, selected: S.cardSecs === v ? 'selected' : null, text: v ? t('nSeconds', { n: l }) : l })));
    body.append(el('div', { class: 'set-sec' }, el('h3', { text: t('defs') }), el('div', { class: 'row' }, el('label', { for: 'cardSecs', text: t('cardLength') }), secSel), sw(t('readAloud'), S.speak, v => { S.speak = v; A.save(); }, 'swSpeak'),
      el('p', { class: 'hint', text: t('readAloudHint') })));

    /* advanced */
    const adv = el('details', { class: 'set-sec', open: S._advOpen ? 'open' : null }, el('summary', { style: 'font-weight:800;color:#0d3b66;cursor:pointer', text: t('advanced') }));
    adv.addEventListener('toggle', () => { S._advOpen = adv.open; });
    const ch = A.chances();
    for (const k of ['common', 'uncommon', 'rare']) {
      const out = el('span', { text: Math.round(ch[k] * 100) + '%' });
      const r = el('input', { type: 'range', min: 0, max: 100, step: 1, value: Math.round(ch[k] * 100), id: 'chance_' + k, 'aria-label': t('chance_' + k) });
      r.addEventListener('input', () => {
        const v = +r.value, others = ['common', 'uncommon', 'rare'].filter(x => x !== k), cur = A.chances();
        const rest = others.reduce((s, x) => s + cur[x], 0) || 1, left = (100 - v) / 100;
        S.chances[k] = v; for (const o of others) S.chances[o] = Math.round(cur[o] / rest * left * 100);
        const sum = S.chances.common + S.chances.uncommon + S.chances.rare; S.chances[others[0]] += 100 - sum; // keep it at 100
        A.save();
        for (const x of ['common', 'uncommon', 'rare']) { const e = document.getElementById('chance_' + x); if (e && x !== k) { e.value = S.chances[x]; e.nextSibling.textContent = S.chances[x] + '%'; } }
        out.textContent = v + '%';
      });
      adv.append(el('div', { class: 'slider-row' }, el('span', { text: t('chance_' + k) }), r, out));
    }
    adv.append(el('p', { class: 'hint', text: t('chanceHint') }));
    adv.append(el('div', { class: 'row' }, el('label', { for: 'langSel', text: t('language') }), el('select', { id: 'langSel', onchange: e => A.setLang(e.target.value) }, ...I18N.langs.map(l => el('option', { value: l.id, selected: S.lang === l.id ? 'selected' : null, text: l.name })))));
    adv.append(el('div', { class: 'row' }, el('label', { for: 'speedSel', text: t('demoSpeed') }), el('select', { id: 'speedSel', onchange: e => { A.speed = +e.target.value; } }, [1, 5, 10, 30, 60].map(v => el('option', { value: v, selected: A.speed === v ? 'selected' : null, text: v + '×' })))));
    adv.append(el('p', { class: 'hint', text: t('demoSpeedHint') }));
    body.append(adv);

    /* try it */
    body.append(el('div', { class: 'set-sec' }, el('h3', { text: t('tryIt') }),
      el('div', { class: 'row' }, el('button', { class: 'btn', id: 'summonBtn', onclick: () => { if (!A.running) { UI.toast(t('startFirst')); return; } A.engine.summon(A.cfg()); UI.syncCounter(); UI.toast(t('summoned')); } }, t('summon')),
        QAudio.mode !== 'sim' ? el('button', { class: 'btn', id: 'toDemoBtn', onclick: () => { QAudio.startSim(); if (!A.running) A.enter(); else UI.syncOverlays(); UI.refreshSettings(true); } }, t('tryNoMic')) : null)));
    body.append(el('p', { class: 'status', text: t('savedNote') }));
  }

  /* ======================= DEMO PANEL ======================= */
  UI.buildSim = function () {
    const p = $('#simPanel'); p.textContent = '';
    /* shows the current pretend volume. A new demo run starts from the saved "Demo volume" choice (UI.applyDemoVolumeStart);
       rebuilding the box (language change via UI.renderAll) keeps whatever the slider was set to. */
    const sl = el('input', { type: 'range', id: 'simlvl', min: 0, max: 100, step: 1, value: QAudio.simLevel, 'aria-label': t('pretendVolume'), oninput: e => { QAudio.simLevel = +e.target.value; } });
    p.title = t('demoMode') + ' — ' + t('demoModeText') + '  ' + t('simKey');
    p.append(el('b', { text: t('demoMode') }), sl);
  };
  /* Settings > "Demo volume" (Zach, Dec 7): the Quiet / Whisper / Talking / Loud buttons moved here from the Demo mode box.
     Same levels as those buttons; saved in qw:settings .demoVolume. */
  UI.DEMO_VOLUMES = [['quiet', 5, 'simQuiet'], ['whisper', 25, 'simWhisper'], ['talk', 45, 'simTalk'], ['loud', 85, 'simLoud']];
  UI.demoVolumeLevel = function () {
    const k = App.S && App.S.demoVolume, row = UI.DEMO_VOLUMES.find(r => r[0] === k);
    return row ? row[1] : null;
  };
  /* start the pretend volume from the saved choice when a demo run begins (no saved choice: leave it at 0, as before) */
  UI.applyDemoVolumeStart = function () {
    const lvl = UI.demoVolumeLevel();
    if (lvl != null && QAudio.mode === 'sim') { QAudio.simLevel = lvl; const sl = document.getElementById('simlvl'); if (sl) sl.value = lvl; }
  };
  /* (App is defined in main.js, which loads after ui2.js, so the new-run check lives in UI.syncOverlays below: it runs on every start / stop) */
  UI._demoVolOn = false;
  const _sync = UI.syncOverlays;
  UI.syncOverlays = function () {
    _sync();
    { const on = !!(window.App && App.running && window.QAudio && QAudio.mode === 'sim');
      if (on && !UI._demoVolOn) UI.applyDemoVolumeStart();
      UI._demoVolOn = on; }
    if (App.isFun) {   // lava lamp: no words, counter or word-card; "show all words" does not apply
      const A = App; $('#counter').hidden = true; $('#allView').hidden = true; $('#defcard').hidden = true;
      $('#meterbar').hidden = !(A.running && A.S.showMeter && !A.paused); $('#pausedBadge').hidden = !(A.running && A.paused);
      $('#simPanel').hidden = !(A.running && QAudio.mode === 'sim');
      if (!$('#meterbar').hidden && !$('#meterbar').firstChild) UI.buildBarMeter();
      if (!$('#meterbar').hidden) UI.applyMeterPos();
    }
    if (!$('#simPanel').hidden && !$('#simPanel').firstChild) UI.buildSim();
    UI.placeSimPanel && UI.placeSimPanel();
  };
  let prevSim = null;
  document.addEventListener('keydown', e => { if (e.code === 'Space' && QAudio.mode === 'sim' && App.running && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName) && !e.target.isContentEditable) { if (prevSim == null) { prevSim = QAudio.simLevel; QAudio.simLevel = 85; } e.preventDefault(); } });
  document.addEventListener('keyup', e => { if (e.code === 'Space' && prevSim != null) { QAudio.simLevel = prevSim; prevSim = null; } });

  /* ======================= WORD WALL ======================= */
  UI.wordWall = function () {
    const A = App; let showAll = false;
    const body = el('div'); const m = UI.modal(t('wordWall'), body);
    function draw() {
      body.textContent = '';
      const coll = A.coll(), words = A.playWords ? A.playWords() : A.data.words, seenN = words.filter(w => coll[w.id]).length;
      body.append(el('div', { class: 'wall-top' }, el('b', { text: t('spottedBy', { cls: A.className, a: seenN, b: words.length }) }), el('div', { class: 'progress' }, el('i', { style: `width:${words.length ? seenN / words.length * 100 : 0}%` })),
        el('label', { class: 'switch', style: 'margin:0' }, el('input', { type: 'checkbox', id: 'showAllDefs', checked: showAll ? 'checked' : null, onchange: e => { showAll = e.target.checked; draw(); } }), t('showAllDefs'))));
      const wall = el('div', { class: 'wall' });
      for (const w of words) {
        const e = coll[w.id], seen = !!e, cv = el('canvas', { width: 176, height: 176 }); UI.drawArtTo(cv, w.art, !seen);
        wall.append(el('div', { class: 'wcard' + (seen ? ' seen ' + w.rarity : ''), 'data-word': w.id }, cv, el('div', {}, el('span', { class: 'tier ' + w.rarity, text: t('tier_' + w.rarity) }),
          el('b', { text: seen || showAll ? w.term : '???' }),
          el('div', { class: 'd' + (seen || showAll ? '' : ' unk'), text: seen || showAll ? w.def : t('notSeen') }),
          seen ? el('div', { class: 'status', text: t('seenN', { n: e.n }) }) : null)));
      }
      body.append(wall);
    }
    draw();
    const resetAll = el('button', { class: 'btn sm danger', id: 'resetAllWall', onclick: () => UI.confirm(t('resetCollection'), t('resetAllQ', { cls: A.className }), t('resetYes'), () => { Store.resetCollection(A.classId); draw(); UI.toast(t('collectionReset')); }, true) }, t('resetAllWords'));
    m.el.append(el('div', { class: 'mf' }, resetAll, el('button', { class: 'btn pri', onclick: () => m.close() }, t('done'))));
  };

  /* ======================= WORD EDITOR ======================= */
  UI.editor = function () {
    if (Store.editBlocked(true)) return;   /* editing the word list is Premium (switch unit-editing) */
    const A = App; let data = JSON.parse(JSON.stringify(A.data)); let sel = null, q = '';
    const body = el('div'); let dirtyMsg = '';
    const m = UI.modal(t('editWords'), body, { sticky: true });
    const commit = (msg) => { if (Store.editBlocked(true)) return; A.setData(data); dirtyMsg = msg || t('savedOk'); const s = body.querySelector('#edStatus'); if (s) { s.textContent = '✓ ' + dirtyMsg; } };
    function draw() {
      body.textContent = '';
      const title = el('input', { type: 'text', id: 'unitTitle', value: data.title, onchange: e => { data.title = e.target.value.trim() || data.title; commit(); } });
      body.append(el('div', { class: 'field' }, t('unitTitle'), title));
      // tools
      const file = el('input', { type: 'file', accept: 'application/json,.json', hidden: true, id: 'importFile', onchange: e => importFile(e.target.files[0]) });
      body.append(el('div', { class: 'ed-tools' },
        el('button', { class: 'btn pri', id: 'addWordBtn', onclick: () => { const w = { id: '', term: '', def: '', rarity: 'common', art: 'drop', _new: true }; sel = w; drawForm(); drawList(); } }, '＋ ' + t('addWord')),
        el('button', { class: 'btn', id: 'exportBtn', onclick: exportJson }, '⬇ ' + t('exportJson')),
        el('button', { class: 'btn', id: 'importBtn', onclick: () => file.click() }, '⬆ ' + t('importJson')), file,
        el('button', { class: 'btn danger', id: 'resetDefaultBtn', onclick: () => UI.confirm(t('resetDefault'), t('resetDefaultQ'), t('resetYes'), () => { Store.resetData(); data = Store.defaultData(); A.setData(data); Store.resetData(); sel = null; draw(); }, true) }, t('resetDefault')),
        el('span', { class: 'status ok', id: 'edStatus', text: Store.isCustom() ? '' : t('usingDefault') })));
      const left = el('div', {}, el('div', { class: 'row' },
        el('input', { type: 'text', placeholder: t('search'), id: 'edSearch', value: q, style: 'flex:1;min-width:100px', oninput: e => { q = e.target.value.toLowerCase(); drawList(); } })), el('div', { class: 'ed-list', id: 'edList' }));
      body.append(el('div', { class: 'ed' }, left, el('div', { id: 'edForm' })));
      drawList(); drawForm();
    }
    function drawList() {
      const list = body.querySelector('#edList'); if (!list) return; list.textContent = '';
      const ws = data.words.filter(w => !q || (w.term + w.def).toLowerCase().includes(q));
      if (sel && sel._new) { const c = el('canvas', { width: 88, height: 88 }); UI.drawArtTo(c, sel.art, false); list.append(el('button', { class: 'ed-row', 'aria-current': 'true' }, c, el('b', { text: sel.term || t('newWord') }), el('small', { text: '*' }))); }
      for (const w of ws) {
        const c = el('canvas', { width: 88, height: 88 }); UI.drawArtTo(c, w.art, false);
        list.append(el('button', { class: 'ed-row', 'data-word': w.id, 'aria-current': sel === w ? 'true' : 'false', onclick: () => { sel = w; drawForm(); drawList(); } }, c, el('b', { text: w.term }), el('small', { text: t('tier_' + w.rarity) })));
      }
      if (!ws.length && !(sel && sel._new)) list.append(el('p', { style: 'padding:10px', class: 'status', text: t('noWords') }));
    }
    function drawForm() {
      const f = body.querySelector('#edForm'); if (!f) return; f.textContent = '';
      if (!sel) { f.append(el('p', { class: 'status', text: t('pickWord') })); return; }
      const w = sel, draft = { term: w.term, def: w.def, rarity: w.rarity, art: w.art };
      const term = el('input', { type: 'text', id: 'fTerm', value: draft.term, oninput: e => { draft.term = e.target.value; } });
      const def = el('textarea', { id: 'fDef', oninput: e => { draft.def = e.target.value; } }); def.value = draft.def;
      const defStatus = el('p', { class: 'define-status', id: 'fDefStatus', 'aria-live': 'polite' }); defStatus.hidden = true;
      const look = el('button', { type: 'button', class: 'btn define-lookup', id: 'fLookUp', text: 'Look up' });
      const rar = el('select', { id: 'fRarity', onchange: e => { draft.rarity = e.target.value; } }, ...['common', 'uncommon', 'rare'].map(r => el('option', { value: r, selected: draft.rarity === r ? 'selected' : null, text: t('tier_' + r) })));
      const grid = el('div', { class: 'art-grid', id: 'fArt' });
      const btns = Art.ids.map(id => { const c = el('canvas', { width: 96, height: 96 }); UI.drawArtTo(c, id, false); const b = el('button', { 'aria-pressed': String(draft.art === id), title: id, 'data-art': id, onclick: () => { draft.art = id; btns.forEach(x => x.setAttribute('aria-pressed', String(x.dataset.art === id))); } }, c); return b; });
      grid.append(...btns);
      const err = el('div', { class: 'status', style: 'color:#a33;font-weight:700', id: 'fErr' });
      const save = () => {
        const term_ = draft.term.trim(), def_ = draft.def.trim();
        if (!term_ || !def_) { err.textContent = t('needTermDef'); return; }
        const taken = new Set(data.words.filter(x => x !== w).map(x => x.id));
        Object.assign(w, { term: term_, def: def_, rarity: draft.rarity, art: draft.art });
        if (w._new) { delete w._new; w.id = Store.makeId(term_, taken); data.words.push(w); }
        commit(t('savedOk')); err.textContent = ''; drawList();
      };
      const del = () => UI.confirm(t('deleteWord'), t('deleteWordQ', { w: w.term }), t('deleteYes'), () => { data.words = data.words.filter(x => x !== w); sel = null; commit(t('deleted')); drawList(); drawForm(); }, true);
      f.append(el('div', { class: 'field' }, t('term'), term), el('div', { class: 'field' }, t('definition'), def, defStatus, look),
        el('div', { class: 'field' }, t('rarity'), rar),
        el('div', { class: 'field' }, t('picture'), grid), err,
        el('div', { class: 'row' }, el('button', { class: 'btn pri', id: 'fSave', onclick: save }, t('save')), el('button', { class: 'btn', id: 'fDup', onclick: () => { const c = Object.assign({}, w); delete c.x; delete c.y; c._new = true; c.term = w.term + ' (copy)'; sel = c; drawForm(); drawList(); } }, t('duplicate')),
          w._new ? null : el('button', { class: 'btn danger', id: 'fDel', onclick: del }, t('delete'))));
      if (window.MADefine) {
        const api = MADefine.bindFields(term, def, defStatus, { onFilled: function (text) { draft.def = text; } });
        look.onclick = function () { if (api) api.lookup(); };
      } else look.hidden = true;

    }
    function exportJson() {
      const out = JSON.stringify(data, null, 2); const blob = new Blob([out], { type: 'application/json' }); const a = el('a', { href: URL.createObjectURL(blob), download: 'quiet-time-words.json' });
      document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); UI.toast(t('exported'));
    }
    function importFile(f) {
      if (!f) return; const r = new FileReader();
      r.onload = () => {
        let d; try { d = JSON.parse(r.result); } catch (e) { UI.toast(t('badJson')); return; }
        const err = Store.validate(d); if (err) { UI.toast(err); return; }
        if (!d.title) d.title = data.title; data = d; A.setData(d); sel = null; draw(); UI.toast(t('imported', { n: d.words.length }));
      };
      r.readAsText(f);
    }
    draw();
  };

  /* ======================= TIMER ======================= */
  const T = UI.timerState = { style: 'digits', total: 300, remaining: 300, running: false, end: 0, done: false, x: null, y: null, scale: 1, mins: 5, secs: 0 };
  UI.toggleTimer = function () { const b = $('#timerBox'); if (!b.hidden) { b.hidden = true; return; } b.hidden = false; buildTimer(); };
  function fmt(s) { s = Math.max(0, Math.ceil(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function beep() { try { const C = window.AudioContext || window.webkitAudioContext; const c = new C(); [0, 0.35, 0.7].forEach(d => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 660; o.connect(g); g.connect(c.destination); g.gain.setValueAtTime(0.0001, c.currentTime + d); g.gain.exponentialRampToValueAtTime(0.25, c.currentTime + d + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + d + 0.28); o.start(c.currentTime + d); o.stop(c.currentTime + d + 0.3); }); setTimeout(() => c.close(), 1500); } catch (e) {} }
  function buildTimer() {
    const b = $('#timerBox'); b.textContent = ''; b.style.setProperty('--ts', T.scale); b.classList.toggle('done', T.done);
    if (T.x != null) { b.style.left = T.x + 'px'; b.style.top = T.y + 'px'; }
    const idle = !T.running && T.remaining === T.total && !T.done;
    const mins = el('input', { type: 'number', min: 0, max: 180, id: 'tMin', value: T.mins, 'aria-label': t('minutes'), onchange: e => { T.mins = clamp(parseInt(e.target.value) || 0, 0, 180); setTotal(); } });
    const secs = el('input', { type: 'number', min: 0, max: 59, id: 'tSec', value: T.secs, 'aria-label': t('seconds'), onchange: e => { T.secs = clamp(parseInt(e.target.value) || 0, 0, 59); setTotal(); } });
    const setTotal = () => { T.total = T.mins * 60 + T.secs; T.remaining = T.total; buildTimer(); };
    const disp = el('div', { id: 'tDisp' });
    b.append(el('button', { class: 'tclose', 'aria-label': t('closeTimer'), onclick: () => { b.hidden = true; } }, '×'), disp,
      idle ? el('div', { class: 'trow' }, mins, ':', secs) : null,
      el('div', { class: 'trow' },
        el('button', { class: 'btn pri sm', id: 'tStart', onclick: () => { if (T.running) { T.remaining = T._heldForListen ? T.remaining : Math.max(0, (T.end - performance.now()) / 1000); T.running = false; T._heldForListen = false; } else { if (T.done || T.remaining <= 0) { T.remaining = T.total; T.done = false; } if (T.remaining <= 0) return; T.running = true; if (window.App && App.paused) T._heldForListen = true; else { T.end = performance.now() + T.remaining * 1000; T._heldForListen = false; } } buildTimer(); } }, T.running ? t('pause') : (T.remaining < T.total && !T.done ? t('resume') : t('start'))),
        el('button', { class: 'btn sm', id: 'tReset', onclick: () => { T.running = false; T.done = false; T.remaining = T.total; T._heldForListen = false; buildTimer(); } }, t('reset'))),
      el('div', { class: 'trow' }, el('select', { id: 'tStyle', 'aria-label': t('timerStyle'), onchange: e => { T.style = e.target.value; buildTimer(); } }, ['digits', 'circle', 'hourglass'].map(s => el('option', { value: s, selected: T.style === s ? 'selected' : null, text: t('tstyle_' + s) })))),
      el('div', { class: 'rz', role: 'separator', 'aria-label': t('timerResize') }));
    drawTimer();
  }
  UI.tickTimer = function () {
    /* Listening Pause freezes a running class timer in place. The timer's own Pause still
       stops it, and listening Resume must not restart a timer that was already paused. */
    if (window.App && App.paused) {
      if (T.running && !T._heldForListen) { T.remaining = Math.max(0, (T.end - performance.now()) / 1000); T._heldForListen = true; }
    } else if (T._heldForListen) {
      if (T.running && !T.done) T.end = performance.now() + T.remaining * 1000;
      T._heldForListen = false;
    }
    if (T.running && !T._heldForListen) { const left = (T.end - performance.now()) / 1000; if (left <= 0) { T.running = false; T.done = true; T.remaining = 0; beep(); if (!$('#timerBox').hidden) buildTimer(); } else T.remaining = left; }
    if (!$('#timerBox').hidden) drawTimer();
  };
  function drawTimer() {
    const d = document.getElementById('tDisp'); if (!d) return; const f = T.total ? clamp(T.remaining / T.total, 0, 1) : 0; const txt = T.done ? t('timesUp') : fmt(T.remaining);
    if (T.style === 'digits') { if (d.dataset.k !== 'digits') { d.dataset.k = 'digits'; d.className = 'tdisp'; d.textContent = ''; } d.textContent = txt; return; }
    if (T.style === 'circle') {
      const C = 2 * Math.PI * 54;
      if (d.dataset.k !== 'circle') { d.dataset.k = 'circle'; d.className = ''; d.innerHTML = `<svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="54" fill="none" stroke="#d6e5f4" stroke-width="14"/><circle id="tArc" cx="70" cy="70" r="54" fill="none" stroke="#1fa2c4" stroke-width="14" stroke-linecap="round" transform="rotate(-90 70 70)" stroke-dasharray="${C}"/><text id="tTxt" x="70" y="80" text-anchor="middle" font-size="${T.done ? 22 : 30}" font-weight="900" fill="#0d3b66"></text></svg>`; }
      d.querySelector('#tArc').setAttribute('stroke-dashoffset', C * (1 - f)); const tx = d.querySelector('#tTxt'); tx.textContent = txt; tx.setAttribute('font-size', T.done ? 20 : 30); return;
    }
    if (d.dataset.k !== 'hourglass') { d.dataset.k = 'hourglass'; d.className = ''; d.innerHTML = `<svg viewBox="0 0 100 150"><defs><clipPath id="hgc"><path d="M18 12 H82 C82 52 56 62 56 75 C56 88 82 98 82 138 H18 C18 98 44 88 44 75 C44 62 18 52 18 12Z"/></clipPath></defs><g clip-path="url(#hgc)"><rect x="0" y="0" width="100" height="150" fill="#eaf5ff"/><rect id="hgTop" x="0" width="100" fill="#f2b84b"/><rect id="hgBot" x="0" width="100" fill="#f2b84b"/><rect id="hgFall" x="48.5" y="72" width="3" fill="#f2b84b"/></g><path d="M18 12 H82 C82 52 56 62 56 75 C56 88 82 98 82 138 H18 C18 98 44 88 44 75 C44 62 18 52 18 12Z" fill="none" stroke="#0d3b66" stroke-width="5" stroke-linejoin="round"/><rect x="12" y="6" width="76" height="9" rx="4" fill="#0d3b66"/><rect x="12" y="135" width="76" height="9" rx="4" fill="#0d3b66"/></svg><div class="tdisp" style="font-size:calc(34px*var(--ts))"></div>`; }
    const top = d.querySelector('#hgTop'), bot = d.querySelector('#hgBot'), fall = d.querySelector('#hgFall');
    const th = 62 * f; top.setAttribute('y', 74 - th); top.setAttribute('height', th); const bh = 62 * (1 - f); bot.setAttribute('y', 138 - bh); bot.setAttribute('height', bh);
    fall.setAttribute('height', f > 0.002 && T.running && !T._heldForListen ? 64 : 0); d.querySelector('.tdisp').textContent = txt;
  }
  /* drag + resize the timer */
  document.addEventListener('DOMContentLoaded', () => {
    const b = $('#timerBox'); let mode = null, sx, sy, ox, oy, os;
    b.addEventListener('pointerdown', e => {
      if (e.target.closest('button,input,select')) return;
      const stage = $('#stage').getBoundingClientRect(), r = b.getBoundingClientRect();
      mode = e.target.classList.contains('rz') ? 'rz' : 'mv'; sx = e.clientX; sy = e.clientY; ox = r.left - stage.left; oy = r.top - stage.top; os = T.scale; b.setPointerCapture(e.pointerId); b.style.cursor = 'grabbing';
    });
    b.addEventListener('pointermove', e => {
      if (!mode) return;
      if (mode === 'mv') { T.x = clamp(ox + e.clientX - sx, 0, $('#stage').clientWidth - 80); T.y = clamp(oy + e.clientY - sy, 0, $('#stage').clientHeight - 60); b.style.left = T.x + 'px'; b.style.top = T.y + 'px'; }
      else { T.scale = clamp(os + (e.clientX - sx) / 280, 0.6, 3); b.style.setProperty('--ts', T.scale); }
    });
    const up = () => { mode = null; b.style.cursor = ''; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  });

  /* ======================= NOTES: type or draw on the scene ======================= */
  const N = { mode: 'type', ink: '#1d2f4f', strokes: [], cur: null, bar: null };
  const INKS = { dark: '#1d2f4f', red: '#d23b3b', blue: '#1f62d1', green: '#1f8f4a' };
  UI.notesMode = function (on) {
    if (on && Store.editBlocked(true, 'edit-qt-notes')) return;   /* switch edit-qt-notes */
    if (N.bar) { N.bar.remove(); N.bar = null; $('#drawCv').classList.add('passive'); if (!N.strokes.length) $('#drawCv').hidden = true; return; }
    const dc = $('#drawCv'); dc.hidden = false; dc.classList.remove('passive'); sizeDraw();
    const bar = el('div', { id: 'notebar' }); N.bar = bar; $('#stage').append(bar); drawBar();
  };
  function drawBar() {
    const bar = N.bar; if (!bar) return; bar.textContent = '';
    bar.append(el('button', { class: 'btn sm', id: 'nType', 'aria-pressed': String(N.mode === 'type'), onclick: () => { N.mode = 'type'; $('#drawCv').classList.add('passive'); addNote(); drawBar(); } }, '⌨ ' + t('noteType')),
      el('button', { class: 'btn sm', id: 'nDraw', 'aria-pressed': String(N.mode === 'draw'), onclick: () => { N.mode = 'draw'; $('#drawCv').classList.remove('passive'); drawBar(); } }, '✎ ' + t('noteDraw')),
      ...Object.keys(INKS).map(k => el('button', { class: 'ink', style: `background:${INKS[k]}`, 'aria-label': t('ink_' + k), 'aria-pressed': String(N.ink === INKS[k]), onclick: () => { N.ink = INKS[k]; const fn = document.activeElement; if (fn && fn.classList && fn.classList.contains('note')) fn.style.color = N.ink; drawBar(); } })),
      el('button', { class: 'btn sm', id: 'nUndo', onclick: () => { N.strokes.pop(); redraw(); } }, '↶ ' + t('undo')),
      el('button', { class: 'btn sm', id: 'nClear', onclick: () => { N.strokes = []; redraw(); } }, t('clearDrawing')),
      el('button', { class: 'btn pri sm', id: 'nDone', onclick: () => UI.notesMode(false) }, t('done')));
  }
  function addNote() {
    const layer = $('#notesLayer'), n = el('div', { class: 'note', contenteditable: 'true', 'data-ph': t('typeHere'), style: `left:${30 + Math.random() * 20}%;top:${25 + Math.random() * 15}%;color:${N.ink}`, role: 'textbox', 'aria-label': t('typeHere') });
    n.textContent = t('typeHere');
    const del = el('button', { class: 'ndel', contenteditable: 'false', 'aria-label': t('delete'), onclick: () => n.remove() }, '×');
    const grip = el('span', { class: 'ngrip', contenteditable: 'false', 'aria-label': t('moveNote'), title: t('moveNote') }, '✥');
    n.append(del, grip);
    let drag = null;
    grip.addEventListener('pointerdown', e => { drag = { sx: e.clientX, sy: e.clientY, l: n.offsetLeft, t: n.offsetTop }; grip.setPointerCapture(e.pointerId); e.preventDefault(); });
    grip.addEventListener('pointermove', e => { if (!drag) return; n.style.left = (drag.l + e.clientX - drag.sx) + 'px'; n.style.top = (drag.t + e.clientY - drag.sy) + 'px'; });
    grip.addEventListener('pointerup', () => { drag = null; });
    n.addEventListener('focus', () => { if (n.firstChild && n.firstChild.nodeType === 3 && n.firstChild.textContent === t('typeHere')) { const r = document.createRange(); r.selectNodeContents(n.firstChild); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } });
    layer.append(n); n.focus();
  }
  function sizeDraw() {
    const dc = $('#drawCv'), st = $('#stage'), dpr = Math.min(2, devicePixelRatio || 1);
    if (dc.width !== st.clientWidth * dpr || dc.height !== st.clientHeight * dpr) { dc.width = st.clientWidth * dpr; dc.height = st.clientHeight * dpr; redraw(); }
  }
  function redraw() {
    const dc = $('#drawCv'), c = dc.getContext('2d'); c.clearRect(0, 0, dc.width, dc.height); c.lineCap = 'round'; c.lineJoin = 'round';
    for (const s of N.strokes) { c.strokeStyle = s.col; c.lineWidth = 7 * (dc.width / 1280 > 0.7 ? dc.width / 1280 : 0.7); c.beginPath(); s.pts.forEach((p, i) => i ? c.lineTo(p[0] * dc.width, p[1] * dc.height) : c.moveTo(p[0] * dc.width, p[1] * dc.height)); if (s.pts.length === 1) c.lineTo(s.pts[0][0] * dc.width + 0.1, s.pts[0][1] * dc.height); c.stroke(); }
  }
  window.addEventListener('resize', () => { if (!$('#drawCv').hidden) { sizeDraw(); redraw(); } });
  document.addEventListener('DOMContentLoaded', () => {
    const dc = $('#drawCv');
    const pt = e => { const r = dc.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    dc.addEventListener('pointerdown', e => { if (N.mode !== 'draw' || dc.classList.contains('passive')) return; dc.setPointerCapture(e.pointerId); N.cur = { col: N.ink, pts: [pt(e)] }; N.strokes.push(N.cur); redraw(); });
    dc.addEventListener('pointermove', e => { if (!N.cur) return; N.cur.pts.push(pt(e)); redraw(); });
    const end = () => { N.cur = null; }; dc.addEventListener('pointerup', end); dc.addEventListener('pointercancel', end);
  });
  UI._notes = N;

  /* ======================= FLOAT OVER OTHER TABS (Document Picture-in-Picture) ======================= */
  UI.floatScene = async function () {
    if (!window.documentPictureInPicture) { UI.toast(t('floatUnsupported')); return; }
    try {
      const stage = $('#stage'), app = $('#app');
      const pip = await documentPictureInPicture.requestWindow({ width: 640, height: 360 });
      [...document.styleSheets].forEach(ss => { try { if (ss.href) { const l = pip.document.createElement('link'); l.rel = 'stylesheet'; l.href = ss.href; pip.document.head.append(l); } } catch (e) {} });
      pip.document.body.style.cssText = 'margin:0;height:100vh;position:relative;overflow:hidden;background:#0a2c4d';
      pip.document.body.append(stage);
      const note = el('div', { id: 'floatNote', style: 'position:absolute;inset:0;z-index:25;display:flex;align-items:center;justify-content:center;text-align:center;color:#fff;background:#0a2c4d;padding:30px;font-size:24px' }, el('div', {}, el('h2', { text: t('floatTitle') }), el('p', { text: t('floatInstr') }), el('button', { class: 'big', onclick: () => pip.close() }, t('floatBack'))));
      app.append(note);
      pip.addEventListener('pagehide', () => { app.insertBefore(stage, app.firstChild); note.remove(); });
    } catch (e) { UI.toast(t('floatFailed')); }
  };

  /* ======================= SHOW ALL WORDS AT ONCE (preview mode) ======================= */
  UI.allZoom = 1;
  UI.syncAllView = function () {
    const v = $('#allView'), on = App.running && App.S.showAll;
    v.hidden = !on; if (!on) { UI._allKey = ''; return; }
    v.style.top = ($('#topbar').offsetHeight || 0) + 'px';
    const key = JSON.stringify([UI.allZoom, App.S.lang, App.data, App.playWords ? App.playWords().length : 0]);
    if (UI._allKey === key) return; UI._allKey = key; buildAll(v);
  };
  function buildAll(v) {
    const A = App, st = v.scrollTop; v.textContent = ''; v.style.setProperty('--az', UI.allZoom);
    const words = A.playWords ? A.playWords() : A.data.words;   // only the picked words when the word picker was used
    v.append(el('div', { class: 'all-head' }, el('b', { class: 'all-title', text: t('allWordsTitle', { n: words.length }) }),
      el('div', { class: 'row', style: 'margin:0' }, el('button', { class: 'btn sm', id: 'allZoomOut', 'aria-label': t('zoomOut'), onclick: () => { UI.allZoom = Math.max(0.6, +(UI.allZoom - 0.15).toFixed(2)); UI.syncAllView(); } }, 'A−'), el('button', { class: 'btn sm', id: 'allZoomIn', 'aria-label': t('zoomIn'), onclick: () => { UI.allZoom = Math.min(2.2, +(UI.allZoom + 0.15).toFixed(2)); UI.syncAllView(); } }, 'A+'),
        el('button', { class: 'btn pri sm', id: 'allOff', onclick: () => { A.S.showAll = false; A.save(); UI.syncOverlays(); UI.refreshSettings && UI.refreshSettings(true); } }, t('showAllOff')))));
    const grid = el('div', { class: 'all-grid' });
    for (const w of words) {
      const cv = el('canvas', { width: 220, height: 220 }); UI.drawArtTo(cv, w.art, false);
      grid.append(el('div', { class: 'acard ' + w.rarity, 'data-word': w.id }, cv, el('div', {}, el('div', { class: 'aw' }, w.term, el('span', { class: 'tier ' + w.rarity, text: t('tier_' + w.rarity) })), el('div', { class: 'ad', text: w.def }))));
    }
    v.append(grid); v.scrollTop = st;
  }
  /* animate the art a little: redraw thumbnails slowly is not needed; static is fine and cheap */

  /* ======================= INIT ======================= */
  UI.init = function () {
    $('#meterbar').textContent = '';
    UI.renderAll(); UI.syncOverlays();
  };
  const _ra = UI.renderAll;
  UI.renderAll = function () { $('#meterbar').textContent = ''; $('#simPanel').textContent = ''; _ra(); };
})();

(window.QWParts = window.QWParts || []).push('ui2');   // build stamp: States & Capitals checks that these files are all the current version

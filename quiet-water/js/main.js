/* App core: settings, game loop, drawing, starting/stopping listening. */
(function () {
  const $ = s => document.querySelector(s);
  const t = (k, v) => I18N.t(k, v);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const params = new URLSearchParams(location.search);

  const App = window.App = {
    S: Store.settings(), data: Store.data(), classes: Store.classes(),
    engine: new Engine(), speed: 1, paused: false, running: false, lastBlock: null,
    mode: 'choose', funId: null,          // which screen family: 'choose' (Units/Fun chooser), 'units' (water words), 'fun' (lava lamp, monkey chain, balloon house, …)
    get isFun() { return this.mode === 'fun'; },
    get scene() { if (this.funId === 'solar-system' && window.SolarSystem) return window.SolarSystem; if (this.funId === 'states' && window.States) return window.States; if (this.funId === 'monkeys' && window.Monkeys) return window.Monkeys; if (this.funId === 'balloons' && window.Balloons) return window.Balloons; return window.Lava; },
    funMeta() {
      const t = (k) => I18N.t(k);
      if (this.funId === 'solar-system') return { name: t('ssName'), sub: t('ssSub'), options: () => SolarSystem.openPanel(), optionsLabel: t('ssSettings'), optionsIcon: '🪐', setBtnId: 'setSolarSettings', tbId: 'tbSolar', tbKey: 'ssSettings' };
      if (this.funId === 'states') return { name: t('stName'), sub: t('stSub'), options: () => States.openOptions(), optionsLabel: t('mapOptions'), optionsIcon: '🗺️', setBtnId: 'setMapOptions', tbId: 'tbMap', tbKey: 'mapOptions' };
      if (this.funId === 'monkeys') return { name: t('mkName'), sub: t('mkSub'), options: () => Monkeys.openPanel(), optionsLabel: t('mkSettings'), optionsIcon: '🐒', setBtnId: 'setMonkeySettings', tbId: 'tbMonkeys', tbKey: 'mkSettings' };
      if (this.funId === 'balloons') return { name: t('bhName'), sub: t('bhSub'), options: () => Balloons.openPanel(), optionsLabel: t('bhSettings'), optionsIcon: '🎈', setBtnId: 'setBalloonSettings', tbId: 'tbBalloons', tbKey: 'bhSettings' };
      return { name: t('lavaName'), sub: t('lavaSub'), options: () => Lava.openPanel(), optionsLabel: t('lampColors'), optionsIcon: '🎨', setBtnId: 'setLampColors', tbId: 'tbColors', tbKey: 'lampColors' };
    },
    closeFunPanels() { Lava.closePanel(); if (window.Monkeys) Monkeys.closePanel(); if (window.Balloons) Balloons.closePanel(); if (window.SolarSystem) SolarSystem.closePanel(); },
    scrollTop() { try { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; const app = $('#app'); if (app) app.scrollTop = 0; } catch (e) {} },
    showChooser() { if (window.Store && Store.bumpUnitWait) Store.bumpUnitWait(); if (this.running) this.leave(); this.mode = 'choose'; this.funId = null; $('#app').dataset.screen = 'choose'; Hub.render(); UI.closeAll(); App.closeFunPanels(); UI.renderTopbar(); UI.syncOverlays(); this.scrollTop(); },
    /* Returns a Promise while it waits on accounts (Y5), so don't use its return value as a yes/no. */
    openUnit(id) {
      /* Gate every path (card, ?unit=, Chapters API, a saved last chapter) before the chapter loads, so a Free teacher never sees Premium words. */
      const cid = (id && window.Chapters && Chapters.get(id)) ? id : ((window.Chapters && Chapters.current() && Chapters.current().id) || 'water');
      const openNow = () => {
        /* Y6: cancel any older wait before this unit actually opens. */
        if (window.Store && Store.bumpUnitWait) Store.bumpUnitWait();
        if (this.running) this.leave(); if (window.Chapters) { if (id && Chapters.get(id)) Chapters.setCurrent(id); else if (!Chapters.current()) Chapters.setCurrent('water'); } this.data = Store.data(); this.mode = 'units'; this.funId = null; $('#app').dataset.screen = 'start'; UI.renderTopbar(); UI.refreshStart(); UI.syncOverlays(); this.scrollTop();
        return true;
      };
      const blocked = () => { if (this.mode !== 'choose') this.showChooser(); return false; };
      const ch = window.Chapters && typeof Chapters.get === 'function' && Chapters.get(cid);
      const A = window.MAAccounts;
      /* Y5: first visit, accounts still pending, no saved tier list — wait (same 4 s cap as the deep-link path), then re-run the gate. The wait never opens a unit by itself. */
      if (A && A.pending && typeof A.whenReady === 'function' && Store.tiersKnown && !Store.tiersKnown() && !(ch && ch.custom === true) && Store.whenUnitAllowed) {
        const wait = Store.whenUnitAllowed(cid, true).then(r => {
          if (r && Store.unitWaitCurrent && !Store.unitWaitCurrent(r.gen)) return;
          if (!r || !r.ok) return blocked();
          if (Store.unitBlocked && Store.unitBlocked(cid, true)) return blocked();
          return openNow();
        });
        Store._lastUnitWait = wait;
        return wait;
      }
      /* Immediate path (custom, cached/known tiers, B11): bump first so a stale wait cannot open over this, then run the gate. */
      if (window.Store && Store.bumpUnitWait) Store.bumpUnitWait();
      if (Store.unitBlocked && Store.unitBlocked(cid, true)) return blocked();
      return openNow();
    },
    openFun(id) { if (id === 'solar-system' && !(window.SolarSystem && SolarSystem.on())) return this.showChooser();   // Off by default: no switch scripts, or the console has it Off
      if (window.Store && Store.bumpUnitWait) Store.bumpUnitWait(); if (this.running) this.leave(); this.mode = 'fun'; this.funId = id; $('#app').dataset.screen = 'funstart'; UI.renderFunStart(); UI.renderTopbar(); UI.syncOverlays(); this.scrollTop(); },
    funCfg() { return { goal: this.S.goal, mode: 'pause', paceMin: 60, chances: { common: 1, uncommon: 0, rare: 0 }, words: [], place() { return { x: 0, y: 0 }; }, seen: () => false }; },
    t,
    save() { Store.saveSettings(this.S); },
    get classId() { return this.classes.current; },
    get className() { return (this.classes.list.find(c => c.id === this.classes.current) || {}).name || ''; },
    coll() { return Store.collection(this.classId); },
    /* the words Quiet Time runs with: every word, or only the ones ticked in the word picker (units-tab.js sets App.wordFilter) */
    playWords() { const f = this.wordFilter, all = this.data.words; if (typeof f !== 'function') return all; const w = all.filter(f); return w.length ? w : all; },
    wordById(id) { return this.data.words.find(w => w.id === id); },
    chances() { const c = this.S.chances, s = (c.common + c.uncommon + c.rare) || 1; return { common: c.common / s, uncommon: c.uncommon / s, rare: c.rare / s }; },
    cfg() {
      const coll = this.coll();
      return { goal: this.S.goal, mode: this.S.loudMode, paceMin: this.S.paceMin, chances: this.chances(), words: this.playWords(),
        place: (w, present) => this.place(w, present), seen: id => !!coll[id] };
    },
    place(w, present) { return Scenes.placeOne(w, present); },
    setGoal(v) {
      v = clamp(Math.round(v), 5, 95); this.S.goal = v;
      const p = Object.keys(Store.GOALS).find(k => Store.GOALS[k] === v); this.S.goalPreset = p || 'custom';
      this.save(); UI.syncGoalSeg && UI.syncGoalSeg();
    },
    setData(d) {
      if (Store.editBlocked(false)) return;
      this.data = Store.migrate(d); Store.saveData(this.data);
      const ids = new Set(this.data.words.map(w => w.id));
      const S = this.engine.S;
      S.present = S.present.filter(p => ids.has(p.word.id)).map(p => (p.word = this.data.words.find(w => w.id === p.word.id), p));
      UI.renderTopbar(); UI.refreshStart && UI.refreshStart();
    },
    setLang(l) { const was = UI._settingsM && UI._settingsM.scrim.isConnected; this.S.lang = l; this.save(); I18N.setLang(l); document.documentElement.lang = l; if (was) UI.closeAll(); UI.renderAll(); if (was) UI.settings(); },
    async connectMic(deviceId) {
      if (deviceId !== undefined) { this.S.deviceId = deviceId; this.save(); }
      try { await QAudio.startMic(this.S.deviceId); this.lastBlock = null; return true; }
      catch (e) { this.lastBlock = e.code || 'denied'; return false; }
    },
    /* Fun scenes have their own switch. Units (and a stray start from the chooser) use the same chapter gate as openUnit. */
    unitPlayBlocked(showDialog) {
      if (this.isFun || this.mode === 'fun') return false;   // Fun scenes have their own switch; do not pass an empty unit id
      const cid = (window.Chapters && Chapters.current() && Chapters.current().id) || 'water';
      return !!(Store.unitBlocked && Store.unitBlocked(cid, showDialog));
    },
    async start(mode) {
      if (this.unitPlayBlocked(true)) return;
      if (mode === 'sim') QAudio.startSim();
      else { const ok = await this.connectMic(); if (!ok) { UI.showBlocked(this.lastBlock); return; } }
      this.enter();
    },
    enter() {
      if (this.unitPlayBlocked(true)) return;
      this.running = true; this.paused = false;
      $('#app').dataset.screen = 'play'; UI.renderTopbar(); UI.syncOverlays(); UI.kickIdle();
      try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { this._wl = l; }).catch(() => {}); } catch (e) {}
    },
    leave() {
      this.running = false; QAudio.stop(); this.engine.resetLoud(); UI.hideCard(true);
      $('#app').dataset.screen = this.isFun ? 'funstart' : 'start'; UI.syncOverlays(); UI.refreshStart && UI.refreshStart();
      try { this._wl && this._wl.release(); } catch (e) {}
    }
  };

  /* ---------- engine hooks ---------- */
  App.engine.onArrive = (p, bulk) => {
    Store.markSeen(App.classId, p.word.id);
    if (!bulk) UI.showCard(p.word); else UI.hideCard(true);
    UI.syncCounter();
  };
  App.engine.onFlee = () => UI.syncCounter();
  App.engine.onLoud = () => UI.hideCard(false);

  /* ---------- drawing ---------- */
  const cv = () => $('#cv');
  let view = { k: 1, ox: 0, oy: 0 };
  App._advanceFleeVisual = function (rawDt) {
    if (!App.running || App.paused || App.S.showAll) return 0;
    const vdt = Math.min(Math.max(0, rawDt || 0), 1/30);
    const dur = (window.EngineConst && EngineConst.FLEE_DUR) || 2.0;
    const S = App.engine.S;
    for (const p of S.present) if (p.state === 'fleeing') p.ft += vdt;
    for (let i = S.present.length - 1; i >= 0; i--) if (S.present[i].state === 'fleeing' && S.present[i].ft > dur + 0.15) S.present.splice(i, 1);
    return vdt;
  };
  function render() {
    const canvas = cv(), st = $('#stage');
    if (st && window.Scenes && typeof Scenes.syncStageEdge === 'function') {
      const scene = (!App.isFun && App.mode !== 'choose' && window.Chapters && Chapters.current()) ? Chapters.current().scene : null;
      Scenes.syncStageEdge(scene);
    }
    const w = st.clientWidth, h = st.clientHeight; if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const k = Math.min(w / Scenes.W, h / Scenes.H);
    const nowMs = performance.now();
    const vdt = view._paint ? (nowMs - view._paint) / 1000 : 1/60;
    view = { k, ox: (w - Scenes.W * k) / 2, oy: (h - Scenes.H * k) / 2, _paint: nowMs, _vdt: Math.max(0, vdt) };
    const c = canvas.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height);
    if (App.isFun) { c.setTransform(dpr, 0, 0, dpr, 0, 0); App.scene.draw(c, performance.now() / 1000, w, h); return; }   // the lamp is laid out for the real window size (landscape or portrait)
    c.setTransform(k * dpr, 0, 0, k * dpr, view.ox * dpr, view.oy * dpr);
    const E = App.engine, now = performance.now() / 1000;
    App._advanceFleeVisual(view._vdt || 1/60);
    Scenes.draw(c, E.animT);
    const showCreatures = App.running && !App.S.showAll;
    const frozen = E.cloud > 0.5;
    const list = showCreatures ? E.S.present.slice().sort((a, b) => a.y - b.y) : [];
    const sz = Scenes.artSizeFor(list.length);
    const idle = list.filter(p => p.state !== 'fleeing');
    const fleeing = list.filter(p => p.state === 'fleeing');
    for (const p of idle) Scenes.drawTerm(c, p, E.now, E.animT, frozen, sz);
    Scenes.weather(c, now, showCreatures ? E.cloud : 0);
    // Fleeing words paint ON TOP of the storm so you can see them run off the edge.
    for (const p of fleeing) Scenes.drawTerm(c, p, E.now, E.animT, frozen, sz);
  }
  App.toLogical = (clientX, clientY) => { const r = $('#stage').getBoundingClientRect(); return { x: (clientX - r.left - view.ox) / view.k, y: (clientY - r.top - view.oy) / view.k }; };

  /* ---------- loop ---------- */
  let last = performance.now();
  function step() {
    const n = performance.now(); let dt = (n - last) / 1000; last = n; if (dt <= 0) return; dt = Math.min(dt, 1.0);
    const level = QAudio.sample(dt), decideLevel = QAudio.fastLevel;   // meter shows `level`; the too-loud decision uses the quick one
    if (App.isFun) {   // Fun scenes: same listening engine (short noises ignored, latched "too loud"), no words
      const E = App.engine, live = App.running && !App.paused;
      if (live) { if (dt > 0.12) { for (let i = 0; i < Math.ceil(dt / 0.1); i++) E.tick(dt / Math.ceil(dt / 0.1) * App.speed, decideLevel, App.funCfg(), false); } else E.tick(dt * App.speed, decideLevel, App.funCfg(), false); }
      else E.animT += dt;
      // Cool only while the room is actually over the goal, so a latched 'too loud' does not keep draining after the meter is already back under the line.
      App.scene.update(dt, live && E.tooLoud && decideLevel > App.S.goal, App.speed, App.running ? (App.paused ? 'paused' : 'listening') : 'idle');
    }
    else if (App.running && App.S.showAll) App.engine.animT += dt;
    else if (App.running) { const E = App.engine; if (dt > 0.12) { /* background tab: advance in small chunks */ for (let i = 0; i < Math.ceil(dt / 0.1); i++) E.tick(dt / Math.ceil(dt / 0.1) * App.speed, decideLevel, App.cfg(), App.paused); } else E.tick(dt * App.speed, decideLevel, App.cfg(), App.paused); }
    else App.engine.animT += dt;
    UI.tick(level, dt);
  }
  function raf() { step(); render(); requestAnimationFrame(raf); }
  setInterval(() => { if (document.hidden) step(); }, 400);   // keep listening if the tab is in the background

  /* click a word to see its definition again */
  document.addEventListener('DOMContentLoaded', () => {
    I18N.setLang(App.S.lang); document.documentElement.lang = App.S.lang;
    QAudio.cal = App.S.calibration;
    UI.init();
    $('#cv').addEventListener('pointerup', e => {
      if (!App.running || App.isFun) return; const p = App.toLogical(e.clientX, e.clientY);
      let best = null, bd = 100; for (const q of App.engine.S.present) { if (q.state === 'fleeing') continue; const d = Math.hypot(q.x - p.x, q.y - p.y - 20); if (d < bd) { bd = d; best = q; } }
      if (best && App.engine.cloud < 0.5 && !App.S.showAll) UI.showCard(best.word, true);
    });
    if (params.get('speed')) App.speed = clamp(+params.get('speed') || 1, 1, 200);
    /* URL shortcuts: ?fun=lava or ?fun=monkeys opens that Fun scene, ?unit=water the water unit; ?demo=1 / ?mic=1 start right away
       (with neither, ?demo=1 / ?mic=1 start the water unit like before). No shortcut = the Units / Fun chooser. */
    const wantFun = params.get('fun'), auto = params.get('demo') === '1' ? 'sim' : params.get('mic') === '1' ? 'mic' : null;
    const openDeep = () => {
      if (wantFun && Hub.has('fun', wantFun)) App.openFun(wantFun);
      else if (params.get('units') === '1' && window.Units) Units.openLibrary();
      else if (params.get('unit') === 'states' && Hub.has('units', 'states')) States.open();
      else if (params.get('unit') && window.Chapters && Chapters.get(params.get('unit'))) App.openUnit(params.get('unit'));
      else if (auto || params.get('unit')) App.openUnit('water');
      else App.showChooser();
      if (auto && (App.mode === 'units' || App.mode === 'fun')) App.start(auto);   // only if the unit or Fun scene actually opened
    };
    const A = window.MAAccounts;
    const deep = !!(wantFun || auto || params.get('unit'));
    const deepIsCustom = () => { const u = params.get('unit'); const ch = u && window.Chapters && Chapters.get(u); return !!(ch && ch.custom === true); };
    if (deep && A && A.pending && typeof A.whenReady === 'function') {
      /* While accounts load: stay on the chooser so a Free teacher never sees locked words. Then gate or auto-start.
         If the server never answers or the load fails, it fails closed (modal, no words). */
      App.showChooser();
      let settled = false;
      const failClosed = () => {
        App.showChooser();
        if (window.MAFeatures && typeof MAFeatures.showModal === 'function') MAFeatures.showModal('');
      };
      /* A tier list we can trust (Store.tiersKnown, the same test Store.unitBlocked uses for cards, deep links and App.openUnit). */
      const hasTiers = () => Store.tiersKnown();
      const finish = how => {
        if (settled) return; settled = true;
        /* No answer in time, or the load failed outright: chooser + modal, never open or play. */
        if (how === 'timeout' || how === 'failed') { failClosed(); return; }
        /* Loaded, but no confirmed account and no tier list: fail closed for units (a teacher's own unit and Fun still open). */
        if (!wantFun && !deepIsCustom() && !hasTiers()) { failClosed(); return; }
        openDeep();
      };
      A.whenReady().then(() => finish('ready'), () => finish('failed'));
      setTimeout(() => finish('timeout'), 4000);
    } else if (deep && window.MA_ACCOUNTS_ON && !A && !wantFun && !deepIsCustom()) {
      /* Accounts are on for this page but accounts-sync.js is missing (blocked, 404, parse error): fail closed, same as a failed load. */
      App.showChooser();
      if (window.MAFeatures && typeof MAFeatures.showModal === 'function') MAFeatures.showModal('');
    } else openDeep();
    if ('serviceWorker' in navigator && location.protocol !== 'file:' && !params.get('nosw')) navigator.serviceWorker.register('sw.js').catch(() => {});
    requestAnimationFrame(raf);
  });
})();

(window.QWParts = window.QWParts || []).push('main');   // build stamp: States & Capitals checks that these files are all the current version

/* Saved in localStorage. When the teacher is signed in, this is also saved to the account so it follows them. */
(function () {
  const K = { settings: 'qw:settings', data: 'qw:data', classes: 'qw:classes', coll: 'qw:collection' };
  const DEF_SETTINGS = {
    deviceId: '', calibration: null,
    goalPreset: 'independent', goal: 30,
    paceKey: 'normal', paceMin: 5,
    loudMode: 'flee', showMeter: false, showCounter: false, counterMode: 'arrived',
    meterX: null, meterY: null,   // on-screen meter position (px from the stage); null = default bottom-center
    demoVolume: null,   // Settings > "Demo volume": quiet / whisper / talk / loud (null = not chosen yet; the demo slider starts at 0 as before)
    chances: { common: 70, uncommon: 24, rare: 6 },
    cardSecs: 15, speak: false, lang: 'en', showAll: false
  };
  const GOALS = { silent: 15, independent: 30, partner: 50 };
  const PACES = { relaxed: 8, normal: 5, lively: 2 };
  function read(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full / blocked */ } }
  const clone = o => JSON.parse(JSON.stringify(o));

  /* Editing word lists and units is Premium (admin switch "edit-qt-words" by default, other editors pass their own key; admins and Premium plans always may). The account scripts
     (window.MAFeatures / window.MASwitches) only exist on account-enabled pages; without them nothing is gated. A switch that is Off
     blocks it for everybody. Returns true when blocked; with showDialog it opens the Premium dialog for a locked person. */
  function editBlocked(showDialog, key) {
    key = key || 'edit-qt-words';
    const F = window.MAFeatures, Sw = window.MASwitches;
    if (Sw && typeof Sw.isOff === 'function' && Sw.isOff(key)) return true;
    if (Sw && typeof Sw.isSoon === 'function' && Sw.isSoon(key)) { if (showDialog && typeof Sw.showSoon === 'function') Sw.showSoon(key); return true; }
    if (F && typeof F.locked === 'function' && F.locked(key)) { if (showDialog && typeof F.showModal === 'function') F.showModal(key); return true; }
    return false;
  }

  /* Chapter id -> admin-console switch. Water (water, water-p2, water-both) uses qt-water;
     other built-in units use qt-unit-<id> for every part, including <unit>-both. Custom units have no unit switch.
     The saved console tier is read by editBlocked / MAFeatures (never hard-coded Free or Premium here). */
  function unitKey(id) {
    if (id === 'water' || id === 'water-p2' || id === 'water-both') return 'qt-water';
    const m = /^(g[345]-[a-z0-9-]+?)(?:-(?:1|2|both))?$/.exec(id || '');
    if (m && m[1] !== 'g5-water') return 'qt-unit-' + m[1];
    return '';
  }

  /* true when this chapter must not open or play. Only a real teacher-made chapter (ch.custom === true) skips the unit switch.
     A custom- prefix alone, an unmapped built-in, or a missing id all fail closed. */
  /* Do we have a tier list we can trust for the unit switches? Without one, accounts-sync falls back to the shipped catalog, where every unit is Free,
     so a unit the console set to Premium would open. Trusted = the server named this person this page load (A.confirmed), or a switch list was saved
     (from the server now or earlier, ma:accounts:flags). A page with no accounts layer at all (plain site / preview) has nothing to gate, so it is "known".
     But a page that says accounts are on (window.MA_ACCOUNTS_ON) and has no window.MAAccounts means accounts-sync.js did not load: that is not trusted. */
  function tiersKnown() {
    const A = window.MAAccounts;
    if (!A) return !window.MA_ACCOUNTS_ON;
    if (A.confirmed === true) return true;
    try { const f = JSON.parse(localStorage.getItem('ma:accounts:flags') || 'null'); return !!(f && typeof f === 'object' && !Array.isArray(f) && Object.keys(f).length); } catch (e) { return false; }
  }
  function modalFor(showDialog, key) { if (showDialog) { const F = window.MAFeatures; if (F && typeof F.showModal === 'function') F.showModal(key || ''); } }

  function unitBlocked(id, showDialog) {
    if (!id) { modalFor(showDialog); return true; }
    const ch = window.Chapters && typeof Chapters.get === 'function' && Chapters.get(id);
    if (ch && ch.custom === true) return false;
    const key = unitKey(id);
    /* One gate for cards, deep links, App.openUnit and start: no trusted tier list (still loading, failed, or accounts script missing) = blocked. */
    if (key && !tiersKnown()) { modalFor(showDialog); return true; }
    if (key) return editBlocked(!!showDialog, key);
    if (showDialog) { const F = window.MAFeatures; if (F && typeof F.showModal === 'function') F.showModal(''); }
    return true;
  }

  /* Y5: a first-visit click while accounts are still loading should wait, then run unitBlocked again.
     unitWaitGen makes only the latest click count; a stale wait must not open a unit.
     The wait itself never opens a unit — callers open only when whenUnitAllowed says ok and unitBlocked is false. */
  let unitWaitGen = 0, unitWaitTimer = 0;
  function closeUnitModal() { try { const m = document.getElementById('maPremModal'); if (m) m.hidden = true; } catch (e) {} }
  function checkingModalOpen() {
    try {
      const m = document.getElementById('maPremModal'), t = document.getElementById('maPremModalT');
      return !!(m && !m.hidden && t && /checking your plan/i.test(t.textContent || ''));
    } catch (e) { return false; }
  }
  function clearUnitWaitTimer() { if (unitWaitTimer) { clearTimeout(unitWaitTimer); unitWaitTimer = 0; } }
  /* Bump first, then the gate: this closes only a cancelled "Checking your plan…" wait modal, never a blocked/paywall modal that was just shown. */
  function bumpUnitWait() {
    unitWaitGen += 1;
    clearUnitWaitTimer();
    if (checkingModalOpen()) closeUnitModal();
  }
  function unitWaitCurrent(gen) { return gen === unitWaitGen; }
  /* B17: after reject/timeout, show honest QT i18n wording (no promise of an automatic retry). */
  function planCheckFailText(key) {
    if (window.I18N && typeof I18N.t === 'function') return I18N.t(key);
    if (key === 'planCheckFailTitle') return 'We couldn’t check your plan';
    return 'We couldn’t reach the service just now, so your plan could not be checked. Please try again in a moment.';
  }
  function showBlockedAfterWait(id, show) {
    unitBlocked(id, show);
    if (!show) return;
    try {
      const t = document.getElementById('maPremModalT');
      if (t) t.textContent = planCheckFailText('planCheckFailTitle');
      const p = document.getElementById('maPremModalP');
      if (p) p.textContent = planCheckFailText('planCheckFailBody');
      const m = document.getElementById('maPremModal');
      if (m) m.hidden = false;
    } catch (e) {}
  }
  function whenUnitAllowed(id, showDialog) {
    const show = !!showDialog;
    const ch = window.Chapters && typeof Chapters.get === 'function' && Chapters.get(id);
    /* A teacher's own unit and Fun are not gated here; B11 (accounts on, no MAAccounts) does not wait. */
    if (ch && ch.custom === true) return Promise.resolve({ ok: true, gen: unitWaitGen });
    const A = window.MAAccounts;
    const shouldWait = !!(A && A.pending && typeof A.whenReady === 'function' && !tiersKnown());
    if (!shouldWait) return Promise.resolve({ ok: !unitBlocked(id, show), gen: unitWaitGen });
    bumpUnitWait();
    const gen = unitWaitGen;
    if (show) modalFor(true);   /* after the bump, so we do not close the Checking modal we just opened */
    const wait = new Promise(function (resolve) {
      let settled = false;
      const finish = how => { if (settled) return; settled = true; clearUnitWaitTimer(); resolve(how); };
      try { A.whenReady().then(function () { finish('ready'); }, function () { finish('failed'); }); }
      catch (e) { finish('failed'); }
      unitWaitTimer = setTimeout(function () { unitWaitTimer = 0; finish('timeout'); }, 4000);   /* same 4 s cap as the deep-link wait in main.js */
    });
    return wait.then(function (how) {
      if (gen !== unitWaitGen) return { ok: false, gen: gen };
      if (how === 'timeout' || how === 'failed') { showBlockedAfterWait(id, show); return { ok: false, gen: gen }; }
      if (unitBlocked(id, show)) return { ok: false, gen: gen };
      closeUnitModal();
      if (gen !== unitWaitGen) return { ok: false, gen: gen };
      return { ok: true, gen: gen };
    });
  }

  /* One-list cards open <unit>-both. If that chapter has no saved edits but the old part ids do
     (water / water-p2, or <unit>-1 / -2), copy them into -both: merge in part order (a part with no saved
     edits uses its default words) and dedupe the same way Chapters.combine does. Old keys are left in place. Safe to run again (skips
     when -both already has a saved list). */
  function migratePartEdits() {
    if (!window.Chapters || typeof Chapters.all !== 'function' || typeof Chapters.combine !== 'function') return;
    Chapters.all().forEach(ch => {
      const both = ch && ch.id;
      if (!both || !/-both$/.test(both)) return;
      const bothKey = Store.dataKey(both);
      const have = read(bothKey, null);
      if (have && Array.isArray(have.words)) return;
      const parts = both === 'water-both' ? ['water', 'water-p2'] : [both.replace(/-both$/, '-1'), both.replace(/-both$/, '-2')];
      const saved = parts.map(id => {
        const d = read(Store.dataKey(id), null);
        return (d && Array.isArray(d.words)) ? Store.migrate(d).words : null;
      });
      if (!saved.some(Boolean)) return;
      /* a part nobody edited keeps its shipped words, so a one-part edit does not shrink the unit */
      const lists = saved.map((w, i) => {
        if (w) return w;
        const pc = Chapters.get(parts[i]);
        return (pc && pc.data && Array.isArray(pc.data.words)) ? clone(pc.data.words) : [];
      });
      const words = Chapters.combine(lists);
      const title = (ch.data && ch.data.title) || ch.name || '';
      write(bothKey, Store.migrate({ title, words }));
    });
  }

  const Store = {
    GOALS, PACES, DEF_SETTINGS, editBlocked, unitKey, unitBlocked, tiersKnown, migratePartEdits,
    whenUnitAllowed, bumpUnitWait, unitWaitCurrent, closeUnitModal,
    settings() {
      const s = Object.assign(clone(DEF_SETTINGS), read(K.settings, {}));
      if ('scene' in s) { delete s.scene; write(K.settings, s); }   // migrate: old builds stored a scene choice
      return s;
    },
    saveSettings(s) { const o = Object.assign({}, s); delete o.scene; write(K.settings, o); },
    /* ---- word list ---- */
    dataKey(id) {
      const ch = id || ((window.Chapters && Chapters.current().id) || 'water');
      return ch === 'water' ? K.data : (K.data + ':' + ch);
    },
    defaultData() { return Store.migrate(clone(window.Chapters ? window.Chapters.current().data : window.WATER_DEFAULT)); },
    migrate(d) {
      if (!d || typeof d !== 'object') return d;
      const fallback = (window.Chapters && Chapters.current().data && Chapters.current().data.title) || 'Water';
      /* the old part labels (" - Topic words" / " - Thinking words" / " - Both parts") are gone: a title saved with one keeps just the unit name */
      const out = { title: String(d.title || fallback).replace(/ - (Topic words|Thinking words|Both parts)$/, ''), words: [] };
      for (const w of (d.words || [])) {
        if (!w) continue;
        const copy = Object.assign({}, w);
        delete copy.scene;          // ignore leftover per-word scene from older versions
        out.words.push(copy);
      }
      return out;
    },
    data() {
      if (window.Chapters && Chapters.current().custom) return Store.defaultData();   // a teacher's own unit: its words live in qw:units:v1 (see units-tab.js)
      const d = read(Store.dataKey(), null);
      if (!d || !Array.isArray(d.words)) return Store.defaultData();
      const m = Store.migrate(d);
      if (d.scenes || (d.words[0] && 'scene' in d.words[0])) write(Store.dataKey(), m);
      return m;
    },
    saveData(d) { if (editBlocked(false)) return; if (window.Chapters && Chapters.current().custom) return; write(Store.dataKey(), Store.migrate(d)); },
    resetData() { if (editBlocked(false)) return; try { localStorage.removeItem(Store.dataKey()); } catch (e) {} },
    isCustom() { return !!read(Store.dataKey(), null); },
    validate(d) {
      if (!d || typeof d !== 'object' || !Array.isArray(d.words)) return 'This file does not look like a word list (no "words").';
      const m = Store.migrate(d);
      const ids = new Set();
      for (const w of m.words) {
        if (!w || !w.term || !w.def) return 'Every word needs a term and a definition.';
        if (!['common', 'uncommon', 'rare'].includes(w.rarity || 'common')) return `Word "${w.term}" needs rarity common, uncommon or rare.`;
        if (!w.id) w.id = Store.makeId(w.term, ids);
        if (ids.has(w.id)) return `Two words share the id "${w.id}".`;
        ids.add(w.id);
      }
      d.title = m.title; d.words = m.words; delete d.scenes;
      return null;
    },
    makeId(term, taken) {
      let base = String(term).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'word', id = base, n = 2;
      while (taken && taken.has(id)) id = base + '-' + n++;
      return id;
    },
    /* ---- classes ---- */
    classes() {
      let c = read(K.classes, null);
      if (!c || !c.list || !c.list.length) c = { list: [{ id: 'c1', name: 'My class' }], current: 'c1' };
      if (!c.list.some(x => x.id === c.current)) c.current = c.list[0].id;
      return c;
    },
    saveClasses(c) { write(K.classes, c); },
    /* ---- collection: { classId: { wordId: {n, first} } } ---- */
    collection(classId) { const all = read(K.coll, {}); return all[classId] || {}; },
    markSeen(classId, wordId) {
      const all = read(K.coll, {}); const cc = all[classId] || (all[classId] = {});
      const e = cc[wordId] || (cc[wordId] = { n: 0, first: Date.now() }); e.n++; e.last = Date.now(); write(K.coll, all);
    },
    resetCollection(classId) {
      const all = read(K.coll, {});
      delete all[classId];
      write(K.coll, all);
    },
    deleteClassData(classId) { const all = read(K.coll, {}); delete all[classId]; write(K.coll, all); }
  };
  window.Store = Store;
})();

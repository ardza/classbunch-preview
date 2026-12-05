/* Saved in localStorage. When the teacher is signed in, this is also saved to the account so it follows them. */
(function () {
  const K = { settings: 'qw:settings', data: 'qw:data', classes: 'qw:classes', coll: 'qw:collection' };
  const DEF_SETTINGS = {
    deviceId: '', calibration: null,
    goalPreset: 'independent', goal: 30,
    paceKey: 'normal', paceMin: 5,
    loudMode: 'flee', showMeter: false, showCounter: false, counterMode: 'arrived',
    meterX: null, meterY: null,   // on-screen meter position (px from the stage); null = default bottom-center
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

  const Store = {
    GOALS, PACES, DEF_SETTINGS, editBlocked,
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
      const fallback = (window.Chapters && Chapters.current().data && Chapters.current().data.title) || 'Water - Topic words';
      const out = { title: d.title || fallback, words: [] };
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

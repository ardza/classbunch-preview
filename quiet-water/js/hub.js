/* The first screen of Quiet Time: a simple chooser with two big buttons, "Units" and "Fun".
   Both are a small registry, so more units / fun scenes can be added later:
     Hub.register('fun', { id: 'bubbles', name: 'Bubbles', blurb: '...', icon: '<svg>…</svg>', open() { App.openFun('bubbles'); } })
   A category with ONE item opens it straight away; with several items the button opens a small list to pick from. */
(function () {
  const $ = s => document.querySelector(s);
  const t = (k, v) => I18N.t(k, v);
  const el = (...a) => UI.el(...a);
  Object.assign(I18N.dicts.en, {
    chooseTitle: 'What would you like to do?', catUnits: 'Units', catFun: 'Fun',
    catUnitsBlurb: 'Vocabulary words come out while the room stays quiet.', catFunBlurb: 'Calm scenes that react to the noise in the room.',
    backChoose: 'Back to choose', chooseShort: 'Choose', pickOne: 'Pick one', lavaName: 'Lava Lamp',
    lavaBlurb: 'A glowing lamp that floats while it is quiet and settles when it is loud.',
    lavaSub: 'The wax starts cold at the bottom. After about 40 seconds of quiet it warms up and the blobs float up. Get loud and it cools and settles again.',
    lampColors: 'Lamp colors', waterName: 'Water', waterBlurb: 'Chapter 1: 36 water words with big definitions.'
  });
  Object.assign(I18N.dicts.es, { catUnits: 'Unidades', catFun: 'Diversión', backChoose: 'Volver a elegir', chooseTitle: '¿Qué quieres hacer?', chooseShort: 'Elegir' });
  Object.assign(I18N.dicts.fr, { catUnits: 'Unités', catFun: 'Amusement', backChoose: 'Retour au choix', chooseTitle: 'Que voulez-vous faire ?', chooseShort: 'Choisir' });

  const SVG_UNITS = '<svg viewBox="0 0 200 160" aria-hidden="true" focusable="false"><path d="M100 14C100 14 58 66 58 96a42 42 0 0 0 84 0C142 66 100 14 100 14Z" fill="#7fd6ff" stroke="#fff" stroke-width="6"/><path d="M78 100a22 22 0 0 0 20 22" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".8"/><path d="M10 138q22-16 45 0t45 0 45 0 45 0" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".9"/></svg>';
  const SVG_FUN = '<svg viewBox="0 0 200 160" aria-hidden="true" focusable="false"><defs><linearGradient id="hl" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5b1a7a"/><stop offset="1" stop-color="#c2307a"/></linearGradient></defs><path d="M80 30L120 30L136 130L64 130Z" fill="url(#hl)" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><circle cx="98" cy="108" r="17" fill="#ffb347"/><circle cx="116" cy="112" r="12" fill="#ff6a3d"/><circle cx="102" cy="68" r="11" fill="#ff9a3d"/><circle cx="96" cy="44" r="6" fill="#ffd36a"/><rect x="66" y="130" width="68" height="14" rx="6" fill="#fff" opacity=".9"/><path d="M84 30l8-14h16l8 14Z" fill="#fff" opacity=".9"/></svg>';

  const Hub = window.Hub = {
    categories: [
      { id: 'units', title: () => t('catUnits'), blurb: () => t('catUnitsBlurb'), icon: SVG_UNITS, items: [
        { id: 'water', name: () => t('waterName'), blurb: () => t('waterBlurb'), icon: SVG_UNITS, open() { App.openUnit(); } }] },
      { id: 'fun', title: () => t('catFun'), blurb: () => t('catFunBlurb'), icon: SVG_FUN, items: [
        { id: 'lava', name: () => t('lavaName'), blurb: () => t('lavaBlurb'), icon: SVG_FUN, open() { App.openFun('lava'); } }] }
    ],
    register(catId, item) { const c = this.categories.find(x => x.id === catId); if (c) c.items.push(item); this.render(); },
    has(catId, itemId) { const c = this.categories.find(x => x.id === catId); return !!(c && c.items.some(i => i.id === itemId)); },
    openCategory(c) { if (c.items.length === 1) c.items[0].open(); else this.render(c); },
    render(pickCat) {
      const root = $('#chooser'); if (!root) return; root.textContent = '';
      const tile = (cls, id, icon, title, blurb, fn) => el('button', { class: 'choice ' + cls, id, onclick: fn },
        el('span', { class: 'choice-art', html: icon }), el('span', { class: 'choice-title', text: title }), el('span', { class: 'choice-blurb', text: blurb }));
      const inner = el('div', { class: 'choose-in' }, el('h1', { text: t('appTitle') }));
      if (pickCat) {
        inner.append(el('p', { class: 'choose-sub', text: pickCat.title() + ': ' + t('pickOne') }),
          el('div', { class: 'choices' }, ...pickCat.items.map(it => tile('cat-' + pickCat.id, 'item-' + it.id, it.icon, it.name(), it.blurb(), () => it.open()))),
          el('button', { class: 'sec', onclick: () => Hub.render() }, '← ' + t('backChoose')));
      } else {
        inner.append(el('p', { class: 'choose-sub', text: t('chooseTitle') }),
          el('div', { class: 'choices' }, ...this.categories.map(c => tile('cat-' + c.id, 'choose-' + c.id, c.icon, c.title(), c.blurb(), () => Hub.openCategory(c)))));
      }
      root.append(inner);
    }
  };

  /* start screen of the Fun scene (shown over the live lamp; the lamp keeps floating behind it) */
  UI.renderFunStart = function () {
    const s = $('#funstart'); s.textContent = '';
    s.append(el('div', { class: 'fs-card' },
      el('button', { class: 'sec back', id: 'backChoose2', onclick: () => App.showChooser() }, '← ' + t('backChoose')),
      el('h1', { text: App.funId === 'states' ? t('stName') : t('lavaName') }),
      el('p', { class: 'sub', text: App.funId === 'states' ? t('stSub') : t('lavaSub') }),
      el('button', { class: 'big', id: 'funStartBtn', onclick: () => App.start('mic') }, '▶ ' + t('start')),
      el('p', { class: 'micnote', text: t('micNote') }),
      el('button', { class: 'sec', id: 'funDemoBtn', onclick: () => App.start('sim') }, t('tryNoMic')),
      App.funId === 'states' ? el('button', { class: 'sec colors', id: 'funColorsBtn', onclick: () => States.openOptions() }, '🗺️ ' + t('mapOptions')) : el('button', { class: 'sec colors', id: 'funColorsBtn', onclick: () => Lava.openPanel() }, '🎨 ' + t('lampColors')),
      el('div', { class: 'start-links' }, el('button', { onclick: () => UI.settings() }, t('settings')))));
  };
  const _ra = UI.renderAll;
  UI.renderAll = function () { _ra(); Hub.render(); UI.renderFunStart(); };
})();

(window.QWParts = window.QWParts || []).push('hub');   // build stamp: States & Capitals checks that these files are all the current version

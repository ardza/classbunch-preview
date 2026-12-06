/* The first screen of Quiet Time: a simple chooser with two big buttons, "Units" and "Fun".
   Units opens the Unit Library (browse by grade, pick a part, or make your own). Fun is a small registry:
     Hub.register('fun', { id: 'bubbles', name: 'Bubbles', blurb: '...', icon: '<svg>…</svg>', open() { App.openFun('bubbles'); } })
   A category with an open() handler (Units) runs that; with ONE item it opens it straight away; with several it opens a small list. */
(function () {
  const $ = s => document.querySelector(s);
  const t = (k, v) => I18N.t(k, v);
  const el = (...a) => UI.el(...a);
  Object.assign(I18N.dicts.en, {
    chooseTitle: 'What would you like to do?', catUnits: 'Units', catFun: 'Fun',
    catUnitsBlurb: 'Browse every unit by grade, pick topic words, thinking words or both, or make your own.', catFunBlurb: 'Fun scenes that react to the noise in the room.',
    backChoose: 'Back to choose', chooseShort: 'Choose', pickOne: 'Pick one', lavaName: 'Lava Lamp',
    lavaBlurb: 'A glowing lamp that floats while it is quiet and settles when it is loud.',
    lavaSub: 'The wax starts cold at the bottom. After about 10 seconds of quiet it warms up and the blobs float up. Get loud and it cools and settles again.',
    lampColors: 'Lamp colors', waterName: 'Water - Topic words', waterBlurb: 'Topic words: 17 water words with big definitions.', waterP2Name: 'Water - Thinking words', waterP2Blurb: 'Thinking words: 16 water words with big definitions.'
  });
  Object.assign(I18N.dicts.es, { catUnits: 'Unidades', catFun: 'Diversión', catUnitsBlurb: 'Mira todas las unidades por grado, elige las palabras del tema, las palabras para pensar o ambas, o crea la tuya.', backChoose: 'Volver a elegir', chooseTitle: '¿Qué quieres hacer?', chooseShort: 'Elegir', waterName: 'Agua - palabras del tema', waterBlurb: 'Palabras del tema: 17 palabras del agua con definiciones grandes.', waterP2Name: 'Agua - palabras para pensar', waterP2Blurb: 'Palabras para pensar: 16 palabras del agua con definiciones grandes.' });
  Object.assign(I18N.dicts.fr, { catUnits: 'Unités', catFun: 'Amusement', catUnitsBlurb: 'Parcourez toutes les unités par niveau, choisissez les mots du thème, les mots de réflexion ou les deux, ou créez la vôtre.', backChoose: 'Retour au choix', chooseTitle: 'Que voulez-vous faire ?', chooseShort: 'Choisir', waterName: 'Eau - mots du thème', waterBlurb: 'Mots du thème : 17 mots sur l\'eau avec de grandes définitions.', waterP2Name: 'Eau - mots de réflexion', waterP2Blurb: 'Mots de réflexion : 16 mots sur l\'eau avec de grandes définitions.' });

  const SVG_UNITS = '<svg viewBox="0 0 200 160" aria-hidden="true" focusable="false"><path d="M100 14C100 14 58 66 58 96a42 42 0 0 0 84 0C142 66 100 14 100 14Z" fill="#7fd6ff" stroke="#fff" stroke-width="6"/><path d="M78 100a22 22 0 0 0 20 22" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".8"/><path d="M16 138Q40 154 64 138Q100 122 136 138Q160 154 184 138" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".9"/></svg>';
  const SVG_BOOK = '<svg viewBox="0 0 200 160" aria-hidden="true" focusable="false"><defs><linearGradient id="bookL" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#f7fcff"/><stop offset="1" stop-color="#d7eefc"/></linearGradient><linearGradient id="bookR" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#cfe8fa"/><stop offset="1" stop-color="#f7fcff"/></linearGradient></defs><path d="M6 30L96 4L96 160L4 146Z" fill="url(#bookL)" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><path d="M104 4L194 30L196 146L104 160Z" fill="url(#bookR)" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><path d="M96 4Q100 18 104 4L104 160L96 160Z" fill="#7fd6ff" stroke="#fff" stroke-width="4.5" stroke-linejoin="round"/><path d="M28 46L86 32M26 68L86 54M24 90L86 76M24 112L82 98M26 134L78 122" fill="none" stroke="#5a8eb0" stroke-width="3.2" stroke-linecap="round" opacity=".55"/><path d="M114 32L172 46M114 54L174 68M114 76L176 90M118 98L174 112M122 122L172 134" fill="none" stroke="#5a8eb0" stroke-width="3.2" stroke-linecap="round" opacity=".55"/><path d="M97 4L107 4L107 50L102 40L97 50Z" fill="#ffd23f" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/></svg>';
  const SVG_FUN = '<svg viewBox="0 0 200 160" aria-hidden="true" focusable="false"><defs><linearGradient id="hl" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5b1a7a"/><stop offset="1" stop-color="#c2307a"/></linearGradient></defs><path d="M80 30L120 30L136 130L64 130Z" fill="url(#hl)" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><circle cx="98" cy="108" r="17" fill="#ffb347"/><circle cx="116" cy="112" r="12" fill="#ff6a3d"/><circle cx="102" cy="68" r="11" fill="#ff9a3d"/><circle cx="96" cy="44" r="6" fill="#ffd36a"/><rect x="66" y="130" width="68" height="14" rx="6" fill="#fff" opacity=".9"/><path d="M84 30l8-14h16l8 14Z" fill="#fff" opacity=".9"/></svg>';

  const Hub = window.Hub = {
    categories: [
      { id: 'units', title: () => t('catUnits'), blurb: () => t('catUnitsBlurb'), icon: SVG_BOOK, items: [],
        open() { if (window.Units) Units.openLibrary(); } },
      { id: 'fun', title: () => t('catFun'), blurb: () => t('catFunBlurb'), icon: SVG_FUN, items: [
        { id: 'lava', name: () => t('lavaName'), blurb: () => t('lavaBlurb'), icon: SVG_FUN, open() { App.openFun('lava'); } }] }
    ],
    register(catId, item) { const c = this.categories.find(x => x.id === catId); if (c) c.items.push(item); this.render(); },
    has(catId, itemId) { const c = this.categories.find(x => x.id === catId); return !!(c && c.items.some(i => i.id === itemId)); },
    openCategory(c) { if (c.open) c.open(); else if (c.items.length === 1) c.items[0].open(); else this.render(c); },
    render(pickCat) {
      const root = $('#chooser'); if (!root) return; root.textContent = '';
      if (pickCat && pickCat.id === 'units' && window.Units) return Units.openLibrary();
      if (!pickCat && this.wantLibrary && this.renderLibrary) return this.renderLibrary(root);
      root.classList.remove('lib-open'); root.style.paddingBottom = '';   // Unit Library view (units-tab.js)
      const tile = (cls, id, icon, title, blurb, fn) => el('button', { class: 'choice ' + cls, id, onclick: fn },
        el('span', { class: 'choice-art', html: icon }), el('span', { class: 'choice-title', text: title }), el('span', { class: 'choice-blurb', text: blurb }));
      const inner = el('div', { class: 'choose-in' }, el('h1', { text: t('appTitle') }));
      if (pickCat) {
        inner.append(el('p', { class: 'choose-sub', text: pickCat.title() + ': ' + t('pickOne') }),
          el('div', { class: 'choices' }, ...pickCat.items.map(it => tile('cat-' + pickCat.id, 'item-' + it.id, it.icon, it.name(), it.blurb(), () => it.open())),
            /* a small Under construction card, only shown while its console switch is On (js/under-construction.js) */
            ...(pickCat.id === 'fun' && window.MAConstruction ? [MAConstruction.tile({ key: 'tile-fun-construction', className: 'uc-choice' })] : [])),
          el('button', { class: 'sec', onclick: () => Hub.render() }, '← ' + t('backChoose')));
      } else {
        inner.append(el('p', { class: 'choose-sub', text: t('chooseTitle') }),
          el('div', { class: 'choices' }, ...this.categories.map(c => tile('cat-' + c.id, 'choose-' + c.id, c.icon, c.title(), c.blurb(), () => Hub.openCategory(c)))));
      }
      root.append(inner);
    }
  };

  /* start screen of the Fun scene (shown over the live scene; the scene keeps moving behind it) */
  UI.renderFunStart = function () {
    const s = $('#funstart'); s.textContent = '';
    const m = App.funMeta();
    s.append(el('div', { class: 'fs-card' },
      el('button', { class: 'sec back', id: 'backChoose2', onclick: () => App.showChooser() }, '← ' + t('backChoose')),
      el('h1', { text: m.name }),
      el('p', { class: 'sub', text: m.sub }),
      el('button', { class: 'big', id: 'funStartBtn', onclick: () => App.start('mic') }, '▶ ' + t('start')),
      el('p', { class: 'micnote', text: t('micNote') }),
      el('button', { class: 'sec', id: 'funDemoBtn', onclick: () => App.start('sim') }, t('tryNoMic')),
      el('button', { class: 'sec colors', id: 'funColorsBtn', onclick: m.options }, m.optionsIcon + ' ' + m.optionsLabel),
      el('div', { class: 'start-links' }, el('button', { onclick: () => UI.settings() }, t('settings')))));
  };
  const _ra = UI.renderAll;
  UI.renderAll = function () { _ra(); Hub.render(); UI.renderFunStart(); };
})();

(window.QWParts = window.QWParts || []).push('hub');   // build stamp: States & Capitals checks that these files are all the current version

/* ==========================================================================
   QUIET TIME - CHAPTER 1: WATER - DEFAULT WORD LISTS   (edit me!)
   --------------------------------------------------------------------------
   The Water unit is ONE word list on one scene. Teachers open it from Units as
   the combined chapter "water-both" (every word below, A-Z, no repeats). The two
   lists below are where those words are written; their chapter ids (water,
   water-p2) still load on their own, so saved lists and old links keep working.

   words  : one entry per vocabulary word.
     id      unique short id (letters, numbers, dashes)
     term    the word shown on the screen
     def     the kid-friendly definition shown big on the projector
     rarity  common | uncommon | rare
     art     which little picture to draw (see the picture grid in the editor)
     x, y    place on the single scene (0-1920 / 0-1080). Leave out for auto.
   ========================================================================== */
window.WATER_DEFAULT = {
  title: "Water",
  words: [
    { id: "aquifer", term: "aquifer", rarity: "rare", art: "aquifer", x: 620, y: 830,
      def: "An underground layer of rock or sand that holds water. People can pump it up through wells." },
    { id: "atmosphere", term: "atmosphere", rarity: "uncommon", art: "atmosphere", x: 1080, y: 165,
      def: "The blanket of air around Earth. It holds water vapor, clouds and the air we breathe." },
    { id: "canal", term: "canal", rarity: "common", art: "canal", x: 1310, y: 840,
      def: "A waterway dug by people so boats can travel, or to carry water to where it is needed." },
    { id: "channel", term: "channel", rarity: "uncommon", art: "channel", x: 1430, y: 676,
      def: "A narrow stretch of water, or the deep path a river cuts, that carries water between two places." },
    { id: "climate", term: "climate", rarity: "uncommon", art: "cloud", x: 1320, y: 162,
      def: "The usual weather a place has over many years." },
    { id: "condensation", term: "condensation", rarity: "common", art: "condensation", x: 1780, y: 165,
      def: "When water vapor cools down and turns back into tiny drops of liquid water, like on a cold glass." },
    { id: "course", term: "course", rarity: "common", art: "river", x: 700, y: 630,
      def: "The path a river or stream follows as it flows." },
    { id: "evaporation", term: "evaporation", rarity: "common", art: "evaporation", x: 1605, y: 675,
      def: "When the sun heats liquid water and it turns into an invisible gas called water vapor." },
    { id: "fresh-water", term: "fresh water", rarity: "common", art: "freshwater", x: 560, y: 357,
      def: "Water with very little salt in it. It is the water we drink, found in rivers, lakes and glaciers." },
    { id: "glacier", term: "glacier", rarity: "rare", art: "glacier", x: 240, y: 195,
      def: "A huge, slow-moving river of ice that forms from snow packed down over many years." },
    { id: "gourd", term: "gourd", rarity: "uncommon", art: "bucket", x: 320, y: 480,
      def: "A hard-skinned fruit that can be dried and used as a bottle or bowl." },
    { id: "lake", term: "lake", rarity: "common", art: "lake", x: 880, y: 750,
      def: "A large body of water with land all around it. Most lakes hold fresh water." },
    { id: "precipitation", term: "precipitation", rarity: "uncommon", art: "precipitation", x: 1552, y: 345,
      def: "Any water that falls from clouds to the ground: rain, snow, sleet or hail." },
    { id: "reservoir", term: "reservoir", rarity: "common", art: "reservoir", x: 1005, y: 295,
      def: "A man-made lake where water is stored so a town can use it later." },
    { id: "runoff", term: "runoff", rarity: "common", art: "runoff", x: 150, y: 540,
      def: "Rain or melted snow that flows over the ground instead of soaking in, carrying water downhill." },
    { id: "water-cycle", term: "water cycle", rarity: "rare", art: "watercycle", x: 820, y: 165,
      def: "The never-ending trip water takes: evaporation, condensation, precipitation, then collection." },
    { id: "watershed", term: "watershed", rarity: "uncommon", art: "watershed", x: 520, y: 183,
      def: "All the land where rain and melting snow drain into the same river, lake or stream." }
  ]
};

window.WATER_PART2_DEFAULT = {
  title: "Water",
  words: [
    { id: "access", term: "access", rarity: "common", art: "watertower", x: 1250, y: 300,
      def: "The chance or ability to get or use something, such as clean water." },
    { id: "acquire", term: "acquire", rarity: "uncommon", art: "treatment", x: 1047, y: 558,
      def: "To get or come to have something, such as a supply of water." },
    { id: "availability", term: "availability", rarity: "uncommon", art: "freshwater", x: 560, y: 357,
      def: "How easy or hard it is to get something when you need it." },
    { id: "capacity", term: "capacity", rarity: "uncommon", art: "reservoir", x: 1008, y: 390,
      def: "How much something can hold, or how much it can do." },
    { id: "connection", term: "connection", rarity: "common", art: "channel", x: 1400, y: 820,
      def: "A link between people, ideas, or things, such as how one part of the water cycle leads to the next." },
    { id: "consequence", term: "consequence", rarity: "uncommon", art: "flood", x: 1118, y: 718,
      def: "What happens as a result of an action or a change, such as using up too much water." },
    { id: "conservation", term: "conservation", rarity: "uncommon", art: "conservation", x: 1392, y: 495,
      def: "Using water wisely and not wasting it, so there is enough for people, plants and animals." },
    { id: "deplete", term: "deplete", rarity: "rare", art: "drought", x: 1760, y: 500,
      def: "To use up most or all of a supply until little is left." },
    { id: "distribution", term: "distribution", rarity: "rare", art: "irrigation", x: 1596, y: 498,
      def: "The way something is spread out or delivered to different places." },
    { id: "function", term: "function", rarity: "uncommon", art: "dam", x: 900, y: 220,
      def: "The job something is meant to do, or the way it works." },
    { id: "protect", term: "protect", rarity: "common", art: "dam", x: 250, y: 250,
      def: "To keep someone or something safe from harm or loss." },
    { id: "region", term: "region", rarity: "common", art: "watershed", x: 520, y: 183,
      def: "A part of a larger area that shares some features, such as climate or landforms." },
    { id: "scarcity", term: "scarcity", rarity: "uncommon", art: "drought", x: 1760, y: 720,
      def: "A shortage; a time or place when there is not enough of something." },
    { id: "shortage", term: "shortage", rarity: "uncommon", art: "bucket", x: 700, y: 840,
      def: "A time when there is not enough of something that people need, such as water." },
    { id: "supply", term: "supply", rarity: "common", art: "watertower", x: 320, y: 580,
      def: "An amount of something that is ready to be used, such as the water a town has stored." },
    { id: "waste", term: "waste", rarity: "common", art: "drop", x: 330, y: 790,
      def: "To use more of something than you need, or to throw away something that is still useful." }
  ]
};

/* ==========================================================================
   CHAPTERS.  A chapter = a word list + a scene.
   "water" is the default chapter. Units opens every unit as one combined A-Z list
   (<unit>-both, Water: water-both, built with Chapters.combine). To add another chapter (say "Space"):
     1. write  window.SPACE_DEFAULT = { title, words:[{id,term,def,rarity,art,x,y}, ...] }
     2. register it:   Chapters.add({ id:'space', name:'Space', scene:'space', data: window.SPACE_DEFAULT });
     3. add a scene:   Scenes.register('space', function (ctx, t) { ...draw 1920x1080... });
     4. add i18n key   chapter_space  (EN/ES/FR)
     5. add a Units item that calls App.openUnit('space')
   The grade 3-5 Unit Library (js/units-data.js, js/units-tab.js) registers its own chapters, and each teacher's own units
   (key qw:units:v1) are registered as chapters with custom:true, so the same start screen runs them.
   The app shows one chapter at a time (Chapters.current()).
   ========================================================================== */
(function () {
  const list = {}; let cur = 'water';
  window.Chapters = {
    add(ch) { list[ch.id] = ch; return ch; },
    get(id) { return list[id]; },
    all() { return Object.keys(list).map(k => list[k]); },
    current() { return list[cur] || list.water; },
    setCurrent(id) { if (list[id]) cur = id; },
    /* One A-Z list from several word lists: a word that appears again (any capitals) is kept once, the FIRST time it is seen,
       with everything it carries (definition, example, picture, place). Sorted A-Z ignoring capitals and accents. Works on
       word objects ({ term }) and on [term, def, example] pairs. */
    combine(lists) {
      const term = w => String((w && (Array.isArray(w) ? w[0] : w.term)) || '');
      const seen = new Set(), out = [];
      for (const l of lists || []) for (const w of l || []) {
        const k = term(w).trim().toLowerCase();
        if (!k || seen.has(k)) continue;
        seen.add(k); out.push(w);
      }
      return out.sort((a, b) => term(a).localeCompare(term(b), 'en', { sensitivity: 'base' }));
    },
    remove(id) { if (id === 'water' || id === 'water-p2' || id === 'water-both') return; delete list[id]; if (cur === id) cur = 'water'; }   // used when a teacher deletes their own unit
  };
  window.Chapters.add({ id: 'water', name: 'Water', scene: 'water', data: window.WATER_DEFAULT });
  window.Chapters.add({ id: 'water-p2', name: 'Water', scene: 'water', data: window.WATER_PART2_DEFAULT });
})();

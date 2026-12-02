/* ==========================================================================
   QUIET TIME - CHAPTER 1: WATER - DEFAULT WORD LIST   (edit me!)
   --------------------------------------------------------------------------
   This is the ONE data file for all the unit content. You can edit it here,
   or (easier) use  "Edit word list"  inside the app, which saves your changes
   in the browser and can export / import them as a .json file.

   words  : one entry per vocabulary word.
     id      unique short id (letters, numbers, dashes)
     term    the word shown on the screen
     def     the kid-friendly definition shown big on the projector
     rarity  common | uncommon | rare
     art     which little picture to draw (see the picture grid in the editor)
     x, y    place on the single scene (0-1920 / 0-1080). Leave out for auto.
   ========================================================================== */
window.WATER_DEFAULT = {
  title: "Water & Why It Matters",
  words: [
    { id: "glacier", term: "glacier", rarity: "rare", art: "glacier", x: 250, y: 200,
      def: "A huge, slow-moving river of ice that forms from snow packed down over many years." },
    { id: "watershed", term: "watershed", rarity: "uncommon", art: "watershed", x: 520, y: 183,
      def: "All the land where rain and melting snow drain into the same river, lake or stream." },
    { id: "stream", term: "stream", rarity: "common", art: "stream", x: 329, y: 420,
      def: "A small, narrow flow of fresh water that runs downhill and often joins others to make a river." },
    { id: "runoff", term: "runoff", rarity: "common", art: "runoff", x: 150, y: 540,
      def: "Rain or melted snow that flows over the ground instead of soaking in, carrying water downhill." },
    { id: "freshwater", term: "freshwater", rarity: "common", art: "freshwater", x: 560, y: 357,
      def: "Water with very little salt in it. It is the water we drink, found in rivers, lakes and glaciers." },
    { id: "transpiration", term: "transpiration", rarity: "uncommon", art: "transpiration", x: 780, y: 400,
      def: "When plants pull water up through their roots and release it as water vapor from their leaves." },
    { id: "erosion", term: "erosion", rarity: "uncommon", art: "erosion", x: 481, y: 560,
      def: "When wind, water or ice slowly wears away rock and soil and carries it somewhere else." },
    { id: "river", term: "river", rarity: "common", art: "river", x: 700, y: 630,
      def: "A large, flowing body of fresh water that travels downhill and empties into a lake or the ocean." },
    { id: "infiltration", term: "infiltration", rarity: "uncommon", art: "infiltration", x: 160, y: 800,
      def: "When water soaks down through the soil and seeps into the ground." },
    { id: "groundwater", term: "groundwater", rarity: "uncommon", art: "groundwater", x: 400, y: 830,
      def: "Water that is stored underground in the tiny spaces between soil, sand and rocks." },
    { id: "aquifer", term: "aquifer", rarity: "rare", art: "aquifer", x: 620, y: 830,
      def: "An underground layer of rock or sand that holds water. People can pump it up through wells." },
    { id: "lake", term: "lake", rarity: "common", art: "lake", x: 840, y: 800,
      def: "A large body of water with land all around it. Most lakes hold fresh water." },
    { id: "wetland", term: "wetland", rarity: "uncommon", art: "wetland", x: 978, y: 800,
      def: "Land that is soaked or covered with water for much of the year, like a marsh or a swamp." },
    { id: "flood", term: "flood", rarity: "rare", art: "flood", x: 1118, y: 718,
      def: "When too much water spills over its banks and covers land that is usually dry." },
    { id: "water-cycle", term: "water cycle", rarity: "rare", art: "watercycle", x: 820, y: 165,
      def: "The never-ending trip water takes: evaporation, condensation, precipitation, then collection." },
    { id: "atmosphere", term: "atmosphere", rarity: "uncommon", art: "atmosphere", x: 1080, y: 165,
      def: "The blanket of air around Earth. It holds water vapor, clouds and the air we breathe." },
    { id: "cloud", term: "cloud", rarity: "common", art: "cloud", x: 1320, y: 162,
      def: "A floating group of tiny water drops or ice crystals that formed when water vapor condensed." },
    { id: "water-vapor", term: "water vapor", rarity: "uncommon", art: "watervapor", x: 1540, y: 162,
      def: "Water in the form of a gas. You cannot see it, but it is in the air all around us." },
    { id: "condensation", term: "condensation", rarity: "common", art: "condensation", x: 1780, y: 165,
      def: "When water vapor cools down and turns back into tiny drops of liquid water, like on a cold glass." },
    { id: "precipitation", term: "precipitation", rarity: "uncommon", art: "precipitation", x: 1552, y: 345,
      def: "Any water that falls from clouds to the ground: rain, snow, sleet or hail." },
    { id: "rainfall", term: "rainfall", rarity: "common", art: "rainfall", x: 1780, y: 348,
      def: "Drops of liquid water that fall from clouds. Rainfall is measured in inches or centimeters." },
    { id: "evaporation", term: "evaporation", rarity: "common", art: "evaporation", x: 1605, y: 675,
      def: "When the sun heats liquid water and it turns into an invisible gas called water vapor." },
    { id: "ocean", term: "ocean", rarity: "common", art: "ocean", x: 1618, y: 856,
      def: "A huge body of salty water. Oceans cover more than 70% of Earth's surface." },
    { id: "saltwater", term: "saltwater", rarity: "common", art: "saltwater", x: 1464, y: 856,
      def: "Water that has lots of salt dissolved in it, like ocean water. It is not safe to drink." },
    { id: "collection", term: "collection", rarity: "uncommon", art: "collection", x: 1780, y: 856,
      def: "When fallen water gathers in oceans, lakes, rivers and underground, ready to start the cycle again." },
    { id: "ice-cap", term: "ice cap", rarity: "rare", art: "icecap", x: 1780, y: 683,
      def: "A thick dome of ice and snow that covers land near the North Pole or South Pole." },
    { id: "reservoir", term: "reservoir", rarity: "common", art: "reservoir", x: 1008, y: 390,
      def: "A man-made lake where water is stored so a town can use it later." },
    { id: "dam", term: "dam", rarity: "uncommon", art: "dam", x: 1162, y: 384,
      def: "A strong wall built across a river to hold back water and make a reservoir." },
    { id: "water-tower", term: "water tower", rarity: "uncommon", art: "watertower", x: 1331, y: 350,
      def: "A tall tank that stores clean water and uses gravity to push it through pipes to homes." },
    { id: "water-treatment", term: "water treatment", rarity: "rare", art: "treatment", x: 1047, y: 558,
      def: "A place where dirty water is cleaned with filters so it is safe to drink." },
    { id: "conservation", term: "conservation", rarity: "uncommon", art: "conservation", x: 1392, y: 495,
      def: "Using water wisely and not wasting it, so there is enough for people, plants and animals." },
    { id: "irrigation", term: "irrigation", rarity: "uncommon", art: "irrigation", x: 1596, y: 498,
      def: "Bringing water to crops through ditches, pipes or sprinklers so they can grow." },
    { id: "pollution", term: "pollution", rarity: "common", art: "pollution", x: 1269, y: 657,
      def: "Harmful stuff like trash, oil or chemicals that makes water dirty and unsafe." },
    { id: "drought", term: "drought", rarity: "uncommon", art: "drought", x: 1760, y: 517,
      def: "A long time with very little rain, so the land and rivers dry up." },
    { id: "canal", term: "canal", rarity: "common", art: "canal", x: 1310, y: 856,
      def: "A waterway dug by people so boats can travel, or to carry water to where it is needed." },
    { id: "channel", term: "channel", rarity: "uncommon", art: "channel", x: 1430, y: 676,
      def: "A narrow stretch of water, or the deep path a river cuts, that carries water between two places." }
  ]
};

/* ==========================================================================
   CHAPTERS.  A chapter = a word list + a scene.  Today there is one: Water.
   To add another (say "Space"):
     1. write  window.SPACE_DEFAULT = { title, words:[{id,term,def,rarity,art,x,y}, ...] }
     2. register it:   Chapters.add({ id:'space', name:'Space', scene:'space', data: window.SPACE_DEFAULT });
     3. add a scene:   Scenes.register('space', function (ctx, t) { ...draw 1920x1080... });
     4. add i18n key   chapter_space  (EN/ES/FR)
   The app shows one chapter at a time (Chapters.current()); there is deliberately no picker yet.
   ========================================================================== */
(function () {
  const list = {}; let cur = 'water';
  window.Chapters = {
    add(ch) { list[ch.id] = ch; return ch; },
    get(id) { return list[id]; },
    all() { return Object.keys(list).map(k => list[k]); },
    current() { return list[cur] || list.water; },
    setCurrent(id) { if (list[id]) cur = id; }
  };
  window.Chapters.add({ id: 'water', name: 'Water', scene: 'water', data: window.WATER_DEFAULT });
})();

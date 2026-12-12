/* Solar System: its own Quiet Time Fun scene (console switch qt-solar-system: Free, starts Off). It is not part of any unit.
   - The Sun and 8 planets orbit with their real relative (sidereal) periods, sped up so Earth laps every 10 s (Mercury about 2.4 s,
     Jupiter about 119 s, Neptune about 27 min). They start where they really are today (J2000 mean longitude + mean motion, worked out
     as an angle first and only then stretched into the oval). They orbit all the time, silhouettes included: unlocking only swaps the
     silhouette for the real picture and never starts or stops the motion. Pause and reduced motion hold them still.
   - Distances follow the real ones, squished: orbit gaps are in proportion to AU^GAP_EXP (see GAP_EXP), so the inner planets bunch up
     (Venus-Earth is closer than Earth-Mars) and the outer gaps grow. The orbits are ovals (16:9 at most) that fill the screen; Mercury always
     stays clear of the Sun. Inner planets can pass close to each other (and over a neighbour's orbit line) when they line up.
     The whole system is fitted into the space between the top toolbar and the bottom of the screen (measured, and
     measured again on resize, pause, meter changes), so it never goes under the toolbar.
   - Every body starts as a dark silhouette and lights up in color one at a time, Neptune first and the Sun last, spread
     over 15 minutes of Quiet Time. The unlock clock only runs while a session is listening, not paused and not "too loud"
     (the same quiet time the other Fun scenes use), so Pause holds it and Resume carries on. A new session (Start) resets it.
   - No labels unless the teacher turns on "Show planet names" in the Solar System settings.
   - Reduced motion: the planets hold still at today's positions; unlocks are plain fades.
   - A Fun scene like the lava lamp: App.scene.draw(c, t, w, h) and update(dt, loud, speed, mode) are called from the app's one
     requestAnimationFrame loop, so it pauses with a hidden tab. It draws its own starfield (Chalkboard's picture, cover-fit to an offscreen canvas once per size; a code-drawn sky is the fallback).
   - Art: Chalkboard's files live in assets/solar-system/ as <name>.webp + <name>-silhouette.webp (planets 512x512 with the disc at 90%;
     sun 1024x1024, disc = middle 60% plus glow; saturn 1024x512, planet disc = 90% of the height, rings inside the canvas), starfield.webp
     (1920x1080) and starfield-portrait.webp (1080x1920), and sizes.json (Earth = 1.0) for the display ratios. A body whose files fail to
     load keeps a code-drawn placeholder with the same geometry, and a failed starfield falls back to a code-drawn sky. */
(function () {
  const KEY = 'qt-solar-system', ID = 'solar-system';
  const TAU = Math.PI * 2;
  const $ = s => document.querySelector(s);
  const REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ART_READY = true;                  // Chalkboard's planet art is in ART_DIR; a body whose files fail to load keeps its code-drawn placeholder
  const ART_DIR = 'assets/solar-system/';
  const SKY_FILES = { landscape: 'starfield.webp', portrait: 'starfield-portrait.webp' };   // Chalkboard's starfield, 1920x1080 and 1080x1920 (shipped, so no 404)
  const SKY_EDGE = '#0E2360';              // colour behind the picture (its edge colour), so any gap is never a different blue
  const SESSION_SECS = 15 * 60;            // all nine unlocks spread over 15 minutes of quiet
  const FADE_SECS = 3;                     // silhouette -> color crossfade
  const EARTH_LAP_SECS = 10;               // time compression: one Earth orbit = 10 s on screen; every other planet keeps its real ratio
  const DAYS_PER_SEC = 365.256 / EARTH_LAP_SECS;
  const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
  const SUN_PAD = 0.34;                    // minimum clear gap between the Sun and Mercury's footprint, in units of u (Earth is ~1 u)
  const MIN_SUN_GAP_PX = 5;                // Mercury's body stays at least this many px clear of the Sun's edge at every screen size (also 568x320 and 320 wide)
  const GAP_EXP = 0.6;                     // orbit gaps are proportional to AU^GAP_EXP (real distances would be 1.0; this squishes the far planets in)
  const FIT_K = 17.3;                      // the outermost orbit plus Neptune's footprint is FIT_K size units (u) from the Sun. u is unchanged from the 17%-bigger layout, so Earth (now ~2.7 u) is exactly as big as Jupiter was
  const MAX_OVAL = 16 / 9;                 // the orbits are ovals at most this much longer than they are tall (or the other way round on a phone)
  const RING = 'rgba(200,215,255,0.5)', RING_W = 2;   // 2 px at 50% reads at 3:1 or better against the starfield (1.5 px at 35% only reached ~2.4:1)
  let ringsOn = true;                       // test hook: the locked-outline checks draw the scene without the orbit rings

  /* a = semi-major axis (AU), P = sidereal period (days), L0 = mean longitude at J2000 (deg, JPL/Standish) */
  /* a: semi-major axis in AU (NASA Planetary Fact Sheet). P: orbital period in days = 360 deg x 36525 d / (mean-longitude rate, deg per century) and L0: mean longitude at J2000,
     both from JPL's Keplerian Elements for Approximate Positions of the Major Planets, Table 1: https://ssd.jpl.nasa.gov/planets/approx_pos.html */
  const BODIES = [
    { id: 'mercury', a: 0.387098, P: 87.969, L0: 252.25032350 },
    { id: 'venus', a: 0.723332, P: 224.701, L0: 181.97909950 },
    { id: 'earth', a: 1.000000, P: 365.256, L0: 100.46457166 },
    { id: 'mars', a: 1.523679, P: 686.980, L0: -4.55343205 },
    { id: 'jupiter', a: 5.2044, P: 4332.82, L0: 34.39644051 },
    { id: 'saturn', a: 9.5826, P: 10755.88, L0: 49.95424423 },
    { id: 'uranus', a: 19.2184, P: 30687.40, L0: 313.23810451 },
    { id: 'neptune', a: 30.110, P: 60189.66, L0: -55.12002969 },
  ];
  const ORDER = ['neptune', 'uranus', 'saturn', 'jupiter', 'mars', 'earth', 'venus', 'mercury', 'sun'];
  const DEFAULT_SIZES = { sun: 4.5, mercury: 0.45, venus: 0.95, earth: 1.0, mars: 0.6, jupiter: 2.6, saturn: 2.2, uranus: 1.6, neptune: 1.55 };
  const PAL = {   // placeholder colours: [light, mid, dark]
    sun: ['#fff6c8', '#ffd84a', '#ff9f1c'], mercury: ['#e2dcd4', '#a39a90', '#5e574f'], venus: ['#fff1c9', '#e8c477', '#a9813b'],
    earth: ['#bfe6ff', '#3a8ee0', '#16427f'], mars: ['#ffc2a0', '#d9643a', '#7d2c14'], jupiter: ['#fbe8cc', '#d9a874', '#8a5a31'],
    saturn: ['#fff3cf', '#e5c98c', '#9c7c3f'], uranus: ['#e6fffd', '#8fe0e6', '#3c9aa7'], neptune: ['#c3d6ff', '#4a6fe3', '#1d2f8f'],
  };

  Object.assign(I18N.dicts.en, {
    ssName: 'Solar System', ssBlurb: 'The Sun and eight planets circle in the night sky and light up one by one while the room stays quiet.',
    ssSub: 'The Sun and the eight planets start as dark shapes. While the room stays quiet they light up one at a time, from Neptune in toward the Sun. After about 15 minutes of quiet, everything is lit. Get loud and it waits.',
    ssSettings: 'Solar System settings', ssNote: 'The planets circle at their real relative speeds (sped up a lot), starting about where they are today.',
    ssNames: 'Show planet names', ssRestart: 'Start the lighting up over',
    ss_sun: 'Sun', ss_mercury: 'Mercury', ss_venus: 'Venus', ss_earth: 'Earth', ss_mars: 'Mars', ss_jupiter: 'Jupiter', ss_saturn: 'Saturn', ss_uranus: 'Uranus', ss_neptune: 'Neptune'
  });
  Object.assign(I18N.dicts.es, {
    ssName: 'Sistema Solar', ssBlurb: 'El Sol y ocho planetas giran en el cielo nocturno y se iluminan uno a uno mientras el salón está en silencio.', ssSettings: 'Configuración del Sistema Solar',
    ssNames: 'Mostrar nombres de planetas', ssRestart: 'Empezar a iluminar de nuevo',
    ss_sun: 'Sol', ss_mercury: 'Mercurio', ss_venus: 'Venus', ss_earth: 'Tierra', ss_mars: 'Marte', ss_jupiter: 'Júpiter', ss_saturn: 'Saturno', ss_uranus: 'Urano', ss_neptune: 'Neptuno'
  });
  Object.assign(I18N.dicts.fr, {
    ssName: 'Système solaire', ssBlurb: 'Le Soleil et huit planètes tournent dans le ciel nocturne et s’allument une à une tant que la classe est calme.', ssSettings: 'Réglages du système solaire',
    ssNames: 'Afficher les noms des planètes', ssRestart: 'Recommencer l’éclairage',
    ss_sun: 'Soleil', ss_mercury: 'Mercure', ss_venus: 'Vénus', ss_earth: 'Terre', ss_mars: 'Mars', ss_jupiter: 'Jupiter', ss_saturn: 'Saturne', ss_uranus: 'Uranus', ss_neptune: 'Neptune'
  });

  const mod = (a, n) => ((a % n) + n) % n;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- astronomy (pure, testable) ---------- */
  function daysSinceJ2000(date) { return ((date instanceof Date ? date.getTime() : +date) - J2000_MS) / 86400000; }
  function meanLongitude(id, date) { const b = BODIES.find(x => x.id === id); return b ? mod(b.L0 + 360 / b.P * daysSinceJ2000(date), 360) : NaN; }
  function startLongitudes(date) { const o = {}; BODIES.forEach(b => { o[b.id] = meanLongitude(b.id, date); }); return o; }
  function periodRatios() { const e = BODIES.find(b => b.id === 'earth').P, o = {}; BODIES.forEach(b => { o[b.id] = b.P / e; }); return o; }
  function lapSeconds() { const o = {}; BODIES.forEach(b => { o[b.id] = b.P / DAYS_PER_SEC; }); return o; }

  /* ---------- layout (in screen pixels; fits a given radius) ---------- */
  let sizes = Object.assign({}, DEFAULT_SIZES);
  function boxFor(id, d) {   // display box for a body of disc diameter d (matches the art contract)
    if (id === 'sun') return { w: d / 0.6, h: d / 0.6 };
    if (id === 'saturn') return { w: d / 0.9 * 2, h: d / 0.9 };
    return { w: d / 0.9, h: d / 0.9 };
  }
  function footFor(id, d) { return id === 'saturn' ? d / 0.9 : d / 2; }   // how far from its centre the body reaches (Saturn: the rings)
  /* Display-size lift for the planets: ratio -> sqrt(ratio^2 + SIZE_LIFT^2). It is strictly increasing, so the size order
     (Mercury < Mars < Venus < Earth < Neptune < Uranus < Saturn < Jupiter) is kept, but it lifts the smallest planets most,
     so Mercury is no longer a speck next to the Sun. The Sun keeps its own ratio. The layout uses these sizes, so the
     orbit spacing still keeps every body apart. */
  const SIZE_LIFT = 0.8;
  /* Bigger bodies: every planet is scaled by the same factor PLANET_SCALE (about 2.1) so that Earth is as big on screen as Jupiter used to be
     (Jupiter's old display ratio / Earth's old display ratio), and all planets keep their relative sizes. The Sun grows less (SUN_SCALE, about 1.67),
     just enough that its disc is still about 1.3 times Jupiter's, so it clearly reads as the biggest body. */
  const SUN_SCALE = 1.67;
  const liftRatio = r => Math.sqrt(r * r + SIZE_LIFT * SIZE_LIFT);
  const planetScale = () => liftRatio(sizes.jupiter) / liftRatio(sizes.earth);
  function dispRatio(id) { const r = sizes[id]; return id === 'sun' ? r * SUN_SCALE : liftRatio(r) * planetScale(); }
  const gk = id => Math.pow(BODIES.find(x => x.id === id).a, GAP_EXP);
  const GM = () => gk('mercury');
  /* One size unit u (Earth's display diameter is ~2.7 u, as big as Jupiter used to be); u = Rminor / FIT_K, so the whole system fills the short side of the screen.
     The orbit radii r (the SHORT radius of each oval) are r_Mercury + B * (AU^GAP_EXP - AU_Mercury^GAP_EXP): proportional to the real distances,
     squished. Mercury's orbit keeps clear of the Sun's edge; B is whatever makes Neptune's orbit plus its footprint end exactly at Rminor.
     The long radius of every oval is s * r, with s the stretch up to 16:9 (wide screen: wider than tall; phone: taller than wide). */
  function layoutFor(Rminor, Rmajor, horizontal) {
    if (horizontal === undefined) horizontal = true;
    Rmajor = Math.max(Rminor, +Rmajor || Rminor);
    const u = Rminor / FIT_K, sunR = u * dispRatio('sun') / 2;
    const rM = sunR + Math.max(SUN_PAD * u, MIN_SUN_GAP_PX) + footFor('mercury', u * dispRatio('mercury'));
    const fN = footFor('neptune', u * dispRatio('neptune')), span = gk('neptune') - GM();
    const B = (Rminor - fN - rM) / span, rN = Rminor - fN;
    const s = clamp((Rmajor - fN) / rN, 1, MAX_OVAL);
    const planets = BODIES.map(b => {
      const d = u * dispRatio(b.id), r = rM + B * (gk(b.id) - GM());
      return { id: b.id, r, rx: horizontal ? r * s : r, ry: horizontal ? r : r * s, d, f: footFor(b.id, d) };
    });
    return { u, B, s, horizontal, Rmax: Rminor, Rminor, Rmajor, sun: { id: 'sun', r: 0, d: u * dispRatio('sun'), f: sunR }, planets };
  }

  /* ---------- starfield (code-drawn once, or Chalkboard's file) ---------- */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function paintSky(c, w, h) {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#030816'); g.addColorStop(0.55, '#08122e'); g.addColorStop(1, '#101f4a');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const glow = c.createRadialGradient(w * 0.5, h * 0.55, 0, w * 0.5, h * 0.55, Math.max(w, h) * 0.6);
    glow.addColorStop(0, 'rgba(60,80,170,0.22)'); glow.addColorStop(1, 'rgba(60,80,170,0)');
    c.fillStyle = glow; c.fillRect(0, 0, w, h);
    const r = rng(20261208), n = clamp(Math.round(w * h / 4200), 80, 520);
    for (let i = 0; i < n; i++) {
      const x = r() * w, y = r() * h, big = r(), tint = r();
      const rad = big > 0.97 ? 1.7 : big > 0.85 ? 1.15 : 0.7, a = 0.35 + r() * 0.6;
      c.fillStyle = tint > 0.8 ? `rgba(190,210,255,${a})` : tint > 0.65 ? `rgba(255,236,200,${a})` : `rgba(255,255,255,${a})`;
      c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill();
      if (big > 0.985) { c.strokeStyle = `rgba(220,230,255,${a * 0.5})`; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 4, y); c.lineTo(x + 4, y); c.moveTo(x, y - 4); c.lineTo(x, y + 4); c.stroke(); }
    }
  }
  /* the starfield picture: portrait file on tall screens, landscape otherwise; the code-drawn sky is the fallback while it loads or if it fails */
  const skyImgs = { landscape: null, portrait: null }, skyTried = {};
  let sky = null;   // { cv, w, h, dpr, kind, art, draws }
  function skyKind(w, h) { return h > w ? 'portrait' : 'landscape'; }
  function loadSky(kind) {
    if (skyTried[kind]) return; skyTried[kind] = true;
    loadImage(ART_DIR + SKY_FILES[kind]).then(i => { skyImgs[kind] = i; }).catch(() => {});
  }
  function skyCanvas(w, h, dpr) {
    const kind = skyKind(w, h); loadSky(kind);
    const img = skyImgs[kind];
    if (sky && sky.w === w && sky.h === h && sky.dpr === dpr && sky.img === img) return sky.cv;
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
    const c = cv.getContext('2d');
    if (img && img.naturalWidth > 0) {   // cover-crop (no bars); the edge colour sits underneath
      c.fillStyle = SKY_EDGE; c.fillRect(0, 0, cv.width, cv.height);
      const k = Math.max(cv.width / img.naturalWidth, cv.height / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
      c.drawImage(img, (cv.width - iw) / 2, (cv.height - ih) / 2, iw, ih);
    } else { c.scale(dpr, dpr); paintSky(c, w, h); }
    sky = { cv, w, h, dpr, img, kind, art: !!(img && img.naturalWidth > 0), draws: ((sky && sky.draws) || 0) + 1 };
    return cv;
  }

  /* ---------- body art (placeholders now, Chalkboard's webp later) ---------- */
  const art = {};   // id -> { color, sil, real }
  let builtU = 0;
  function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function placeholder(id, silhouette, d0, scale) {   // drawn at `scale`x the display size so it stays crisp
    const d = d0 * scale, box = boxFor(id, d);
    const cv = mkCanvas(box.w, box.h), c = cv.getContext('2d'), x = box.w / 2, y = box.h / 2, r = d / 2, p = PAL[id];
    const SIL = '#14204A', RIM = 'rgba(150,172,235,0.6)';
    if (id === 'sun' && !silhouette) {
      const g = c.createRadialGradient(x, y, r * 0.9, x, y, box.w / 2);
      g.addColorStop(0, 'rgba(255,214,90,0.55)'); g.addColorStop(1, 'rgba(255,200,60,0)');
      c.fillStyle = g; c.fillRect(0, 0, box.w, box.h);
    }
    const ring = (front) => {   // Saturn: a flat tilted ellipse; back half before the planet, front half after
      c.save(); c.translate(x, y); c.rotate(-0.12);
      c.lineWidth = r * 0.22; c.strokeStyle = silhouette ? SIL : p[1];
      c.beginPath(); c.ellipse(0, 0, r * 1.95, r * 0.5, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); c.stroke();
      if (silhouette) { c.lineWidth = Math.max(1.5, r * 0.03); c.strokeStyle = RIM; c.beginPath(); c.ellipse(0, 0, r * 2.06, r * 0.6, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); c.stroke(); }
      c.restore();
    };
    if (id === 'saturn') ring(false);
    const uranusRing = (all) => { c.save(); c.translate(x, y); c.strokeStyle = silhouette ? RIM : 'rgba(210,250,255,0.55)'; c.lineWidth = Math.max(1.5, r * 0.06); c.beginPath(); c.ellipse(0, 0, r * 0.3, r * 1.08, 0.1, all ? 0 : -Math.PI / 2, all ? TAU : Math.PI / 2); c.stroke(); c.restore(); };
    if (id === 'uranus') uranusRing(true);
    c.beginPath(); c.arc(x, y, r, 0, TAU);
    if (silhouette) { c.fillStyle = SIL; c.fill(); c.lineWidth = Math.max(1.5, r * 0.07); c.strokeStyle = RIM; c.stroke(); }
    else {
      const g = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
      g.addColorStop(0, p[0]); g.addColorStop(0.55, p[1]); g.addColorStop(1, p[2]); c.fillStyle = g; c.fill();
      c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip();
      if (id === 'jupiter' || id === 'saturn') { c.fillStyle = 'rgba(150,90,40,0.28)'; for (const k of [-0.5, -0.15, 0.25, 0.6]) c.fillRect(x - r, y + k * r, r * 2, r * 0.13); }
      if (id === 'earth') { c.fillStyle = 'rgba(80,170,90,0.85)'; c.beginPath(); c.ellipse(x - r * 0.25, y - r * 0.1, r * 0.35, r * 0.45, 0.5, 0, TAU); c.fill(); c.beginPath(); c.ellipse(x + r * 0.4, y + r * 0.3, r * 0.25, r * 0.2, 0, 0, TAU); c.fill(); }
      c.restore();
    }
    if (id === 'saturn') ring(true);
    if (id === 'uranus' && !silhouette) uranusRing(false);
    return cv;
  }
  function loadImage(url) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => (i.naturalWidth > 0 ? res(i) : rej()); i.onerror = rej; i.src = url; }); }
  function buildPlaceholders(L, scale) {
    const real = {}; ORDER.forEach(id => { if (art[id] && art[id].real) real[id] = art[id]; });
    ORDER.forEach(id => {
      if (real[id]) { art[id] = real[id]; return; }
      const d = id === 'sun' ? L.sun.d : L.planets.find(p => p.id === id).d;
      art[id] = { color: placeholder(id, false, d, scale), sil: placeholder(id, true, d, scale), real: false };
    });
    builtU = L.u;
  }
  function readSizes(j) {
    const src = j && typeof j === 'object' ? (j.bodies && typeof j.bodies === 'object' ? j.bodies : j) : {};
    const next = Object.assign({}, DEFAULT_SIZES);
    ORDER.forEach(id => { const v = src[id], n = typeof v === 'object' && v ? +(v.ratio || v.size || v.scale) : +v; if (n > 0 && n < 20) next[id] = n; });
    return next;
  }
  let artStarted = false;
  function startArt() {
    if (artStarted) return; artStarted = true;
    if (!ART_READY) return;
    ORDER.forEach(id => {
      Promise.all([loadImage(ART_DIR + id + '.webp'), loadImage(ART_DIR + id + '-silhouette.webp')])
        .then(([color, sil]) => { art[id] = { color, sil, real: true }; }).catch(() => {});
    });
    try {
      fetch(ART_DIR + 'sizes.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).then(j => { if (j) { sizes = readSizes(j); fit.sig = ''; } }).catch(() => {});
    } catch (e) {}
  }

  /* ---------- the switch ---------- */
  function on() {
    const W = window.MASwitches, F = window.MAFeatures;
    if (!W || typeof W.isOff !== 'function') return false;   // no switch scripts: Off, like every Off-by-default add-on
    if (W.isOff(KEY) || (typeof W.isSoon === 'function' && W.isSoon(KEY))) return false;
    if (F && typeof F.locked === 'function' && F.locked(KEY)) return false;   // tier (Free/Premium) comes from the console, never from here
    return true;
  }

  /* ---------- session clock + orbit clock ---------- */
  const S = { progress: 0, orbitDays: 0, startDate: new Date(), mode: 'idle', session: 0, names: false, lastUpdate: 0 };
  const VISIT_GAP_MS = 5000;               // the scene was not running for this long (the teacher left it and came back): start again from where the planets are today
  function reset(date) { S.progress = 0; S.session++; if (date) { S.startDate = new Date(date); S.orbitDays = 0; } }
  function update(dt, loud, speed, mode) {
    dt = clamp(+dt || 0, 0, 1);
    mode = mode || 'idle';
    const A = window.App, E = A && A.engine;
    if (mode === 'listening' && S.mode === 'idle') reset();   // a new session: every body back to a silhouette
    S.mode = mode;
    const wall = performance.now();
    if (S.lastUpdate && wall - S.lastUpdate > VISIT_GAP_MS) { S.startDate = new Date(); S.orbitDays = 0; }   // a new visit: today's positions again
    S.lastUpdate = wall;
    if (mode !== 'paused' && !REDUCED) S.orbitDays += dt * DAYS_PER_SEC * (E ? 1 - 0.97 * (E.cloud || 0) : 1);
    if (mode === 'listening' && !(E && E.tooLoud)) S.progress = Math.min(SESSION_SECS + FADE_SECS + 1, S.progress + dt * clamp(+speed || 1, 1, 200));
  }
  const unlockAt = id => { const i = ORDER.indexOf(id); return i < 0 ? Infinity : SESSION_SECS * (i + 1) / ORDER.length; };
  const alphaOf = id => clamp((S.progress - unlockAt(id)) / FADE_SECS, 0, 1);
  const unlocked = () => ORDER.filter(id => S.progress >= unlockAt(id));

  /* ---------- fitting to the space between the toolbar and the bottom ---------- */
  const fit = { sig: '', L: null, cx: 0, cy: 0, top: 0, bottom: 0, w: 0, h: 0, measured: 0 };
  function measureTop(stageTop) {
    const tb = $('#topbar'); if (!tb) return 0;
    let r = tb.getBoundingClientRect();
    if (!r.height) {   // hidden on the start card: measure it where it will be once the session starts
      const s = tb.style, was = [s.display, s.visibility];
      s.display = 'flex'; s.visibility = 'hidden'; r = tb.getBoundingClientRect(); s.display = was[0]; s.visibility = was[1];
    }
    return Math.max(0, r.bottom - stageTop);
  }
  function measureBottom(stageTop, h) {
    let bottom = h - Math.max(14, h * 0.02);
    const m = $('#meterbar');
    if (m && !m.hidden) { const r = m.getBoundingClientRect(); if (r.height && r.top - stageTop > h * 0.5) bottom = Math.min(bottom, r.top - stageTop - 8); }
    return bottom;
  }
  function refit(w, h) {
    const A = window.App, st = $('#stage'), stageTop = st ? st.getBoundingClientRect().top : 0;
    const top = Math.min(measureTop(stageTop) + 10, h * 0.5), bottom = Math.max(top + 60, measureBottom(stageTop, h));
    const halfW = Math.max(40, (w - 24) / 2), halfH = Math.max(40, (bottom - top) / 2), horizontal = halfW >= halfH;   // wide screen: ovals that are wider than tall; phone: taller than wide
    fit.L = layoutFor(horizontal ? halfH : halfW, horizontal ? halfW : halfH, horizontal); fit.cx = w / 2; fit.cy = (top + bottom) / 2; fit.top = top; fit.bottom = bottom; fit.w = w; fit.h = h; fit.measured++;
  }
  function ensureFit(w, h, dpr) {
    const app = $('#app'), m = $('#meterbar');
    const sig = [w, h, dpr, app ? app.dataset.screen : '', window.App && App.paused ? 1 : 0, m && !m.hidden ? 1 : 0, window.App && App.S && App.S.showMeter ? 1 : 0, I18N.lang || ''].join('|');
    if (sig === fit.sig && fit.L) return;
    fit.sig = sig; refit(w, h);
    if (Math.abs(builtU - fit.L.u) > 0.01 * fit.L.u || !builtU) buildPlaceholders(fit.L, clamp(dpr * (w > 1500 ? 1.5 : 1.25), 1, 3));
  }
  if (window.ResizeObserver) { try { const ro = new ResizeObserver(() => { fit.sig = ''; }); document.addEventListener('DOMContentLoaded', () => { const tb = $('#topbar'); if (tb) ro.observe(tb); }); } catch (e) {} }

  /* ---------- drawing (the Fun scene API: draw(c, t, w, h)) ---------- */
  function positions() {
    const L = fit.L; if (!L) return {};
    const L0 = startLongitudes(S.startDate), out = {};
    for (const p of L.planets) {
      const b = BODIES.find(x => x.id === p.id), lon = (L0[p.id] + 360 / b.P * S.orbitDays) * Math.PI / 180;
      out[p.id] = { x: fit.cx + p.rx * Math.cos(lon), y: fit.cy - p.ry * Math.sin(lon), r: p.r, d: p.d, f: p.f };   // seen from above the north pole: counter-clockwise
    }
    out.sun = { x: fit.cx, y: fit.cy, r: 0, d: L.sun.d, f: L.sun.f };
    return out;
  }
  /* Locked (silhouette) bodies: the silhouettes are dark navy on a dark sky, so each locked body gets a light outline that
     follows its own shape (Saturn's rings and Uranus' ring too) plus a soft light glow, both fading out as the body unlocks.
     The outline and glow are made once per silhouette picture (white copy of its alpha, stamped around itself), so the cost is
     paid when the art loads, not every frame. */
  const LOCK_RGB = '206,222,255';
  const LOCK_OUTLINE_A = 0.95, LOCK_GLOW_A = 0.55;
  function whiteCopy(img) {
    const cv = mkCanvas(img.naturalWidth || img.width, img.naturalHeight || img.height), c = cv.getContext('2d');
    c.drawImage(img, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = 'rgb(' + LOCK_RGB + ')'; c.fillRect(0, 0, cv.width, cv.height);
    return cv;
  }
  function lockLayers(a) {
    if (a.lock && a.lock.src === a.sil) return a.lock;
    const sil = a.sil, sw = sil.naturalWidth || sil.width, sh = sil.naturalHeight || sil.height;
    const P = Math.ceil(0.16 * Math.max(sw, sh)), W = sw + 2 * P, H = sh + 2 * P;
    const white = whiteCopy(sil);
    const stamp = (c, radius, n) => { for (let i = 0; i < n; i++) { const t = i / n * TAU; c.drawImage(white, P + radius * Math.cos(t), P + radius * Math.sin(t)); } };
    // outline: the shape grown by a few source pixels, minus the shape itself
    const rim = mkCanvas(W, H), rc = rim.getContext('2d');
    const ow = Math.max(3, 0.034 * Math.max(sw, sh));   // rim width in source pixels (about 1.5 px on a phone, 2.5 px on a laptop)
    for (let pass = 0; pass < 3; pass++) { stamp(rc, ow, 28); stamp(rc, ow * 0.5, 14); }   // stacked so the thin rim is fully opaque even on a small phone
    rc.globalCompositeOperation = 'destination-out'; rc.drawImage(sil, P, P);
    // glow: a blurred, grown copy of the shape
    const glow = mkCanvas(W, H), gc = glow.getContext('2d');
    gc.filter = 'blur(' + (0.03 * Math.max(sw, sh)).toFixed(1) + 'px)';
    stamp(gc, 0.012 * Math.max(sw, sh), 16); gc.drawImage(white, P, P);
    gc.filter = 'none';
    gc.globalCompositeOperation = 'destination-out'; gc.drawImage(sil, P, P);   // glow only outside the body
    a.lock = { src: sil, rim, glow, pad: P / sw, padY: P / sh };
    return a.lock;
  }
  function drawBody(c, id, x, y, d) {
    const a = art[id]; if (!a) return;
    const box = boxFor(id, d), k = alphaOf(id), ga = c.globalAlpha;
    c.imageSmoothingQuality = 'high';
    if (k < 1) {
      const L = lockLayers(a), px = box.w * L.pad, py = box.h * L.padY;
      c.globalAlpha = ga * (1 - k) * LOCK_GLOW_A; c.drawImage(L.glow, x - box.w / 2 - px, y - box.h / 2 - py, box.w + 2 * px, box.h + 2 * py);
      c.globalAlpha = ga * (1 - k) * LOCK_OUTLINE_A; c.drawImage(L.rim, x - box.w / 2 - px, y - box.h / 2 - py, box.w + 2 * px, box.h + 2 * py);
      c.globalAlpha = ga * (1 - k); c.drawImage(a.sil, x - box.w / 2, y - box.h / 2, box.w, box.h);
      // crisp outline in screen pixels (at least 1.5 px): the picture-based rim above shrinks with a small body on a phone
      const lw = Math.max(1.5, Math.min(2.5, d * 0.12));
      c.globalAlpha = ga * (1 - k) * LOCK_OUTLINE_A;
      c.lineWidth = lw; c.strokeStyle = 'rgb(' + LOCK_RGB + ')';
      c.beginPath(); c.arc(x, y, d / 2 + lw * 0.3, 0, TAU); c.stroke();
    }
    if (k > 0) { c.globalAlpha = ga * k; c.drawImage(a.color, x - box.w / 2, y - box.h / 2, box.w, box.h); }
    c.globalAlpha = ga;
  }
  /* Planet names ("Show planet names"): each label sits just under its body if it can, otherwise above, beside or a little further out,
     picked so that no two labels overlap, no label covers a body, and every label stays on the screen and between the toolbar and the bottom.
     On a phone the inner planets are close together, so their labels are spread around them instead of piling up. */
  const LABEL_PX = 18, LABEL_H = 22;
  let labelBoxes = [];
  function rectsOverlap(a, b, pad) { pad = pad || 0; return a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad; }
  function rectHitsCircle(r, cx, cy, rad) { const nx = clamp(cx, r.x, r.x + r.w), ny = clamp(cy, r.y, r.y + r.h); return Math.hypot(cx - nx, cy - ny) < rad; }
  function placeLabels(c, P, w, h) {
    c.font = '800 ' + LABEL_PX + 'px "Trebuchet MS","Segoe UI",system-ui,sans-serif';
    const top = Math.max(4, fit.top + 2), bot = Math.min(h - 4, fit.bottom - 2), gap = 4;
    const bodies = ORDER.map(id => ({ id, x: P[id].x, y: P[id].y, f: P[id].f }));
    const items = [];
    for (const id of ORDER) { const k = alphaOf(id); if (k < 0.5) continue; const txt = I18N.t('ss_' + id); items.push({ id, txt, w: c.measureText(txt).width + 6, h: LABEL_H, k }); }
    const placed = [];
    for (const it of items) {   // ORDER is Neptune -> Sun: outer planets first, they have the most room
      const q = P[it.id], cands = [];
      const push = (cx, cy, pref) => cands.push({ x: cx - it.w / 2, y: cy, w: it.w, h: it.h, pref });
      for (const extra of [0, 14, 30, 48, 70]) {
        const d = q.f + gap + extra;
        push(q.x, q.y + d, extra * 0.6);                                   // below (preferred)
        push(q.x, q.y - d - it.h, 3 + extra * 0.6);                        // above
        cands.push({ x: q.x + d, y: q.y - it.h / 2, w: it.w, h: it.h, pref: 4 + extra * 0.6 });          // right
        cands.push({ x: q.x - d - it.w, y: q.y - it.h / 2, w: it.w, h: it.h, pref: 4 + extra * 0.6 });   // left
        for (const a of [0.25, 0.75, 1.25, 1.75]) {   // diagonals
          const ang = a * Math.PI, ox = Math.cos(ang) * (d + it.w * 0.35), oy = Math.sin(ang) * (d + it.h * 0.35);
          push(q.x + ox, q.y + oy - it.h / 2, 6 + extra * 0.6);
        }
      }
      let best = null, bestScore = Infinity;
      for (const cd of cands) {
        let score = cd.pref;
        if (cd.x < 4 || cd.x + cd.w > w - 4 || cd.y < top || cd.y + cd.h > bot) score += 1000;
        for (const pl of placed) if (rectsOverlap(cd, pl, 3)) score += 500;
        for (const b of bodies) if (rectHitsCircle(cd, b.x, b.y, b.f + 1)) score += 300;
        if (score < bestScore) { bestScore = score; best = cd; }
      }
      best.x = clamp(best.x, 4, Math.max(4, w - 4 - best.w)); best.y = clamp(best.y, top, Math.max(top, bot - best.h));
      placed.push({ x: best.x, y: best.y, w: best.w, h: best.h, id: it.id, txt: it.txt, k: it.k, qx: q.x, qy: q.y });
    }
    return placed;
  }
  function drawNames(c, P, w, h) {
    c.textAlign = 'center'; c.textBaseline = 'top'; c.lineJoin = 'round';
    labelBoxes = placeLabels(c, P, w, h);
    c.font = '800 ' + LABEL_PX + 'px "Trebuchet MS","Segoe UI",system-ui,sans-serif';
    for (const lb of labelBoxes) {
      const tx = lb.x + lb.w / 2, ty = lb.y + 2;
      c.globalAlpha = (lb.k - 0.5) * 2; c.lineWidth = 5; c.strokeStyle = 'rgba(3,8,22,.9)'; c.strokeText(lb.txt, tx, ty); c.fillStyle = '#fff'; c.fillText(lb.txt, tx, ty);
    }
    c.globalAlpha = 1;
  }

  /* back to front: the lower a body is on the screen (bigger y) the nearer it is, so it is drawn later, on top */
  function depthOrder(P) { return Object.keys(P).sort((a, b) => (P[a].y - P[b].y) || (P[a].r - P[b].r) || (a < b ? -1 : 1)); }
  function drawPassShadow(c, x, y, d) {   // a soft dark halo just outside the front body, so its edge stands out against the body it passes over
    const r = d / 2, g = c.createRadialGradient(x, y, r * 0.9, x, y, r * 1.35);
    g.addColorStop(0, 'rgba(0,4,18,0.62)'); g.addColorStop(1, 'rgba(0,4,18,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 1.35, 0, TAU); c.fill();
  }
  let lastDraw = { order: [], shadowed: [] };
  function draw(c, t, w, h) {
    startArt();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.drawImage(skyCanvas(w, h, dpr), 0, 0, w, h);
    ensureFit(w, h, dpr);
    const L = fit.L; c.save();
    c.lineWidth = RING_W; c.strokeStyle = ringsOn ? RING : 'rgba(0,0,0,0)';
    c.beginPath(); for (const p of L.planets) { c.moveTo(fit.cx + p.rx, fit.cy); c.ellipse(fit.cx, fit.cy, p.rx, p.ry, 0, 0, TAU); } c.stroke();
    const P = positions();
    // depth order: the body lower on the screen is nearer the viewer and goes on top; when it overlaps a body behind it, it casts a soft shadow on it,
    // so a pair that passes each other never looks like a crash (Venus and Earth pass often, the orbits are close)
    const dd = { sun: L.sun.d }; L.planets.forEach(p => { dd[p.id] = p.d; });
    const order = depthOrder(P), shadowed = [];
    order.forEach((id, i) => {
      if (id !== 'sun' && order.slice(0, i).some(o => Math.hypot(P[o].x - P[id].x, P[o].y - P[id].y) < (dd[o] + dd[id]) / 2)) { shadowed.push(id); drawPassShadow(c, P[id].x, P[id].y, dd[id]); }
      drawBody(c, id, P[id].x, P[id].y, dd[id]);
    });
    lastDraw = { order, shadowed };
    if (S.names) drawNames(c, P, w, h);
    c.restore();
    drawBanner(c, w, h);
  }

  /* ---------- unlock banner ----------
     When a body lights up, a card slides up from the bottom with its name and three short facts: its temperature in °F with a familiar
     comparison, how heavy a familiar object feels there compared with another object on Earth (from NASA's surface gravity), and its moons.
     It slides back down by itself after a few seconds, so it never stays over the planets. Style: the bottom card of States & Capitals
     (white gradient card, rounded top corners, soft shadow, navy text). Facts and sources: quiet-water/SOLAR-FACTS-SOURCES.md */
  const BANNER_IN = 0.5;      // slide up / fade in: the 0.5 s the States & Capitals caption uses to fade in
  const BANNER_SHOW = 6;      // fully up for 6 s (the default States & Capitals pace is 6 s per state)
  const BANNER_OUT = 0.5;     // slide down / fade out
  const FACTS = {
    neptune: { where: 'cloud tops', tempF: -328, temp: 'About \u2212328\u00b0F at the cloud tops, colder than a freezer (0\u00b0F)', pair: ['soccer', 'loaf'], gravity: 'At the cloud tops, a soccer ball feels as heavy as a loaf of bread', moons: 'Neptune has more than 15 moons' },
    uranus:  { where: 'cloud tops', tempF: -319, temp: 'About \u2212319\u00b0F at the cloud tops, colder than a freezer (0\u00b0F)', pair: ['loaf', 'soccer'], gravity: 'At the cloud tops, a loaf of bread feels as light as a soccer ball', moons: 'Uranus has more than 25 moons' },
    saturn:  { where: 'cloud tops', tempF: -220, temp: 'About \u2212220\u00b0F at the cloud tops, colder than a freezer (0\u00b0F)', pair: ['soccer', 'loaf'], gravity: 'At the cloud tops, a soccer ball feels as light as a loaf of bread', moons: 'Saturn has more than 290 moons' },
    jupiter: { where: 'cloud tops', tempF: -166, temp: 'About \u2212166\u00b0F at the cloud tops, colder than a freezer (0\u00b0F)', pair: ['backpack', 'bowling'], gravity: 'At the cloud tops, a backpack feels as heavy as a bowling ball', moons: 'Jupiter has more than 110 moons' },
    mars:    { where: 'average', tempF: -85, temp: 'About \u221285\u00b0F on average, colder than a freezer (0\u00b0F)', pair: ['loaf', 'apple'], gravity: 'On Mars, a loaf of bread feels as light as an apple', moons: 'Mars has 2 moons' },
    earth:   { where: 'average', tempF: 59, temp: 'About 59\u00b0F on average, like a nice spring day', pair: null, gravity: 'Earth\u2019s pull is what every other weight here is compared to', moons: 'Earth has 1 moon' },
    venus:   { where: 'surface', tempF: 872, temp: 'About 872\u00b0F at the surface, hotter than a pizza oven', pair: ['loaf', 'soccer'], gravity: 'On Venus, a loaf of bread feels as light as a soccer ball', moons: 'Venus has no moons' },
    mercury: { where: 'average', tempF: 333, temp: 'About 333\u00b0F on average, hotter than boiling water (212\u00b0F)', pair: ['soccer', 'apple'], gravity: 'On Mercury, a soccer ball feels as light as an apple', moons: 'Mercury has no moons' },
    sun:     { where: 'surface', tempF: 10000, temp: 'About 10,000\u00b0F at the surface, way, way hotter than a pizza oven (about 800\u00b0F)', pair: ['apple', 'bowling'], gravity: 'On the Sun, an apple would feel as heavy as a bowling ball', moons: 'The Sun has no moons' },
  };
  /* assumed weights (lb) of the familiar objects, and NASA surface gravity in m/s^2 (Earth 9.8); the Sun's ratio 28.0 comes from NASA's Sun fact sheet */
  const OBJECTS = { apple: 182 / 453.59237, soccer: 430 / 453.59237, loaf: 1.0, backpack: 5.0, bowling: 12.0 };
  const GRAVITY = { mercury: 3.7, venus: 8.9, earth: 9.8, mars: 3.7, jupiter: 23.1, saturn: 9.0, uranus: 8.7, neptune: 11.0 };
  const gravityRatio = id => id === 'sun' ? 28.0 : GRAVITY[id] / GRAVITY.earth;
  const factsOf = id => { const f = FACTS[id]; return f ? [f.temp, f.gravity, f.moons] : []; };

  const BN = { session: -1, seen: new Set(), queue: [], cur: null, t0: 0, box: null, fonts: null, lines: [] };
  const wallNow = () => performance.now() / 1000;
  function bannerTrack() {   // called every frame from draw (draw keeps running while paused, on the wall clock)
    if (BN.session !== S.session) { BN.session = S.session; BN.seen = new Set(); BN.queue = []; BN.cur = null; }
    for (const id of unlocked()) if (!BN.seen.has(id)) { BN.seen.add(id); BN.queue.push(id); }
    const now = wallNow(), total = BANNER_IN + BANNER_SHOW + BANNER_OUT;
    if (BN.cur && now - BN.t0 >= total) BN.cur = null;
    if (!BN.cur && BN.queue.length) { BN.cur = BN.queue.shift(); BN.t0 = now; }
  }
  function bannerVis() {   // 0 = hidden, 1 = fully up
    if (!BN.cur) return 0;
    const age = wallNow() - BN.t0;
    if (age < BANNER_IN) return age / BANNER_IN;
    if (age < BANNER_IN + BANNER_SHOW) return 1;
    return clamp(1 - (age - BANNER_IN - BANNER_SHOW) / BANNER_OUT, 0, 1);
  }
  function wrapText(c, text, maxW) {
    const words = text.split(' '), lines = []; let line = '';
    for (const wd of words) {
      const t = line ? line + ' ' + wd : wd;
      if (line && c.measureText(t).width > maxW) { lines.push(line); line = wd; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }
  function roundRectTop(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r); c.lineTo(x + w, y + h); c.closePath();
  }
  function drawBanner(c, w, h) {
    bannerTrack();
    BN.box = null; BN.fonts = null; BN.lines = [];
    const v = bannerVis(); if (!BN.cur || v <= 0) return;
    const id = BN.cur, ease = REDUCED ? 1 : 1 - Math.pow(1 - v, 3);
    const fam = 'system-ui,Segoe UI,Roboto,Arial,sans-serif';
    const portrait = h > w, wide = !portrait && w >= 900;   // landscape laptops: name on the left, the three facts beside it, so the card stays short
    const side = Math.max(8, w * 0.01);                      // same side gap as the States & Capitals caption
    const bw = w - side * 2, bx = side;
    const facts = factsOf(id), name = I18N.t('ss_' + id);
    // the card must stay below the toolbar and its round buttons and above the noise meter, so on a short landscape screen it gets side-by-side and tighter (text never under 16 px)
    const st = $('#stage'), stTop = st ? st.getBoundingClientRect().top : 0;
    const ceil = Math.min(h * 0.6, measureTop(stTop) + 4);
    let floor = h;
    const m = $('#meterbar');
    if (m && !m.hidden) { const r = m.getBoundingClientRect(); if (r.height && r.top - stTop > h * 0.5) floor = Math.min(floor, r.top - stTop - 6); }
    const avail = floor - ceil;
    c.save();
    const layout = (wideL, padX, padY, namePx, factPx, lh) => {
      c.font = '800 ' + namePx + 'px ' + fam;
      const nameW = c.measureText(name).width;
      c.font = '700 ' + factPx + 'px ' + fam;
      const bullet = Math.round(factPx * 0.9), gap = Math.round(factPx * 0.35);
      const nameLH = Math.round(namePx * 1.2), factLH = Math.round(factPx * lh);
      const factsX = wideL ? bx + padX + nameW + Math.round(padX * 1.6) : bx + padX;   // where the bullets start
      const textW = bx + bw - padX - factsX - bullet;
      const wrapped = facts.map(f => wrapText(c, f, textW));
      let factsH = 0; wrapped.forEach(ls => { factsH += ls.length * factLH + gap * 0.6; }); factsH -= gap * 0.6;
      const bh = Math.round(padY * 2 + (wideL ? Math.max(nameLH, factsH) : nameLH + gap + factsH));
      return { wide: wideL, padX, padY, namePx, factPx, bullet, gap, nameLH, factLH, factsX, wrapped, factsH, bh };
    };
    const padX0 = portrait ? 14 : 26, padY0 = portrait ? 12 : 16;
    const namePx0 = Math.round(clamp(w * 0.072, 26, 56)), factPx0 = Math.round(clamp(w * 0.046, 17, 26));
    const tries = [[wide, padX0, padY0, namePx0, factPx0, 1.3]];
    if (!portrait) tries.push([true, padX0, padY0, namePx0, factPx0, 1.3], [true, 18, 10, Math.min(namePx0, 34), Math.min(factPx0, 18), 1.2], [true, 12, 6, 24, 16, 1.15]);
    else tries.push([false, 12, 8, Math.min(namePx0, 30), Math.min(factPx0, 17), 1.2], [false, 10, 6, 24, 16, 1.15]);
    let L = null;
    for (const t of tries) { L = layout.apply(null, t); if (L.bh <= avail) break; }
    const { wide: wideUse, padX, padY, namePx, factPx, bullet, gap, nameLH, factLH, factsX, wrapped, factsH, bh } = L;
    const by = floor - bh * ease;   // slides up from below the bottom edge
    c.globalAlpha = REDUCED ? v : 1;
    const rad = Math.min(26, bh * 0.2);
    c.save(); c.translate(0, Math.max(3, h * 0.006)); c.fillStyle = 'rgba(4,10,24,0.45)'; roundRectTop(c, bx, by, bw, bh + 30, rad); c.fill(); c.restore();   // soft drop shadow (as in States & Capitals)
    const cg = c.createLinearGradient(0, by, 0, by + bh); cg.addColorStop(0, '#ffffff'); cg.addColorStop(1, '#eef2f8');
    c.fillStyle = cg; roundRectTop(c, bx, by, bw, bh + 30, rad); c.fill();
    c.strokeStyle = 'rgba(20,32,58,0.85)'; c.lineWidth = Math.max(2, h * 0.003); c.stroke();
    c.textAlign = 'left'; c.textBaseline = 'top';
    c.font = '800 ' + namePx + 'px ' + fam; c.fillStyle = '#14203a';
    c.fillText(name, bx + padX, wideUse ? by + (bh - nameLH) / 2 + (nameLH - namePx) / 2 : by + padY);
    let y = wideUse ? by + (bh - factsH) / 2 : by + padY + nameLH + gap;
    c.font = '700 ' + factPx + 'px ' + fam;
    for (const ls of wrapped) {
      c.fillStyle = '#2f6fd6'; c.beginPath(); c.arc(factsX + bullet * 0.32, y + factLH * 0.5, Math.max(3, factPx * 0.17), 0, TAU); c.fill();
      c.fillStyle = '#14203a';
      for (const ln of ls) { c.fillText(ln, factsX + bullet, y + (factLH - factPx) / 2); BN.lines.push(ln); y += factLH; }
      y += gap * 0.6;
    }
    c.restore();
    BN.box = { x: bx, y: by, w: bw, h: Math.min(bh, floor - by) };
    BN.fonts = { name: namePx, fact: factPx };
  }
  function bannerInfo() {
    bannerTrack();
    const v = bannerVis();
    return { id: BN.cur, visible: !!BN.cur && v > 0, vis: v, name: BN.cur ? I18N.t('ss_' + BN.cur) : '', facts: BN.cur ? factsOf(BN.cur) : [], box: BN.box && Object.assign({}, BN.box), fonts: BN.fonts && Object.assign({}, BN.fonts), queued: BN.queue.slice() };
  }

  /* ---------- settings panel ---------- */
  let panel = null, opener = null;
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const focusables = () => panel ? Array.from(panel.querySelectorAll(FOCUSABLE)).filter(e => e.offsetParent !== null || e === document.activeElement) : [];
  function openPanel() {
    if (panel && panel.isConnected) return;
    const ae = document.activeElement;
    opener = ae && ae !== document.body && ae.id ? ae : (document.getElementById('tbSolar') || document.getElementById('setSolarSettings'));
    const el = UI.el, t = (k, v) => I18N.t(k, v);
    panel = el('aside', { id: 'solarPanel', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('ssSettings'), tabindex: '-1' });
    const names = el('input', { type: 'checkbox', id: 'ssNames', onchange: e => { S.names = !!e.target.checked; } });
    names.checked = S.names;
    panel.append(
      el('div', { class: 'lp-head' }, el('h2', { text: '🪐 ' + t('ssSettings') }), el('button', { class: 'lp-x', 'aria-label': t('close'), onclick: () => closePanel() }, '×')),
      el('div', { class: 'lp-body' },
        el('p', { class: 'lp-note', text: t('ssNote') }),
        el('label', { class: 'lp-switch' }, names, el('span', { text: t('ssNames') })),
        el('button', { class: 'lp-reset', id: 'ssRestart', onclick: () => { S.progress = 0; S.session++; } }, t('ssRestart'))));
    $('#app').append(panel);
    const first = panel.querySelector('.lp-x') || focusables()[0] || panel;
    try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); }
  }
  function closePanel() {
    if (!panel) return;
    panel.remove(); panel = null;
    let back = opener && opener.isConnected ? opener : null;
    if (!back || back.offsetParent === null) back = [document.getElementById('tbSolar'), document.getElementById('setSolarSettings')].find(e => e && e.offsetParent !== null) || back;
    opener = null;
    if (back) { try { back.focus({ preventScroll: true }); } catch (e) { back.focus(); } }
  }
  document.addEventListener('keydown', e => {
    if (!panel || !panel.isConnected) return;
    if (e.key === 'Escape') { e.stopPropagation(); closePanel(); return; }
    if (e.key === 'Tab') {   // keep Tab and Shift+Tab inside the panel
      const els = focusables();
      if (!els.length) { e.preventDefault(); panel.focus(); return; }
      const i = els.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); els[els.length - 1].focus(); }
      else if (!e.shiftKey && (i === els.length - 1 || i < 0)) { e.preventDefault(); els[0].focus(); }
    }
  });

  window.SolarSystem = {
    KEY, ID, BODIES, ORDER, SESSION_SECS, FADE_SECS, DAYS_PER_SEC, REDUCED, ART_READY,
    on, update, draw, openPanel, closePanel, reset, unlockAt, alphaOf, unlocked,
    meanLongitude, startLongitudes, periodRatios, lapSeconds, daysSinceJ2000, positions, readSizes, layoutFor, MIN_SUN_GAP_PX, depthOrder, lastDraw: () => lastDraw, SUN_SCALE, planetScale, GAP_EXP, FIT_K, MAX_OVAL, EARTH_LAP_SECS,
    layout: () => fit.L, fitInfo: () => ({ top: fit.top, bottom: fit.bottom, cx: fit.cx, cy: fit.cy, w: fit.w, h: fit.h, measured: fit.measured }),
    progress: () => S.progress, orbitDays: () => S.orbitDays, session: () => S.session, mode: () => S.mode,
    sky: () => sky && { art: sky.art, draws: sky.draws, kind: sky.kind }, RING, RING_W, SKY_EDGE, skyURL: () => (sky ? sky.cv.toDataURL() : ''),
    artInUse: () => ORDER.map(id => ({ id, real: !!(art[id] && art[id].real) })),
    get ringsOn() { return ringsOn; }, set ringsOn(v) { ringsOn = !!v; },
    labelBoxes: () => labelBoxes.map(b => Object.assign({}, b)),
    FACTS, factsOf, OBJECTS, gravityRatio, bannerInfo, BANNER_IN, BANNER_SHOW, BANNER_OUT,
    SIZE_LIFT, dispRatio, LOCK_RGB, LOCK_OUTLINE_A, LOCK_GLOW_A, lockReady: () => ORDER.every(id => !!(art[id] && art[id].sil)),
  };

  /* the Fun choice: its tile is hidden by default (the switch scripts show it only when the console has it On) */
  const SVG_SS = '<svg viewBox="0 0 200 160" aria-hidden="true" focusable="false"><rect x="6" y="6" width="188" height="148" rx="22" fill="#0b1636"/><g fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="3"><ellipse cx="100" cy="80" rx="40" ry="28"/><ellipse cx="100" cy="80" rx="72" ry="50"/></g><circle cx="100" cy="80" r="17" fill="#ffd84a"/><circle cx="60" cy="68" r="7" fill="#8fe0e6"/><circle cx="160" cy="92" r="9" fill="#d9643a"/><circle cx="100" cy="30" r="6" fill="#4a6fe3"/><circle cx="32" cy="42" r="2" fill="#fff"/><circle cx="170" cy="36" r="2" fill="#fff"/><circle cx="150" cy="130" r="2" fill="#fff"/></svg>';
  if (window.Hub && !Hub.has('fun', ID)) {
    Hub.register('fun', { id: ID, name: () => I18N.t('ssName'), blurb: () => I18N.t('ssBlurb'), icon: SVG_SS, open() { App.openFun(ID); } });
  }
  const chooser = $('#chooser');
  if (chooser && window.MutationObserver) {
    const hideIfNoSwitches = () => { const t = document.getElementById('item-' + ID); if (t && !window.MASwitches && !t.hasAttribute('data-ma-off')) t.setAttribute('data-ma-off', '1'); };
    new MutationObserver(hideIfNoSwitches).observe(chooser, { childList: true, subtree: true }); hideIfNoSwitches();
  }
})();


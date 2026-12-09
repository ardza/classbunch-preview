/* Solar System: its own Quiet Time Fun scene (console switch qt-solar-system: Free, starts Off). It is not part of any unit.
   - The Sun and 8 planets orbit with their real relative (sidereal) periods, sped up so Mercury laps about every 40 s
     while Neptune barely creeps. They start where they really are today (J2000 mean longitude + mean motion).
   - Distances use a square-root-of-AU scale, pushed apart where needed so no two bodies (or a planet and the Sun) ever touch.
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
  const MERCURY_LAP_SECS = 40;             // time compression: one Mercury orbit = 40 s on screen
  const DAYS_PER_SEC = 87.969 / MERCURY_LAP_SECS;
  const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
  const PAD = 0.24, SUN_PAD = 0.34;        // minimum clear gaps between footprints, in units of u (Earth is ~1 u)
  const RING = 'rgba(200,215,255,0.5)', RING_W = 2;   // 2 px at 50% reads at 3:1 or better against the starfield (1.5 px at 35% only reached ~2.4:1)
  let ringsOn = true;                       // test hook: the locked-outline checks draw the scene without the orbit rings

  /* a = semi-major axis (AU), P = sidereal period (days), L0 = mean longitude at J2000 (deg, JPL/Standish) */
  const BODIES = [
    { id: 'mercury', a: 0.387098, P: 87.969, L0: 252.25032350 },
    { id: 'venus', a: 0.723332, P: 224.701, L0: 181.97909950 },
    { id: 'earth', a: 1.000000, P: 365.256, L0: 100.46457166 },
    { id: 'mars', a: 1.523679, P: 686.980, L0: -4.55343205 },
    { id: 'jupiter', a: 5.2044, P: 4332.59, L0: 34.39644051 },
    { id: 'saturn', a: 9.5826, P: 10759.22, L0: 49.95424423 },
    { id: 'uranus', a: 19.2184, P: 30688.5, L0: 313.23810451 },
    { id: 'neptune', a: 30.110, P: 60195.0, L0: -55.12002969 },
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
  function dispRatio(id) { const r = sizes[id]; return id === 'sun' ? r : Math.sqrt(r * r + SIZE_LIFT * SIZE_LIFT); }
  function radiiFor(u, B) {
    const sunD = u * sizes.sun, s0 = Math.sqrt(BODIES[0].a), out = []; let prev = null;
    for (const b of BODIES) {
      const d = u * dispRatio(b.id), f = footFor(b.id, d);
      let r = sunD / 2 + SUN_PAD * u + f + B * (Math.sqrt(b.a) - s0);
      if (prev) r = Math.max(r, prev.r + prev.f + f + PAD * u);
      prev = { r, f }; out.push({ id: b.id, r, d, f });
    }
    return out;
  }
  /* biggest u (and widest spread B) so that the outermost footprint stays inside Rmax */
  function layoutFor(Rmax) {
    const fits = (u, B) => { const L = radiiFor(u, B), z = L[L.length - 1]; return z.r + z.f <= Rmax; };
    let u = Math.max(1.5, Rmax / 16);
    while (u > 1.5 && !fits(u, 0)) u -= Math.max(0.05, u * 0.01);
    let lo = 0, hi = Rmax;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (fits(u, m)) lo = m; else hi = m; }
    return { u, B: lo, Rmax, sun: { id: 'sun', r: 0, d: u * sizes.sun, f: u * sizes.sun / 2 }, planets: radiiFor(u, lo) };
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
  const S = { progress: 0, orbitDays: 0, startDate: new Date(), mode: 'idle', session: 0, names: false };
  function reset(date) { S.progress = 0; S.session++; if (date) { S.startDate = new Date(date); S.orbitDays = 0; } }
  function update(dt, loud, speed, mode) {
    dt = clamp(+dt || 0, 0, 1);
    mode = mode || 'idle';
    const A = window.App, E = A && A.engine;
    if (mode === 'listening' && S.mode === 'idle') reset();   // a new session: every body back to a silhouette
    S.mode = mode;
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
    const Rmax = Math.max(40, Math.min((w - 24) / 2, (bottom - top) / 2));
    fit.L = layoutFor(Rmax); fit.cx = w / 2; fit.cy = (top + bottom) / 2; fit.top = top; fit.bottom = bottom; fit.w = w; fit.h = h; fit.measured++;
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
      out[p.id] = { x: fit.cx + p.r * Math.cos(lon), y: fit.cy - p.r * Math.sin(lon), r: p.r, d: p.d, f: p.f };   // seen from above the north pole: counter-clockwise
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
      for (const extra of [0, 14, 30, 48]) {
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

  function draw(c, t, w, h) {
    startArt();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.drawImage(skyCanvas(w, h, dpr), 0, 0, w, h);
    ensureFit(w, h, dpr);
    const L = fit.L; c.save();
    c.lineWidth = RING_W; c.strokeStyle = ringsOn ? RING : 'rgba(0,0,0,0)';
    c.beginPath(); for (const p of L.planets) { c.moveTo(fit.cx + p.r, fit.cy); c.arc(fit.cx, fit.cy, p.r, 0, TAU); } c.stroke();
    const P = positions();
    drawBody(c, 'sun', fit.cx, fit.cy, L.sun.d);
    for (const p of L.planets) drawBody(c, p.id, P[p.id].x, P[p.id].y, p.d);
    if (S.names) drawNames(c, P, w, h);
    c.restore();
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
    meanLongitude, startLongitudes, periodRatios, lapSeconds, daysSinceJ2000, positions, readSizes, layoutFor,
    layout: () => fit.L, fitInfo: () => ({ top: fit.top, bottom: fit.bottom, cx: fit.cx, cy: fit.cy, w: fit.w, h: fit.h, measured: fit.measured }),
    progress: () => S.progress, orbitDays: () => S.orbitDays, session: () => S.session, mode: () => S.mode,
    sky: () => sky && { art: sky.art, draws: sky.draws, kind: sky.kind }, RING, RING_W, SKY_EDGE, skyURL: () => (sky ? sky.cv.toDataURL() : ''),
    artInUse: () => ORDER.map(id => ({ id, real: !!(art[id] && art[id].real) })),
    get ringsOn() { return ringsOn; }, set ringsOn(v) { ringsOn = !!v; },
    labelBoxes: () => labelBoxes.map(b => Object.assign({}, b)),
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


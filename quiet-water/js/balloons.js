/* Fun scene: Balloon House. A cute house sits on the ground. Every minute of sustained
   quiet (the teacher can change this) a balloon is tied on. As the cluster grows the
   house lifts off: grass, then sky and birds, then the sun, then dusk, then space.
   There is no cap — the camera zooms out so the whole cluster stays in view.
   If the room goes over the noise limit, balloons pop one at a time and the house
   sinks back. Quiet again adds balloons from whatever is left.
   Birds, the banner plane and other mid-air touches are drawn ONLY in the mid-sky
   band — never at ground level, and never in space (space has a shooting star, an
   alien and a UFO only). Settings are saved in this browser (localStorage key qw:balloons),
   and sync to the teacher's account with the other qw: keys when they are signed in.
   Pacing at the default 60 s per balloon: off the ground at about 5 minutes of quiet, in the
   middle of the sky at about 10, in space by 15, and still rising slowly after that. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;
  const KEY = 'qw:balloons';
  const DEFAULT_BANNERS = ['Great job, class!', 'Have a great day!'];
  const BANNER_MAX = 24, BANNER_LIMIT = 3;
  const DEFAULTS = { interval: 60, banners: DEFAULT_BANNERS.slice() };
  const BANNER_RED = '#d4202a';
  /* Short classroom blocklist: whole words only, case-insensitive. */
  const BANNER_BLOCK = ('ass,asses,asshole,bastard,bitch,bollocks,crap,damn,dammit,dick,' +
    'dicks,fuck,fucker,fucking,piss,pissing,shit,shitty,slut,tit,tits,whore').split(',');
  const MIN_I = 15, MAX_I = 300;
  const TOP_UI = 86, BOT_UI = 78;
  const HOUSE_W = 120, HOUSE_H = 88, ROOF = 46;
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Altitude bands (world units). Mid-air creatures fade in only after leaving the ground
     and fade out before space, so a house on the ground never shows birds or a plane. */
  /* World units. The house is ~134 tall, so lift has to be hundreds of units
     or it still looks like it is sitting on the grass. */
  const GROUND_MAX = 90;
  const SKY_IN0 = 160, SKY_IN1 = 350, SKY_OUT0 = 2850, SKY_OUT1 = 3300;
  const SKY_END = 2250, SUN_END = 3150;          /* stage edges: sky < 2250 <= sun < 3150 <= dusk < SPACE_IN0 */
  const SPACE_IN0 = 4050, SPACE_IN1 = 4300;
  /* Scene-time events in space (seconds of quiet time, which ?speed scales). */
  const ALIEN_FIRST = 180;                        /* no aliens before 3 minutes of quiet in space */

  Object.assign(I18N.dicts.en, {
    bhName: 'Balloon House',
    bhBlurb: 'Balloons lift a little house while the room is quiet. Too loud, and they pop!',
    bhSub: 'The house starts on the ground. Every minute of quiet (you can change this) a balloon is tied on and the house lifts — through the sky, past the sun, and out into space. If the noise goes over the limit the balloons pop one by one and the house sinks back. There is no limit: the view zooms out so you can still see the whole bunch.',
    bhSettings: 'House settings'
  });
  Object.assign(I18N.dicts.es, { bhName: 'Casa de globos', bhBlurb: 'Los globos levantan una casita si hay silencio. ¡Si hay mucho ruido, estallan!', bhSettings: 'Configuración de la casa' });
  Object.assign(I18N.dicts.fr, { bhName: 'Maison à ballons', bhBlurb: 'Des ballons soulèvent une petite maison au calme. Trop de bruit, ils éclatent !', bhSettings: 'Réglages de la maison' });

  function cleanBannerInput(raw) {
    return String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, BANNER_MAX);
  }
  function bannerBlocked(text) {
    const words = cleanBannerInput(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    for (let i = 0; i < words.length; i++) if (BANNER_BLOCK.indexOf(words[i]) >= 0) return true;
    return false;
  }
  function displayBanner(raw, i) {
    const t = cleanBannerInput(raw);
    return t || DEFAULT_BANNERS[i] || DEFAULT_BANNERS[0];
  }
  function readBanners(src) {
    const list = Array.isArray(src) ? src : null;
    if (!list || !list.length) return DEFAULT_BANNERS.slice();
    const out = [];
    for (let i = 0; i < list.length && out.length < BANNER_LIMIT; i++) {
      const t = cleanBannerInput(list[i]);
      if (t && bannerBlocked(t)) continue;
      out.push(t);
    }
    while (out.length > 1 && !out[out.length - 1]) out.pop();
    return out.length ? out : DEFAULT_BANNERS.slice();
  }
  function bannerList() { return L.banners.map((s, i) => displayBanner(s, i)); }

  function load() {
    let o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    return { interval: clamp(Math.round(+o.interval || DEFAULTS.interval), MIN_I, MAX_I), best: Math.max(0, Math.round(+o.best || 0)),
      banners: readBanners(o.banners) };
  }
  const L = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ interval: L.interval, best: L.best, banners: L.banners.slice() })); } catch (e) {} }

  const COLORS = [
    { fill: '#ff5b6b', dark: '#c6283a', shine: '#ffd4d8' },
    { fill: '#ffb703', dark: '#d48a00', shine: '#ffe9a8' },
    { fill: '#3d9ef5', dark: '#1b6fc0', shine: '#cfe7ff' },
    { fill: '#7ad16a', dark: '#3e9a3a', shine: '#d9f5d2' },
    { fill: '#c77dff', dark: '#8a3fd0', shine: '#edd9ff' },
    { fill: '#ff8a4c', dark: '#d45a18', shine: '#ffd4bc' },
    { fill: '#ff6fb5', dark: '#c2307a', shine: '#ffd0e8' },
    { fill: '#2ec4b6', dark: '#148f86', shine: '#c8f4ef' }
  ];

  /* Deterministic RNG so ?seed= makes the same colors and flight paths. */
  function mulberry(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const params = new URLSearchParams(location.search);
  let seedVal = Math.max(0, Math.round(+params.get('seed') || 1));
  let rng = mulberry(seedVal + 1), evRng = mulberry(seedVal * 31 + 7);
  function reseed(s) { seedVal = Math.max(0, Math.round(+s || 1)); rng = mulberry(seedVal + 1); evRng = mulberry(seedVal * 31 + 7); }

  let balloons = [], puffs = [], popping = null, popWait = 0, addT = 0, lastMode = 'idle';
  let needQuiet = false, tAbs = 0, nextId = 1, previewed = false;
  let lastVw = 1920, lastVh = 1080, lastDrawT = 0;
  let alt = 0, driftFrac = 0, cam = { scale: 1, ox: 0, oy: 0, snapped: false };
  let lastDrawn = { birds: false, plane: false, banner: null, shootingStar: false, alien: false, ufo: false };
  /* Space events run on scene time: spaceClock is seconds of quiet spent in space (resets when the house leaves it). */
  /* The banner plane is an event too: one pass every 60 to 90 seconds of scene time while the house is in the sky band (first one 15 to 30 s in). */
  let skyClock = 0, planeAt = 0, planePass = 0, planeShow = null;
  let spaceClock = 0, ssAt = 0, alienAt = ALIEN_FIRST, ssShow = null, alienShow = null;
  const blankDrawn = () => ({ birds: false, plane: false, banner: null, shootingStar: false, alien: false, ufo: false });

  function fade01(x, a, b) { if (b <= a) return x >= b ? 1 : 0; return clamp((x - a) / (b - a), 0, 1); }

  /* Altitude by balloon count. One balloon a minute at the default pace, so the count is also the minute.
     n=4 is the last count still on the ground (the house starts lifting after about 4 minutes), n=5 is
     clearly airborne, n=10 is in the middle of the sky, n=15 is in space. Each step is a little bigger than
     the one before until it settles at 450 a minute, and the house also creeps up between balloons (see
     driftFrac), so the climb is steady with no jumps. Past 15 it keeps rising slowly, with no cap. */
  const ALT_KEYS = [
    [0, 0], [1, 6], [2, 20], [3, 42], [4, 72], [5, 120], [6, 340], [7, 620], [8, 980],
    [9, 1430], [10, 1880], [11, 2330], [12, 2780], [13, 3230], [14, 3680], [15, 4130]
  ];
  function altitudeOf(n) {
    n = Math.max(0, n);
    const last = ALT_KEYS[ALT_KEYS.length - 1];
    if (n >= last[0]) return last[1] + 900 * Math.log(n / last[0]);
    for (let i = 1; i < ALT_KEYS.length; i++) {
      if (n <= ALT_KEYS[i][0]) {
        const f = (n - ALT_KEYS[i - 1][0]) / (ALT_KEYS[i][0] - ALT_KEYS[i - 1][0]);
        return lerp(ALT_KEYS[i - 1][1], ALT_KEYS[i][1], f);
      }
    }
    return last[1];
  }
  /* Where the house is heading: the height for this many balloons, plus the share of the way to the next one
     that the current wait has covered. At the moment a balloon is added the two meet, so there is no jump. */
  function targetAlt() {
    const n = balloons.length;
    return lerp(altitudeOf(n), altitudeOf(n + 1), clamp(driftFrac, 0, 1));
  }

  function computeBands(a) {
    a = a == null ? alt : a;
    const skyCreatures = fade01(a, SKY_IN0, SKY_IN1) * (1 - fade01(a, SKY_OUT0, SKY_OUT1));
    const spaceCritters = fade01(a, 3850, SPACE_IN1);
    const stars = fade01(a, 2900, 3900);
    const sun = fade01(a, 1500, 2200) * (1 - fade01(a, SUN_END, 3800));
    let stage = 'space';
    if (a <= GROUND_MAX) stage = 'ground';
    else if (a < SKY_END) stage = 'sky';
    else if (a < SUN_END) stage = 'sun';
    else if (a < SPACE_IN0) stage = 'dusk';
    return {
      altitude: a, target: targetAlt(), stage,
      inSpace: a >= SPACE_IN0, spaceClock,
      ground: a <= GROUND_MAX + 0.05,
      skyCreatures, spaceCritters, stars, sun,
      drawn: lastDrawn
    };
  }

  /* Which banner the plane tows on a given pass. It picks from the teacher's list (1 to 3),
     independently each pass, from a generator seeded by ?seed= and the pass number, so tests are repeatable. */
  function pickBanner(seed, pass, list) {
    list = list || bannerList();
    const n = Math.max(1, list.length);
    const r = mulberry(((seed >>> 0) * 2654435761 + (pass >>> 0) * 40503 + 977) >>> 0);
    r();
    const i = Math.min(n - 1, Math.floor(r() * n));
    return { index: i, text: list[i] };
  }

  function noteBest(n) { if (n > L.best) { L.best = n; save(); } }

  function fresh(i) {
    const col = COLORS[(nextId + seedVal + i) % COLORS.length];
    const jitter = (rng() - 0.5) * 6;
    return { id: nextId++, col, jitter, born: tAbs, r: 19 + (nextId % 3) };
  }

  function resetHouse(n) {
    balloons = []; puffs = []; popping = null; popWait = 0; addT = 0; needQuiet = false; driftFrac = 0; leaveSpace(); resetSky(); planePass = 0;
    n = Math.max(0, Math.round(n || 0));
    for (let i = 0; i < n; i++) balloons.push(fresh(i));
    noteBest(balloons.length);
    alt = altitudeOf(balloons.length);
  }

  function fmtSec(s) {
    s = Math.round(s);
    if (s < 60) return s + (s === 1 ? ' second' : ' seconds');
    const m = Math.floor(s / 60), r = s % 60;
    if (!r) return m + (m === 1 ? ' minute' : ' minutes');
    return m + (m === 1 ? ' minute ' : ' minutes ') + r + (r === 1 ? ' second' : ' seconds');
  }

  /* ---------- layout: balloons in a growing bouquet above the roof ---------- */
  function bouquet(i, t, stable) {
    const g = Math.PI * (3 - Math.sqrt(5));
    const rad = 26 * Math.sqrt(i + 0.4);
    const ang = i * g + 0.15;
    let x = Math.cos(ang) * rad + (balloons[i] && balloons[i].jitter || 0);
    let y = -(HOUSE_H + ROOF) - 24 - rad * 0.9;
    if (!reduceMotion && !stable) {
      y += Math.sin((t || tAbs) * 1.35 + i * 0.7) * 3.2;
      x += Math.sin((t || tAbs) * 0.9 + i * 1.1) * 1.6;
    }
    return { x, y, r: (balloons[i] && balloons[i].r) || 20 };
  }

  function clusterBox(n, t, stable) {
    n = Math.max(0, n);
    let minX = -HOUSE_W / 2, maxX = HOUSE_W / 2, minY = -(HOUSE_H + ROOF), maxY = 8;
    for (let i = 0; i < n; i++) {
      const p = bouquet(i, t, stable);
      const r = p.r + 4;
      if (p.x - r < minX) minX = p.x - r;
      if (p.x + r > maxX) maxX = p.x + r;
      if (p.y - r < minY) minY = p.y - r;
      if (p.y + r > maxY) maxY = p.y + r;
    }
    return { minX, maxX, minY, maxY };
  }

  /* House lives at world (0, -alt). +y is down. Ground surface is y = 0. */
  function houseY() { return -alt; }

  /* Frame the current house (eased altitude), not the balloon-count notch, and
     ignore bouquet wobble so the camera does not chase the balloons. */
  function targetCam(vw, vh, n) {
    n = n == null ? balloons.length : n;
    const box = clusterBox(n, 0, true);
    const hy = houseY();
    const padX = 50, padTop = 40, padBot = n <= 2 ? 90 : 50;
    const worldW = (box.maxX - box.minX) + padX * 2;
    const worldH = (box.maxY - box.minY) + padTop + padBot;
    const viewH = Math.max(120, vh - TOP_UI - BOT_UI);
    const viewW = Math.max(120, vw);
    const scale = Math.min(viewW / Math.max(140, worldW), viewH / Math.max(140, worldH));
    const midX = (box.minX + box.maxX) / 2;
    const midY = hy + (box.minY + box.maxY) / 2;
    const ox = vw * 0.5 - midX * scale;
    const oy = TOP_UI + viewH * 0.5 - midY * scale;
    return { scale, ox, oy };
  }

  function snapCam(vw, vh, n) {
    const t = targetCam(vw || lastVw, vh || lastVh, n);
    cam.scale = t.scale; cam.ox = t.ox; cam.oy = t.oy; cam.snapped = true;
    return t;
  }

  /* After any scale change, put (0, houseY()) at a fixed viewport point so the
     house does not slide with the scrolling ground and fence. Zoom may still ease. */
  function pinHouseCam(vw, vh, scale) {
    const box = clusterBox(balloons.length, 0, true);
    const viewH = Math.max(120, vh - TOP_UI - BOT_UI);
    const midX = (box.minX + box.maxX) / 2;
    const midY = houseY() + (box.minY + box.maxY) / 2;
    cam.ox = vw * 0.5 - midX * scale;
    cam.oy = TOP_UI + viewH * 0.5 - midY * scale;
  }

  function tickCam(dt, vw, vh) {
    const t = targetCam(vw, vh);
    if (cam.snapped || reduceMotion) { cam.scale = t.scale; pinHouseCam(vw, vh, cam.scale); cam.snapped = false; return t; }
    const zoomingOut = t.scale < cam.scale * 0.998;
    const tau = zoomingOut ? 0.08 : 0.45;
    const k = 1 - Math.exp(-Math.max(0, dt) / tau);
    cam.scale += (t.scale - cam.scale) * k;
    pinHouseCam(vw, vh, cam.scale);
    return t;
  }

  function toScreen(wx, wy) { return { x: wx * cam.scale + cam.ox, y: wy * cam.scale + cam.oy }; }

  /* ---------- scenery helpers ---------- */
  function skyColors(a) {
    /* [top, mid, horizon] */
    const stops = [
      { a: 0, t: '#8ec8e8', m: '#d7eef7', h: '#f7e7b8' },
      { a: 500, t: '#6eb4e8', m: '#bfe4f8', h: '#e8f4ff' },
      { a: 2200, t: '#87c6ff', m: '#ffe08a', h: '#ffc14d' },
      { a: 3300, t: '#3a2a6a', m: '#c45c8a', h: '#ff8a4c' },
      { a: 4300, t: '#070716', m: '#0c1230', h: '#15102a' }
    ];
    let i = 1;
    while (i < stops.length && a > stops[i].a) i++;
    const A = stops[i - 1], B = stops[Math.min(i, stops.length - 1)];
    const t = B.a === A.a ? 1 : clamp((a - A.a) / (B.a - A.a), 0, 1);
    const mix = (ca, cb) => {
      const pa = [1, 3, 5].map(k => parseInt(ca.slice(k, k + 2), 16));
      const pb = [1, 3, 5].map(k => parseInt(cb.slice(k, k + 2), 16));
      return 'rgb(' + pa.map((v, j) => Math.round(lerp(v, pb[j], t))).join(',') + ')';
    };
    return { top: mix(A.t, B.t), mid: mix(A.m, B.m), hor: mix(A.h, B.h) };
  }

  function hexRgb(h) { return [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)); }
  function tint(h, f) { const p = hexRgb(h); return 'rgb(' + p.map(v => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))).join(',') + ')'; }
  function balloonGrad(c, col) {
    let g = balloonGrads.get(col.fill);
    if (!g) {
      g = c.createRadialGradient(-0.38, -0.5, 0.04, -0.1, -0.1, 1.45);
      g.addColorStop(0, tint(col.fill, 0.55)); g.addColorStop(0.35, col.fill); g.addColorStop(1, tint(col.fill, -0.35));
      balloonGrads.set(col.fill, g);
    }
    return g;
  }
  function softCloudB(c, x, y, s, under) {
    if (s < 4) return;
    const lobes = [[0, 0, 1], [0.9, 0.12, 0.8], [-0.82, 0.16, 0.72], [0.3, -0.4, 0.7], [-0.3, -0.3, 0.6]];
    c.fillStyle = under;
    c.beginPath(); for (const L of lobes) { c.moveTo(x + L[0] * s + L[2] * s, y + L[1] * s + s * 0.17); c.arc(x + L[0] * s, y + L[1] * s + s * 0.17, L[2] * s, 0, TAU); } c.fill();
    c.fillStyle = 'rgba(255,255,255,0.95)';
    c.beginPath(); for (const L of lobes) { c.moveTo(x + L[0] * s + L[2] * s, y + L[1] * s); c.arc(x + L[0] * s, y + L[1] * s, L[2] * s, 0, TAU); } c.fill();
  }
  function drawGroundBand(c, vw, vh, gy) {
    const hill = 48 * Math.max(cam.scale, 0.2);
    c.fillStyle = 'rgba(150,196,170,0.55)';
    c.beginPath(); c.moveTo(-30, gy - hill * 1.4);
    c.quadraticCurveTo(vw * 0.2, gy - hill * 2.6, vw * 0.45, gy - hill * 1.6);
    c.quadraticCurveTo(vw * 0.72, gy - hill * 0.8, vw + 30, gy - hill * 2.1);
    c.lineTo(vw + 30, gy + 10); c.lineTo(-30, gy + 10); c.closePath(); c.fill();
    const top = gy - hill * 1.7, gg = c.createLinearGradient(0, top, 0, Math.max(top + 40, vh));
    gg.addColorStop(0, '#93cc5a'); gg.addColorStop(0.35, '#7cb342'); gg.addColorStop(1, '#5a8f34');
    const edge = () => {
      c.moveTo(-30, gy - hill);
      c.quadraticCurveTo(vw * 0.3, gy - hill * 1.7, vw * 0.55, gy - hill * 0.5);
      c.quadraticCurveTo(vw * 0.8, gy + hill * 0.1, vw + 30, gy - hill * 0.7);
    };
    c.fillStyle = gg; c.beginPath(); edge(); c.lineTo(vw + 30, vh + 30); c.lineTo(-30, vh + 30); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(214,240,160,0.55)'; c.lineWidth = Math.max(2, 4 * Math.min(1, cam.scale)); c.lineJoin = 'round';
    c.beginPath(); edge(); c.stroke();
  }
  const balloonGrads = new Map();
  function drawSky(c, vw, vh, a, t) {
    const col = skyColors(a);
    const g = c.createLinearGradient(0, 0, 0, vh);
    g.addColorStop(0, col.top); g.addColorStop(0.55, col.mid); g.addColorStop(1, col.hor);
    c.fillStyle = g; c.fillRect(-20, -20, vw + 40, vh + 40);

    const starA = computeBands(a).stars;
    if (starA > 0.02) {
      /* stars in three sizes with a slow, gentle twinkle (still when reduced motion is on) */
      const N = 90, starRng = mulberry(seedVal + 99);
      c.fillStyle = '#fff';
      for (let i = 0; i < N; i++) {
        const x = starRng() * vw, y = starRng() * vh * 0.85, r = 0.6 + starRng() * 1.6, ph = starRng() * TAU;
        const tw = reduceMotion ? 0.85 : 0.65 + 0.35 * Math.sin(t * 0.8 + ph);
        c.globalAlpha = starA * tw;
        c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
        if (r > 1.9) { c.globalAlpha = starA * tw * 0.25; c.beginPath(); c.arc(x, y, r * 2.6, 0, TAU); c.fill(); }
      }
      c.globalAlpha = 1;
      if (a > 3900) {
        c.globalAlpha = starA;
        const mx = vw * 0.82, my = Math.max(70, vh * 0.16), mr = Math.min(vw, vh) * 0.06;
        /* moon: soft glow, then a true crescent (clipped, so no dark disc shows against the gradient) */
        const mg = c.createRadialGradient(mx - mr * 0.3, my, mr * 0.7, mx - mr * 0.3, my, mr * 1.9);
        mg.addColorStop(0, 'rgba(255,248,215,0.14)'); mg.addColorStop(1, 'rgba(255,248,215,0)');
        c.fillStyle = mg; c.beginPath(); c.arc(mx - mr * 0.3, my, mr * 1.9, 0, TAU); c.fill();
        c.fillStyle = 'rgba(190,200,230,0.10)'; c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill();        /* faint earthshine on the dark side */
        c.save();
        c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.clip();
        c.beginPath(); c.rect(mx - mr - 4, my - mr - 4, mr * 2 + 8, mr * 2 + 8); c.arc(mx + mr * 0.45, my - mr * 0.15, mr * 0.85, 0, TAU); c.clip('evenodd');
        const mf = c.createLinearGradient(mx - mr, my - mr, mx + mr * 0.3, my + mr);
        mf.addColorStop(0, '#fffbe6'); mf.addColorStop(1, '#e9dfb4');
        c.fillStyle = mf; c.fillRect(mx - mr - 2, my - mr - 2, mr * 2 + 4, mr * 2 + 4);
        c.fillStyle = 'rgba(200,188,140,0.35)'; c.beginPath(); c.arc(mx - mr * 0.6, my + mr * 0.3, mr * 0.12, 0, TAU); c.arc(mx - mr * 0.72, my - mr * 0.2, mr * 0.08, 0, TAU); c.fill();
        c.restore();
        /* a small ringed planet, lit from the upper left */
        const px = vw * 0.14, py = vh * 0.22, pr = mr * 0.45;
        c.strokeStyle = 'rgba(230,200,140,0.75)'; c.lineWidth = Math.max(2, pr * 0.12);
        c.beginPath(); c.ellipse(px, py, pr * 1.7, pr * 0.42, -0.3, Math.PI, TAU); c.stroke();          /* back half of the ring */
        const pg = c.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr);
        pg.addColorStop(0, '#f0b98a'); pg.addColorStop(0.6, '#c9845a'); pg.addColorStop(1, '#8f5536');
        c.fillStyle = pg; c.beginPath(); c.arc(px, py, pr, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(240,214,160,0.9)';
        c.beginPath(); c.ellipse(px, py, pr * 1.7, pr * 0.42, -0.3, 0, Math.PI); c.stroke();             /* front half */
        c.globalAlpha = 1;
      }
    }

    const sunA = computeBands(a).sun;
    if (sunA > 0.02) {
      c.globalAlpha = sunA;
      const sx = vw * 0.72, sy = Math.max(80, vh * 0.28), sr = Math.min(vw, vh) * (0.1 + 0.04 * sunA);
      const sg = c.createRadialGradient(sx, sy, sr * 0.5, sx, sy, sr * 2.6);
      sg.addColorStop(0, 'rgba(255,236,150,0.7)'); sg.addColorStop(0.4, 'rgba(255,190,80,0.28)'); sg.addColorStop(1, 'rgba(255,180,60,0)');
      c.fillStyle = sg; c.beginPath(); c.arc(sx, sy, sr * 2.6, 0, TAU); c.fill();
      const disc = c.createRadialGradient(sx - sr * 0.3, sy - sr * 0.32, sr * 0.1, sx, sy, sr);
      disc.addColorStop(0, '#fffbe0'); disc.addColorStop(0.5, '#ffe680'); disc.addColorStop(1, '#ffc640');
      c.fillStyle = disc; c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill();
      c.globalAlpha = 1;
    }

    /* Distant soft clouds are fine in any sky below space; flying creatures are gated separately. */
    if (a < SPACE_IN0) {
      const ca = 1 - fade01(a, 2900, SPACE_IN0);
      c.globalAlpha = 0.9 * ca;
      const p = col.mid.match(/\d+/g).slice(0, 3).map(Number);
      const under = 'rgba(' + p.map(v => Math.round(v * 0.82 + 40)).join(',') + ',0.85)';     /* underside picks up the sky tint (pink at dusk) */
      const drift = reduceMotion ? 0 : t * 8, m = Math.min(vw, vh);
      softCloudB(c, (vw * 0.45 + drift * 0.35) % (vw + 180) - 90, vh * 0.3, m * 0.022, under);
      softCloudB(c, (vw * 0.2 + drift) % (vw + 180) - 90, vh * 0.18, m * 0.045, under);
      softCloudB(c, (vw * 0.7 + drift * 0.6) % (vw + 180) - 90, vh * 0.12, m * 0.035, under);
      c.globalAlpha = 1;
    }
  }

  function drawFenceAndTree(c) {
    /* called in world space (already transformed) */
    /* soft ground shadows */
    c.fillStyle = 'rgba(30,60,20,0.22)';
    c.beginPath(); c.ellipse(-268, 0, 70, 9, 0, 0, TAU); c.fill();
    const lift = clamp(1 - alt / 140, 0, 1);                       /* the house's shadow fades as it lifts off */
    if (lift > 0.02) { c.fillStyle = 'rgba(30,60,20,' + (0.22 * lift).toFixed(3) + ')'; c.beginPath(); c.ellipse(0, 1, HOUSE_W * (0.62 + 0.3 * (1 - lift)), 8, 0, 0, TAU); c.fill(); }
    /* tree: shaded trunk, three-tone canopy with sunlit tops */
    const tg = c.createLinearGradient(-280, 0, -262, 0); tg.addColorStop(0, '#4f3319'); tg.addColorStop(0.6, '#7a5532'); tg.addColorStop(1, '#5e3f20');
    c.fillStyle = tg; c.beginPath(); c.moveTo(-284, 0); c.lineTo(-279, -92); c.lineTo(-263, -92); c.lineTo(-257, 0); c.closePath(); c.fill();
    const blob = (x, y, rx, ry, rot, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill(); };
    blob(-271, -110, 54, 48, 0, '#2f7a34');
    blob(-250, -100, 40, 36, 0.3, '#3f9a45');
    blob(-290, -96, 36, 32, -0.3, '#55b25a');
    blob(-262, -130, 26, 16, 0.1, 'rgba(140,210,120,0.55)');
    blob(-292, -108, 18, 12, -0.3, 'rgba(160,220,140,0.6)');
    blob(-246, -112, 18, 12, 0.3, 'rgba(160,220,140,0.55)');
    /* fence across the mid-ground: rails with a light top edge, pointed pickets */
    for (const ry of [-28, -14]) {
      c.fillStyle = '#b89a62'; c.fillRect(-420, ry - 2.5, 840, 5);
      c.fillStyle = '#e2cf9f'; c.fillRect(-420, ry - 2.5, 840, 1.6);
    }
    for (let x = -400; x <= 400; x += 36) {
      c.fillStyle = '#c8b07a'; c.beginPath(); c.moveTo(x - 3.5, 0); c.lineTo(x - 3.5, -34); c.lineTo(x, -39); c.lineTo(x + 3.5, -34); c.lineTo(x + 3.5, 0); c.closePath(); c.fill();
      c.fillStyle = '#e6d4a6'; c.fillRect(x - 3.5, -34, 2, 34);
    }
    /* a few flowers: five petals and a center */
    const buds = [[-150, -8, '#ff6fb5'], [-120, -6, '#ffb703'], [160, -7, '#c77dff'], [200, -9, '#ff5b6b'], [-200, -5, '#3d9ef5']];
    for (const f of buds) {
      c.strokeStyle = '#2e7d32'; c.lineWidth = 2; c.beginPath(); c.moveTo(f[0], f[1]); c.quadraticCurveTo(f[0] - 2, f[1] - 6, f[0], f[1] - 11); c.stroke();
      c.fillStyle = '#3f9a45'; c.beginPath(); c.ellipse(f[0] + 3, f[1] - 4, 3.2, 1.6, -0.5, 0, TAU); c.fill();
      c.fillStyle = f[2];
      for (let k = 0; k < 5; k++) { const an = k * TAU / 5 - Math.PI / 2; c.beginPath(); c.arc(f[0] + Math.cos(an) * 3.6, f[1] - 13 + Math.sin(an) * 3.6, 2.8, 0, TAU); c.fill(); }
      c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(f[0], f[1] - 13, 2, 0, TAU); c.fill();
    }
  }

  function drawHouse(c, y, lod) {
    c.save();
    c.translate(0, y);
    const w = HOUSE_W, h = HOUSE_H, r = ROOF, ink = '#5d4037';
    c.lineJoin = 'round'; c.lineCap = 'round';
    /* chimney: brick, lit on the left */
    const cx = w * 0.22 - w / 2;
    const cg = c.createLinearGradient(cx, 0, cx + 16, 0); cg.addColorStop(0, '#b0705a'); cg.addColorStop(1, '#8a4f3c');
    c.fillStyle = cg; c.fillRect(cx, -h - r + 8, 16, 28);
    c.fillStyle = '#5d4037'; c.fillRect(cx - 3, -h - r + 4, 22, 7);
    if (lod >= 2) { c.strokeStyle = 'rgba(70,35,25,0.35)'; c.lineWidth = 1; c.beginPath(); for (const yy of [-h - r + 16, -h - r + 24]) { c.moveTo(cx, yy); c.lineTo(cx + 16, yy); } c.moveTo(cx + 8, -h - r + 11); c.lineTo(cx + 8, -h - r + 16); c.moveTo(cx + 5, -h - r + 16); c.lineTo(cx + 5, -h - r + 24); c.stroke(); }
    /* walls: warm cream with a gentle top-to-bottom light, siding lines */
    const wg = c.createLinearGradient(-w / 2, -h, w / 2, 0); wg.addColorStop(0, '#fff8ea'); wg.addColorStop(1, '#f3dfc0');
    c.fillStyle = wg; c.fillRect(-w / 2, -h, w, h);
    if (lod >= 2) { c.strokeStyle = 'rgba(160,120,80,0.16)'; c.lineWidth = 1; c.beginPath(); for (let yy = -h + 12; yy < -2; yy += 10) { c.moveTo(-w / 2 + 2, yy); c.lineTo(w / 2 - 2, yy); } c.stroke(); }
    /* shade from the roof overhang */
    const sg = c.createLinearGradient(0, -h, 0, -h + 16); sg.addColorStop(0, 'rgba(90,50,30,0.25)'); sg.addColorStop(1, 'rgba(90,50,30,0)');
    c.fillStyle = sg; c.fillRect(-w / 2, -h, w, 16);
    c.strokeStyle = ink; c.lineWidth = 3; c.strokeRect(-w / 2, -h, w, h);
    /* roof: gradient tiles with rows of shingles, lit edge, dark eave */
    c.save();
    c.beginPath(); c.moveTo(-w / 2 - 10, -h); c.lineTo(0, -h - r); c.lineTo(w / 2 + 10, -h); c.closePath();
    const rg = c.createLinearGradient(0, -h - r, 0, -h); rg.addColorStop(0, '#f07a62'); rg.addColorStop(1, '#d24a3a');
    c.fillStyle = rg; c.fill();
    if (lod >= 1) {
      c.clip();
      c.strokeStyle = 'rgba(140,40,30,0.35)'; c.lineWidth = 1.4;
      for (let yy = -h - r + 12, row = 0; yy < -h; yy += 9, row++) {
        c.beginPath(); c.moveTo(-w, yy); c.lineTo(w, yy); c.stroke();
        if (lod >= 2) { c.beginPath(); for (let xx = -w + (row % 2) * 7; xx < w; xx += 14) { c.moveTo(xx, yy - 9); c.lineTo(xx, yy); } c.stroke(); }
      }
      c.fillStyle = 'rgba(255,220,200,0.25)'; c.beginPath(); c.moveTo(0, -h - r); c.lineTo(-w / 2 - 10, -h); c.lineTo(-w / 2 + 6, -h); c.closePath(); c.fill();
    }
    c.restore();
    c.strokeStyle = '#a8352a'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-w / 2 - 10, -h); c.lineTo(0, -h - r); c.lineTo(w / 2 + 10, -h); c.closePath(); c.stroke();
    c.fillStyle = '#8f2e24'; c.fillRect(-w / 2 - 10, -h - 1.5, w + 20, 4);
    if (lod >= 1) {
      /* door: panelled, with a soft top light and a brass knob */
      const dg = c.createLinearGradient(0, -40, 0, 0); dg.addColorStop(0, '#9c5a32'); dg.addColorStop(1, '#7a4222');
      c.fillStyle = dg;
      c.beginPath(); c.roundRect ? (c.roundRect(-12, -40, 24, 40, [8, 8, 0, 0]), c.fill()) : (c.fillRect(-12, -40, 24, 40));
      c.strokeStyle = '#5d3218'; c.lineWidth = 2; c.stroke();
      if (lod >= 2) { c.strokeStyle = 'rgba(60,30,12,0.45)'; c.lineWidth = 1.2; c.strokeRect(-7, -32, 14, 11); c.strokeRect(-7, -17, 14, 12); }
      c.fillStyle = '#ffd166'; c.beginPath(); c.arc(6, -21, 2.4, 0, TAU); c.fill();
      /* windows: sky-blue glass with a diagonal glint, cross bars, sill */
      const win = (x0) => {
        const gg = c.createLinearGradient(x0, -h + 18, x0 + 22, -h + 40); gg.addColorStop(0, '#d4f1ff'); gg.addColorStop(1, '#6cc3f0');
        c.fillStyle = gg; c.fillRect(x0, -h + 18, 22, 22);
        c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.moveTo(x0 + 3, -h + 34); c.lineTo(x0 + 14, -h + 21); c.lineTo(x0 + 18, -h + 21); c.lineTo(x0 + 7, -h + 34); c.closePath(); c.fill();
        c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0 + 11, -h + 18); c.lineTo(x0 + 11, -h + 40); c.moveTo(x0, -h + 29); c.lineTo(x0 + 22, -h + 29); c.stroke();
        c.strokeStyle = ink; c.lineWidth = 2.5; c.strokeRect(x0, -h + 18, 22, 22);
        c.fillStyle = '#8d6e63'; c.fillRect(x0 - 3, -h + 40, 28, 3.5);
      };
      win(-w / 2 + 14); win(w / 2 - 36);
    }
    /* doorstep */
    c.fillStyle = '#a1887f'; c.fillRect(-16, -4, 32, 4);
    c.fillStyle = '#c4aca2'; c.fillRect(-16, -4, 32, 1.4);
    c.restore();
  }

  function drawBalloon(c, p, col, scale, lod, popK) {
    const k = popK == null ? 1 : popK;
    if (k <= 0.02) return;
    c.save();
    c.translate(p.x, p.y); c.scale(k, k);
    const r = p.r;
    if (lod <= 0) {
      c.fillStyle = col.fill; c.beginPath(); c.ellipse(0, 0, r, r * 1.15, 0, 0, TAU); c.fill();
      c.restore(); return;
    }
    /* body: a smooth, slightly pear-shaped balloon with a cached radial light */
    c.save(); c.scale(r, r);
    c.beginPath();
    c.moveTo(0, -1.18);
    c.bezierCurveTo(0.62, -1.18, 1.02, -0.72, 1.0, -0.08);
    c.bezierCurveTo(0.98, 0.52, 0.5, 1.02, 0, 1.14);
    c.bezierCurveTo(-0.5, 1.02, -0.98, 0.52, -1.0, -0.08);
    c.bezierCurveTo(-1.02, -0.72, -0.62, -1.18, 0, -1.18);
    c.closePath();
    c.fillStyle = lod >= 2 ? balloonGrad(c, col) : col.fill; c.fill();
    c.lineWidth = 1.4 / r; c.strokeStyle = col.dark; c.stroke();
    c.restore();
    /* knot */
    c.fillStyle = col.dark;
    c.beginPath(); c.moveTo(-3.2, r * 1.2); c.quadraticCurveTo(0, r * 1.1, 3.2, r * 1.2); c.lineTo(0, r * 1.36); c.closePath(); c.fill();
    if (lod >= 2) {
      c.fillStyle = 'rgba(255,255,255,0.62)';
      c.beginPath(); c.ellipse(-r * 0.38, -r * 0.48, r * 0.16, r * 0.3, -0.55, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.75)';
      c.beginPath(); c.arc(-r * 0.2, -r * 0.82, r * 0.06, 0, TAU); c.fill();
    } else {
      c.fillStyle = col.shine;
      c.beginPath(); c.ellipse(-r * 0.3, -r * 0.35, r * 0.18, r * 0.25, -0.4, 0, TAU); c.fill();
    }
    c.restore();
  }

  function drawStrings(c, hy, n, t, lod) {
    if (n <= 0 || lod <= 0 && n > 40) return;
    const peak = { x: 0, y: hy - HOUSE_H - ROOF + 4 };
    c.save();
    c.strokeStyle = 'rgba(80,60,40,0.65)';
    c.lineWidth = Math.max(0.7, 1.4 / Math.max(cam.scale, 0.15));
    c.lineCap = 'round';
    const max = lod <= 0 ? Math.min(n, 24) : n;
    for (let i = 0; i < max; i++) {
      if (popping && popping.i === i) continue;
      const p = bouquet(i, t);
      const by = hy + p.y;
      c.beginPath(); c.moveTo(peak.x, peak.y); c.quadraticCurveTo((peak.x + p.x) / 2, (peak.y + by) / 2 + 10, p.x, by + p.r * 1.28);
      c.stroke();
    }
    c.restore();
  }

  /* ---------- the banner plane (sky band only, one pass at a time) ---------- */
  const PLANE_SPEED = 70;                                   /* screen px per second */
  const planeScale = (vw, vh) => clamp(Math.min(vh * 0.036, vw * 0.03) / 15, 1.2, 2.8);
  function launchPlane(mid) {
    const ps = planeScale(lastVw, lastVh), cyc = lastVw + 380 * ps;
    planeShow = { pass: planePass++, p: mid ? (lastVw * 0.42 + 190 * ps) / PLANE_SPEED : 0, dur: reduceMotion ? 10 : cyc / PLANE_SPEED };
    if (reduceMotion && mid) planeShow.p = 0;
  }
  function planeGap() { return 60 + evRng() * 30; }
  function resetSky() { skyClock = 0; planeShow = null; planeAt = 15 + evRng() * 15; }
  function updateSky(dtScene) {
    skyClock += dtScene;
    if (skyClock >= planeAt && !planeShow) { launchPlane(false); planeAt = skyClock + planeGap(); }
  }

  /* A small prop plane flying right, towing its banner on a rope. Drawn in "plane units" and scaled up. */
  function drawPlane(c, vw, vh, drift) {
    if (!planeShow) return;
    const ps = planeScale(vw, vh);
    const px = reduceMotion ? vw * 0.42 : planeShow.p * PLANE_SPEED - 190 * ps, py = vh * 0.38;
    const picked = pickBanner(seedVal, planeShow.pass), text = picked.text, key = picked.index;
    lastDrawn.plane = true;
    c.save();
    c.translate(px, py); c.scale(ps, ps);
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.font = '800 15px system-ui,Segoe UI,sans-serif';
    const tw = c.measureText(text).width, bw = tw + 26;
    const bx1 = -34, bx0 = bx1 - bw;
    /* rope and banner (behind the plane) */
    c.strokeStyle = '#6b5a45'; c.lineWidth = 1.3;
    c.beginPath(); c.moveTo(-8, 1); c.quadraticCurveTo(-21, 10, bx1, 10); c.stroke();
    c.fillStyle = '#fff8e7';
    c.fillRect(bx0, -2, bw, 24);
    c.strokeStyle = '#c9a26a'; c.lineWidth = 1.5; c.strokeRect(bx0, -2, bw, 24);
    c.fillStyle = BANNER_RED; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, bx0 + bw / 2, 10.5);
    /* tail: fin and stabilizer */
    c.fillStyle = '#d4202a'; c.strokeStyle = '#8f1219'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(-4, -3); c.lineTo(-11, -19); c.lineTo(1, -19); c.lineTo(9, -4); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#c3cbd9'; c.strokeStyle = '#7c8799';
    c.beginPath(); c.moveTo(-3, 1); c.lineTo(-13, 5); c.lineTo(-4, 6.5); c.lineTo(8, 3); c.closePath(); c.fill(); c.stroke();
    /* fuselage */
    c.fillStyle = '#f6f8fc'; c.strokeStyle = '#7c8799'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(-7, -2.5); c.quadraticCurveTo(14, -12, 36, -6); c.lineTo(41, 0); c.lineTo(36, 6.5); c.quadraticCurveTo(14, 11, -7, 2.5); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#d4202a';
    c.beginPath(); c.moveTo(-6, 0.5); c.quadraticCurveTo(14, 3.4, 38, 1.4); c.lineTo(36, 4.6); c.quadraticCurveTo(14, 8.2, -6, 2.4); c.closePath(); c.fill();
    /* cockpit window and a passenger window */
    c.fillStyle = '#8fd3ff'; c.strokeStyle = '#4f6f8f'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(25, -6.4); c.quadraticCurveTo(31, -7.2, 34, -3.2); c.lineTo(25, -3.2); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.arc(16, -2.6, 2.2, 0, TAU); c.fill(); c.stroke();
    /* wing and strut */
    c.fillStyle = '#e4e9f2'; c.strokeStyle = '#7c8799'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(11, 1.5); c.lineTo(27, 1.5); c.lineTo(20, 15); c.lineTo(4, 15); c.closePath(); c.fill(); c.stroke();
    /* landing gear */
    c.strokeStyle = '#3b4252'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(24, 8); c.lineTo(26, 14); c.moveTo(14, 9); c.lineTo(13, 14); c.stroke();
    c.fillStyle = '#3b4252'; c.beginPath(); c.arc(26, 15.5, 2.4, 0, TAU); c.arc(13, 15.5, 2.4, 0, TAU); c.fill();
    /* nose cone and spinning propeller */
    c.fillStyle = '#d4202a'; c.strokeStyle = '#8f1219'; c.lineWidth = 1;
    c.beginPath(); c.ellipse(41, 0, 3, 5, 0, 0, TAU); c.fill(); c.stroke();
    const blade = reduceMotion ? 10 : 4 + 8 * Math.abs(Math.sin(drift * 38));
    c.fillStyle = 'rgba(70,80,100,0.55)'; c.beginPath(); c.ellipse(45, 0, 1.6, blade, 0, 0, TAU); c.fill();
    c.fillStyle = '#3b4252'; c.beginPath(); c.arc(44.5, 0, 1.8, 0, TAU); c.fill();
    c.restore();
    lastDrawn.banner = { key, text, color: BANNER_RED, pass: planeShow.pass, textPx: tw * ps, bannerPx: bw * ps, fontPx: 15 * ps, x: px, y: py };
  }

  /* Mid-sky only. Positions are decorative in screen space, but we never call this
     unless skyCreatures > 0, so they cannot appear at ground or in space. */
  function drawSkyCreatures(c, vw, vh, t, alpha) {
    if (alpha <= 0.01) return;
    lastDrawn.birds = true;
    c.save();
    c.globalAlpha = alpha;
    const drift = reduceMotion ? 0 : t;
    function bird(x, y, s, flap) {
      c.save(); c.translate(x, y); c.scale(s, s);
      c.strokeStyle = '#2c3a4a'; c.lineWidth = 2.4; c.lineCap = 'round';
      const w = reduceMotion ? 0.5 : (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(flap)));
      c.beginPath(); c.moveTo(-10, 0); c.quadraticCurveTo(-5, -8 * w, 0, 0); c.quadraticCurveTo(5, -8 * w, 10, 0); c.stroke();
      c.restore();
    }
    const path = (base, speed, y, s) => {
      const x = ((base + drift * speed) % (vw + 160)) - 80;
      bird(x, y, s, drift * 8 + base);
    };
    path(40, 28, vh * 0.28, 1.6);
    path(260, 22, vh * 0.22, 1.25);
    path(520, 32, vh * 0.34, 1.4);
    path(800, 18, vh * 0.18, 1.15);

    drawPlane(c, vw, vh, drift);
    c.restore();
  }

  /* Space only. The UFO is always out here. The shooting star and the alien are one-off events that
     the scene clock schedules (see updateSpace), drawn only while they are running. */
  function drawSpaceCritters(c, vw, vh, t, alpha) {
    if (alpha <= 0.01) return;
    lastDrawn.ufo = true;
    c.save();
    c.globalAlpha = alpha;
    if (ssShow) {
      /* a bright head with a long tail that thins out and fades, streaking down and to the left */
      const k = ssShow.p / ssShow.dur, fade = Math.sin(Math.PI * k);
      const hx = vw * (ssShow.x0 - k * 0.5), hy = vh * (ssShow.y0 + k * 0.3);
      const ux = 0.93, uy = -0.37, nx = 0.37, ny = 0.93;       /* tail direction and its normal */
      const len = clamp(vw * 0.22, 150, 340), w0 = clamp(vw * 0.005, 4, 8);
      lastDrawn.shootingStar = true;
      c.save();
      c.globalAlpha = alpha * fade;
      const tx = hx + ux * len, ty = hy + uy * len;
      const g = c.createLinearGradient(hx, hy, tx, ty);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.35, 'rgba(190,220,255,0.5)'); g.addColorStop(1, 'rgba(150,190,255,0)');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(hx + nx * w0, hy + ny * w0);
      c.quadraticCurveTo(hx + ux * len * 0.5 + nx * w0 * 0.55, hy + uy * len * 0.5 + ny * w0 * 0.55, tx, ty);
      c.quadraticCurveTo(hx + ux * len * 0.5 - nx * w0 * 0.55, hy + uy * len * 0.5 - ny * w0 * 0.55, hx - nx * w0, hy - ny * w0);
      c.closePath(); c.fill();
      const g2 = c.createLinearGradient(hx, hy, hx + ux * len * 0.45, hy + uy * len * 0.45);
      g2.addColorStop(0, 'rgba(255,255,255,0.95)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
      c.strokeStyle = g2; c.lineWidth = w0 * 0.7; c.lineCap = 'round';
      c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + ux * len * 0.45, hy + uy * len * 0.45); c.stroke();
      const hg = c.createRadialGradient(hx, hy, 0, hx, hy, w0 * 4.5);
      hg.addColorStop(0, 'rgba(255,255,255,1)'); hg.addColorStop(0.4, 'rgba(220,235,255,0.55)'); hg.addColorStop(1, 'rgba(200,220,255,0)');
      c.fillStyle = hg; c.beginPath(); c.arc(hx, hy, w0 * 4.5, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(hx, hy, w0 * 0.95, 0, TAU); c.fill();
      c.restore();
    }
    /* UFO */
    const ux = vw * 0.22 + (reduceMotion ? 0 : Math.sin(t * 0.6) * vw * 0.04);
    const uy = vh * 0.28;
    c.fillStyle = '#9aa7c2';
    c.beginPath(); c.ellipse(ux, uy, 28, 10, 0, 0, TAU); c.fill();
    c.fillStyle = '#b6f0c0';
    c.beginPath(); c.ellipse(ux, uy - 8, 14, 10, 0, Math.PI, TAU); c.fill();
    c.fillStyle = '#ffe566';
    for (let i = -2; i <= 2; i++) { c.beginPath(); c.arc(ux + i * 8, uy + 2, 2, 0, TAU); c.fill(); }

    /* little alien floating by (only once the house has been in space long enough) */
    if (alienShow) {
      const k = alienShow.p / alienShow.dur;
      const ax = vw * (alienShow.dir > 0 ? -0.05 + k * 1.1 : 1.05 - k * 1.1);
      const ay = vh * alienShow.y + (reduceMotion ? 0 : Math.sin(t * 1.4) * 8);
      lastDrawn.alien = true;
      c.fillStyle = '#7ad16a';
      c.beginPath(); c.ellipse(ax, ay, 15, 21, 0, 0, TAU); c.fill();
      c.beginPath(); c.arc(ax - 13, ay - 18, 6, 0, TAU); c.fill();
      c.beginPath(); c.arc(ax + 13, ay - 18, 6, 0, TAU); c.fill();
      c.fillStyle = '#1a2a10';
      c.beginPath(); c.arc(ax - 6, ay - 3, 3.3, 0, TAU); c.fill();
      c.beginPath(); c.arc(ax + 6, ay - 3, 3.3, 0, TAU); c.fill();
    }
    c.restore();
  }

  /* Scene-time clock for space events. dtScene is quiet seconds scaled by ?speed. Runs only while the house is in space;
     leaving space clears the clock and any event in progress. */
  function leaveSpace() { spaceClock = 0; ssAt = nextGap(0); alienAt = ALIEN_FIRST; ssShow = null; alienShow = null; }
  function nextGap(from) { return from + 120 + evRng() * 60; }       /* a shooting star every 2 to 3 minutes */
  function updateSpace(dtScene) {
    spaceClock += dtScene;
    if (spaceClock >= ssAt && !ssShow) {
      ssShow = { p: 0, dur: 2.2, x0: 0.9 + evRng() * 0.2, y0: 0.05 + evRng() * 0.14 };
      ssAt = nextGap(spaceClock);
    }
    if (spaceClock >= alienAt && !alienShow) {
      alienShow = { p: 0, dur: 14, dir: evRng() < 0.5 ? 1 : -1, y: 0.42 + evRng() * 0.25 };
      alienAt = spaceClock + 60 + evRng() * 60;
    }
  }
  function tickEvents(dt) {
    if (ssShow) { ssShow.p += dt; if (ssShow.p >= ssShow.dur) ssShow = null; }
    if (alienShow) { alienShow.p += dt; if (alienShow.p >= alienShow.dur) alienShow = null; }
    if (planeShow) { planeShow.p += dt; if (planeShow.p >= planeShow.dur) planeShow = null; }
  }

  function drawPuffs(c, hy) {
    if (!puffs.length) return;
    c.save();
    for (const p of puffs) {
      const k = 1 - p.age / p.life;
      if (k <= 0) continue;
      c.globalAlpha = k * 0.8;
      c.fillStyle = p.col;
      c.beginPath(); c.arc(p.x, p.y + hy, p.r * (0.6 + (1 - k) * 1.8), 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    c.restore();
  }

  function spawnPuff(i, hy) {
    const p = bouquet(i, tAbs);
    const col = balloons[i] ? balloons[i].col.fill : '#fff';
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * TAU + rng() * 0.4;
      const sp = 18 + rng() * 28;
      puffs.push({ x: p.x, y: p.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: 4 + rng() * 5, col, age: 0, life: 0.35 + rng() * 0.2 });
    }
  }

  function lodFor(px) {
    if (px >= 16) return 2;
    if (px >= 7) return 1;
    return 0;
  }

  /* The bottom bar shows only how many balloons are up. */
  function drawHud(c, vw, vh) {
    const n = balloons.length;
    const label = n + (n === 1 ? ' balloon' : ' balloons');
    lastDrawn.hud = label;
    const size = Math.max(22, Math.min(42, vw * 0.028, vh * 0.05));
    c.save();
    c.font = '800 ' + size + 'px system-ui,Segoe UI,sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const x = vw / 2, y = vh - Math.max(36, vh * 0.055);
    /* dark pill so the count reads on pale horizon, sunset and space alike */
    const w = c.measureText(label).width + size * 1.4, h = size * 1.55, rr = h / 2;
    c.fillStyle = 'rgba(18,22,48,0.55)';
    c.beginPath(); c.moveTo(x - w / 2 + rr, y - h / 2); c.arcTo(x + w / 2, y - h / 2, x + w / 2, y + h / 2, rr); c.arcTo(x + w / 2, y + h / 2, x - w / 2, y + h / 2, rr);
    c.arcTo(x - w / 2, y + h / 2, x - w / 2, y - h / 2, rr); c.arcTo(x - w / 2, y - h / 2, x + w / 2, y - h / 2, rr); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.fillText(label, x, y + size * 0.03);
    c.restore();
  }

  function startPop(i) {
    if (popping || i < 0 || i >= balloons.length) return;
    popping = { i, t: 0, dur: reduceMotion ? 0.08 : 0.38 };
    spawnPuff(i, 0);
  }

  function finishPop() {
    const i = popping ? popping.i : balloons.length - 1;
    if (i >= 0 && i < balloons.length) balloons.splice(i, 1);
    popping = null;
    popWait = reduceMotion ? 0 : 0.28;
  }

  function visibility() {
    const vw = lastVw, vh = lastVh, n = balloons.length, hy = houseY();
    const boxes = [];
    for (let i = 0; i < n; i++) {
      const p = bouquet(i, tAbs);
      const s = toScreen(p.x, hy + p.y);
      const r = p.r * cam.scale;
      boxes.push({ x: s.x, y: s.y, r, on: s.x - r >= -4 && s.x + r <= vw + 4 && s.y - r >= -4 && s.y + r <= vh + 4 });
    }
    const hs = toScreen(0, hy);
    const houseOn = hs.y - HOUSE_H * cam.scale >= -8 && hs.y <= vh + 8;
    const all = (n === 0 ? houseOn : boxes.every(b => b.on)) && houseOn;
    return { count: n, scale: cam.scale, all, boxes, houseOn, house: hs };
  }

  let panel = null, editorRoot = null, bannerBtn = null, bannerMsg = '';
  const Balloons = window.Balloons = {
    S: L, DEFAULTS,
    stats() {
      const vis = visibility();
      const b = computeBands();
      return {
        count: balloons.length, popping: !!popping, popWait, best: L.best, interval: L.interval,
        addT, mode: lastMode, altitude: alt, targetAltitude: targetAlt(), spaceClock, banners: bannerList(), bannersSaved: L.banners.slice(), bannerShown: lastDrawn.banner,
        planeActive: !!planeShow, skyClock, hud: lastDrawn.hud || '', shootingStarActive: !!ssShow, alienActive: !!alienShow,
        stage: b.stage, scale: cam.scale, allVisible: vis.all, seed: seedVal
      };
    },
    bands() { return computeBands(); },
    bannerFor(pass, seed) { return pickBanner(seed == null ? seedVal : seed, pass).text; },
    bannerPick(pass, seed) { return pickBanner(seed == null ? seedVal : seed, pass); },
    constants: { GROUND_MAX, SKY_END, SUN_END, SPACE_IN0, ALIEN_FIRST, BANNER_RED, BANNER_MAX, BANNER_LIMIT, DEFAULT_BANNERS },
    cleanBannerInput, bannerBlocked, displayBanner,
    blockWords: BANNER_BLOCK.slice(),               // read-only copy: Unit Library's "Create your own unit" checks its text against the same list
    altitudeFor: altitudeOf,
    visibility,
    reset() { resetHouse(0); lastMode = 'idle'; previewed = false; snapCam(lastVw, lastVh, 0); },
    startOver() { resetHouse(0); if (lastMode === 'idle') previewed = false; snapCam(lastVw, lastVh, 0); if (this._redrawPanel) this._redrawPanel(); },
    setCount(n) {
      n = Math.max(0, Math.round(+n || 0));
      puffs = []; popping = null; popWait = 0; addT = 0; needQuiet = false; driftFrac = 0; leaveSpace(); resetSky(); planePass = 0; previewed = true;
      if (lastMode === 'idle' && window.App && App.running) lastMode = 'listening';
      balloons = []; for (let i = 0; i < n; i++) balloons.push(fresh(i));
      noteBest(n); alt = altitudeOf(n); snapCam(lastVw, lastVh, n); lastDrawn = blankDrawn();
      return n;
    },
    set(k, v) {
      if (k === 'interval') L.interval = clamp(Math.round(+v || 60), MIN_I, MAX_I);
      else if (k === 'best') L.best = Math.max(0, Math.round(+v || 0));
      else if (k === 'plane') { if (v === 'now') launchPlane(true); else if (v === 'off') planeShow = null; }
      else if (k === 'banners') L.banners = readBanners(v);
      else if (k === 'seed') { reseed(v); }
      else if (k === 'pace') {
        const n = +v;
        L.interval = clamp(Math.round(n >= 15 ? n : n * 60), MIN_I, MAX_I);
      }
      save(); refreshBannerUi(false);
    },
    setBannerText(i, raw) {
      i = Math.round(+i);
      if (i < 0 || i >= L.banners.length) return { ok: false, reason: 'That banner is not on the list.' };
      const t = cleanBannerInput(raw);
      if (t && bannerBlocked(t)) return { ok: false, reason: 'Please use classroom-friendly words.' };
      L.banners[i] = t;
      save(); refreshBannerUi(false);
      return { ok: true, text: displayBanner(t, i), saved: t };
    },
    addBanner(raw) {
      if (L.banners.length >= BANNER_LIMIT) return { ok: false, reason: 'You can have 3 banners at most.' };
      const t = raw == null ? '' : cleanBannerInput(raw);
      if (t && bannerBlocked(t)) return { ok: false, reason: 'Please use classroom-friendly words.' };
      L.banners.push(t);
      save(); refreshBannerUi(true);
      return { ok: true, text: displayBanner(t, L.banners.length - 1), saved: t };
    },
    removeBanner(i) {
      i = Math.round(+i);
      if (L.banners.length <= 1) return { ok: false, reason: 'Keep at least one banner.' };
      if (i < 0 || i >= L.banners.length) return { ok: false, reason: 'That banner is not on the list.' };
      L.banners.splice(i, 1);
      save(); refreshBannerUi(true);
      return { ok: true };
    },
    resetBanners() {
      L.banners = DEFAULT_BANNERS.slice();
      save(); refreshBannerUi(true);
      return { ok: true, banners: bannerList() };
    },
    update(dt, loud, sp, mode) {
      dt = Math.min(Math.max(0, dt || 0), 0.2);
      const spd = clamp(sp || 1, 1, 200);
      tAbs += dt;
      mode = mode || 'listening';
      /* Reset only when a new session starts (idle, or the first frame). Resuming from pause must keep the balloons. */
      if (mode === 'listening' && lastMode !== 'listening' && lastMode !== 'paused') { resetHouse(0); previewed = false; cam.snapped = false; }
      lastMode = mode;
      tickEvents(dt);
      if (alt < SPACE_IN0 && (spaceClock || ssShow || alienShow)) leaveSpace();
      if (computeBands().skyCreatures <= 0.01 && (skyClock || planeShow)) resetSky();
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]; p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.age >= p.life) puffs.splice(i, 1);
      }
      const easeAlt = () => {
        const target = targetAlt();
        if (reduceMotion) { alt = target; return; }
        const tau = target < alt ? 0.55 : 0.7;
        alt += (target - alt) * (1 - Math.exp(-Math.max(0, dt) / tau));
      };
      if (mode === 'idle') {
        if (!previewed) { resetHouse(1); previewed = true; snapCam(lastVw, lastVh, 1); }
        else { easeAlt(); tickCam(dt, lastVw, lastVh); }
        return;
      }
      if (mode === 'paused') { easeAlt(); tickCam(dt, lastVw, lastVh); return; }

      if (popping) {
        popping.t += dt;
        if (popping.t >= popping.dur) finishPop();
        easeAlt(); tickCam(dt, lastVw, lastVh); return;
      }
      if (popWait > 0) popWait -= dt;

      if (needQuiet) { if (!loud) needQuiet = false; else { easeAlt(); tickCam(dt, lastVw, lastVh); return; } }

      if (loud) {
        driftFrac = 0;
        if (balloons.length && popWait <= 0) startPop(balloons.length - 1);
        if (!balloons.length && !popping) { needQuiet = true; addT = 0; }
        easeAlt(); tickCam(dt, lastVw, lastVh); return;
      }

      addT += dt * spd;
      const iv = L.interval;
      let added = 0;
      while (addT >= iv && added < 40) { balloons.push(fresh(balloons.length)); addT -= iv; added++; noteBest(balloons.length); }
      driftFrac = addT / iv;
      if (alt >= SPACE_IN0) updateSpace(dt * spd);
      if (computeBands().skyCreatures > 0.5) updateSky(dt * spd);
      easeAlt();
      if (added >= 8) snapCam(lastVw, lastVh, balloons.length);
      else tickCam(dt, lastVw, lastVh);
    },
    draw(c, t, vw, vh) {
      ensureBannerBtn();
      vw = vw || 1920; vh = vh || 1080;
      const dtDraw = lastDrawT ? Math.min(0.1, Math.max(0, t - lastDrawT)) : 1 / 60;
      lastDrawT = t; lastVw = vw; lastVh = vh;
      if (lastMode === 'idle' || lastMode === 'paused') tickCam(dtDraw, vw, vh);
      lastDrawn = blankDrawn();
      const b = computeBands();
      const hy = houseY();
      c.save();
      drawSky(c, vw, vh, alt, t);
      /* Ground fill in screen space so the horizon always meets the bottom. */
      const gy = toScreen(0, 0).y;
      if (gy < vh + 80 && alt < SPACE_IN0) {
        c.globalAlpha = 1 - fade01(alt, 2200, 3600);
        drawGroundBand(c, vw, vh, gy);
        c.globalAlpha = 1;
      }
      c.save();
      c.translate(cam.ox, cam.oy); c.scale(cam.scale, cam.scale);
      if (alt < 800) drawFenceAndTree(c);
      const lod = lodFor(22 * cam.scale);
      drawStrings(c, hy, balloons.length, t, lod);
      drawHouse(c, hy, lod);
      for (let i = 0; i < balloons.length; i++) {
        const popK = (popping && popping.i === i) ? Math.max(0, 1 - popping.t / popping.dur) : 1;
        if (popK <= 0.02) continue;
        const p = bouquet(i, t);
        drawBalloon(c, { x: p.x, y: hy + p.y, r: p.r }, balloons[i].col, cam.scale, lodFor(p.r * cam.scale), popK);
      }
      drawPuffs(c, hy);
      c.restore();
      /* Mid-air and space touches are strictly gated by band alpha. */
      if (b.skyCreatures > 0.01) drawSkyCreatures(c, vw, vh, t, b.skyCreatures);
      if (b.spaceCritters > 0.01) drawSpaceCritters(c, vw, vh, t, b.spaceCritters);
      drawHud(c, vw, vh);
      const canvas = document.getElementById('cv');
      if (canvas && window.App && App.funId === 'balloons') {
        const n = balloons.length;
        canvas.setAttribute('aria-label', 'Balloon House, ' + n + (n === 1 ? ' balloon' : ' balloons') + ', ' + b.stage);
      }
      c.restore();
    },
    openPanel() {
      if (panel && panel.isConnected) return;
      const el = UI.el, t = (k) => I18N.t(k);
      const root = document.getElementById('app');
      panel = el('aside', { id: 'balloonPanel', role: 'dialog', 'aria-label': t('bhSettings') });
      root.append(panel); draw();
      function draw() {
        if (!panel) return;
        const st = panel.querySelector('.lp-body') ? panel.querySelector('.lp-body').scrollTop : 0;
        panel.textContent = '';
        const slider = el('label', { class: 'lp-slide' },
          el('span', { text: 'Add a balloon every' }),
          el('input', { type: 'range', id: 'bh_interval', min: String(MIN_I), max: String(MAX_I), step: '5', value: String(L.interval), oninput: e => Balloons.set('interval', e.target.value) }),
          el('output', { id: 'bh_intervalOut', text: fmtSec(L.interval) }));
        panel.append(
          el('div', { class: 'lp-head' }, el('h2', { text: '🎈 ' + t('bhSettings') }), el('button', { class: 'lp-x', 'aria-label': t('close'), onclick: () => Balloons.closePanel() }, '×')),
          el('div', { class: 'lp-body' },
            el('p', { class: 'lp-note', text: 'While the room stays under the noise limit, a new balloon ties onto the house on this timer and the house lifts. There is no limit — the view zooms out so you can still see the whole bunch. If the meter goes over, balloons pop one at a time and the house sinks back. Quiet again adds balloons from however many are left.' }),
            slider,
            el('div', { class: 'lp-fieldset', id: 'bh_banner' },
              el('h3', { text: 'Banners on the plane' }),
              el('p', { class: 'lp-note', id: 'bh_bannerList', text: bannerSummary() }),
              el('button', { type: 'button', class: 'lp-reset', id: 'bh_editBanners', 'data-ma-edit': 'edit-qt-banners', 'data-ma-edit-badge': 'no', onclick: () => Balloons.openEditor() }, 'Edit banner text')),
            el('button', { type: 'button', class: 'lp-reset', id: 'bhStartOver', 'aria-label': 'Start over: send the house back to the ground with no balloons', onclick: () => Balloons.startOver() }, 'Start over'),
            el('button', { class: 'lp-reset', onclick: () => { L.interval = DEFAULTS.interval; save(); draw(); } }, 'Back to 1 minute')));
        panel.querySelector('.lp-body').scrollTop = st;
      }
      Balloons._redrawPanel = draw;
    },
    closePanel() { if (panel) { panel.remove(); panel = null; } Balloons._redrawPanel = null; },
    openEditor() { openBannerEditor(); },
    closeEditor() { closeBannerEditor(); }
  };

  /* URL shortcuts for this scene: ?pace= (seconds if 15+, otherwise minutes) and ?seed=. */
  if (params.get('pace')) Balloons.set('pace', params.get('pace'));
  if (params.get('seed')) Balloons.set('seed', params.get('seed'));

  leaveSpace(); resetSky();

  function bannerSummary() {
    return 'The plane flies: ' + bannerList().map(t => '"' + t + '"').join(', ') + '. Up to 3 banners. A new pass picks one at random.';
  }
  function refreshBannerUi(rebuildEditor) {
    if (Balloons._redrawPanel) Balloons._redrawPanel();
    const list = document.getElementById('bh_bannerList');
    if (list) list.textContent = bannerSummary();
    const add = document.getElementById('bhBannerAdd');
    if (add) add.disabled = L.banners.length >= BANNER_LIMIT;
    if (rebuildEditor) drawBannerEditor();
  }
  function ensureBannerBtn() {
    const root = document.getElementById('app');
    if (!root) return;
    const el = UI.el;
    if (!bannerBtn) {
      bannerBtn = el('button', { type: 'button', id: 'bhBannerBtn', 'data-ma-edit': 'edit-qt-banners', 'data-ma-edit-badge': 'no', class: 'bh-banner-btn', 'aria-label': 'Edit banner text', 'aria-haspopup': 'dialog', onclick: () => Balloons.openEditor() },
        el('span', { class: 'bh-banner-btn-icon', 'aria-hidden': 'true', text: '\u270e' }),
        el('span', { class: 'bh-banner-btn-lbl', text: 'Banners' }));
      root.append(bannerBtn);
    }
    const on = !!(window.App && App.funId === 'balloons');
    bannerBtn.hidden = !on;
    if (!on) closeBannerEditor();
    else placeBannerBtn();
  }
  function placeBannerBtn() {
    if (!bannerBtn || bannerBtn.hidden) return;
    const gap = 8;
    let y = gap;
    const tb = document.getElementById('topbar');
    if (tb && getComputedStyle(tb).display !== 'none') y = Math.max(y, Math.ceil(tb.getBoundingClientRect().bottom) + gap);
    const sim = document.getElementById('simPanel');
    if (sim && !sim.hidden && getComputedStyle(sim).display !== 'none') y = Math.max(y, Math.ceil(sim.getBoundingClientRect().bottom) + gap);
    bannerBtn.style.top = y + 'px';
  }
  function closeBannerEditor() {
    if (editorRoot) { editorRoot.remove(); editorRoot = null; }
    bannerMsg = '';
    Balloons._redrawEditor = null;
    if (bannerBtn) bannerBtn.setAttribute('aria-expanded', 'false');
  }
  function openBannerEditor() {
    if (window.Store && Store.editBlocked && Store.editBlocked(true, 'edit-qt-banners')) return;   /* switch edit-qt-banners */
    const el = UI.el;
    const root = document.getElementById('app');
    if (!root) return;
    if (editorRoot && editorRoot.isConnected) { drawBannerEditor(); focusBannerEditor(); return; }
    editorRoot = el('div', { id: 'bhBannerScrim', class: 'bh-banner-scrim', onpointerdown: e => { if (e.target === editorRoot) Balloons.closeEditor(); } });
    root.append(editorRoot);
    if (bannerBtn) bannerBtn.setAttribute('aria-expanded', 'true');
    drawBannerEditor();
    focusBannerEditor();
  }
  function focusBannerEditor() {
    const box = editorRoot && editorRoot.querySelector('#bhBannerEditor');
    const first = box && box.querySelector('input,button');
    if (first) first.focus();
  }
  function focusableInEditor() {
    if (!editorRoot) return [];
    return [...editorRoot.querySelectorAll('button,input')].filter(x => !x.disabled && !x.hidden && x.getClientRects().length);
  }
  function drawBannerEditor() {
    if (!editorRoot || !editorRoot.isConnected) return;
    const el = UI.el;
    const keep = document.activeElement && document.activeElement.id;
    editorRoot.textContent = '';
    const rows = L.banners.map((stored, i) => {
      const inp = el('input', { type: 'text', id: 'bh_banner_' + i, class: 'bh-banner-input', maxlength: String(BANNER_MAX), 'aria-label': 'Banner ' + (i + 1) + ' text', autocomplete: 'off' });
      inp.value = stored;
      inp.addEventListener('input', () => {
        const before = L.banners[i];
        const r = Balloons.setBannerText(i, inp.value);
        const msg = document.getElementById('bhBannerMsg');
        if (!r.ok) {
          bannerMsg = r.reason;
          inp.value = before;
        } else {
          bannerMsg = '';
          if (inp.value !== r.saved && inp.value.trim() !== r.saved) inp.value = r.saved;
        }
        if (msg) msg.textContent = bannerMsg;
      });
      const rm = el('button', { type: 'button', class: 'bh-banner-remove', id: 'bh_banner_rm_' + i, 'aria-label': 'Remove banner ' + (i + 1), onclick: () => { bannerMsg = ''; Balloons.removeBanner(i); }, text: 'Remove' });
      rm.disabled = L.banners.length <= 1;
      const hint = (!cleanBannerInput(stored)) ? el('p', { class: 'bh-banner-hint', text: 'The plane will show: ' + displayBanner(stored, i) }) : null;
      return el('div', { class: 'bh-banner-row' },
        el('label', { class: 'bh-banner-lab', for: 'bh_banner_' + i, text: 'Banner ' + (i + 1) }),
        el('div', { class: 'bh-banner-row-ctrl' }, inp, rm),
        hint);
    });
    const add = el('button', { type: 'button', class: 'bh-banner-add', id: 'bhBannerAdd', onclick: () => { bannerMsg = ''; Balloons.addBanner(''); }, text: 'Add a banner' });
    add.disabled = L.banners.length >= BANNER_LIMIT;
    const dlg = el('div', { id: 'bhBannerEditor', class: 'bh-banner-editor', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bhBannerTitle', tabindex: '-1' },
      el('div', { class: 'bh-banner-head' },
        el('h2', { id: 'bhBannerTitle', text: 'Banner text' }),
        el('button', { type: 'button', class: 'bh-banner-x', id: 'bhBannerClose', 'aria-label': 'Close banner editor', onclick: () => Balloons.closeEditor(), text: '\u00d7' })),
      el('p', { class: 'bh-banner-note', text: 'The plane tows one of these each pass, when the house is up in the sky. You can have up to 3. Each can be 24 characters.' }),
      ...rows,
      el('p', { class: 'bh-banner-msg', id: 'bhBannerMsg', role: 'status', 'aria-live': 'polite', text: bannerMsg || (L.banners.length >= BANNER_LIMIT ? '3 banners is the maximum.' : '') }),
      el('div', { class: 'bh-banner-actions' },
        add,
        el('button', { type: 'button', class: 'bh-banner-reset', id: 'bhBannerReset', onclick: () => { bannerMsg = ''; Balloons.resetBanners(); }, text: 'Reset to defaults' })));
    editorRoot.append(dlg);
    if (keep) {
      const again = document.getElementById(keep);
      if (again) { const v = again.value; again.focus(); if (typeof again.setSelectionRange === 'function') again.setSelectionRange(v.length, v.length); }
    }
  }

  Balloons.placeChrome = placeBannerBtn;
  window.addEventListener('resize', placeBannerBtn);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && editorRoot && editorRoot.isConnected) { e.stopPropagation(); Balloons.closeEditor(); return; }
    if (e.key === 'Tab' && editorRoot && editorRoot.isConnected) {
      const els = focusableInEditor();
      if (!els.length) return;
      const i = els.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); els[els.length - 1].focus(); }
      else if (!e.shiftKey && (i === els.length - 1 || i < 0)) { e.preventDefault(); els[0].focus(); }
    }
    if (e.key === 'Escape' && panel && panel.isConnected) Balloons.closePanel();
  });

  const SVG_BH = '<svg viewBox="0 0 200 160" aria-hidden="true" focusable="false"><rect x="70" y="88" width="60" height="44" rx="4" fill="#fff3e0" stroke="#fff" stroke-width="4"/><path d="M64 88L100 52L136 88Z" fill="#e85d4c" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><rect x="92" y="108" width="16" height="24" fill="#8d4e2a"/><circle cx="78" cy="44" r="14" fill="#ff5b6b"/><circle cx="100" cy="30" r="14" fill="#ffb703"/><circle cx="122" cy="44" r="14" fill="#3d9ef5"/><path d="M100 72L78 56M100 72L100 44M100 72L122 56" stroke="#fff" stroke-width="2.5" fill="none"/></svg>';
  if (window.Hub && !Hub.has('fun', 'balloons')) {
    Hub.register('fun', { id: 'balloons', name: () => I18N.t('bhName'), blurb: () => I18N.t('bhBlurb'), icon: SVG_BH, open() { App.openFun('balloons'); } });
  }
})();

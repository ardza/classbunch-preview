/* Fun scene: Monkey Chain. Original canvas art (not a licensed toy). One monkey starts hanging from a branch.
   Every minute (the teacher can change this) another monkey links on, hand to the feet above. There is no cap:
   the tree grows and the camera zooms out so the whole chain stays on screen, even at hundreds of monkeys.
   If the room gets louder than the limit, they all fall and it starts over with one.
   Settings are saved in localStorage (qw:monkeys), and to the account when the teacher is signed in. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TAU = Math.PI * 2;
  const KEY = 'qw:monkeys';
  const DEFAULTS = { interval: 60 };
  const MIN_I = 15, MAX_I = 300;
  const UNIT = 100;                 // world length of one hanging monkey (hands at 0, feet at UNIT)
  const TOP_UI = 86, BOT_UI = 78;   // screen margins so the chain sits below the top bar and above the count
  /* Canvas rotate(ang) maps local (0, len) — +y down — to (-sin(ang)*len, cos(ang)*len).
     Every pose, visibility, and stroke must use this so hands stay pinned to the feet above. */
  function along(ang, len) { return { x: -Math.sin(ang) * len, y: Math.cos(ang) * len }; }
  function footOf(p, len) { const d = along(p.ang, len == null ? UNIT : len); return { x: p.x + d.x, y: p.y + d.y }; }
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  Object.assign(I18N.dicts.en, {
    mkName: 'Monkey Chain',
    mkBlurb: 'Monkeys link up while the room is quiet. Get loud and they all fall down.',
    mkSub: 'It starts with one monkey hanging on. Every minute (you can change this) another one links on. If the noise goes over the limit, they all fall and it starts over. The tree grows so the whole chain stays in view.',
    mkSettings: 'Chain settings'
  });
  Object.assign(I18N.dicts.es, { mkName: 'Cadena de monos', mkBlurb: 'Los monos se enlazan si el salón está en silencio. Si hay ruido, se caen.', mkSettings: 'Configuración de la cadena' });
  Object.assign(I18N.dicts.fr, { mkName: 'Chaîne de singes', mkBlurb: 'Les singes s’accrochent tant que la classe est calme. Trop de bruit, et ils tombent.', mkSettings: 'Réglages de la chaîne' });

  function load() {
    let o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    return { interval: clamp(Math.round(+o.interval || DEFAULTS.interval), MIN_I, MAX_I), best: Math.max(0, Math.round(+o.best || 0)) };
  }
  const L = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ interval: L.interval, best: L.best })); } catch (e) {} }

  /* A close family of warm browns so the chain looks like one troop, not mixed toys. */
  const PALS = [
    { fur: '#c47a3a', dark: '#8a4a1c', belly: '#f0c890', face: '#f6deb4' },
    { fur: '#b8622e', dark: '#7a3816', belly: '#e8b878', face: '#f2d2a4' },
    { fur: '#a86c38', dark: '#6d4020', belly: '#e8c090', face: '#f0d4b0' },
    { fur: '#d08c42', dark: '#9a5a1c', belly: '#f3d4a0', face: '#f7e2bc' },
    { fur: '#b87048', dark: '#7a4024', belly: '#e8bc98', face: '#f3d8c0' }
  ];

  let hanging = [], falling = [], addT = 0, lastMode = 'idle', needQuiet = false, tAbs = 0, nextId = 1, previewed = false, fallAge = 0;
  let lastVw = 1920, lastVh = 1080, lastDrawT = 0;
  const cam = { scale: 1, ox: 0, oy: 0, snapped: false };

  function fresh(born) { return { id: nextId++, pal: PALS[(nextId - 2) % PALS.length], born: born != null ? born : tAbs }; }
  function noteBest(n) { if (n > L.best) { L.best = n; save(); } }

  function resetChain(n) {
    hanging = []; falling = []; addT = 0; needQuiet = false; fallAge = 0;
    for (let i = 0; i < (n || 1); i++) hanging.push(fresh(tAbs - 2));
    noteBest(hanging.length);
  }
  resetChain(1);

  function fmtSec(s) {
    s = Math.round(s);
    if (s < 60) return s + (s === 1 ? ' second' : ' seconds');
    const m = Math.floor(s / 60), r = s % 60;
    if (!r) return m + (m === 1 ? ' minute' : ' minutes');
    return m + (m === 1 ? ' minute ' : ' minutes ') + r + (r === 1 ? ' second' : ' seconds');
  }

  /* ---------- world + camera ---------- */
  function worldOf(n) {
    n = Math.max(1, n);
    const hookX = 90, hookY = 230, groundClear = 150;
    return { hookX, hookY, groundY: hookY + n * UNIT + groundClear, trunkX: -300, n, unit: UNIT, top: 0 };
  }

  function targetCam(vw, vh, n) {
    const W = worldOf(n || Math.max(hanging.length, falling.length, 1));
    const viewH = Math.max(120, vh - TOP_UI - BOT_UI);
    const contentH = W.groundY + 80;
    const scale = viewH / contentH;
    /* Frame the trunk on the left and the hanging chain to its right. */
    const midX = (W.trunkX + W.hookX) * 0.5 + 40;
    const ox = vw * 0.5 - midX * scale;
    const oy = TOP_UI - W.top * scale;
    return { scale, ox, oy, W };
  }

  function snapCam(vw, vh, n) {
    const t = targetCam(vw || lastVw, vh || lastVh, n);
    cam.scale = t.scale; cam.ox = t.ox; cam.oy = t.oy; cam.snapped = true;
    return t;
  }

  function tickCam(dt, vw, vh) {
    const t = targetCam(vw, vh);
    if (cam.snapped || reduceMotion) { cam.scale = t.scale; cam.ox = t.ox; cam.oy = t.oy; cam.snapped = false; return t; }
    /* Zooming out (the chain just got longer) should catch up almost immediately so the new monkeys stay on screen.
       Zooming back in after a fall can ease. */
    const zoomingOut = t.scale < cam.scale * 0.998;
    const tau = zoomingOut ? 0.07 : 0.4;
    const k = 1 - Math.exp(-Math.max(0, dt) / tau);
    cam.scale += (t.scale - cam.scale) * k;
    cam.ox += (t.ox - cam.ox) * k;
    cam.oy += (t.oy - cam.oy) * k;
    return t;
  }

  function toScreen(wx, wy) { return { x: wx * cam.scale + cam.ox, y: wy * cam.scale + cam.oy }; }

  function poses(t) {
    const n = hanging.length, W = worldOf(Math.max(n, 1));
    const tt = t || tAbs;
    /* A light pendulum at the hook plus a tiny per-joint wave. Joints stay pinned: each monkey's
       hands sit exactly on the previous monkey's feet (or the hook). Hang mostly straight. */
    let ang = reduceMotion ? 0 : Math.sin(tt * 1.15) * 0.045;
    const amp = reduceMotion ? 0 : 0.016 / Math.sqrt(1 + n / 40);
    let x = W.hookX, y = W.hookY;
    return hanging.map((m, i) => {
      const age = Math.max(0, tAbs - (m.born || 0));
      const intro = reduceMotion ? 0 : (1 - Math.min(1, age / 0.7)) * 0.28;
      ang += Math.sin(tt * 1.3 - i * 0.45) * amp;
      const drawAng = ang + intro;
      const p = { x, y, ang: drawAng, pal: m.pal, id: m.id, unit: UNIT };
      const f = footOf(p);
      x = f.x; y = f.y;
      return p;
    });
  }

  /* ---------- monkey art (local space: 0 at the hands, 100 at the feet, +y down) ---------- */
  function drawMonkey(c, pal, S, lod) {
    if (S < 1.2) return;
    c.save();
    c.scale(S / 100, S / 100);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const e = (x, y, rx, ry, rot) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); c.fill(); };
    const strokeArm = (x0, y0, cx, cy, x1, y1, w) => {
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1);
      c.strokeStyle = pal.fur; c.lineWidth = w; c.stroke();
    };

    if (lod <= 0) {   // far away: a simple hanging capsule
      c.fillStyle = pal.fur;
      c.beginPath(); c.moveTo(0, 6); c.ellipse(0, 36, 16, 18, 0, -2.2, Math.PI + 2.2); c.ellipse(0, 78, 11, 20, 0, 0, TAU); c.fill();
      c.strokeStyle = pal.dark; c.lineWidth = 8;
      c.beginPath(); c.moveTo(-8, 2); c.lineTo(-16, 48); c.moveTo(8, 2); c.lineTo(16, 48); c.stroke();
      c.restore(); return;
    }

    /* tail (behind) */
    if (lod >= 2) {
      c.strokeStyle = pal.dark; c.lineWidth = 7;
      c.beginPath(); c.moveTo(12, 74); c.bezierCurveTo(28, 78, 36, 62, 30, 50); c.bezierCurveTo(26, 40, 38, 38, 40, 46);
      c.stroke();
    }

    /* far (left) arm bows around the head, hand up at the grip */
    strokeArm(-8, 6, -26, 24, -14, 52, 9);
    /* far ear */
    c.fillStyle = pal.fur; e(-16, 28, 7.2, 8.2);
    if (lod >= 2) { c.fillStyle = pal.face; e(-16, 29, 4.2, 4.6); }

    /* legs and feet (the next monkey hangs from these) */
    c.strokeStyle = pal.fur; c.lineWidth = 9;
    c.beginPath(); c.moveTo(-6, 80); c.quadraticCurveTo(-10, 90, -7, 97); c.stroke();
    c.beginPath(); c.moveTo(6, 80); c.quadraticCurveTo(10, 90, 7, 97); c.stroke();
    c.fillStyle = pal.dark;
    e(-7, 99, 6.2, 4.4, 0.15);
    e(7, 99, 6.2, 4.4, -0.15);

    /* body */
    c.fillStyle = pal.fur; e(0, 68, 15, 16);
    if (lod >= 1) { c.fillStyle = pal.belly; e(0, 71, 9.5, 10.5); }

    /* near (right) arm */
    strokeArm(8, 6, 26, 24, 14, 52, 9);

    /* head */
    c.fillStyle = pal.fur; e(0, 34, 17, 17.2);
    /* near ear */
    e(16, 28, 7.2, 8.2);
    if (lod >= 2) { c.fillStyle = pal.face; e(16, 29, 4.2, 4.6); }

    if (lod >= 1) {
      /* muzzle */
      c.fillStyle = pal.face; e(0, 39, 11.5, 10.2);
    }
    if (lod >= 2) {
      /* eyes */
      c.fillStyle = '#2a1a10'; e(-5.4, 32.2, 3.1, 3.6); e(5.4, 32.2, 3.1, 3.6);
      c.fillStyle = '#fff'; e(-4.4, 31.2, 1.15, 1.15); e(6.4, 31.2, 1.15, 1.15);
      /* nose + smile */
      c.fillStyle = pal.dark; e(0, 40.2, 3.1, 2.2);
      c.strokeStyle = '#5a3020'; c.lineWidth = 1.8;
      c.beginPath(); c.arc(0, 43.2, 5.4, 0.2, Math.PI - 0.2); c.stroke();
      /* soft cheeks and a top light on the head (art pass) */
      c.fillStyle = 'rgba(240,120,110,0.28)'; e(-9.5, 41, 3.4, 2.2); e(9.5, 41, 3.4, 2.2);
      c.fillStyle = 'rgba(255,255,255,0.16)'; e(-4, 23.5, 8, 4.2, -0.2);
    } else if (lod === 1) {
      c.fillStyle = '#2a1a10'; e(-5, 33, 2.4, 2.8); e(5, 33, 2.4, 2.8);
    }

    /* hands on top, clearly holding on */
    c.fillStyle = pal.dark;
    e(-6.5, 1.2, 6.4, 5.2);
    e(6.5, 1.2, 6.4, 5.2);
    c.restore();
  }

  function lodFor(px) {
    if (px >= 36) return 2;
    if (px >= 14) return 1;
    return 0;
  }

  /* ---------- background ---------- */
  function softCloud(c, x, y, s, a) {
    if (s < 4) return;
    const lobes = [[0, 0, 1], [0.9, 0.12, 0.78], [-0.82, 0.16, 0.7], [0.3, -0.42, 0.72], [-0.35, -0.3, 0.6]];
    c.fillStyle = 'rgba(196,220,238,' + (0.75 * a).toFixed(3) + ')';           /* soft blue-grey underside */
    c.beginPath(); for (const L of lobes) { c.moveTo(x + L[0] * s + L[2] * s, y + L[1] * s + s * 0.16); c.arc(x + L[0] * s, y + L[1] * s + s * 0.16, L[2] * s, 0, TAU); } c.fill();
    c.fillStyle = 'rgba(255,255,255,' + (0.95 * a).toFixed(3) + ')';
    c.beginPath(); for (const L of lobes) { c.moveTo(x + L[0] * s + L[2] * s, y + L[1] * s); c.arc(x + L[0] * s, y + L[1] * s, L[2] * s, 0, TAU); } c.fill();
  }
  function drawSky(c, t, vw, vh) {
    const g = c.createLinearGradient(0, 0, 0, vh);
    g.addColorStop(0, '#5fade3'); g.addColorStop(0.42, '#9fd3f1'); g.addColorStop(0.78, '#dcf0f3'); g.addColorStop(1, '#f6e9cc');
    c.fillStyle = g; c.fillRect(-20, -20, vw + 40, vh + 40);
    /* sun: wide warm halo, then a softly lit disc */
    const sx = vw * 0.86, sy = Math.max(80, vh * 0.15), sr = Math.min(vw, vh) * 0.062;
    const halo = c.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 4.2);
    halo.addColorStop(0, 'rgba(255,240,190,0.55)'); halo.addColorStop(0.35, 'rgba(255,236,170,0.22)'); halo.addColorStop(1, 'rgba(255,236,170,0)');
    c.fillStyle = halo; c.beginPath(); c.arc(sx, sy, sr * 4.2, 0, TAU); c.fill();
    const disc = c.createRadialGradient(sx - sr * 0.3, sy - sr * 0.3, sr * 0.1, sx, sy, sr);
    disc.addColorStop(0, '#fffbe0'); disc.addColorStop(0.55, '#ffe58a'); disc.addColorStop(1, '#ffcf4d');
    c.fillStyle = disc; c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill();
    /* clouds: three depths, slow drift */
    const m = Math.min(vw, vh), span = vw + 260;
    softCloud(c, (vw * 0.42 + t * 2.5) % span - 130, vh * 0.26, m * 0.022, 0.6);
    softCloud(c, (vw * 0.18 + t * 6) % span - 130, vh * 0.16, m * 0.04, 1);
    softCloud(c, (vw * 0.62 + t * 4) % span - 130, vh * 0.11, m * 0.03, 0.92);
    /* distant rolling hills sitting on the horizon (static, behind the tree) */
    const W = worldOf(Math.max(hanging.length, falling.length, 1));
    const gy = W.groundY * cam.scale + cam.oy;
    if (gy < vh + 200) {
      const band = (base, amp, phase, col) => {
        /* smooth rolling line: quadratic segments through midpoints (no cusps) */
        const N = 7, P = [];
        for (let i = -1; i <= N + 1; i++) P.push([-20 + (vw + 40) * i / N, base - amp * (0.5 + 0.5 * Math.sin(i * 1.9 + phase))]);
        c.fillStyle = col; c.beginPath(); c.moveTo(-40, vh + 20); c.lineTo(P[0][0], P[0][1]);
        for (let i = 1; i < P.length - 1; i++) { const mx = (P[i][0] + P[i + 1][0]) / 2, my = (P[i][1] + P[i + 1][1]) / 2; c.quadraticCurveTo(P[i][0], P[i][1], mx, my); }
        c.lineTo(vw + 40, vh + 20); c.closePath(); c.fill();
      };
      const k = clamp(vh * 0.11, 40, 140);
      band(gy - k * 0.55, k * 0.75, 0.4, 'rgba(150,196,186,0.55)');
      band(gy - k * 0.25, k * 0.55, 2.1, 'rgba(132,186,128,0.75)');
    }
  }

  function drawTree(c, W) {
    const s = cam.scale, tx = W.trunkX, hookX = W.hookX, hookY = W.hookY, gy = W.groundY;
    /* Keep the trunk and leaves readable when the camera zooms far out. */
    const minPx = (px, world) => Math.max(world, px / Math.max(s, 0.001));
    const trunkW = minPx(16, 58 + Math.min(40, Math.sqrt(Math.max(1, W.n)) * 3));
    const leafK = minPx(70, 80) / 80;

    /* trunk: rounded bark, lit from the right (the sun side) */
    const tg = c.createLinearGradient(tx - trunkW * 0.7, 0, tx + trunkW * 0.85, 0);
    tg.addColorStop(0, '#4f3319'); tg.addColorStop(0.45, '#6d4c2b'); tg.addColorStop(0.8, '#8a6540'); tg.addColorStop(1, '#6a4727');
    c.fillStyle = tg;
    c.beginPath();
    c.moveTo(tx - trunkW * 0.7, gy + 8);
    c.lineTo(tx - trunkW * 0.35, hookY + 20);
    c.quadraticCurveTo(tx, hookY - 30, tx + trunkW * 0.45, hookY + 16);
    c.lineTo(tx + trunkW * 0.85, gy + 8);
    c.closePath(); c.fill();
    /* bark grooves (thin, low contrast) */
    c.strokeStyle = 'rgba(60,36,16,0.35)'; c.lineCap = 'round'; c.lineWidth = minPx(1.2, 3);
    c.beginPath();
    c.moveTo(tx - trunkW * 0.08, gy + 8); c.lineTo(tx + 2, hookY + 30);
    c.moveTo(tx - trunkW * 0.38, gy + 4); c.lineTo(tx - trunkW * 0.2, hookY + 60);
    c.moveTo(tx + trunkW * 0.42, gy + 4); c.lineTo(tx + trunkW * 0.22, hookY + 80);
    c.stroke();
    /* roots flare */
    c.fillStyle = '#5a3a1c';
    c.beginPath(); c.ellipse(tx + trunkW * 0.08, gy + 8, trunkW * 1.05, minPx(3, 10), 0, Math.PI, TAU); c.fill();

    /* a couple of small mid-trunk tufts when the tree is very tall, so it does not look like a pole */
    if (gy - hookY > 2000) {
      const leafMid = (y, rx) => {
        const x = tx + trunkW * 0.4;
        c.fillStyle = '#2e7d32'; c.beginPath(); c.ellipse(x, y, rx, rx * 0.7, 0.3, 0, TAU); c.fill();
        c.fillStyle = 'rgba(140,210,120,0.55)'; c.beginPath(); c.ellipse(x + rx * 0.15, y - rx * 0.2, rx * 0.55, rx * 0.35, 0.3, 0, TAU); c.fill();
      };
      leafMid(hookY + (gy - hookY) * 0.33, minPx(18, 40));
      leafMid(hookY + (gy - hookY) * 0.6, minPx(16, 36));
    }

    /* branch: dark underside, bark, light top edge */
    c.lineCap = 'round';
    const branch = (w, col, dy) => {
      c.strokeStyle = col; c.lineWidth = w; c.beginPath();
      c.moveTo(tx + 8, hookY + 18 + dy); c.quadraticCurveTo((tx + hookX) / 2, hookY - 36 + dy, hookX + 130, hookY + 10 + dy); c.stroke();
    };
    branch(minPx(8, 22), '#55381b', minPx(0.6, 2));
    branch(minPx(7, 19), '#6d4c2b', 0);
    c.strokeStyle = 'rgba(176,132,84,0.85)'; c.lineWidth = minPx(2, 5);
    c.beginPath(); c.moveTo(tx + 10, hookY + 9); c.quadraticCurveTo((tx + hookX) / 2, hookY - 43, hookX + 112, hookY + 3); c.stroke();

    /* canopy stays above the branch so it never covers the chain: shadow layer, body, sunlit tops */
    const blobs = [[-20, -70, 90, 70, -0.3, 0], [70, -110, 110, 80, 0.2, 1], [30, -30, 80, 60, -0.1, 2], [-70, -10, 70, 50, 0.4, 0], [130, -70, 60, 48, 0.5, 0], [-40, -120, 55, 44, -0.6, 2]];
    const body = ['#2f7a34', '#3f9a45', '#55b25a'], lit = ['rgba(98,170,92,0.7)', 'rgba(124,200,112,0.7)', 'rgba(160,220,140,0.7)'];
    c.fillStyle = 'rgba(24,62,28,0.45)';
    for (const b of blobs) { c.beginPath(); c.ellipse(tx + b[0] * leafK + 6 * leafK, hookY + b[1] * leafK + 10 * leafK, b[2] * leafK, b[3] * leafK, b[4], 0, TAU); c.fill(); }
    for (const b of blobs) { c.fillStyle = body[b[5]]; c.beginPath(); c.ellipse(tx + b[0] * leafK, hookY + b[1] * leafK, b[2] * leafK, b[3] * leafK, b[4], 0, TAU); c.fill(); }
    for (const b of blobs) { c.fillStyle = lit[b[5]]; c.beginPath(); c.ellipse(tx + (b[0] + b[2] * 0.18) * leafK, hookY + (b[1] - b[3] * 0.28) * leafK, b[2] * 0.62 * leafK, b[3] * 0.5 * leafK, b[4], 0, TAU); c.fill(); }
    if (s * leafK > 0.35) {   /* a few leaf glints when close enough to see them */
      c.fillStyle = 'rgba(214,244,180,0.55)';
      for (const [dx, dy] of [[60, -150], [100, -130], [-30, -150], [150, -90], [20, -70], [-80, -40]]) { c.beginPath(); c.ellipse(tx + dx * leafK, hookY + dy * leafK, 7 * leafK, 4 * leafK, -0.5, 0, TAU); c.fill(); }
    }
    /* knot where the first monkey hangs */
    c.fillStyle = '#4a2f16';
    c.beginPath(); c.arc(hookX, hookY - 3, minPx(3, 8), 0, TAU); c.fill();
  }

  function drawGround(c, W, vw, vh) {
    /* Full-width ground in screen space, so a zoomed-out view is not a thin strip of grass. One shape, one gradient (no hard band). */
    const gy = W.groundY * cam.scale + cam.oy;
    const hill = 50 * Math.max(cam.scale, 0.25);
    const top = gy - hill * 1.8;
    const g = c.createLinearGradient(0, top, 0, Math.max(top + 40, vh));
    g.addColorStop(0, '#93cc5a'); g.addColorStop(0.35, '#7cb342'); g.addColorStop(1, '#5a8f34');
    const edge = () => {
      c.moveTo(-20, gy - hill);
      c.quadraticCurveTo(vw * 0.35, gy - hill * 1.8, vw * 0.6, gy - hill * 0.6);
      c.quadraticCurveTo(vw * 0.8, gy, vw + 20, gy - hill * 0.8);
    };
    c.fillStyle = g; c.beginPath(); edge();
    c.lineTo(vw + 20, vh + 20); c.lineTo(-20, vh + 20); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(214,240,160,0.55)'; c.lineWidth = Math.max(2, 4 * Math.min(1, cam.scale)); c.lineJoin = 'round';
    c.beginPath(); edge(); c.stroke();
    /* soft shadow where the trunk meets the grass (on the drawn hill line, not the flat world ground) */
    const bx = W.trunkX * cam.scale + cam.ox, rw = Math.max(18, 95 * cam.scale);
    const q = (a, b, d, u) => (1 - u) * (1 - u) * a + 2 * (1 - u) * u * b + u * u * d;
    let lo = 0, hi = 1, x0 = -20, x1 = vw * 0.35, x2 = vw * 0.6, y0 = gy - hill, y1 = gy - hill * 1.8, y2 = gy - hill * 0.6;
    if (bx > x2) { x0 = vw * 0.6; x1 = vw * 0.8; x2 = vw + 20; y0 = gy - hill * 0.6; y1 = gy; y2 = gy - hill * 0.8; }
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (q(x0, x1, x2, m) < bx) lo = m; else hi = m; }
    const by = q(y0, y1, y2, lo) + Math.max(2, 6 * cam.scale);
    const sh = c.createRadialGradient(bx, by, 1, bx, by, rw);
    sh.addColorStop(0, 'rgba(30,60,20,0.32)'); sh.addColorStop(1, 'rgba(30,60,20,0)');
    c.save(); c.translate(0, by); c.scale(1, 0.25); c.translate(0, -by);
    c.fillStyle = sh; c.beginPath(); c.arc(bx, by, rw, 0, TAU); c.fill(); c.restore();
  }

  function drawHud(c, vw, vh) {
    const n = hanging.length || falling.length;
    const label = (hanging.length ? n + (n === 1 ? ' monkey' : ' monkeys') : 'Falling!') + (L.best ? '  ·  Best ' + L.best : '');
    const size = Math.max(22, Math.min(42, vw * 0.028, vh * 0.05));
    c.save();
    c.font = '800 ' + size + 'px system-ui,Segoe UI,sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const x = vw / 2, y = vh - Math.max(36, vh * 0.055);
    /* a soft dark pill behind the count keeps it readable on grass, sky or a projector wash-out */
    const w = c.measureText(label).width + size * 1.4, h = size * 1.55, r = h / 2;
    c.fillStyle = 'rgba(16,40,22,0.55)';
    c.beginPath(); c.moveTo(x - w / 2 + r, y - h / 2); c.arcTo(x + w / 2, y - h / 2, x + w / 2, y + h / 2, r); c.arcTo(x + w / 2, y + h / 2, x - w / 2, y + h / 2, r);
    c.arcTo(x - w / 2, y + h / 2, x - w / 2, y - h / 2, r); c.arcTo(x - w / 2, y - h / 2, x + w / 2, y - h / 2, r); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.fillText(label, x, y + size * 0.03);
    c.restore();
  }

  function startFall() {
    if (falling.length) return;
    const ps = poses(tAbs);
    noteBest(ps.length);
    const maxDelay = reduceMotion ? 0 : 1.2;
    falling = ps.map((p, i) => ({
      x: p.x, y: p.y, ang: p.ang, pal: p.pal, unit: UNIT,
      vx: (i % 2 ? 1 : -1) * (30 + (i * 17) % 70) + Math.sin(i * 2.1) * 40,
      vy: 30 + (i * 13) % 60,
      rv: (i % 2 ? 1 : -1) * (1.1 + (i % 5) * 0.3),
      delay: reduceMotion ? 0 : Math.min(maxDelay, i * 0.025)
    }));
    hanging = []; addT = 0; fallAge = 0;
  }

  function visibility() {
    const vw = lastVw, vh = lastVh, ps = poses(tAbs), px = UNIT * cam.scale;
    const boxes = ps.map(p => {
      const s = toScreen(p.x, p.y);
      const fw = footOf(p);
      const feet = toScreen(fw.x, fw.y);
      const pad = px * 0.25;
      const top = Math.min(s.y, feet.y) - pad, bot = Math.max(s.y, feet.y) + pad;
      const left = Math.min(s.x, feet.x) - pad, right = Math.max(s.x, feet.x) + pad;
      return { x: s.x, y: s.y, feetX: feet.x, feetY: feet.y, top, bot, left, right, on: top >= -2 && bot <= vh + 2 && left >= -2 && right <= vw + 2 };
    });
    return { count: ps.length, scale: cam.scale, px, all: boxes.length > 0 && boxes.every(b => b.on), boxes };
  }

  const Monkeys = window.Monkeys = {
    S: L, DEFAULTS, UNIT,
    stats() {
      const vis = visibility();
      return { count: hanging.length, falling: falling.length, isFalling: falling.length > 0, best: L.best, interval: L.interval, addT, mode: lastMode, scale: cam.scale, px: vis.px, allVisible: vis.all };
    },
    visibility,
    /* Geometric hand-to-foot gaps for tests. World units use the same along()/footOf() as drawing. */
    links() {
      const W = worldOf(Math.max(hanging.length, 1));
      const ps = poses(tAbs);
      const hook = toScreen(W.hookX, W.hookY);
      const items = ps.map(p => {
        const hands = toScreen(p.x, p.y);
        const fw = footOf(p);
        return { hands, feet: toScreen(fw.x, fw.y), handsW: { x: p.x, y: p.y }, feetW: fw, ang: p.ang };
      });
      const gaps = [];
      for (let i = 0; i < items.length; i++) {
        const prev = i === 0 ? { x: hook.x, y: hook.y } : items[i - 1].feet;
        const prevW = i === 0 ? { x: W.hookX, y: W.hookY } : items[i - 1].feetW;
        const dx = items[i].hands.x - prev.x, dy = items[i].hands.y - prev.y;
        const dwx = items[i].handsW.x - prevW.x, dwy = items[i].handsW.y - prevW.y;
        gaps.push({ i, px: Math.hypot(dx, dy), world: Math.hypot(dwx, dwy) });
      }
      let maxPx = 0, maxWorld = 0;
      for (const g of gaps) { if (g.px > maxPx) maxPx = g.px; if (g.world > maxWorld) maxWorld = g.world; }
      return { count: ps.length, scale: cam.scale, px: UNIT * cam.scale, gaps, maxPx, maxWorld };
    },
    reset() { resetChain(1); lastMode = 'idle'; previewed = false; snapCam(lastVw, lastVh, 1); },
    setCount(n) {
      n = Math.max(1, Math.round(+n || 1));
      falling = []; fallAge = 0; addT = 0; needQuiet = false; previewed = true;
      /* If a session just started, don't let the next update treat this as a fresh 'listening' enter and wipe the chain. */
      if (lastMode === 'idle' && window.App && App.running) lastMode = 'listening';
      hanging = []; for (let i = 0; i < n; i++) hanging.push(fresh(tAbs - 2));
      noteBest(n); snapCam(lastVw, lastVh, n); return n;
    },
    set(k, v) {
      if (k === 'interval') L.interval = clamp(Math.round(+v || 60), MIN_I, MAX_I);
      else if (k === 'best') L.best = Math.max(0, Math.round(+v || 0));
      save(); if (this._redrawPanel) this._redrawPanel();
    },
    /* Draw one monkey, large, onto a 2D context — used for close-up screenshots. */
    drawPortrait(c, w, h) {
      c.save(); c.fillStyle = '#d7eef7'; c.fillRect(0, 0, w, h);
      const S = Math.min(w * 0.7, h * 0.78);
      c.translate(w / 2, h * 0.08); drawMonkey(c, PALS[0], S, 2); c.restore();
    },
    update(dt, loud, sp, mode) {
      dt = Math.min(Math.max(0, dt || 0), 0.2);
      const spd = clamp(sp || 1, 1, 200);
      tAbs += dt;
      mode = mode || 'listening';
      /* Reset only when a new session starts (idle, or the first frame). Resuming from pause must keep the chain. */
      if (mode === 'listening' && lastMode !== 'listening' && lastMode !== 'paused') { resetChain(1); previewed = false; cam.snapped = false; }
      lastMode = mode;
      if (mode === 'idle') {
        if (!previewed && !falling.length) { resetChain(3); previewed = true; snapCam(lastVw, lastVh, 3); }
        else tickCam(dt, lastVw, lastVh);
        return;
      }
      if (mode === 'paused') { tickCam(dt, lastVw, lastVh); return; }
      if (falling.length) {
        fallAge += dt;
        const g = 1400 / Math.max(0.12, cam.scale);   // ~constant acceleration on screen
        const vh = lastVh;
        let allGone = true, pending = false;
        for (const f of falling) {
          if ((f.delay -= dt) > 0) { pending = true; allGone = false; continue; }
          f.vy += g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.ang += f.rv * dt;
          const sy = f.y * cam.scale + cam.oy;
          if (sy < vh + 90) allGone = false;
        }
        if ((!pending && allGone) || fallAge > 3.2) { falling = []; resetChain(1); needQuiet = true; addT = 0; cam.snapped = false; }
        tickCam(dt, lastVw, lastVh);
        return;
      }
      if (needQuiet) { if (!loud) needQuiet = false; else { tickCam(dt, lastVw, lastVh); return; } }
      if (loud) { startFall(); tickCam(dt, lastVw, lastVh); return; }
      addT += dt * spd;
      const iv = L.interval;
      let added = 0;
      while (addT >= iv && added < 30) { hanging.push(fresh()); addT -= iv; added++; noteBest(hanging.length); }
      /* Fit the camera after any new monkeys so a fast ?speed= demo never leaves the bottom of the chain off-screen. */
      if (added >= 8) snapCam(lastVw, lastVh, hanging.length);
      else tickCam(dt, lastVw, lastVh);
    },
    draw(c, t, vw, vh) {
      vw = vw || 1920; vh = vh || 1080;
      const dtDraw = lastDrawT ? Math.min(0.1, Math.max(0, t - lastDrawT)) : 1 / 60;
      lastDrawT = t; lastVw = vw; lastVh = vh;
      if (lastMode === 'idle' || lastMode === 'paused') tickCam(dtDraw, vw, vh);
      const nFit = Math.max(hanging.length, falling.length, 1);
      const W = worldOf(nFit);
      c.save();
      drawSky(c, t, vw, vh);
      c.save();
      c.translate(cam.ox, cam.oy); c.scale(cam.scale, cam.scale);
      drawTree(c, W);
      c.restore();
      drawGround(c, W, vw, vh);
      const px = UNIT * cam.scale;
      const lod = lodFor(px);
      if (hanging.length && lod === 0 && hanging.length > 80) {
        /* Zoomed far out with a long chain: one stroke per troop-color run, then simple tick marks. */
        const ps = poses(t);
        c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = Math.max(2, px * 0.28);
        let i = 0;
        while (i < ps.length) {
          const pal = ps[i].pal; let j = i + 1;
          while (j < ps.length && ps[j].pal === pal) j++;
          c.strokeStyle = pal.fur; c.beginPath();
          for (let k = i; k < j; k++) {
            const s = toScreen(ps[k].x, ps[k].y);
            if (k === i) c.moveTo(s.x, s.y); else c.lineTo(s.x, s.y);
            if (k === j - 1) {
              const fw = footOf(ps[k]);
              const f = toScreen(fw.x, fw.y);
              c.lineTo(f.x, f.y);
            }
          }
          c.stroke(); i = j;
        }
        c.restore();
      } else {
        const list = hanging.length ? poses(t) : falling;
        /* Only spend draw time on monkeys that are on (or just off) the screen. */
        for (const p of list) {
          if (p.delay > 0) continue;
          const s = toScreen(p.x, p.y);
          const size = (p.unit || UNIT) * cam.scale;
          if (s.y > vh + size || s.y + size < -20 || s.x < -size || s.x > vw + size) continue;
          c.save();
          c.translate(s.x, s.y);
          c.rotate(p.ang);
          drawMonkey(c, p.pal, size, lodFor(size));
          c.restore();
        }
      }
      drawHud(c, vw, vh);
      c.restore();
    },
    openPanel() {
      if (panel && panel.isConnected) return;
      const el = UI.el, t = (k, v) => I18N.t(k, v);
      const root = document.getElementById('app');
      panel = el('aside', { id: 'monkeyPanel', role: 'dialog', 'aria-label': t('mkSettings') });
      let confirmBest = false;
      root.append(panel); draw();
      function draw() {
        const st = panel.querySelector('.lp-body') ? panel.querySelector('.lp-body').scrollTop : 0;
        panel.textContent = '';
        const slider = el('label', { class: 'lp-slide' },
          el('span', { text: 'Add a monkey every' }),
          el('input', { type: 'range', id: 'mk_interval', min: String(MIN_I), max: String(MAX_I), step: '5', value: String(L.interval), oninput: e => Monkeys.set('interval', e.target.value) }),
          el('output', { id: 'mk_intervalOut', text: fmtSec(L.interval) }));
        const bestNote = el('p', { class: 'lp-note', id: 'mk_bestNote', text: L.best ? ('Best chain so far: ' + L.best + (L.best === 1 ? ' monkey' : ' monkeys') + '.') : 'No best chain yet — when you are signed in it is saved to your account; when you are signed out it stays on this device.' });
        const resetBest = confirmBest
          ? el('div', { class: 'lp-confirm', id: 'mkBestConfirm', role: 'group', 'aria-label': 'Reset the best chain?' },
              el('p', { class: 'lp-note', text: 'Reset the best chain to zero? This cannot be undone.' }),
              el('button', { type: 'button', class: 'lp-reset', id: 'mkBestYes', onclick: function () { L.best = 0; save(); confirmBest = false; draw(); } }, 'Yes, reset best'),
              el('button', { type: 'button', class: 'lp-reset', id: 'mkBestNo', onclick: function () { confirmBest = false; draw(); } }, 'Keep it'))
          : el('button', { type: 'button', class: 'lp-reset', id: 'mkBestReset', onclick: function () { confirmBest = true; draw(); } }, 'Reset best');
        panel.append(
          el('div', { class: 'lp-head' }, el('h2', { text: '🐒 ' + t('mkSettings') }), el('button', { class: 'lp-x', 'aria-label': t('close'), onclick: () => Monkeys.closePanel() }, '×')),
          el('div', { class: 'lp-body' },
            el('p', { class: 'lp-note', text: 'While the room stays under the noise limit, a new monkey links onto the chain on this timer. There is no limit — the tree grows and the view zooms out so you can still see all of them. If the meter goes over, they all fall and it starts with one again.' }),
            slider,
            bestNote,
            resetBest,
            el('button', { class: 'lp-reset', onclick: () => { L.interval = DEFAULTS.interval; save(); draw(); } }, 'Back to 1 minute')));
        panel.querySelector('.lp-body').scrollTop = st;
      }
      Monkeys._redrawPanel = draw;
    },
    closePanel() { if (panel) { panel.remove(); panel = null; } }
  };
  let panel = null;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel && panel.isConnected) Monkeys.closePanel(); });

  const SVG_MK = '<svg viewBox="0 0 200 160" aria-hidden="true" focusable="false"><path d="M24 80 Q80 46 160 72" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"/><ellipse cx="100" cy="108" rx="16" ry="18" fill="#c47a3a"/><circle cx="100" cy="86" r="16" fill="#c47a3a"/><ellipse cx="100" cy="91" rx="10" ry="9" fill="#f6deb4"/><circle cx="94" cy="84" r="2.3" fill="#2a1a10"/><circle cx="106" cy="84" r="2.3" fill="#2a1a10"/><circle cx="84" cy="80" r="5" fill="#c47a3a"/><circle cx="116" cy="80" r="5" fill="#c47a3a"/><path d="M92 70 Q88 52 100 48 Q112 52 108 70" fill="none" stroke="#8a4a1c" stroke-width="6" stroke-linecap="round"/><path d="M92 124 Q90 138 96 146" fill="none" stroke="#8a4a1c" stroke-width="5" stroke-linecap="round"/><path d="M108 124 Q114 136 118 128" fill="none" stroke="#8a4a1c" stroke-width="5" stroke-linecap="round"/></svg>';
  if (window.Hub && !Hub.has('fun', 'monkeys')) {
    Hub.register('fun', { id: 'monkeys', name: () => I18N.t('mkName'), blurb: () => I18N.t('mkBlurb'), icon: SVG_MK, open() { App.openFun('monkeys'); } });
  }
})();

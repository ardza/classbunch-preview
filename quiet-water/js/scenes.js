/* One continuous water landscape + "too loud" weather, all drawn in code.
   Logical size 1920 x 1080 (16:9, made for a projector).
   Chapter 1 (Water). Journey: glacier/mountain at the left, river through the valley, a town
   (reservoir, dam, water tower, treatment, canal, channel) in the middle,
   ocean on the right, sky / atmosphere / clouds above. */
(function () {
  const TAU = Math.PI * 2, W = 1920, H = 1080;
  const REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ART = 161, ART_PACKED = 136;  // +15% vs 140/118; labels stay at LABEL_FONT

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function mod(a, n) { return ((a % n) + n) % n; }
  function bigCloud(c, x, y, s, a) {
    /* art pass: the same silhouette, with a soft blue-grey underside so clouds read as round and lit from above */
    const lobes = (dy) => { c.beginPath(); c.arc(x, y + dy, s * 0.5, 0, TAU); c.arc(x + s * 0.55, y + s * 0.08 + dy, s * 0.42, 0, TAU); c.arc(x - s * 0.55, y + s * 0.1 + dy, s * 0.38, 0, TAU); c.arc(x + s * 0.1, y - s * 0.3 + dy, s * 0.4, 0, TAU); c.fill(); };
    c.fillStyle = `rgba(200,222,240,${a * 0.85})`; lobes(s * 0.09);
    c.fillStyle = `rgba(255,255,255,${a})`; lobes(0);
  }
  function sun(c, x, y, r, t) {
    const g = c.createRadialGradient(x, y, r * 0.5, x, y, r * 3.4); g.addColorStop(0, 'rgba(255,242,180,.8)'); g.addColorStop(0.45, 'rgba(255,238,170,.25)'); g.addColorStop(1, 'rgba(255,240,170,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3.4, 0, TAU); c.fill();
    c.save(); c.translate(x, y); c.rotate(t * 0.05); c.strokeStyle = 'rgba(255,225,110,.5)'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); for (let i = 0; i < 12; i++) { const an = TAU * (i + 1) / 12, r1 = r * 1.35, r2 = r * (i % 2 ? 1.62 : 1.78); c.moveTo(Math.cos(an) * r1, Math.sin(an) * r1); c.lineTo(Math.cos(an) * r2, Math.sin(an) * r2); } c.stroke(); c.restore();
    const d = c.createRadialGradient(x - r * 0.3, y - r * 0.32, r * 0.08, x, y, r);
    d.addColorStop(0, '#fffbe2'); d.addColorStop(0.5, '#ffe36a'); d.addColorStop(1, '#ffcc3a');
    c.fillStyle = d; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  function pine(c, x, y, s, col) {
    c.fillStyle = '#6b4a2b'; c.fillRect(x - s * 0.05, y - s * 0.1, s * 0.1, s * 0.25);
    for (let i = 0; i < 3; i++) {
      const top = y - s * 0.95 + i * s * 0.22, base = y - s * 0.15 + i * s * 0.22, half = s * (0.28 + i * 0.1);
      c.fillStyle = col || '#2f7d46'; c.beginPath(); c.moveTo(x, top); c.lineTo(x + half, base); c.lineTo(x - half, base); c.closePath(); c.fill();
      /* lit side (the sun is up and to the right) and a darker lower edge */
      c.fillStyle = 'rgba(150,215,140,.28)'; c.beginPath(); c.moveTo(x, top); c.lineTo(x + half, base); c.lineTo(x + half * 0.15, base); c.closePath(); c.fill();
      c.fillStyle = 'rgba(10,40,20,.18)'; c.beginPath(); c.moveTo(x - half, base); c.lineTo(x + half, base); c.lineTo(x + half * 0.8, base - s * 0.04); c.lineTo(x - half * 0.8, base - s * 0.04); c.closePath(); c.fill();
    }
  }
  function tree(c, x, y, s) { Art.util.tree(c, x, y, s, '#4fa84a'); }
  function house(c, x, gy, w, wall, roof) {
    const h = w * 0.78;
    c.fillStyle = wall; c.fillRect(x - w / 2, gy - h, w, h);
    c.fillStyle = roof; c.beginPath(); c.moveTo(x - w / 2 - 8, gy - h); c.lineTo(x, gy - h - w * 0.42); c.lineTo(x + w / 2 + 8, gy - h); c.fill();
    c.fillStyle = '#bfe6ff'; c.fillRect(x - w * 0.28, gy - h + w * 0.18, w * 0.2, w * 0.2); c.fillRect(x + w * 0.08, gy - h + w * 0.18, w * 0.2, w * 0.2);
    c.fillStyle = '#7a4b2a'; c.fillRect(x - 7, gy - w * 0.32, 14, w * 0.32);
  }
  function catmull(pts, step) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < step; k++) {
        const u = k / step, u2 = u * u, u3 = u2 * u;
        out.push([0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * u + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3),
          0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * u + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3)]);
      }
    }
    out.push(pts[pts.length - 1]); return out;
  }
  const RIVER = catmull([
    [336, 318], [352, 372], [392, 430], [450, 496], [540, 548], [652, 574], [748, 608], [836, 660],
    [948, 690], [1060, 668], [1176, 640], [1292, 664], [1398, 716], [1488, 744], [1560, 760], [1636, 784]
  ], 14);

  /* ===================== THE ONE SCENE ===================== */
  function waterBody(c, t, cx, cy, rx, ry, rot) {
    c.save();
    c.beginPath(); c.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU); c.clip();
    const g = c.createLinearGradient(0, cy - ry, 0, cy + ry);
    g.addColorStop(0, '#6ec8fb'); g.addColorStop(1, '#2a7fd0');
    c.fillStyle = g; c.fillRect(cx - rx - 20, cy - ry - 20, rx * 2 + 40, ry * 2 + 40);
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2.5;
    c.beginPath();
    for (let x = cx - rx; x <= cx + rx; x += 6) {
      const y = cy + Math.sin(x / 28 + t * 2) * 3;
      x === cx - rx ? c.moveTo(x, y) : c.lineTo(x, y);
    }
    c.stroke();
    c.restore();
    c.strokeStyle = 'rgba(20,70,110,.28)'; c.lineWidth = 3;
    c.beginPath(); c.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU); c.stroke();
  }
  /* ribbon helpers for the river: a filled band that follows the path with a width per point */
  function ribbonPath(c, pts, widths, extra) {
    const n = pts.length, L = [], Rr = [];
    for (let k = 0; k < n; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const hw = (widths[k] + extra) / 2;
      L.push([pts[k][0] - dy * hw, pts[k][1] + dx * hw]); Rr.push([pts[k][0] + dy * hw, pts[k][1] - dx * hw]);
    }
    c.beginPath(); c.moveTo(L[0][0], L[0][1]);
    for (let k = 1; k < n; k++) c.lineTo(L[k][0], L[k][1]);
    for (let k = n - 1; k >= 0; k--) c.lineTo(Rr[k][0], Rr[k][1]);
    c.closePath();
  }
  const RIVER_W = RIVER.map((_, k) => { const u = k / (RIVER.length - 1); return 7 + 44 * Math.pow(u, 0.85) + (u > 0.93 ? (u - 0.93) * 420 : 0); });

  function drawRiver(c, t) {
    const R = RIVER, n = R.length, W_ = RIVER_W;
    // soft banks: a few widening, fading bands of pale grass/sand
    for (const [ex, col] of [[30, 'rgba(214,232,170,.16)'], [20, 'rgba(222,236,176,.26)'], [11, 'rgba(232,238,186,.5)']]) { c.fillStyle = col; ribbonPath(c, R, W_, ex); c.fill(); }
    // water body: shaded from clear meltwater to deeper blue, lighter in the middle
    const wg = c.createLinearGradient(336, 318, 1636, 784);
    wg.addColorStop(0, '#9fdcff'); wg.addColorStop(0.45, '#58b4f0'); wg.addColorStop(1, '#2f86d4');
    c.fillStyle = wg; ribbonPath(c, R, W_, 0); c.fill();
    c.fillStyle = 'rgba(255,255,255,.16)'; ribbonPath(c, R, W_.map(w => w * 0.5), 0); c.fill();
    c.strokeStyle = 'rgba(20,90,150,.28)'; c.lineWidth = 2; ribbonPath(c, R, W_, 0); c.stroke();
    // flowing highlights: short bright streaks that travel down the current, drifting a little across the channel
    c.lineCap = 'round';
    for (let k = 3; k < n - 6; k += 2) {
      const ph = Math.sin(k * 0.33 - t * 3.4 + (k % 5)), a = Math.max(0, ph - 0.25);
      if (a <= 0) continue;
      const q = R[k], q2 = R[k + 3]; let dx = q2[0] - q[0], dy = q2[1] - q[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const off = (((k * 53) % 100) / 100 - 0.5) * W_[k] * 0.55, ox = -dy * off, oy = dx * off;
      c.strokeStyle = `rgba(255,255,255,${0.7 * a})`; c.lineWidth = 1.5 + W_[k] * 0.05;
      c.beginPath(); c.moveTo(q[0] + ox, q[1] + oy); c.lineTo(q2[0] + ox, q2[1] + oy); c.stroke();
    }
    // slow ripples
    c.lineWidth = 1.5;
    for (let k = 14; k < n - 8; k += 11) {
      const ph = (t * 0.45 + k * 0.173) % 1, q = R[k], r = W_[k] * (0.25 + ph * 0.3);
      c.strokeStyle = `rgba(255,255,255,${0.35 * (1 - ph)})`; c.beginPath(); c.ellipse(q[0], q[1], r * 1.5, r * 0.5, 0.3, 0, TAU); c.stroke();
    }
  }

  function drawLand(c, t) {
    /* A plain, calm nature backdrop. NOTHING word-specific is baked in: the vocabulary pictures only appear as pop-ups.
       Layers, back to front: sky + sun + drifting clouds / far hazy ranges / snowy mountain / hills / meadow /
       lake + flowing river / coast, beach and ocean. */
    // ---- sky, sun, clouds (two drift speeds for depth)
    const sg = c.createLinearGradient(0, -400, 0, 600);
    sg.addColorStop(0, '#3b97dc'); sg.addColorStop(0.45, '#82c9f3'); sg.addColorStop(0.85, '#dff3fd'); sg.addColorStop(1, '#f6f2e2');
    c.fillStyle = sg; c.fillRect(-2000, -2000, W + 4000, 600 + 2000);
    { const hz = c.createRadialGradient(1000, 140, 40, 1000, 140, 900); hz.addColorStop(0, 'rgba(255,246,214,.35)'); hz.addColorStop(1, 'rgba(255,246,214,0)'); c.fillStyle = hz; c.fillRect(0, -200, W, 800); }   // warm light around the sun
    sun(c, 1000, 95, 48, t);
    for (const [x, y, s, v, a] of [[300, 215, 60, 3, .5], [900, 250, 70, 2.5, .45], [1500, 230, 64, 3.5, .5], [1820, 270, 54, 2, .4]]) bigCloud(c, mod(x + t * v + 300, W + 600) - 300, y, s, a);
    for (const [x, y, s, v, a] of [[80, 90, 130, 6, .92], [640, 70, 150, 4, .88], [1250, 84, 120, 7, .9], [1560, 55, 110, 5, .82], [1800, 100, 100, 8, .85]]) bigCloud(c, mod(x + t * v + 300, W + 600) - 300, y, s, a);

    // ---- far ranges (hazy, low contrast)
    { const f1 = c.createLinearGradient(0, 340, 0, 580); f1.addColorStop(0, '#c4d8ee'); f1.addColorStop(1, '#e2eef7'); c.fillStyle = f1; } c.beginPath();
    c.moveTo(500, 560); c.lineTo(700, 400); c.lineTo(820, 440); c.lineTo(1010, 340); c.lineTo(1190, 440); c.lineTo(1380, 360); c.lineTo(1560, 450); c.lineTo(1760, 380); c.lineTo(1960, 470); c.lineTo(1960, 580); c.lineTo(500, 580); c.fill();
    { const f2 = c.createLinearGradient(0, 300, 0, 600); f2.addColorStop(0, '#a6bfdc'); f2.addColorStop(1, '#cddcec'); c.fillStyle = f2; } c.beginPath();
    c.moveTo(520, 580); c.lineTo(640, 440); c.lineTo(760, 300); c.lineTo(860, 410); c.lineTo(940, 380); c.lineTo(1080, 500);
    c.lineTo(1260, 410); c.lineTo(1330, 380); c.lineTo(1480, 500); c.lineTo(1620, 430); c.lineTo(1700, 420); c.lineTo(1820, 520); c.lineTo(1960, 470); c.lineTo(1960, 600); c.lineTo(520, 600); c.fill();
    c.fillStyle = 'rgba(255,255,255,.95)';
    for (const [px, py, w] of [[760, 300, 52], [1330, 380, 46], [1700, 420, 44], [1010, 340, 38]]) {
      c.beginPath(); c.moveTo(px, py); c.lineTo(px - w * 0.8, py + w * 1.0); c.lineTo(px - w * 0.3, py + w * 0.82); c.lineTo(px, py + w * 1.15); c.lineTo(px + w * 0.35, py + w * 0.84); c.lineTo(px + w * 0.85, py + w * 1.0); c.closePath(); c.fill();
    }

    // ---- the big snowy mountain on the left
    const mg = c.createLinearGradient(0, 80, 0, 680); mg.addColorStop(0, '#8e9db8'); mg.addColorStop(1, '#62748f');
    c.fillStyle = mg; c.beginPath();
    c.moveTo(-200, 720); c.lineTo(-100, 640); c.lineTo(60, 400); c.lineTo(170, 240); c.lineTo(260, 90);
    c.lineTo(340, 200); c.lineTo(440, 300); c.lineTo(550, 430); c.lineTo(680, 590); c.lineTo(820, 680); c.lineTo(-200, 760); c.closePath(); c.fill();
    c.fillStyle = 'rgba(25,40,75,.22)'; c.beginPath();
    c.moveTo(260, 90); c.lineTo(340, 200); c.lineTo(440, 300); c.lineTo(550, 430); c.lineTo(680, 590); c.lineTo(820, 680); c.lineTo(520, 680); c.lineTo(400, 470); c.lineTo(300, 330); c.closePath(); c.fill();
    { const ml = c.createLinearGradient(60, 300, 300, 520); ml.addColorStop(0, 'rgba(255,255,255,.14)'); ml.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = ml; c.beginPath(); c.moveTo(260, 90); c.lineTo(300, 330); c.lineTo(400, 470); c.lineTo(520, 680); c.lineTo(-200, 740); c.lineTo(-100, 640); c.lineTo(60, 400); c.lineTo(170, 240); c.closePath(); c.fill(); }
    // snow cap with a ragged lower edge and a few snowy gullies
    c.fillStyle = '#f7fcff'; c.beginPath();
    c.moveTo(260, 90); c.lineTo(190, 190); c.lineTo(214, 200); c.lineTo(176, 262); c.lineTo(232, 244); c.lineTo(250, 292); c.lineTo(286, 246);
    c.lineTo(318, 290); c.lineTo(334, 232); c.lineTo(372, 250); c.lineTo(352, 214); c.lineTo(340, 200); c.closePath(); c.fill();
    c.fillStyle = 'rgba(160,200,235,.45)'; c.beginPath(); c.moveTo(260, 90); c.lineTo(340, 200); c.lineTo(372, 250); c.lineTo(334, 232); c.lineTo(318, 290); c.lineTo(286, 246); c.lineTo(270, 180); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(245,250,255,.55)'; c.lineWidth = 7; c.lineCap = 'round';
    for (const [x1, y1, x2, y2] of [[214, 278, 190, 330], [300, 296, 306, 372], [380, 290, 420, 350], [150, 300, 120, 362]]) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }

    // ---- hills (three soft layers), calm greens so the pop-ups stand out
    const hill = (col, pts) => { c.fillStyle = col; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < pts.length; k += 3) c.bezierCurveTo(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], pts[k + 2][0], pts[k + 2][1]); c.lineTo(pts[pts.length - 1][0], 700); c.lineTo(pts[0][0], 700); c.closePath(); c.fill(); };
    const hg = (a, b, y0, y1) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
    hill(hg('#b2d8a8', '#9cc795', 470, 640), [[520, 600], [640, 500], [820, 470], [980, 540], [1100, 590], [1260, 490], [1440, 520], [1560, 540], [1700, 480], [1960, 520]]);
    hill(hg('#98cd8c', '#80b878', 540, 690), [[560, 650], [700, 560], [860, 540], [1000, 600], [1140, 640], [1300, 560], [1470, 590], [1580, 600], [1760, 560], [1960, 600]]);

    // ---- meadow: one big calm ground shape, no gaps below the hills
    const gr = c.createLinearGradient(0, 540, 0, H);
    gr.addColorStop(0, '#9bd873'); gr.addColorStop(0.5, '#72bb58'); gr.addColorStop(1, '#5aa347');
    c.fillStyle = gr; c.beginPath();
    c.moveTo(-200, 548); c.bezierCurveTo(100, 510, 420, 556, 700, 600);
    c.bezierCurveTo(1000, 640, 1300, 606, 1560, 618); c.bezierCurveTo(1700, 622, 1840, 604, 2100, 596);
    c.lineTo(2100, H + 40); c.lineTo(-200, H + 40); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,.06)';
    for (const [x, y, rx, ry] of [[300, 760, 360, 70], [1050, 900, 420, 80], [1500, 1000, 360, 60], [600, 1000, 340, 60]]) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); }

    // ---- ocean, beach (right) — drawn before the river so the river flows over the beach into the sea
    c.save();
    c.beginPath();
    c.moveTo(1560, 736); c.bezierCurveTo(1528, 790, 1512, 870, 1520, H + 20);
    c.lineTo(4000, H + 20); c.lineTo(4000, 662);
    c.lineTo(1960, 662); c.bezierCurveTo(1780, 676, 1620, 700, 1560, 736);
    c.closePath(); c.clip();
    const og = c.createLinearGradient(0, 650, 0, H); og.addColorStop(0, '#5cb8f0'); og.addColorStop(0.5, '#2f8fdc'); og.addColorStop(1, '#17588f');
    c.fillStyle = og; c.fillRect(1400, 600, 3000, 1400);
    c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 3; c.lineCap = 'round';
    for (let k = 0; k < 7; k++) {
      c.beginPath();
      for (let x = 1520; x <= 2000; x += 8) { const y = 700 + k * 54 + Math.sin(x / (46 + k * 6) + t * (1.2 + k * 0.1) + k) * (2.5 + k * 0.5); x === 1520 ? c.moveTo(x, y) : c.lineTo(x, y); }
      c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,.5)';
    for (let k = 0; k < 26; k++) {   // glints on the water
      const gx = 1560 + ((k * 137) % 360), gy = 690 + ((k * 61) % 360), a = Math.max(0, Math.sin(t * 1.6 + k * 1.7));
      if (a > 0.2) { c.globalAlpha = a * 0.7; c.fillRect(gx, gy, 14 + (k % 4) * 4, 2.5); }
    }
    c.globalAlpha = 1;
    c.restore();
    const bg = c.createLinearGradient(0, 740, 0, H); bg.addColorStop(0, '#f1e4bb'); bg.addColorStop(1, '#dccb98');
    c.fillStyle = bg; c.beginPath();
    c.moveTo(1556, 732); c.bezierCurveTo(1516, 790, 1536, 900, 1572, H); c.lineTo(1640, H); c.bezierCurveTo(1590, 900, 1570, 790, 1600, 744); c.closePath(); c.fill();
    c.strokeStyle = `rgba(255,255,255,${0.55 + 0.25 * Math.sin(t * 1.4)})`; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(1598, 746); c.bezierCurveTo(1568, 790, 1588, 900, 1638, H); c.stroke();

    // ---- a natural lake in a lowland basin (with a gentle shore)
    c.fillStyle = 'rgba(232,222,180,.75)'; c.beginPath(); c.ellipse(780, 836, 168, 64, 0.03, 0, TAU); c.fill();
    c.fillStyle = 'rgba(210,228,170,.6)'; c.beginPath(); c.ellipse(780, 836, 190, 76, 0.03, 0, TAU); c.fill();
    c.save(); c.beginPath(); c.ellipse(780, 832, 150, 54, 0.03, 0, TAU); c.clip();
    const lg = c.createLinearGradient(0, 780, 0, 886); lg.addColorStop(0, '#7fd0fb'); lg.addColorStop(1, '#2f86d4');
    c.fillStyle = lg; c.fillRect(600, 770, 360, 130);
    c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 2.5; c.lineCap = 'round';
    for (let k = 0; k < 4; k++) { c.beginPath(); for (let x = 620; x <= 940; x += 8) { const y = 806 + k * 17 + Math.sin(x / 30 + t * 1.8 + k * 1.3) * 2.5; x === 620 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); }
    c.restore();
    c.strokeStyle = 'rgba(20,80,130,.25)'; c.lineWidth = 3; c.beginPath(); c.ellipse(780, 832, 150, 54, 0.03, 0, TAU); c.stroke();

    // ---- the river (animated): flows from the snow down through the valley, widening toward the viewer, into the sea
    drawRiver(c, t);
    { const eg = c.createRadialGradient(1650, 792, 4, 1650, 792, 78); eg.addColorStop(0, 'rgba(70,160,228,.95)'); eg.addColorStop(0.55, 'rgba(70,160,228,.7)'); eg.addColorStop(1, 'rgba(70,160,228,0)'); c.fillStyle = eg; c.beginPath(); c.arc(1650, 792, 78, 0, TAU); c.fill(); }

    // ---- trees and greenery: small natural groves (mixed pines and round trees), kept off the water
    const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    const grove = (cx, cy, n, spread, seed, pineShare) => {
      const out = [];
      for (let k = 0; k < n; k++) out.push([cx + (hash(seed + k) - 0.5) * 2 * spread, cy + (hash(seed + k + 50) - 0.5) * spread * 0.45, 38 + hash(seed + k + 90) * 30, hash(seed + k + 130) < pineShare]);
      return out;
    };
    const trees = [].concat(
      [[70, 640, 120, true], [150, 668, 96, true], [40, 742, 102, true], [236, 706, 86, true], [310, 690, 76, true]],
      grove(1040, 600, 3, 40, 1, 0.6), grove(1210, 600, 4, 50, 11, 0.2), grove(1390, 594, 5, 70, 21, 0.4),
      grove(1620, 616, 3, 40, 31, 0.3), grove(1770, 606, 4, 60, 41, 0.3),
      grove(520, 820, 3, 40, 51, 0.2), grove(1030, 826, 3, 50, 61, 0.1), grove(1220, 880, 4, 70, 71, 0.2), grove(380, 905, 3, 50, 81, 0.5), grove(600, 650, 2, 20, 91, 0.0)
    ).sort((u, v) => u[1] - v[1]);
    for (const [x, y, sz, isPine] of trees) isPine ? pine(c, x, y, sz) : tree(c, x, y, sz);
    // soft meadow flowers (tiny, low contrast)
    for (let k = 0; k < 60; k++) {
      const fx = 80 + ((k * 211) % 1400), fy = 700 + ((k * 97) % 330);
      if (fx > 600 && fx < 960 && fy > 770 && fy < 900) continue;
      c.fillStyle = k % 3 ? 'rgba(255,255,255,.55)' : 'rgba(255,226,120,.6)'; c.beginPath(); c.arc(fx, fy, 3, 0, TAU); c.fill();
    }
  }

  /* ========================= WEATHER (too loud) ========================= */
  function weather(c, t, a) {
    if (a <= 0.003) return;
    c.save();
    c.fillStyle = `rgba(45,60,90,${0.55 * a})`; c.fillRect(-2000, -2000, W + 4000, H + 4000);
    for (let i = 0; i < 11; i++) {
      const x = i * 220 - 80 + Math.sin(t * 0.3 + i) * 30, y = -30 + (i % 2) * 40 - (1 - a) * 300;
      c.fillStyle = `rgba(60,72,98,${0.9 * a})`; c.beginPath(); c.arc(x, y, 140, 0, TAU); c.arc(x + 110, y + 30, 120, 0, TAU); c.fill();
    }
    c.strokeStyle = `rgba(190,215,245,${0.55 * a})`; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < 180; i++) {
      const x = mod(i * 97 + t * 90, W + 200) - 60, y = mod(i * 53 + t * 1000 * (0.8 + (i % 5) * 0.08), H + 100) - 50;
      c.moveTo(x, y); c.lineTo(x - 10, y + 34);
    }
    c.stroke();
    // foggy murk over the ocean half, slightly heavier
    // (soft radial fade with no hard edges; this used to be a flat fillRect(1400,200,...) that showed up as a light box)
    c.save(); c.translate(1560, 560); c.scale(1.3, 1);
    const fog = c.createRadialGradient(0, 0, 0, 0, 0, 560);
    fog.addColorStop(0, `rgba(198,214,226,${0.2 * a})`); fog.addColorStop(0.6, `rgba(198,214,226,${0.1 * a})`); fog.addColorStop(1, 'rgba(198,214,226,0)');
    c.fillStyle = fog; c.fillRect(-800, -700, 1600, 1400); c.restore();
    lightning(c, t, a);
    c.restore();
  }

  /* ---- lightning: only while the storm is fully in. One soft flash at a time, then a random 1-3 s gap
         (so never more than 1 flash per second; one smooth pulse, no strobing). ---- */
  const STORM = window.__storm = { next: 0, t0: -9, bolt: null, count: 0, armed: false };
  const FLASH_LEN = 0.55;
  function makeBolt() {
    const rnd = (a, b) => a + Math.random() * (b - a);
    const x0 = rnd(330, W - 330), pts = [[x0, 150]], branches = [];
    let x = x0, y = 150; const yEnd = rnd(640, 900);
    while (y < yEnd) {
      y += rnd(40, 80); x += rnd(-55, 55); pts.push([x, y]);
      if (Math.random() < 0.28 && y < yEnd - 120) {
        const br = [[x, y]]; let bx = x, by = y; const dir = Math.random() < 0.5 ? -1 : 1;
        for (let k = 0; k < 3; k++) { by += rnd(30, 60); bx += dir * rnd(20, 55); br.push([bx, by]); }
        branches.push(br);
      }
    }
    return { pts, branches };
  }
  function strokePath(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke(); }
  function lightning(c, t, a) {
    const S = STORM;
    if (a < 0.9) { if (a < 0.05) { S.armed = false; } return; }          // wait for the storm to be fully in
    if (!S.armed) { S.armed = true; S.next = t + 0.5 + Math.random() * 1.0; }
    if (t >= S.next) { S.t0 = t; S.bolt = makeBolt(); S.count++; S.next = t + FLASH_LEN + 1 + Math.random() * 2; }   // 1-3 s of quiet between flashes
    const age = t - S.t0;
    if (age < 0 || age > FLASH_LEN || !S.bolt) return;
    const env = age < 0.04 ? age / 0.04 : Math.pow(1 - (age - 0.04) / (FLASH_LEN - 0.04), 2);   // quick rise, smooth fall
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    c.fillStyle = `rgba(235,240,255,${0.38 * env})`; c.fillRect(-2000, -2000, W + 4000, H + 4000);   // brief screen flash
    const boltA = Math.min(1, env * 1.4);
    for (const [w, col] of [[26, `rgba(150,170,255,${0.18 * boltA})`], [12, `rgba(190,205,255,${0.35 * boltA})`], [5, `rgba(255,255,255,${0.95 * boltA})`]]) {
      c.strokeStyle = col; c.lineWidth = w; strokePath(c, S.bolt.pts);
      c.lineWidth = Math.max(2, w * 0.55); for (const b of S.bolt.branches) strokePath(c, b);
    }
    c.restore();
  }

  /* ========================= term packing + drawing ========================= */
  const LABEL_FONT = 26;  // on-scene label size is unchanged; only the graphics grew 15%
  function fontSize(size) { return LABEL_FONT; }
  function termRect(term, x, y, size) {
    const fs = LABEL_FONT;
    const lw = String(term).length * fs * 0.58 + 34;
    const hw = Math.max(size * 0.46, lw / 2);
    return { x1: x - hw, y1: y - size * 0.48, x2: x + hw, y2: y + size * 0.5 + fs * 0.78 };
  }
  function rectOverlap(a, b) {
    const dx = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1), dy = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
    return (dx > 0 && dy > 0) ? { dx, dy } : null;
  }
  function artSizeFor(n) { return ART_PACKED; }  // one size so a full summon never overlaps
  function pack(items, size) {
    const pad = 8, minX = 130, maxX = W - 130, minY = 160, maxY = 845;
    for (let it = 0; it < 900; it++) {
      let moved = false;
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const o = rectOverlap(termRect(items[i].term, items[i].x, items[i].y, size), termRect(items[j].term, items[j].x, items[j].y, size));
          if (!o) continue;
          moved = true;
          if (o.dy <= o.dx) {
            const s = items[i].y <= items[j].y ? -1 : 1;
            items[i].y += s * (o.dy / 2 + pad / 2); items[j].y -= s * (o.dy / 2 + pad / 2);
          } else {
            const s = items[i].x <= items[j].x ? -1 : 1;
            items[i].x += s * (o.dx / 2 + pad / 2); items[j].x -= s * (o.dx / 2 + pad / 2);
          }
        }
      }
      for (const p of items) { p.x = clamp(p.x, minX, maxX); p.y = clamp(p.y, minY, maxY); }
      if (!moved) break;
      if (it > 200 && it % 7 === 0) { // break deadlocks at the edges
        for (const p of items) { p.x += (Math.random() - 0.5) * 8; p.y += (Math.random() - 0.5) * 8; }
      }
    }
    return items;
  }
  function overlapsOf(items, size) {
    let n = 0;
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (rectOverlap(termRect(items[i].term, items[i].x, items[i].y, size), termRect(items[j].term, items[j].x, items[j].y, size))) n++;
    return n;
  }
  function placeOne(word, present) {
    const size = artSizeFor(present.length + 1);
    const act = present.filter(p => p.state !== 'fleeing');
    const home = { x: word.x != null ? word.x : 960, y: word.y != null ? word.y : 540 };
    const occupied = act.map(p => ({ term: p.word.term, x: p.x, y: p.y }));
    const trial = { term: word.term, x: home.x, y: home.y };
    const hits = occupied.some(p => rectOverlap(termRect(trial.term, trial.x, trial.y, size), termRect(p.term, p.x, p.y, size)));
    if (!hits) return { x: trial.x, y: trial.y };
    pack(occupied.concat(trial), size);
    return { x: trial.x, y: trial.y };
  }
  function placeAll(words, already) {
    const here = new Set((already || []).filter(p => p.state !== 'fleeing').map(p => p.word.id));
    const size = ART_PACKED;
    const items = [];
    for (const p of (already || []).filter(p => p.state !== 'fleeing')) items.push({ term: p.word.term, x: p.x, y: p.y, ref: p });
    const fresh = [];
    for (const w of words) if (!here.has(w.id)) {
      const it = { term: w.term, x: w.x != null ? w.x : 960, y: w.y != null ? w.y : 540, word: w };
      items.push(it); fresh.push(it);
    }
    pack(items, size);
    return { size, placed: fresh, all: items };
  }

  const RARITY_COL = { common: null, uncommon: '#bfe6ff', rare: '#ffd23f' };
  function label(c, text, x, y, size) {
    c.font = `800 ${size}px "Trebuchet MS","Segoe UI",system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(text).width + 34, h = size * 1.5;
    c.fillStyle = 'rgba(14,40,80,.82)'; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#fff'; c.fillText(text, x, y + 1);
  }
  const FLEE_DUR = 2.0;
  /* Shared visual position so tests and the canvas use the same path. */
  function fleePos(p) {
    const dur = (typeof EngineConst !== 'undefined' && EngineConst.FLEE_DUR) || FLEE_DUR;
    const k = Math.min(1, Math.max(0, (p.ft || 0) / dur));
    const dist = W + 400;
    const dir = p.dir || 1;
    const x = p.x + dir * (k * (dist + 120)), y = p.y - Math.sin(k * Math.PI) * 70;
    return { x, y, k, alpha: 1, onscreen: x > -140 && x < W + 140 && y > -140 && y < H + 140 };
  }
  function drawPos(p, now, animT, frozen) {
    const age = now - p.born;
    let x = p.x, y = p.y, sc = 1, alpha = 1, bob = 0;
    if (p.state !== 'fleeing' && (p.state === 'in' || age < 1.4)) {
      const k = Math.min(1, age / 1.2); const e = 1 - Math.pow(1 - k, 3);
      sc = e * (1 + Math.sin(k * Math.PI) * 0.18); y += (1 - e) * 90; alpha = Math.min(1, k * 2.2);
    }
    bob = frozen ? 0 : Math.sin(animT * 1.7 + (p.phase || 0)) * 5;
    if (p.state === 'fleeing') {
      const f = fleePos(p); x = f.x; y = f.y; alpha = 1; sc = 1; bob = 0;
    }
    return { x, y, sc, alpha, bob };
  }
  function drawTerm(c, p, now, animT, frozen, artSize) {
    const w = p.word, size = artSize || ART;
    const { x, y, sc, alpha, bob } = drawPos(p, now, animT, frozen);
    if (alpha <= 0.01 || sc <= 0.01) return;
    c.save(); c.globalAlpha = alpha; c.translate(x, y + bob);
    const rc = RARITY_COL[w.rarity];
    if (rc) {
      const n = w.rarity === 'rare' ? 5 : 3, ring = size * 0.72;
      for (let i = 0; i < n; i++) { const a = animT * (w.rarity === 'rare' ? 0.8 : 0.5) + i * TAU / n; const r = ring + Math.sin(animT * 2 + i) * 6; const s = (w.rarity === 'rare' ? 12 : 8) * (0.7 + 0.3 * Math.sin(animT * 3 + i * 2)); Art.util.sparkle(c, Math.cos(a) * r, Math.sin(a) * r * 0.8 - 8, s * sc, rc); }
      if (w.rarity === 'rare') { const g = c.createRadialGradient(0, 0, 40, 0, 0, ring + 8); g.addColorStop(0, 'rgba(255,225,100,.0)'); g.addColorStop(0.8, 'rgba(255,225,100,.28)'); g.addColorStop(1, 'rgba(255,225,100,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, ring + 8, 0, TAU); c.fill(); }
    }
    c.save(); c.scale(sc, sc); Art.draw(c, w.art, 0, 0, size, animT + p.phase); c.restore();
    label(c, w.term, 0, size * 0.66 * Math.max(0.6, sc), fontSize(size));
    c.restore();
  }

  const SCENES = { water: drawLand };   // chapter scene id -> draw(ctx, t) on the 1920x1080 stage
  const IMAGES = {};   // id -> { url, img, state: 'loading'|'ready'|'missing' }
  function imageState(id) { return (IMAGES[id] && IMAGES[id].state) || 'none'; }
  /* Image scene: cover-fit a preloaded 1920x1080 bitmap. If the file is missing, still loading, or fails,
     draw the Water scene (the painting when it is ready, otherwise the coded landscape) so the stage never goes blank.
     Fetch first so a 404 does not log a console error. */
  function registerImage(id, url) {
    if (!id) return;
    const prev = IMAGES[id];
    if (prev && prev.abort) { try { prev.abort.abort(); } catch (e) {} }
    if (!url) {
      delete IMAGES[id];
      if (id !== 'water') delete SCENES[id];
      syncIfCurrent(id);
      return;
    }
    const rec = { url, img: null, state: 'loading', abort: (typeof AbortController === 'function') ? new AbortController() : null };
    IMAGES[id] = rec;
    register(id, function (c, t) {
      const img = rec.img;
      if (rec.state === 'ready' && img && img.naturalWidth > 0) { c.drawImage(img, 0, 0, W, H); return; }
      (id !== 'water' ? SCENES.water : drawLand)(c, t);
    });
    setImageState(id, rec, 'loading');
    const opts = { cache: 'no-cache' };
    if (rec.abort) opts.signal = rec.abort.signal;
    Promise.resolve().then(() => fetch(url, opts)).then(r => {
      if (!r.ok) { setImageState(id, rec, 'missing'); return; }
      return r.blob();
    }).then(blob => {
      if (!blob || rec !== IMAGES[id]) return;
      rec.img = new Image();
      rec.img.onload = () => { setImageState(id, rec, (rec === IMAGES[id] && rec.img.naturalWidth > 0) ? 'ready' : 'missing'); };
      rec.img.onerror = () => { setImageState(id, rec, 'missing'); };
      rec.img.src = URL.createObjectURL(blob);
    }).catch(err => {
      if (err && err.name === 'AbortError') return;
      setImageState(id, rec, 'missing');
    });
  }
  function drawScene(c, t) {
    const id = window.Chapters ? window.Chapters.current().scene : 'water';
    /* reduced motion: the landscape holds still (clouds, sun rays, water); the too-loud storm still shows */
    (SCENES[id] || drawLand)(c, REDUCED ? 0 : t);
  }
  function register(id, fn) { SCENES[id] = fn; }
  /* Letterbox colour: set #stage[data-bg] to the scene that is actually painted.
     Image units use their colour only when imageState is 'ready'; while loading or after a
     failed/missing load the canvas draws Water, so the letterbox uses Water's colours.
     Clear it for Fun scenes, States, and the chooser so the default #7ec8f0 stays. */
  const STAGE_EDGE_IDS = { water: 1, 'g4-exploring-space': 1, 'g5-the-american-west': 1, 'g5-energy-and-electricity': 1, 'g3-plant-life': 1, 'g4-geography': 1 };
  function paintedStageBg(sceneId) {
    if (!sceneId || !STAGE_EDGE_IDS[sceneId]) return '';
    if (sceneId !== 'water' && imageState(sceneId) !== 'ready') return 'water';
    return sceneId;
  }
  function syncStageEdge(sceneId) {
    const st = document.getElementById('stage');
    if (!st) return;
    const id = paintedStageBg(sceneId);
    if (id) { if (st.getAttribute('data-bg') !== id) st.setAttribute('data-bg', id); }
    else if (st.hasAttribute('data-bg')) st.removeAttribute('data-bg');
  }
  function syncIfCurrent(id) {
    if (typeof window.App === 'undefined' || App.isFun || App.mode === 'choose') return;
    const cur = window.Chapters && Chapters.current() && Chapters.current().scene;
    if (cur === id) syncStageEdge(cur);
  }
  function setImageState(id, rec, state) {
    if (rec) rec.state = state;
    syncIfCurrent(id);
  }
  window.Scenes = { W, H, ART, ART_PACKED, draw: drawScene, register, registerImage, imageState, weather, drawTerm, drawPos, fleePos, label, termRect, pack, placeOne, placeAll, artSizeFor, overlapsOf, syncStageEdge };
})();

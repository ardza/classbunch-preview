/* One continuous water landscape + "too loud" weather, all drawn in code.
   Logical size 1920 x 1080 (16:9, made for a projector).
   Journey: glacier/mountain at the left, river through the valley, a town
   (reservoir, dam, water tower, treatment, canal, channel) in the middle,
   ocean on the right, sky / atmosphere / clouds above. */
(function () {
  const TAU = Math.PI * 2, W = 1920, H = 1080;
  const ART = 140, ART_PACKED = 118;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function mod(a, n) { return ((a % n) + n) % n; }
  function bigCloud(c, x, y, s, a) {
    c.fillStyle = `rgba(255,255,255,${a})`;
    c.beginPath(); c.arc(x, y, s * 0.5, 0, TAU); c.arc(x + s * 0.55, y + s * 0.08, s * 0.42, 0, TAU); c.arc(x - s * 0.55, y + s * 0.1, s * 0.38, 0, TAU);
    c.arc(x + s * 0.1, y - s * 0.3, s * 0.4, 0, TAU); c.fill();
  }
  function sun(c, x, y, r, t) {
    const g = c.createRadialGradient(x, y, r * 0.5, x, y, r * 3.2); g.addColorStop(0, 'rgba(255,240,170,.75)'); g.addColorStop(1, 'rgba(255,240,170,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3.2, 0, TAU); c.fill();
    c.save(); c.translate(x, y); c.rotate(t * 0.05); c.strokeStyle = 'rgba(255,225,110,.55)'; c.lineWidth = 6; c.lineCap = 'round';
    for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); c.beginPath(); c.moveTo(r * 1.35, 0); c.lineTo(r * 1.75, 0); c.stroke(); } c.restore();
    c.fillStyle = '#ffd84a'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = '#fff3a8'; c.beginPath(); c.arc(x - r * 0.25, y - r * 0.25, r * 0.55, 0, TAU); c.fill();
  }
  function pine(c, x, y, s, col) {
    c.fillStyle = '#6b4a2b'; c.fillRect(x - s * 0.05, y - s * 0.1, s * 0.1, s * 0.25);
    for (let i = 0; i < 3; i++) {
      c.fillStyle = col || '#2f7d46'; c.beginPath();
      const top = y - s * 0.95 + i * s * 0.22;
      const half = s * (0.28 + i * 0.1);
      c.moveTo(x, top); c.lineTo(x + half, y - s * 0.15 + i * s * 0.22); c.lineTo(x - half, y - s * 0.15 + i * s * 0.22); c.closePath(); c.fill();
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
  const RIVER = catmull([[340, 330], [390, 410], [360, 510], [440, 590], [580, 640], [740, 675], [920, 705], [1100, 730], [1280, 755], [1460, 800], [1650, 845], [2000, 880]], 16);

  /* ===================== THE ONE SCENE ===================== */
  function drawLand(c, t) {
    // sky
    const sg = c.createLinearGradient(0, -400, 0, 520); sg.addColorStop(0, '#3d9ee0'); sg.addColorStop(0.45, '#7ec8f4'); sg.addColorStop(1, '#e7f7ff');
    c.fillStyle = sg; c.fillRect(-2000, -2000, W + 4000, 520 + 2000);
    sun(c, 980, 95, 48, t);
    for (const [x, y, s, v, a] of [[80, 90, 130, 6, .9], [620, 70, 150, 4, .85], [1180, 80, 120, 7, .88], [1500, 160, 110, 5, .8], [1780, 90, 100, 8, .82]]) {
      bigCloud(c, mod(x + t * v + 300, W + 600) - 300, y, s, a);
    }
    // soft vapor rising from the sea
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 9; c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      for (let y = 0; y < 140; y += 6) { const x = 1500 + i * 70 + Math.sin(y * 0.06 + t * 1.4 + i) * 9; y === 0 ? c.moveTo(x, 780) : c.lineTo(x, 780 - y); }
      c.stroke();
    }

    // far mountains
    c.fillStyle = '#9db8d6'; c.beginPath();
    c.moveTo(-2000, 520); c.lineTo(200, 520); c.lineTo(340, 280); c.lineTo(480, 400); c.lineTo(620, 250); c.lineTo(780, 420);
    c.lineTo(960, 300); c.lineTo(1140, 430); c.lineTo(1320, 340); c.lineTo(1600, 500); c.lineTo(4000, 500); c.lineTo(4000, H + 400); c.lineTo(-2000, H + 400); c.fill();
    c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(340, 280); c.lineTo(290, 350); c.lineTo(325, 340); c.lineTo(350, 370); c.lineTo(390, 330); c.lineTo(360, 300); c.fill();
    c.beginPath(); c.moveTo(620, 250); c.lineTo(580, 320); c.lineTo(610, 310); c.lineTo(635, 340); c.lineTo(670, 300); c.lineTo(640, 270); c.fill();
    c.beginPath(); c.moveTo(960, 300); c.lineTo(920, 360); c.lineTo(950, 350); c.lineTo(975, 375); c.lineTo(1010, 340); c.lineTo(980, 315); c.fill();

    // big glacier mountain (left)
    const mg = c.createLinearGradient(0, 40, 0, 620); mg.addColorStop(0, '#8e9bb0'); mg.addColorStop(1, '#5d6c82');
    c.fillStyle = mg; c.beginPath();
    c.moveTo(-2000, 680); c.lineTo(-80, 680); c.lineTo(80, 360); c.lineTo(180, 220); c.lineTo(260, 80); c.lineTo(350, 210); c.lineTo(440, 300); c.lineTo(560, 480); c.lineTo(680, 640); c.lineTo(-80, 680); c.fill();
    // glacier ice
    const gg = c.createLinearGradient(0, 80, 0, 420); gg.addColorStop(0, '#f6fdff'); gg.addColorStop(0.45, '#d5f0fb'); gg.addColorStop(1, '#8fd0f2');
    c.fillStyle = gg; c.beginPath();
    c.moveTo(260, 80); c.lineTo(180, 220); c.lineTo(210, 230); c.lineTo(230, 280); c.lineTo(280, 240); c.lineTo(330, 300); c.lineTo(350, 210); c.fill();
    c.fillStyle = gg; c.beginPath();
    c.moveTo(200, 250); c.lineTo(310, 270); c.lineTo(380, 360); c.lineTo(420, 400); c.lineTo(360, 430); c.lineTo(280, 390); c.lineTo(210, 340); c.fill();
    c.strokeStyle = 'rgba(90,160,210,.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(250, 200); c.lineTo(280, 300); c.moveTo(310, 220); c.lineTo(340, 340); c.stroke();
    // mountain shade
    c.fillStyle = 'rgba(20,40,70,.2)'; c.beginPath(); c.moveTo(260, 80); c.lineTo(350, 210); c.lineTo(440, 300); c.lineTo(560, 480); c.lineTo(680, 640); c.lineTo(500, 640); c.lineTo(360, 360); c.fill();
    // meltwater off the glacier
    c.strokeStyle = '#5ab9f6'; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(340, 330); c.lineTo(360, 300); c.stroke();

    // mid hills (reservoir sits in these)
    c.fillStyle = '#7bb86d'; c.beginPath();
    c.moveTo(700, 520); c.bezierCurveTo(820, 380, 980, 360, 1120, 400); c.bezierCurveTo(1240, 430, 1360, 390, 1500, 450);
    c.lineTo(1500, 560); c.lineTo(700, 560); c.fill();
    c.fillStyle = '#8fcf6b'; c.beginPath();
    c.moveTo(900, 500); c.bezierCurveTo(1040, 420, 1180, 440, 1300, 480); c.lineTo(1300, 560); c.lineTo(900, 560); c.fill();

    // reservoir lake in the hills
    c.save();
    c.beginPath(); c.ellipse(1040, 355, 130, 55, -0.15, 0, TAU); c.clip();
    const rg = c.createLinearGradient(0, 310, 0, 410); rg.addColorStop(0, '#6cc4fb'); rg.addColorStop(1, '#2b87d6');
    c.fillStyle = rg; c.fillRect(880, 300, 320, 120);
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2.5; c.beginPath();
    for (let x = 920; x < 1160; x += 6) { const y = 350 + Math.sin(x / 28 + t * 2) * 3; x === 920 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke();
    c.restore();
    c.strokeStyle = 'rgba(20,60,100,.35)'; c.lineWidth = 3; c.beginPath(); c.ellipse(1040, 355, 130, 55, -0.15, 0, TAU); c.stroke();
    // dam wall
    c.fillStyle = '#c3c8d0'; c.beginPath(); c.moveTo(1148, 360); c.lineTo(1198, 360); c.lineTo(1210, 470); c.lineTo(1138, 470); c.closePath(); c.fill();
    c.strokeStyle = '#6f7a8a'; c.lineWidth = 2; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(1152, 380 + i * 18); c.lineTo(1204, 380 + i * 18); c.stroke(); }
    c.fillStyle = 'rgba(86,176,248,.85)'; for (let i = 0; i < 3; i++) c.fillRect(1162 + i * 14, 470, 8, 18 + Math.sin(t * 4 + i) * 4);

    // main ground
    const gr = c.createLinearGradient(0, 420, 0, H); gr.addColorStop(0, '#8fd16a'); gr.addColorStop(0.55, '#5eaf4c'); gr.addColorStop(1, '#4a9440');
    c.fillStyle = gr; c.beginPath();
    c.moveTo(-2000, H + 800); c.lineTo(-2000, 500); c.bezierCurveTo(200, 460, 500, 480, 800, 520);
    c.bezierCurveTo(1100, 560, 1300, 540, 1480, 580); c.lineTo(1480, 820); c.lineTo(-2000, 900); c.fill();
    // coastal plain / fields
    c.fillStyle = '#7ec45e'; c.beginPath();
    c.moveTo(1280, 620); c.bezierCurveTo(1400, 580, 1550, 600, 1700, 640); c.lineTo(1700, 820); c.lineTo(1280, 800); c.fill();
    // dry drought patch (upper right of fields)
    c.fillStyle = '#d9a768'; c.beginPath(); c.ellipse(1680, 560, 110, 48, 0.2, 0, TAU); c.fill();
    c.strokeStyle = '#8a5a2c'; c.lineWidth = 2; c.beginPath(); c.moveTo(1610, 545); c.lineTo(1640, 570); c.lineTo(1630, 590); c.moveTo(1660, 540); c.lineTo(1690, 575); c.moveTo(1710, 550); c.lineTo(1735, 580); c.stroke();
    // irrigation rows
    c.strokeStyle = 'rgba(70,120,40,.5)'; c.lineWidth = 5;
    for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(1520 + i * 28, 620); c.lineTo(1500 + i * 36, 720); c.stroke(); }

    // town terrace
    c.fillStyle = '#c9c2b2'; c.fillRect(1180, 600, 360, 18);
    const homes = [[1210, 72, '#f2c46d', '#c9543f'], [1288, 90, '#f5e4b8', '#4a6fa5'], [1370, 70, '#e9a07a', '#7a4b3a'], [1448, 86, '#d8e8f4', '#c9543f'], [1520, 74, '#f2d36d', '#3f7a6b']];
    for (const [x, wdt, wall, roof] of homes) house(c, x, 600, wdt, wall, roof);
    // water tower (drawn as part of the town skyline, the vocab icon sits near it)
    c.fillStyle = '#aeb7c3'; c.fillRect(1368, 430, 8, 90); c.fillRect(1396, 430, 8, 90);
    c.strokeStyle = '#6f7a8a'; c.lineWidth = 2; c.beginPath(); c.moveTo(1372, 470); c.lineTo(1400, 500); c.moveTo(1400, 470); c.lineTo(1372, 500); c.stroke();
    c.fillStyle = '#cfe0f2'; c.beginPath(); c.ellipse(1386, 415, 28, 22, 0, 0, TAU); c.fill(); c.strokeStyle = '#4a5a70'; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#6f8fb0'; c.beginPath(); c.moveTo(1356, 404); c.lineTo(1386, 382); c.lineTo(1416, 404); c.fill();
    // treatment building
    c.fillStyle = '#cfd6df'; c.fillRect(1210, 548, 86, 52); c.fillStyle = '#5ab4f4'; c.fillRect(1220, 564, 30, 28); c.fillStyle = '#9a8a5a'; c.fillRect(1256, 564, 30, 28);
    c.fillStyle = '#8a96a6'; c.fillRect(1238, 536, 30, 14);

    // trees
    for (const [x, y, s] of [[80, 620, 110], [160, 660, 90], [620, 500, 80], [780, 530, 95], [880, 510, 70], [1500, 590, 85], [1120, 560, 75], [70, 760, 100]]) pine(c, x, y, s);
    tree(c, 980, 620, 70); tree(c, 1480, 640, 65);

    // wetland reeds near the river bend
    c.fillStyle = '#58a8d8'; c.beginPath(); c.ellipse(1110, 810, 90, 28, 0, 0, TAU); c.fill();
    c.strokeStyle = '#3f7a30'; c.lineWidth = 3;
    for (const [x, h] of [[1040, 50], [1060, 62], [1080, 46], [1105, 70], [1130, 54], [1155, 64], [1175, 48]]) {
      const sw = Math.sin(t * 1.5 + x) * 3; c.beginPath(); c.moveTo(x, 810); c.quadraticCurveTo(x + sw, 810 - h * 0.5, x + sw, 810 - h); c.stroke();
    }

    // a small freshwater lake beside the river
    const lg = c.createLinearGradient(0, 700, 0, 820); lg.addColorStop(0, '#5eb8f0'); lg.addColorStop(1, '#2b7dcc');
    c.fillStyle = lg; c.beginPath(); c.ellipse(900, 780, 110, 48, 0.05, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2.5; c.beginPath();
    for (let x = 820; x < 980; x += 6) { const y = 775 + Math.sin(x / 26 + t * 2) * 3; x === 820 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke();

    // canal through the lower town, feeding toward the ocean
    c.fillStyle = '#b9ae98'; c.fillRect(1180, 760, 420, 12); c.fillRect(1180, 848, 420, 12);
    const cg = c.createLinearGradient(0, 772, 0, 848); cg.addColorStop(0, '#4aaaf0'); cg.addColorStop(1, '#2670c0');
    c.fillStyle = cg; c.fillRect(1180, 772, 420, 76);
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2.5;
    for (let k = 0; k < 2; k++) { c.beginPath(); for (let x = 1180; x <= 1600; x += 8) { const y = 790 + k * 22 + Math.sin(x / 36 + t * 2 + k) * 3; x === 1180 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); }
    // little boat in the canal
    c.save(); c.translate(1340 + Math.sin(t) * 8, 808); c.fillStyle = '#c05a4a'; c.beginPath(); c.moveTo(-22, 0); c.lineTo(22, 0); c.lineTo(16, 10); c.lineTo(-16, 10); c.fill(); c.restore();

    // OCEAN (right)
    c.save(); c.beginPath();
    c.moveTo(1480, H + 400); c.lineTo(1480, 820); c.bezierCurveTo(1560, 760, 1680, 750, 1920, 740); c.lineTo(4000, 740); c.lineTo(4000, H + 400); c.closePath(); c.clip();
    const og = c.createLinearGradient(0, 740, 0, H); og.addColorStop(0, '#3fa6ea'); og.addColorStop(1, '#14518f');
    c.fillStyle = og; c.fillRect(1400, 700, 3000, 1200);
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 3;
    for (let k = 0; k < 7; k++) {
      c.beginPath();
      for (let x = 1480; x <= 2000; x += 8) { const y = 770 + k * 42 + Math.sin(x / (46 + k * 6) + t * (1.4 + k * 0.1) + k) * (3 + k * 0.4); x === 1480 ? c.moveTo(x, y) : c.lineTo(x, y); }
      c.stroke();
    }
    // sun glitter
    c.fillStyle = 'rgba(255,255,255,.3)';
    for (let i = 0; i < 14; i++) { const x = 1600 + Math.sin(i * 7.1 + t * 1.2) * 50, y = 760 + i * 10; c.fillRect(x - 10, y, 22 - i * 0.6, 3); }
    c.restore();
    // sailboat
    c.save(); c.translate(1620, 790 + Math.sin(t * 1.5) * 3); c.rotate(Math.sin(t * 1.1) * 0.04);
    c.fillStyle = '#b4503f'; c.beginPath(); c.moveTo(-36, 0); c.lineTo(36, 0); c.lineTo(24, 18); c.lineTo(-24, 18); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(2, -4); c.lineTo(2, -58); c.lineTo(30, -4); c.fill();
    c.fillStyle = '#ffe9a8'; c.beginPath(); c.moveTo(-3, -4); c.lineTo(-3, -46); c.lineTo(-24, -4); c.fill();
    c.restore();
    // ice cap / shelf at the far right of the ocean
    c.fillStyle = '#1a5aa8'; c.beginPath(); c.ellipse(1880, 980, 160, 40, 0, 0, TAU); c.fill();
    const ig = c.createLinearGradient(0, 860, 0, 1000); ig.addColorStop(0, '#fff'); ig.addColorStop(1, '#a9dcf5');
    c.fillStyle = ig; c.beginPath(); c.moveTo(1760, 1000); c.bezierCurveTo(1780, 900, 1980, 880, 1980, 1000); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(60,140,200,.45)'; c.lineWidth = 3; c.beginPath(); c.moveTo(1840, 930); c.lineTo(1860, 990); c.stroke();

    // RIVER (on top of the ground, under the vocab icons)
    const R = RIVER, n = R.length;
    for (let i = 0; i < n; i++) { const r = 11 + (i / n) * 28; c.fillStyle = '#5b8d42'; c.beginPath(); c.arc(R[i][0], R[i][1], r + 7, 0, TAU); c.fill(); }
    for (let i = 0; i < n; i++) { const g = i / n; c.fillStyle = `rgb(${72 - g * 12},${170 - g * 20},${240 - g * 10})`; c.beginPath(); c.arc(R[i][0], R[i][1], 11 + g * 28, 0, TAU); c.fill(); }
    for (let i = 0; i < n; i++) { const r = 11 + (i / n) * 28, a = Math.max(0, Math.sin(i * 0.42 - t * 3.2)); if (a > 0.5) { c.fillStyle = `rgba(255,255,255,${(a - 0.5) * 0.7})`; c.beginPath(); c.ellipse(R[i][0], R[i][1], r * 0.55, r * 0.28, 0.5, 0, TAU); c.fill(); } }

    // underground cutaway (bottom left) — soil, groundwater, aquifer
    c.save();
    c.beginPath(); c.moveTo(-2000, H + 200); c.lineTo(-2000, 900); c.lineTo(0, 880); c.bezierCurveTo(250, 860, 500, 900, 780, 980); c.lineTo(780, H + 200); c.closePath(); c.clip();
    c.fillStyle = '#9a6a3c'; c.fillRect(-2000, 860, 3000, 400);
    c.fillStyle = '#7a5230'; c.fillRect(-2000, 960, 3000, 80);
    c.fillStyle = '#5a3a20'; c.fillRect(-2000, 1020, 3000, 200);
    // groundwater band
    c.fillStyle = 'rgba(64,160,240,.45)'; c.beginPath();
    c.moveTo(-2000, 980); for (let x = -200; x <= 800; x += 10) c.lineTo(x, 970 + Math.sin(x / 40 + t) * 3); c.lineTo(800, H + 200); c.lineTo(-2000, H + 200); c.fill();
    // aquifer stones
    c.fillStyle = '#7e8b9e';
    for (const [x, y, r] of [[80, 1040, 14], [160, 1055, 18], [250, 1035, 12], [340, 1050, 16], [430, 1040, 14], [520, 1058, 15], [600, 1045, 13], [200, 1000, 10], [480, 1008, 11]]) {
      c.beginPath(); c.ellipse(x, y, r, r * 0.7, 0, 0, TAU); c.fill();
    }
    // grass cap of the cutaway
    c.fillStyle = '#5eaf4c'; c.fillRect(-2000, 860, 3000, 18);
    c.restore();
    // cutaway edge line
    c.strokeStyle = 'rgba(80,50,20,.55)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 880); c.bezierCurveTo(250, 860, 500, 900, 780, 980); c.stroke();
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
    for (let i = 0; i < 180; i++) {
      const x = mod(i * 97 + t * 90, W + 200) - 60, y = mod(i * 53 + t * 1000 * (0.8 + (i % 5) * 0.08), H + 100) - 50;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - 10, y + 34); c.stroke();
    }
    // foggy murk over the ocean half, slightly heavier
    c.fillStyle = `rgba(198,214,226,${0.22 * a})`; c.fillRect(1400, 200, 2000, H);
    c.restore();
  }

  /* ========================= term packing + drawing ========================= */
  function fontSize(size) { return Math.max(20, Math.round(size * 0.22)); }
  function termRect(term, x, y, size) {
    const fs = fontSize(size);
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
    const pad = 8, minX = 125, maxX = W - 125, minY = 155, maxY = 860;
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
    const x = p.x + dir * (120 + k * dist), y = p.y - Math.sin(k * Math.PI) * 70;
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

  window.Scenes = { W, H, ART, ART_PACKED, draw: drawLand, weather, drawTerm, drawPos, fleePos, label, termRect, pack, placeOne, placeAll, artSizeFor, overlapsOf };
})();

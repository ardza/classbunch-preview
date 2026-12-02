/* One continuous water landscape + "too loud" weather, all drawn in code.
   Logical size 1920 x 1080 (16:9, made for a projector).
   Journey: glacier/mountain at the left, river through the valley, a town
   (reservoir, dam, water tower, treatment, canal, channel) in the middle,
   ocean on the right, sky / atmosphere / clouds above. */
(function () {
  const TAU = Math.PI * 2, W = 1920, H = 1080;
  const ART = 161, ART_PACKED = 136;  // +15% vs 140/118; labels stay at LABEL_FONT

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
  const RIVER = catmull([
    [340, 325], [375, 410], [400, 500], [480, 590], [620, 650],
    [780, 685], [960, 705], [1140, 722], [1300, 735], [1450, 748], [1555, 758]
  ], 16);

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
  function drawLand(c, t) {
    // sky
    const sg = c.createLinearGradient(0, -400, 0, 520);
    sg.addColorStop(0, '#3d9ee0'); sg.addColorStop(0.45, '#7ec8f4'); sg.addColorStop(1, '#e7f7ff');
    c.fillStyle = sg; c.fillRect(-2000, -2000, W + 4000, 520 + 2000);
    sun(c, 980, 95, 48, t);
    for (const [x, y, s, v, a] of [[80, 90, 130, 6, .9], [620, 70, 150, 4, .85], [1180, 80, 120, 7, .88], [1500, 55, 110, 5, .8], [1780, 90, 100, 8, .82]]) {
      bigCloud(c, mod(x + t * v + 300, W + 600) - 300, y, s, a);
    }

    // far mountains — only down to the horizon, not through the whole scene
    c.fillStyle = '#9db8d6'; c.beginPath();
    c.moveTo(-200, 500); c.lineTo(200, 500); c.lineTo(340, 280); c.lineTo(480, 400); c.lineTo(620, 250);
    c.lineTo(780, 420); c.lineTo(960, 300); c.lineTo(1140, 430); c.lineTo(1320, 340); c.lineTo(1480, 500);
    c.lineTo(1480, 560); c.lineTo(-200, 560); c.closePath(); c.fill();
    c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(340, 280); c.lineTo(290, 350); c.lineTo(325, 340); c.lineTo(350, 370); c.lineTo(390, 330); c.lineTo(360, 300); c.fill();
    c.beginPath(); c.moveTo(620, 250); c.lineTo(580, 320); c.lineTo(610, 310); c.lineTo(635, 340); c.lineTo(670, 300); c.lineTo(640, 270); c.fill();
    c.beginPath(); c.moveTo(960, 300); c.lineTo(920, 360); c.lineTo(950, 350); c.lineTo(975, 375); c.lineTo(1010, 340); c.lineTo(980, 315); c.fill();

    // big glacier mountain (left)
    const mg = c.createLinearGradient(0, 40, 0, 620); mg.addColorStop(0, '#8e9bb0'); mg.addColorStop(1, '#5d6c82');
    c.fillStyle = mg; c.beginPath();
    c.moveTo(-200, 680); c.lineTo(-80, 680); c.lineTo(80, 360); c.lineTo(180, 220); c.lineTo(260, 80);
    c.lineTo(350, 210); c.lineTo(440, 300); c.lineTo(560, 480); c.lineTo(680, 640); c.lineTo(-80, 680); c.fill();
    const gg = c.createLinearGradient(0, 80, 0, 420); gg.addColorStop(0, '#f6fdff'); gg.addColorStop(0.45, '#d5f0fb'); gg.addColorStop(1, '#8fd0f2');
    c.fillStyle = gg; c.beginPath();
    c.moveTo(260, 80); c.lineTo(180, 220); c.lineTo(210, 230); c.lineTo(230, 280); c.lineTo(280, 240); c.lineTo(330, 300); c.lineTo(350, 210); c.fill();
    c.fillStyle = gg; c.beginPath();
    c.moveTo(200, 250); c.lineTo(310, 270); c.lineTo(380, 360); c.lineTo(420, 400); c.lineTo(360, 430); c.lineTo(280, 390); c.lineTo(210, 340); c.fill();
    c.strokeStyle = 'rgba(90,160,210,.5)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(250, 200); c.lineTo(280, 300); c.moveTo(310, 220); c.lineTo(340, 340); c.stroke();
    c.fillStyle = 'rgba(20,40,70,.2)'; c.beginPath();
    c.moveTo(260, 80); c.lineTo(350, 210); c.lineTo(440, 300); c.lineTo(560, 480); c.lineTo(680, 640); c.lineTo(500, 640); c.lineTo(360, 360); c.fill();
    // meltwater starting the river
    c.strokeStyle = '#5ab9f6'; c.lineWidth = 10; c.lineCap = 'round';
    c.beginPath(); c.moveTo(300, 260); c.lineTo(340, 325); c.stroke();

    // rolling hills behind the town (reservoir sits in a bowl here)
    c.fillStyle = '#7bb86d'; c.beginPath();
    c.moveTo(740, 560); c.bezierCurveTo(820, 400, 960, 360, 1100, 400);
    c.bezierCurveTo(1220, 430, 1340, 400, 1500, 470); c.lineTo(1500, 590); c.lineTo(740, 590); c.fill();
    c.fillStyle = '#8fcf6b'; c.beginPath();
    c.moveTo(880, 540); c.bezierCurveTo(1020, 440, 1180, 455, 1320, 510); c.lineTo(1320, 590); c.lineTo(880, 590); c.fill();

    // MAIN GROUND — covers the whole valley down to the coast / cutaway, no holes
    const gr = c.createLinearGradient(0, 420, 0, H);
    gr.addColorStop(0, '#8fd16a'); gr.addColorStop(0.55, '#5eaf4c'); gr.addColorStop(1, '#4a9440');
    c.fillStyle = gr; c.beginPath();
    c.moveTo(-200, 520);
    c.bezierCurveTo(200, 470, 500, 500, 800, 540);
    c.bezierCurveTo(1100, 575, 1300, 555, 1520, 590);
    c.lineTo(1580, 640); c.lineTo(1580, H + 40); c.lineTo(-200, H + 40);
    c.closePath(); c.fill();

    // coastal fields to the right of town (irrigation + drought live here, above the sea)
    c.fillStyle = '#7ec45e'; c.beginPath();
    c.moveTo(1470, 540); c.bezierCurveTo(1580, 500, 1720, 515, 1960, 560);
    c.lineTo(1960, 700); c.lineTo(1560, 740); c.lineTo(1470, 680); c.closePath(); c.fill();
    // irrigation rows (green field next to town)
    c.strokeStyle = 'rgba(70,120,40,.45)'; c.lineWidth = 5; c.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      c.beginPath(); c.moveTo(1510 + i * 26, 610); c.lineTo(1500 + i * 30, 720); c.stroke();
    }
    // drought patch — dry corner of the same field, not on the houses
    c.fillStyle = '#d9a768'; c.beginPath(); c.ellipse(1720, 640, 95, 50, 0.15, 0, TAU); c.fill();
    c.strokeStyle = '#8a5a2c'; c.lineWidth = 2;
    c.beginPath();
    c.moveTo(1660, 620); c.lineTo(1688, 650); c.lineTo(1678, 670);
    c.moveTo(1710, 615); c.lineTo(1738, 655);
    c.moveTo(1755, 625); c.lineTo(1780, 658);
    c.stroke();

    // dam wall first, then the reservoir water laps against its left face
    c.fillStyle = '#c5cad2'; c.beginPath();
    c.moveTo(1110, 428); c.lineTo(1178, 428); c.lineTo(1188, 548); c.lineTo(1100, 548); c.closePath(); c.fill();
    c.strokeStyle = '#6f7a8a'; c.lineWidth = 2;
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(1116, 448 + i * 18); c.lineTo(1180, 448 + i * 18); c.stroke(); }
    waterBody(c, t, 1010, 438, 128, 52, -0.1);
    // spillway into the river
    c.fillStyle = 'rgba(86,176,248,.9)';
    for (let i = 0; i < 3; i++) c.fillRect(1124 + i * 16, 548, 9, 28 + Math.sin(t * 4 + i) * 5);
    c.strokeStyle = '#5ab9f6'; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(1148, 582); c.quadraticCurveTo(1155, 640, 1140, 722); c.stroke();

    // town terrace above the river, left of the fields
    c.fillStyle = '#c9c2b2'; c.fillRect(1188, 575, 300, 16);
    const homes = [[1264, 68, '#f2c46d', '#c9543f'], [1338, 78, '#f5e4b8', '#4a6fa5'], [1422, 68, '#e9a07a', '#7a4b3a'], [1496, 72, '#d8e8f4', '#c9543f']];
    for (const [x, wdt, wall, roof] of homes) house(c, x, 575, wdt, wall, roof);
    // water tower behind the town, clear of the houses and the dam
    c.fillStyle = '#aeb7c3'; c.fillRect(1334, 455, 8, 80); c.fillRect(1362, 455, 8, 80);
    c.strokeStyle = '#6f7a8a'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(1338, 490); c.lineTo(1366, 520); c.moveTo(1366, 490); c.lineTo(1338, 520); c.stroke();
    c.fillStyle = '#cfe0f2'; c.beginPath(); c.ellipse(1352, 442, 26, 20, 0, 0, TAU); c.fill();
    c.strokeStyle = '#4a5a70'; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#6f8fb0'; c.beginPath(); c.moveTo(1324, 432); c.lineTo(1352, 412); c.lineTo(1380, 432); c.fill();
    // treatment plant between the dam and the first house, its own building
    c.fillStyle = '#cfd6df'; c.fillRect(1192, 528, 68, 47);
    c.fillStyle = '#8a96a6'; c.fillRect(1208, 516, 32, 14);
    c.fillStyle = '#5ab4f4'; c.fillRect(1198, 542, 24, 24);
    c.fillStyle = '#9a8a5a'; c.fillRect(1228, 542, 24, 24);
    c.fillStyle = '#6aaad8'; c.beginPath(); c.arc(1204, 522, 9, 0, TAU); c.fill();

    // valley / hillside trees — none through the houses or fields
    for (const [x, y, s] of [[80, 620, 110], [170, 655, 90], [70, 740, 95], [600, 515, 78], [730, 530, 90], [880, 545, 70], [1080, 555, 68]]) pine(c, x, y, s);
    tree(c, 980, 600, 68);
    tree(c, 1548, 600, 58); // one shade tree at the field edge, past the last house

    // freshwater lake sitting BESIDE the river (below it, with a grass gap), not under it
    waterBody(c, t, 780, 800, 115, 46, 0.04);

    // wetland / marsh between the river and the canal, not under the river
    c.fillStyle = '#5eaf4c'; c.beginPath(); c.ellipse(1080, 800, 130, 40, 0, 0, TAU); c.fill();
    c.fillStyle = '#58a8d8'; c.beginPath(); c.ellipse(1080, 808, 100, 26, 0, 0, TAU); c.fill();
    c.strokeStyle = '#3f7a30'; c.lineWidth = 3;
    for (const [x, h] of [[1000, 48], [1024, 60], [1048, 44], [1072, 68], [1096, 52], [1120, 62], [1144, 46]]) {
      const sw = Math.sin(t * 1.5 + x) * 3;
      c.beginPath(); c.moveTo(x, 808); c.quadraticCurveTo(x + sw, 808 - h * 0.5, x + sw, 808 - h); c.stroke();
    }

    // canal: a man-made channel below the town, opening into the ocean — the river does not cross it
    c.fillStyle = '#b9ae98'; c.fillRect(1188, 790, 360, 10); c.fillRect(1188, 868, 360, 10);
    c.fillStyle = '#b9ae98'; c.fillRect(1188, 790, 10, 88); // closed left end
    const cg = c.createLinearGradient(0, 800, 0, 868);
    cg.addColorStop(0, '#4aaaf0'); cg.addColorStop(1, '#2670c0');
    c.fillStyle = cg; c.fillRect(1198, 800, 400, 68);
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2.5;
    for (let k = 0; k < 2; k++) {
      c.beginPath();
      for (let x = 1200; x <= 1600; x += 8) {
        const y = 816 + k * 22 + Math.sin(x / 36 + t * 2 + k) * 3;
        x === 1200 ? c.moveTo(x, y) : c.lineTo(x, y);
      }
      c.stroke();
    }
    c.save(); c.translate(1360 + Math.sin(t) * 8, 834);
    c.fillStyle = '#c05a4a'; c.beginPath(); c.moveTo(-22, 0); c.lineTo(22, 0); c.lineTo(16, 10); c.lineTo(-16, 10); c.fill();
    c.restore();

    // RIVER from the glacier, through the valley, ending at a mouth on the coast
    const R = RIVER, n = R.length;
    for (let i = 0; i < n; i++) { const r = 11 + (i / n) * 22; c.fillStyle = '#5b8d42'; c.beginPath(); c.arc(R[i][0], R[i][1], r + 7, 0, TAU); c.fill(); }
    for (let i = 0; i < n; i++) {
      const g = i / n;
      c.fillStyle = `rgb(${72 - g * 12},${170 - g * 20},${240 - g * 10})`;
      c.beginPath(); c.arc(R[i][0], R[i][1], 11 + g * 22, 0, TAU); c.fill();
    }
    for (let i = 0; i < n; i++) {
      const r = 11 + (i / n) * 22, a = Math.max(0, Math.sin(i * 0.42 - t * 3.2));
      if (a > 0.5) { c.fillStyle = `rgba(255,255,255,${(a - 0.5) * 0.7})`; c.beginPath(); c.ellipse(R[i][0], R[i][1], r * 0.55, r * 0.28, 0.5, 0, TAU); c.fill(); }
    }
    // OCEAN — right side, smooth coast the river and canal empty into, horizon at sea level
    c.save();
    c.beginPath();
    c.moveTo(1540, 728);
    c.bezierCurveTo(1510, 780, 1495, 860, 1500, H + 20);
    c.lineTo(4000, H + 20); c.lineTo(4000, 640);
    c.lineTo(1900, 640); c.bezierCurveTo(1720, 655, 1580, 700, 1540, 728);
    c.closePath(); c.clip();
    const og = c.createLinearGradient(0, 560, 0, H);
    og.addColorStop(0, '#3fa6ea'); og.addColorStop(1, '#14518f');
    c.fillStyle = og; c.fillRect(1400, 540, 3000, 1400);
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 3;
    for (let k = 0; k < 7; k++) {
      c.beginPath();
      for (let x = 1500; x <= 2000; x += 8) {
        const y = 620 + k * 52 + Math.sin(x / (46 + k * 6) + t * (1.4 + k * 0.1) + k) * (3 + k * 0.4);
        x === 1500 ? c.moveTo(x, y) : c.lineTo(x, y);
      }
      c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,.3)';
    for (let i = 0; i < 14; i++) {
      const x = 1680 + Math.sin(i * 7.1 + t * 1.2) * 50, y = 770 + i * 12;
      c.fillRect(x - 10, y, 22 - i * 0.6, 3);
    }
    c.restore();
    // sandy beach along the coast (a thin strand, not a wall in the water)
    c.fillStyle = '#e8d5a3'; c.beginPath();
    c.moveTo(1538, 726); c.bezierCurveTo(1510, 780, 1515, 900, 1560, H);
    c.lineTo(1608, H); c.bezierCurveTo(1558, 900, 1548, 780, 1574, 734); c.closePath(); c.fill();
    // river mouth opening into the sea
    c.fillStyle = '#4eb0ee'; c.beginPath();
    c.moveTo(1510, 730); c.quadraticCurveTo(1570, 748, 1600, 768); c.quadraticCurveTo(1560, 780, 1508, 770); c.closePath(); c.fill();

    // sailboat out on the water, not under the river
    c.save(); c.translate(1680, 820 + Math.sin(t * 1.5) * 3); c.rotate(Math.sin(t * 1.1) * 0.04);
    c.fillStyle = '#b4503f'; c.beginPath(); c.moveTo(-36, 0); c.lineTo(36, 0); c.lineTo(24, 18); c.lineTo(-24, 18); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(2, -4); c.lineTo(2, -58); c.lineTo(30, -4); c.fill();
    c.fillStyle = '#ffe9a8'; c.beginPath(); c.moveTo(-3, -4); c.lineTo(-3, -46); c.lineTo(-24, -4); c.fill();
    c.restore();

    // ice cap / ice shelf at the far right of the ocean
    c.fillStyle = '#1a5aa8'; c.beginPath(); c.ellipse(1860, 1000, 180, 50, 0, 0, TAU); c.fill();
    const ig = c.createLinearGradient(0, 840, 0, 1040); ig.addColorStop(0, '#fff'); ig.addColorStop(0.7, '#d4f0fb'); ig.addColorStop(1, '#8ec8e8');
    c.fillStyle = ig; c.beginPath();
    c.moveTo(1740, 1040); c.bezierCurveTo(1760, 880, 1860, 830, 1980, 860);
    c.lineTo(2000, 1040); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(60,140,200,.45)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(1820, 900); c.lineTo(1840, 1000); c.moveTo(1900, 880); c.lineTo(1910, 980); c.stroke();

    // soft vapor over the ocean
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 9; c.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      for (let y = 0; y < 110; y += 6) {
        const x = 1640 + i * 70 + Math.sin(y * 0.06 + t * 1.4 + i) * 9;
        y === 0 ? c.moveTo(x, 750) : c.lineTo(x, 750 - y);
      }
      c.stroke();
    }

    // underground cutaway (bottom left) — a clean window into soil / groundwater / aquifer
    c.save();
    c.beginPath();
    c.moveTo(-200, H + 200); c.lineTo(-200, 890); c.lineTo(0, 875);
    c.bezierCurveTo(260, 850, 500, 895, 700, 960); c.lineTo(700, H + 200);
    c.closePath(); c.clip();
    c.fillStyle = '#9a6a3c'; c.fillRect(-200, 850, 1200, 400);
    c.fillStyle = '#7a5230'; c.fillRect(-200, 960, 1200, 80);
    c.fillStyle = '#5a3a20'; c.fillRect(-200, 1020, 1200, 200);
    c.fillStyle = 'rgba(64,160,240,.45)'; c.beginPath();
    c.moveTo(-200, 980);
    for (let x = -200; x <= 720; x += 10) c.lineTo(x, 970 + Math.sin(x / 40 + t) * 3);
    c.lineTo(720, H + 200); c.lineTo(-200, H + 200); c.fill();
    c.fillStyle = '#7e8b9e';
    for (const [x, y, r] of [[80, 1040, 14], [160, 1055, 18], [250, 1035, 12], [340, 1050, 16], [430, 1040, 14], [520, 1058, 15], [600, 1045, 13], [200, 1000, 10], [480, 1008, 11]]) {
      c.beginPath(); c.ellipse(x, y, r, r * 0.7, 0, 0, TAU); c.fill();
    }
    c.fillStyle = '#5eaf4c'; c.fillRect(-200, 850, 1200, 18);
    c.restore();
    // lip of the cutaway so it reads as a slice, not a missing panel
    c.strokeStyle = 'rgba(80,50,20,.65)'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 875); c.bezierCurveTo(260, 850, 500, 895, 700, 960); c.stroke();
    c.fillStyle = '#6bb04e'; c.beginPath();
    c.moveTo(0, 875); c.bezierCurveTo(260, 850, 500, 895, 700, 960);
    c.lineTo(690, 948); c.bezierCurveTo(500, 884, 260, 840, 0, 864); c.closePath(); c.fill();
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

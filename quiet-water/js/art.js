/* Little illustrations for every vocab word, drawn with canvas code (no image files).
   Each function draws around (0,0) inside roughly a 140 x 140 box.  t = seconds (for tiny animations). */
(function () {
  const TAU = Math.PI * 2;
  const INK = '#1d2f4f';
  const C = { water: '#3fa9f5', waterD: '#2677d1', waterL: '#bfe6ff', ice: '#dff4ff', iceD: '#9fd6f2',
    grass: '#5bb450', grassD: '#3f8f3c', soil: '#9a6a3c', soilD: '#6e4727', soilL: '#c08a52',
    sun: '#ffd23f', rock: '#9aa4b2', rockD: '#6f7a8a', white: '#ffffff', red: '#e0584f', wood: '#b9824b' };

  function ell(c, x, y, rx, ry, fill, stroke, lw) {
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 3; c.stroke(); }
  }
  function rr(c, x, y, w, h, r, fill, stroke, lw) {
    c.beginPath(); c.roundRect(x, y, w, h, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 3; c.stroke(); }
  }
  function poly(c, pts, fill, stroke, lw) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 3; c.lineJoin = 'round'; c.stroke(); }
  }
  function line(c, x1, y1, x2, y2, col, lw) {
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = col; c.lineWidth = lw || 3; c.lineCap = 'round'; c.stroke();
  }
  function dropPath(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y - s * 1.25);
    c.bezierCurveTo(x + s * 0.2, y - s * 0.7, x + s * 0.95, y - s * 0.2, x + s * 0.95, y + s * 0.3);
    c.arc(x, y + s * 0.3, s * 0.95, 0, Math.PI, false);
    c.bezierCurveTo(x - s * 0.95, y - s * 0.2, x - s * 0.2, y - s * 0.7, x, y - s * 1.25); c.closePath();
  }
  function drop(c, x, y, s, fill, stroke) {
    dropPath(c, x, y, s);
    const g = c.createLinearGradient(x, y - s, x, y + s * 1.2); g.addColorStop(0, fill || '#7fcbff'); g.addColorStop(1, C.waterD);
    c.fillStyle = (fill === false) ? C.water : g; c.fill();
    if (stroke !== false) { c.strokeStyle = stroke || INK; c.lineWidth = Math.max(2, s * 0.12); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(x - s * 0.35, y + s * 0.05, s * 0.14, s * 0.3, 0.3, 0, TAU); c.fill();
  }
  function cloud(c, x, y, s, fill, stroke) {
    c.beginPath();
    c.arc(x - s * 0.55, y + s * 0.1, s * 0.42, Math.PI * 0.5, Math.PI * 1.5);
    c.arc(x - s * 0.2, y - s * 0.28, s * 0.5, Math.PI, Math.PI * 1.9);
    c.arc(x + s * 0.35, y - s * 0.12, s * 0.42, Math.PI * 1.25, Math.PI * 2.1);
    c.arc(x + s * 0.62, y + s * 0.1, s * 0.34, Math.PI * 1.5, Math.PI * 0.5);
    c.closePath();
    c.fillStyle = fill || '#fff'; c.fill();
    if (stroke !== false) { c.strokeStyle = stroke || INK; c.lineWidth = Math.max(2, s * 0.07); c.stroke(); }
  }
  function face(c, x, y, s, t, mood) {
    const blink = Math.sin(t * 0.8 + x * 0.13) > 0.985 ? 0.15 : 1;
    for (const d of [-1, 1]) {
      const ex = x + d * s * 0.62;
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, y, s * 0.36, s * 0.42 * blink, 0, 0, TAU); c.fill();
      c.strokeStyle = INK; c.lineWidth = Math.max(1.5, s * 0.08); c.stroke();
      c.fillStyle = INK; c.beginPath(); c.ellipse(ex + s * 0.06, y + s * 0.06, s * 0.19, s * 0.25 * blink, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + s * 0.12, y - s * 0.05, s * 0.07, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,110,140,.4)'; c.beginPath(); c.ellipse(ex + d * s * 0.22, y + s * 0.78, s * 0.26, s * 0.16, 0, 0, TAU); c.fill();
    }
    c.strokeStyle = INK; c.lineWidth = Math.max(2, s * 0.13); c.lineCap = 'round'; c.beginPath();
    if (mood === 'sad') c.arc(x, y + s * 1.25, s * 0.38, Math.PI * 1.2, Math.PI * 1.8);
    else c.arc(x, y + s * 0.5, s * 0.36, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
  }
  function tree(c, x, y, s, col) {
    rr(c, x - s * 0.1, y - s * 0.1, s * 0.2, s * 0.6, 2, C.soilD);
    ell(c, x, y - s * 0.45, s * 0.5, s * 0.55, col || C.grass, INK, 2.5);
    ell(c, x - s * 0.16, y - s * 0.6, s * 0.14, s * 0.2, 'rgba(255,255,255,.25)');
  }
  function wavy(c, x0, x1, y, amp, len, ph) {
    c.moveTo(x0, y + Math.sin(ph) * amp);
    for (let x = x0; x <= x1; x += 4) c.lineTo(x, y + Math.sin(x / len * TAU + ph) * amp);
  }
  function waterBody(c, x0, x1, y0, y1, t, amp) {
    c.save(); c.beginPath(); wavy(c, x0, x1, y0, amp || 2.5, 36, t * 2);
    c.lineTo(x1, y1); c.lineTo(x0, y1); c.closePath();
    const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#6cc4fb'); g.addColorStop(1, C.waterD);
    c.fillStyle = g; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke(); c.restore();
  }
  function sparkle(c, x, y, s, col) {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? s * 0.28 : s; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    c.closePath(); c.fill();
  }
  function arrow(c, x1, y1, x2, y2, col, lw) {
    line(c, x1, y1, x2, y2, col, lw || 4);
    const a = Math.atan2(y2 - y1, x2 - x1), h = 10 + (lw || 4);
    c.fillStyle = col; c.beginPath(); c.moveTo(x2, y2);
    c.lineTo(x2 - Math.cos(a - 0.5) * h, y2 - Math.sin(a - 0.5) * h);
    c.lineTo(x2 - Math.cos(a + 0.5) * h, y2 - Math.sin(a + 0.5) * h); c.closePath(); c.fill();
  }
  function rain(c, x0, x1, y0, y1, t, n, col) {
    c.strokeStyle = col || '#4aa8ee'; c.lineWidth = 3.5; c.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const fx = (i + 0.5) / n, ph = (t * 1.2 + i * 0.37) % 1;
      const x = x0 + (x1 - x0) * fx, y = y0 + (y1 - y0) * ph;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3, y + 11); c.stroke();
    }
  }

  const A = {};

  A.glacier = (c, t) => {
    ell(c, 0, 58, 72, 12, 'rgba(70,150,210,.45)');
    const g = c.createLinearGradient(0, -60, 0, 58); g.addColorStop(0, '#f6fdff'); g.addColorStop(1, '#8fd0f2');
    poly(c, [[-72, 56], [-64, 0], [-42, -26], [-28, -54], [-6, -34], [12, -66], [36, -30], [54, -12], [72, 56]], g, INK, 3);
    poly(c, [[-6, -34], [12, -66], [36, -30], [20, -10], [4, -20]], 'rgba(255,255,255,.65)');
    line(c, -30, -20, -18, 10, 'rgba(60,140,200,.5)', 3); line(c, 30, -10, 22, 24, 'rgba(60,140,200,.5)', 3);
    face(c, 0, 14, 11, t);
  };
  A.stream = (c, t) => {
    ell(c, 0, 58, 66, 9, 'rgba(0,0,0,.12)');
    c.lineCap = 'round'; c.beginPath(); c.moveTo(-64, -44); c.bezierCurveTo(10, -60, -60, 0, 8, 10); c.bezierCurveTo(50, 18, 24, 48, 66, 54);
    c.strokeStyle = INK; c.lineWidth = 30; c.stroke(); c.strokeStyle = '#59b6f7'; c.lineWidth = 24; c.stroke();
    c.setLineDash([10, 16]); c.lineDashOffset = -t * 30; c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 5; c.stroke(); c.setLineDash([]);
    ell(c, -44, 22, 15, 11, C.rock, INK, 2.5); ell(c, 50, 8, 12, 9, C.rockD, INK, 2.5); ell(c, 40, -24, 10, 7, C.rock, INK, 2.5);
    face(c, -44, 19, 4.5, t);
  };
  A.river = (c, t) => {
    ell(c, 0, 58, 70, 10, 'rgba(0,0,0,.12)');
    rr(c, -70, -40, 140, 100, 14, '#8fd16a', INK, 3);
    c.beginPath(); c.moveTo(-70, -34); c.bezierCurveTo(-10, -50, 50, 10, -6, 28); c.bezierCurveTo(-40, 42, 20, 56, 70, 56);
    c.lineCap = 'round'; c.strokeStyle = '#3d6f2e'; c.lineWidth = 46; c.stroke(); c.strokeStyle = '#47a5f2'; c.lineWidth = 38; c.stroke();
    c.setLineDash([14, 22]); c.lineDashOffset = -t * 36; c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 6; c.stroke(); c.setLineDash([]);
    tree(c, -50, 16, 34); tree(c, 52, -22, 28);
    face(c, 14, 8, 8, t);
  };
  A.lake = (c, t) => {
    ell(c, 0, 52, 72, 10, 'rgba(0,0,0,.12)');
    ell(c, 0, 14, 74, 46, '#8fd16a', INK, 3);
    ell(c, 0, 14, 62, 36, '#3a9be8', INK, 3);
    ell(c, -8, 8, 34, 14, 'rgba(255,255,255,.22)');
    for (let i = 0; i < 2; i++) { const r = ((t * 0.5 + i * 0.5) % 1); c.strokeStyle = `rgba(255,255,255,${0.6 * (1 - r)})`; c.lineWidth = 3; c.beginPath(); c.ellipse(30, 24, 8 + r * 24, 4 + r * 10, 0, 0, TAU); c.stroke(); }
    for (const [x, h] of [[-62, 40], [-54, 50], [60, 42]]) { line(c, x, 40, x + 3, 40 - h * 0.7, '#4c7d2d', 4); ell(c, x + 3, 40 - h * 0.75, 4, 9, '#7a4b2a'); }
    face(c, -14, 20, 8.5, t);
  };
  A.runoff = (c, t) => {
    ell(c, 0, 58, 70, 9, 'rgba(0,0,0,.12)');
    poly(c, [[-70, -34], [70, 40], [70, 60], [-70, 60]], '#6fbf55', INK, 3);
    poly(c, [[-70, -34], [70, 40], [70, 46], [-70, -28]], '#4a9a3a');
    for (let k = 0; k < 3; k++) {
      c.beginPath(); c.moveTo(-50 + k * 22, -22 + k * 11 + 4);
      c.bezierCurveTo(-30 + k * 22, -4 + k * 12, -48 + k * 22, 14 + k * 11, -14 + k * 22, 30 + k * 10);
      c.strokeStyle = '#4aa8ee'; c.lineWidth = 8; c.lineCap = 'round'; c.setLineDash([12, 12]); c.lineDashOffset = -t * 40; c.stroke(); c.setLineDash([]);
    }
    ell(c, 50, 54, 18, 6, '#4aa8ee', INK, 2);
    drop(c, -40, -36, 11); face(c, -40, -33, 3.2, t);
    arrow(c, 26, -28, 46, -12, '#2677d1', 4);
  };
  A.freshwater = (c, t) => {
    ell(c, 0, 58, 50, 8, 'rgba(0,0,0,.12)');
    c.beginPath(); c.moveTo(-40, -52); c.lineTo(40, -52); c.lineTo(32, 56); c.quadraticCurveTo(0, 62, -32, 56); c.closePath();
    c.fillStyle = 'rgba(210,240,255,.7)'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.5; c.stroke();
    c.beginPath(); c.moveTo(-37, -20 + Math.sin(t * 2) * 2); c.lineTo(37, -20 - Math.sin(t * 2) * 2); c.lineTo(31, 54); c.quadraticCurveTo(0, 60, -31, 54); c.closePath();
    const g = c.createLinearGradient(0, -20, 0, 58); g.addColorStop(0, '#7fd0ff'); g.addColorStop(1, '#2d86dc'); c.fillStyle = g; c.fill();
    face(c, 0, 12, 10, t);
    sparkle(c, -52, -30, 9, '#fff'); sparkle(c, 54, -10 + Math.sin(t * 3) * 3, 7, '#fff');
    ell(c, 0, -52, 40, 6, 'rgba(255,255,255,.6)', INK, 2.5);
    c.fillStyle = C.grass; c.beginPath(); c.ellipse(48, -48, 14, 6, -0.6, 0, TAU); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
  };
  A.infiltration = (c, t) => {
    ell(c, 0, 62, 70, 8, 'rgba(0,0,0,.12)');
    rr(c, -70, -30, 140, 90, 10, C.soil, INK, 3);
    c.save(); c.beginPath(); c.roundRect(-70, -30, 140, 90, 10); c.clip();
    rr(c, -70, 10, 140, 24, 0, C.soilD); rr(c, -70, 34, 140, 30, 0, '#5a3a20');
    for (const [x, y] of [[-40, -10], [10, -14], [44, 4], [-20, 22], [30, 24], [-52, 44], [20, 50]]) ell(c, x, y, 4, 3, y > 8 ? '#8a6a48' : C.soilL);
    c.restore();
    rr(c, -70, -44, 140, 18, 8, C.grass, INK, 3);
    for (let i = 0; i < 3; i++) { const p = (t * 0.7 + i / 3) % 1; drop(c, -30 + i * 30, -34 + p * 74, 7.5 - p * 2); c.globalAlpha = 1; }
    face(c, 0, -34, 3.4, t);
  };
  A.groundwater = (c, t) => {
    ell(c, 0, 62, 70, 8, 'rgba(0,0,0,.12)');
    rr(c, -70, -44, 140, 106, 10, C.soil, INK, 3);
    c.save(); c.beginPath(); c.roundRect(-70, -44, 140, 106, 10); c.clip();
    c.fillStyle = '#4ba0e6'; c.beginPath(); wavy(c, -70, 70, 6 + Math.sin(t) * 1.5, 2, 30, t * 1.5); c.lineTo(70, 62); c.lineTo(-70, 62); c.fill();
    for (const [x, y, r] of [[-48, 24, 9], [-14, 38, 11], [24, 28, 8], [50, 44, 10], [-40, -20, 6], [30, -22, 7], [6, -6, 5]]) ell(c, x, y, r, r * 0.8, y > 10 ? '#7a8fa8' : '#b88a5a', INK, 2);
    c.restore();
    rr(c, -70, -44, 140, 14, 8, C.grass, INK, 3);
    face(c, 0, 22, 8, t);
  };
  A.aquifer = (c, t) => {
    ell(c, 0, 62, 70, 8, 'rgba(0,0,0,.12)');
    rr(c, -70, -48, 140, 110, 10, '#b88a5a', INK, 3);
    c.save(); c.beginPath(); c.roundRect(-70, -48, 140, 110, 10); c.clip();
    rr(c, -70, -8, 140, 28, 0, '#d4b48a'); rr(c, -70, 20, 140, 42, 0, '#7e8b9e');
    for (let i = 0; i < 10; i++) ell(c, -62 + i * 14, 6 + (i % 2) * 8, 3.5, 3.5, '#4ba0e6');
    c.fillStyle = 'rgba(64,160,240,.55)'; c.fillRect(-70, -8, 140, 28);
    c.restore();
    rr(c, -70, -48, 140, 14, 8, C.grass, INK, 3);
    rr(c, 40, -66, 10, 70, 3, '#7a838f', INK, 2.5); rr(c, 34, -74, 22, 10, 3, C.red, INK, 2.5);
    face(c, -14, 6, 6.5, t);
    for (let i = 0; i < 2; i++) { const p = (t * 0.6 + i * 0.5) % 1; ell(c, 45, 0 - p * 60, 3, 4, '#bfe6ff'); }
  };
  A.watershed = (c, t) => {
    ell(c, 0, 58, 72, 9, 'rgba(0,0,0,.12)');
    poly(c, [[-72, 56], [-72, -20], [-52, -52], [-28, -20], [-4, 20], [4, 20], [28, -24], [54, -56], [72, -20], [72, 56]], '#79c35a', INK, 3);
    poly(c, [[-4, 20], [4, 20], [14, 56], [-14, 56]], '#47a5f2');
    for (const s of [-1, 1]) {
      c.beginPath(); c.moveTo(s * 50, -34); c.quadraticCurveTo(s * 34, 0, s * 8, 26); c.strokeStyle = '#47a5f2'; c.lineWidth = 6; c.lineCap = 'round'; c.setLineDash([10, 10]); c.lineDashOffset = -t * 30; c.stroke(); c.setLineDash([]);
      c.beginPath(); c.moveTo(s * 28, -4); c.quadraticCurveTo(s * 18, 8, s * 6, 30); c.stroke();
    }
    line(c, -72, -20, 72, -20, 'rgba(0,0,0,0)', 1);
    face(c, 0, 36, 7, t);
    c.setLineDash([6, 6]); c.strokeStyle = 'rgba(30,60,100,.55)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-52, -52); c.lineTo(-52, -64); c.moveTo(54, -56); c.lineTo(54, -66); c.stroke(); c.setLineDash([]);
  };
  A.erosion = (c, t) => {
    ell(c, 0, 62, 70, 8, 'rgba(0,0,0,.12)');
    poly(c, [[-70, 60], [-70, -30], [-10, -30], [-4, -10], [-22, 6], [-4, 24], [-14, 60]], C.soil, INK, 3);
    poly(c, [[-70, -30], [-10, -30], [-8, -42], [-70, -42]], C.grass, INK, 3);
    c.fillStyle = '#9a6a3c'; for (let i = 0; i < 4; i++) c.fillRect(-60 + i * 12, -4 + (i % 2) * 14, 8, 5);
    c.beginPath(); wavy(c, -14, 70, 40, 3, 30, t * 2); c.lineTo(70, 62); c.lineTo(-14, 62); c.closePath(); c.fillStyle = '#8a6a4a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke();
    for (let i = 0; i < 4; i++) { const p = (t * 0.8 + i * 0.25) % 1; ell(c, -6 + p * 30, 6 + p * 34, 4 - p, 3.5 - p, C.soilL, INK, 1.5); }
    arrow(c, 12, -4, 56, 20, '#2677d1', 4);
    face(c, -38, 10, 6.5, t, 'sad');
  };
  A.flood = (c, t) => {
    ell(c, 0, 62, 72, 8, 'rgba(0,0,0,.12)');
    rr(c, -34, -10, 68, 52, 3, '#f1d28c', INK, 3); poly(c, [[-42, -8], [0, -48], [42, -8]], C.red, INK, 3);
    rr(c, -8, 10, 16, 32, 2, '#7a4b2a', INK, 2); rr(c, 14, 4, 14, 14, 2, '#bfe6ff', INK, 2);
    c.save(); c.beginPath(); wavy(c, -76, 76, 22 + Math.sin(t * 1.4) * 2, 4, 40, t * 2.4); c.lineTo(76, 66); c.lineTo(-76, 66); c.closePath();
    c.fillStyle = 'rgba(52,150,235,.82)'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    c.beginPath(); wavy(c, -76, 76, 38, 3, 28, -t * 2); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 3; c.stroke(); c.restore();
    face(c, 0, 30, 6, t, 'sad');
  };
  A.wetland = (c, t) => {
    ell(c, 0, 58, 72, 9, 'rgba(0,0,0,.12)');
    ell(c, 0, 30, 74, 30, '#7a9a4e', INK, 3); ell(c, 0, 32, 60, 22, '#58a8d8', INK, 2.5);
    ell(c, -18, 36, 16, 7, '#4fa04a', INK, 2); poly(c, [[-18, 36], [-6, 32], [-6, 38]], '#58a8d8');
    for (const [x, h, s] of [[-58, 70, 1], [-48, 56, -1], [-38, 64, 1], [44, 66, -1], [54, 76, 1], [62, 54, -1]]) {
      const sw = Math.sin(t * 1.5 + x) * 2.5;
      c.beginPath(); c.moveTo(x, 40); c.quadraticCurveTo(x + sw * 2, 40 - h * 0.5, x + sw + s * 3, 40 - h); c.strokeStyle = '#3f7a30'; c.lineWidth = 3.5; c.stroke();
      rr(c, x + sw + s * 3 - 3.5, 40 - h - 12, 7, 20, 3.5, '#7a4b2a', INK, 1.8);
    }
    ell(c, 24, 28, 9, 6, '#7ed05a', INK, 2); ell(c, 28, 24, 4, 3, '#fff'); 
    face(c, -4, 22, 7, t);
  };
  A.transpiration = (c, t) => {
    ell(c, 0, 62, 54, 8, 'rgba(0,0,0,.12)');
    poly(c, [[-9, 60], [-6, 0], [6, 0], [9, 60]], C.soilD, INK, 3);
    ell(c, 0, -14, 50, 40, C.grass, INK, 3); ell(c, -22, -26, 24, 20, '#7fd062'); ell(c, 24, -22, 20, 17, '#6cc455');
    face(c, 0, -10, 9, t);
    for (let i = 0; i < 5; i++) { const p = (t * 0.5 + i * 0.2) % 1; c.globalAlpha = 1 - p; ell(c, -40 + i * 20 + Math.sin(t * 2 + i) * 4, -44 - p * 26, 4 + p * 3, 4 + p * 3, 'rgba(210,235,255,.9)', '#6da9d9', 1.8); }
    c.globalAlpha = 1;
    for (const x of [-30, 0, 30]) arrow(c, x * 0.3, 58, x * 0.3, 40, 'rgba(60,150,230,.95)', 3);
  };
  A.ocean = (c, t) => {
    ell(c, 0, 62, 72, 8, 'rgba(0,0,0,.12)');
    rr(c, -72, -38, 144, 100, 14, '#2b87d6', INK, 3);
    c.save(); c.beginPath(); c.roundRect(-72, -38, 144, 100, 14); c.clip();
    const g = c.createLinearGradient(0, -38, 0, 62); g.addColorStop(0, '#6cc4fb'); g.addColorStop(1, '#1a5aa8'); c.fillStyle = g; c.fillRect(-72, -38, 144, 100);
    for (let k = 0; k < 4; k++) { c.beginPath(); wavy(c, -72, 72, -14 + k * 22, 4, 40, t * 2 + k); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 3; c.stroke(); }
    c.restore();
    c.save(); c.translate(-30, -30 + Math.sin(t * 1.6) * 3); c.rotate(Math.sin(t * 1.2) * 0.06);
    poly(c, [[-18, 0], [18, 0], [10, 10], [-10, 10]], '#c05a4a', INK, 2.5); line(c, 0, 0, 0, -34, INK, 3); poly(c, [[2, -32], [2, -4], [24, -4]], '#fff', INK, 2.5); c.restore();
    face(c, 24, 14, 9, t);
  };
  A.saltwater = (c, t) => {
    ell(c, 0, 62, 60, 8, 'rgba(0,0,0,.12)');
    c.beginPath(); c.moveTo(-42, -14); c.lineTo(42, -14); c.lineTo(34, 56); c.quadraticCurveTo(0, 64, -34, 56); c.closePath(); c.fillStyle = 'rgba(215,240,255,.7)'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.5; c.stroke();
    c.beginPath(); c.moveTo(-39, 6); c.lineTo(39, 6); c.lineTo(33, 54); c.quadraticCurveTo(0, 62, -33, 54); c.closePath(); c.fillStyle = '#2f8fdc'; c.fill();
    face(c, 0, 26, 9, t);
    rr(c, -16, -62, 32, 40, 8, '#f4f4f8', INK, 3); rr(c, -20, -68, 40, 12, 6, '#c9ced8', INK, 3);
    for (const [x, y] of [[-6, -48], [6, -48], [0, -40]]) ell(c, x, y, 2.4, 2.4, INK);
    for (let i = 0; i < 6; i++) { const p = (t * 0.9 + i * 0.17) % 1; rr(c, -10 + (i % 3) * 10 + Math.sin(i) * 2, -20 + p * 28, 5, 5, 1, '#fff', INK, 1.5); }
  };
  A.evaporation = (c, t) => {
    ell(c, 0, 62, 72, 8, 'rgba(0,0,0,.12)');
    const sg = c.createRadialGradient(-34, -44, 4, -34, -44, 40); sg.addColorStop(0, '#fff6b8'); sg.addColorStop(1, 'rgba(255,210,63,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(-34, -44, 40, 0, TAU); c.fill();
    c.save(); c.translate(-34, -44); c.rotate(t * 0.5); for (let i = 0; i < 10; i++) { c.rotate(TAU / 10); line(c, 24, 0, 33, 0, C.sun, 4); } c.restore();
    ell(c, -34, -44, 20, 20, C.sun, INK, 3);
    rr(c, -72, 22, 144, 42, 12, '#2f8fdc', INK, 3); c.beginPath(); wavy(c, -70, 70, 26, 3, 30, t * 2); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 3; c.stroke();
    for (let i = 0; i < 4; i++) {
      const bx = -10 + i * 24;
      c.beginPath(); for (let y = 0; y < 60; y += 4) { const xx = bx + Math.sin(y * 0.18 - t * 3 + i) * 5; y === 0 ? c.moveTo(xx, 20) : c.lineTo(xx, 20 - y); }
      c.strokeStyle = `rgba(255,255,255,.85)`; c.lineWidth = 4; c.lineCap = 'round'; c.stroke();
      arrow(c, bx, -28 - (i % 2) * 8, bx, -42 - (i % 2) * 8, 'rgba(255,255,255,.95)', 3);
    }
    face(c, -34, -44, 6, t);
  };
  A.watervapor = (c, t) => {
    ell(c, 0, 62, 56, 8, 'rgba(0,0,0,.08)');
    for (let i = 0; i < 5; i++) {
      c.beginPath(); for (let y = 0; y <= 100; y += 4) { const xx = -48 + i * 24 + Math.sin(y * 0.1 + t * 2 + i * 1.3) * 8; y === 0 ? c.moveTo(xx, 56) : c.lineTo(xx, 56 - y); }
      c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 9; c.lineCap = 'round'; c.stroke();
      c.strokeStyle = 'rgba(130,190,235,.55)'; c.lineWidth = 3; c.stroke();
    }
    for (let i = 0; i < 9; i++) { const p = (t * 0.35 + i * 0.111) % 1; c.globalAlpha = 0.9; ell(c, -56 + (i * 37) % 112 + Math.sin(t + i) * 4, 56 - p * 110, 3.5, 3.5, '#fff', '#8dc3ea', 1.5); }
    c.globalAlpha = 1;
    ell(c, 0, 20, 24, 22, 'rgba(255,255,255,.85)', INK, 3); face(c, 0, 18, 6, t);
  };
  A.condensation = (c, t) => {
    ell(c, 0, 62, 56, 8, 'rgba(0,0,0,.12)');
    c.beginPath(); c.moveTo(-44, -44); c.lineTo(44, -44); c.lineTo(36, 58); c.quadraticCurveTo(0, 66, -36, 58); c.closePath();
    c.fillStyle = 'rgba(190,230,255,.85)'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.5; c.stroke();
    c.fillStyle = 'rgba(80,170,240,.55)'; c.beginPath(); c.moveTo(-41, -14); c.lineTo(41, -14); c.lineTo(35, 55); c.quadraticCurveTo(0, 62, -35, 55); c.closePath(); c.fill();
    for (const [x, y, s] of [[-30, -34, 4], [-12, -22, 5], [20, -36, 4.5], [32, -10, 5], [-34, 6, 5], [8, 0, 4], [-6, 30, 4.5], [28, 32, 5]]) {
      const slip = (t * 0.25 + x * 0.01) % 1 > 0.85 ? ((t * 0.25 + x * 0.01) % 1 - 0.85) * 60 : 0; drop(c, x, y + slip, s);
    }
    face(c, 0, 14, 8, t);
    for (let i = 0; i < 3; i++) { const p = (t * 0.5 + i * 0.33) % 1; c.globalAlpha = (1 - p) * 0.9; ell(c, -30 + i * 30, -52 - p * 14, 5, 4, '#fff', '#8dc3ea', 1.5); } c.globalAlpha = 1;
  };
  A.cloud = (c, t) => {
    ell(c, 0, 58, 54, 7, 'rgba(0,0,0,.08)');
    cloud(c, 0, 4 + Math.sin(t * 1.4) * 2, 74, '#fff');
    c.fillStyle = 'rgba(160,200,235,.35)'; c.beginPath(); c.ellipse(0, 28, 44, 10, 0, 0, Math.PI); c.fill();
    face(c, 2, 4, 9, t);
  };
  A.precipitation = (c, t) => {
    cloud(c, 0, -30, 66, '#d7e2f0'); 
    for (let i = 0; i < 7; i++) {
      const p = (t * 0.9 + i * 0.143) % 1, x = -48 + i * 16, y = 14 + p * 52, k = i % 3;
      c.globalAlpha = 1 - p * 0.4;
      if (k === 0) { c.strokeStyle = '#3d9be9'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3, y + 11); c.stroke(); }
      else if (k === 1) { c.strokeStyle = INK; c.lineWidth = 1.5; for (let a = 0; a < 3; a++) { c.beginPath(); c.moveTo(x + Math.cos(a * 1.05) * 6, y + Math.sin(a * 1.05) * 6); c.lineTo(x - Math.cos(a * 1.05) * 6, y - Math.sin(a * 1.05) * 6); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); } ell(c, x, y, 2, 2, '#9fd6f2'); }
      else ell(c, x, y, 5, 5, '#e6f3ff', '#7aa8cc', 2);
    }
    c.globalAlpha = 1; face(c, 0, -28, 7.5, t);
  };
  A.rainfall = (c, t) => {
    ell(c, 0, 62, 54, 7, 'rgba(0,0,0,.1)');
    ell(c, 0, 58, 50, 9, '#58a8e8', INK, 2.5);
    const r = (t * 0.7) % 1; c.strokeStyle = `rgba(255,255,255,${1 - r})`; c.lineWidth = 3; c.beginPath(); c.ellipse(26, 58, 6 + r * 20, 2 + r * 6, 0, 0, TAU); c.stroke();
    rain(c, -56, 56, -70, 48, t, 9, '#3d9be9');
    c.beginPath(); c.moveTo(-50, -2); c.quadraticCurveTo(0, -62, 50, -2); c.quadraticCurveTo(25, -12, 0, -4); c.quadraticCurveTo(-25, -12, -50, -2);
    c.fillStyle = '#ff9f43'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    line(c, 0, -4, 0, 40, INK, 3.5); c.beginPath(); c.arc(-7, 40, 7, 0, Math.PI); c.stroke();
    face(c, 0, -26, 6, t);
  };
  A.atmosphere = (c, t) => {
    for (let i = 4; i >= 0; i--) { c.fillStyle = ['rgba(120,170,255,.16)', 'rgba(110,190,255,.2)', 'rgba(110,200,255,.26)', 'rgba(130,215,255,.34)', 'rgba(150,225,255,.5)'][i]; c.beginPath(); c.arc(0, 18, 80 - i * 7 + Math.sin(t + i) * 1.5, 0, TAU); c.fill(); }
    const g = c.createRadialGradient(-12, 4, 6, 0, 18, 52); g.addColorStop(0, '#6cc4fb'); g.addColorStop(1, '#1f6fc4'); c.fillStyle = g; c.beginPath(); c.arc(0, 18, 52, 0, TAU); c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    c.save(); c.beginPath(); c.arc(0, 18, 52, 0, TAU); c.clip();
    const o = (t * 4) % 120 - 20; c.fillStyle = '#6fc25a'; for (const [x, y, r] of [[-20 + o * 0.3 - 18, -2, 18], [26 + o * 0.3 - 18, 36, 22], [-34 + o * 0.3, 44, 12]]) ell(c, ((x + 70) % 150) - 70, y, r, r * 0.7, '#6fc25a');
    c.restore();
    cloud(c, -20, 2, 36, 'rgba(255,255,255,.9)', false); cloud(c, 28, 30, 30, 'rgba(255,255,255,.9)', false);
    face(c, 0, 18, 8, t);
  };
  A.collection = (c, t) => {
    ell(c, 0, 62, 54, 7, 'rgba(0,0,0,.12)');
    c.beginPath(); c.moveTo(-42, -4); c.lineTo(42, -4); c.lineTo(34, 58); c.quadraticCurveTo(0, 66, -34, 58); c.closePath(); c.fillStyle = '#b8c2cf'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.5; c.stroke();
    c.beginPath(); c.moveTo(-40, 14); c.lineTo(40, 14); c.lineTo(34, 56); c.quadraticCurveTo(0, 63, -34, 56); c.closePath(); c.fillStyle = '#3f9de6'; c.fill();
    ell(c, 0, -4, 42, 8, '#8fd0ff', INK, 3);
    for (let i = 0; i < 4; i++) { const p = (t * 0.8 + i * 0.25) % 1; drop(c, -30 + i * 20, -66 + p * 56, 6 * (1 - p * 0.3)); }
    for (const s of [-1, 1]) arrow(c, s * 62, -40, s * 50, -14, 'rgba(255,255,255,.95)', 3.5);
    face(c, 0, 32, 7.5, t);
  };
  A.icecap = (c, t) => {
    ell(c, 0, 58, 74, 12, '#1a5aa8', INK, 3);
    c.beginPath(); c.moveTo(-70, 54); c.bezierCurveTo(-64, -50, 64, -50, 70, 54); c.closePath();
    const g = c.createLinearGradient(0, -34, 0, 56); g.addColorStop(0, '#fff'); g.addColorStop(1, '#a9dcf5'); c.fillStyle = g; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    ell(c, -22, -10, 20, 8, 'rgba(255,255,255,.8)'); line(c, 30, 4, 38, 38, 'rgba(60,140,200,.5)', 3);
    c.beginPath(); wavy(c, -76, 76, 56, 3, 28, t * 2); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 3; c.stroke();
    face(c, 0, 12, 10, t);
    sparkle(c, 54, -34, 7, '#fff');
  };
  A.watercycle = (c, t) => {
    c.save(); c.rotate(t * 0.45);
    for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.arc(0, 0, 54, -0.55, 0.65); c.strokeStyle = ['#ffb34a', '#7aa8d8', '#4aa8ee', '#3f8f6c'][i]; c.lineWidth = 12; c.lineCap = 'round'; c.stroke();
      const a = 0.65; const px = Math.cos(a) * 54, py = Math.sin(a) * 54; c.fillStyle = c.strokeStyle; c.beginPath(); c.moveTo(px + Math.cos(a + 1.57) * 16, py + Math.sin(a + 1.57) * 16); c.lineTo(px + Math.cos(a - 1.57) * 12, py + Math.sin(a - 1.57) * 12); c.lineTo(px + Math.cos(a) * 0 - Math.cos(a + 1.57) * 0 + Math.cos(a + 0.1 + 1.57) * 0, py) ; c.fill(); }
    c.restore();
    drop(c, 0, 4, 22); face(c, 0, 8, 5.5, t);
    sparkle(c, -56, -52, 8, '#ffd23f'); sparkle(c, 58, 50, 6, '#ffd23f');
  };
  A.canal = (c, t) => {
    ell(c, 0, 62, 74, 8, 'rgba(0,0,0,.12)');
    rr(c, -74, -36, 148, 24, 4, '#8fd16a', INK, 3);
    rr(c, -74, -14, 148, 70, 4, '#c9b79a', INK, 3);
    rr(c, -58, -2, 116, 52, 4, '#3f9de6', INK, 3);
    c.beginPath(); wavy(c, -56, 56, 4, 2, 28, t * 2); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 3; c.stroke();
    for (let i = 0; i < 6; i++) line(c, -64 + i * 22, -14, -64 + i * 22, -2, '#8a7a5e', 2.5);
    c.save(); c.translate(-6 + Math.sin(t) * 6, 22 + Math.sin(t * 2) * 1); poly(c, [[-26, -4], [26, -4], [18, 12], [-18, 12]], '#c05a4a', INK, 2.5); rr(c, -10, -18, 20, 14, 2, '#fff', INK, 2); c.restore();
    c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.arc(0, -34, 26, Math.PI, 0); c.stroke();
    face(c, 36, 28, 5.5, t);
  };
  A.channel = (c, t) => {
    ell(c, 0, 62, 74, 8, 'rgba(0,0,0,.12)');
    poly(c, [[-74, -50], [-18, -50], [-4, 0], [-22, 58], [-74, 58]], '#d9b86e', INK, 3);
    poly(c, [[74, -50], [18, -50], [4, 0], [22, 58], [74, 58]], '#d9b86e', INK, 3);
    poly(c, [[-74, -50], [-30, -50], [-74, -30]], C.grass); poly(c, [[74, -50], [30, -50], [74, -30]], C.grass);
    c.beginPath(); c.moveTo(-18, -50); c.lineTo(-4, 0); c.lineTo(-22, 58); c.lineTo(22, 58); c.lineTo(4, 0); c.lineTo(18, -50); c.closePath(); c.fillStyle = '#3f9de6'; c.fill();
    c.setLineDash([8, 14]); c.lineDashOffset = -t * 34; c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, -50); c.lineTo(0, 58); c.stroke(); c.setLineDash([]);
    c.save(); c.translate(0, -8 + Math.sin(t * 2) * 3); ell(c, 0, 0, 8, 10, C.red, INK, 2.5); rr(c, -2, -20, 4, 12, 1, INK); c.restore();
    face(c, 0, 32, 5, t);
  };
  A.reservoir = (c, t) => {
    ell(c, 0, 62, 74, 8, 'rgba(0,0,0,.12)');
    poly(c, [[-74, 56], [-74, -14], [-40, -40], [-8, -20], [40, -34], [74, -6], [74, 56]], '#79c35a', INK, 3);
    c.beginPath(); c.moveTo(-60, 8); c.bezierCurveTo(-50, -20, 10, -22, 40, -6); c.bezierCurveTo(60, 8, 50, 40, 10, 42); c.bezierCurveTo(-30, 46, -66, 36, -60, 8); c.closePath();
    const g = c.createLinearGradient(0, -20, 0, 44); g.addColorStop(0, '#6cc4fb'); g.addColorStop(1, '#2b87d6'); c.fillStyle = g; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    ell(c, -16, 2, 24, 7, 'rgba(255,255,255,.25)');
    c.beginPath(); wavy(c, -36, 36, 12, 2, 20, t * 2); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2.5; c.stroke();
    rr(c, 36, 30, 28, 14, 3, '#bfc6d2', INK, 2.5);
    face(c, -2, 22, 7, t);
  };
  A.irrigation = (c, t) => {
    ell(c, 0, 62, 74, 8, 'rgba(0,0,0,.12)');
    rr(c, -74, 12, 148, 50, 8, C.soil, INK, 3);
    for (let i = 0; i < 4; i++) { const x = -54 + i * 36; rr(c, x - 3, 24, 6, 36, 2, '#7a5230'); for (const s of [-1, 1]) ell(c, x + s * 8, 22, 9, 5, C.grass, INK, 1.8); ell(c, x, 14, 5, 6, '#7ed05a', INK, 1.8); }
    line(c, -70, -16, 70, -16, '#9aa4b2', 6); line(c, -70, -16, 70, -16, INK, 1.5);
    for (let i = 0; i < 4; i++) { const x = -52 + i * 36; rr(c, x - 4, -22, 8, 14, 2, '#7a838f', INK, 2); 
      c.strokeStyle = 'rgba(70,170,245,.9)'; c.lineWidth = 3; c.lineCap = 'round';
      for (let k = -2; k <= 2; k++) { const p = (t * 1.1 + k * 0.17 + i * 0.1) % 1; c.beginPath(); c.moveTo(x + k * 3 * p, -8 + p * 8 * (1 - Math.abs(k) * 0.1)); c.lineTo(x + k * 10 * p, -8 + p * 34); c.stroke(); } }
    face(c, 0, -42, 8, t);
    cloud(c, 0, -52, 0, '#fff', false);
  };
  A.conservation = (c, t) => {
    ell(c, 0, 62, 56, 8, 'rgba(0,0,0,.12)');
    rr(c, -14, -6, 28, 64, 6, '#aeb7c3', INK, 3);
    c.beginPath(); c.moveTo(-14, -6); c.lineTo(-14, -34); c.quadraticCurveTo(-14, -52, 4, -52); c.lineTo(46, -52); c.lineTo(46, -36); c.lineTo(10, -36); c.lineTo(14, -6); c.closePath(); c.fillStyle = '#cfd6df'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    rr(c, 26, -66, 12, 14, 3, C.red, INK, 2.5);
    const p = (t * 0.5) % 1; drop(c, 40, -28 + p * 20, 7 * (1 - p * 0.2));
    c.fillStyle = '#4fbf6a'; c.beginPath(); c.moveTo(-44, 8); c.bezierCurveTo(-72, -22, -30, -40, -40, -8); c.closePath();
    c.save(); c.translate(-48, 6); c.fillStyle = '#4fbf6a'; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-24, -22, 10, -44, 26, -20); c.bezierCurveTo(24, -2, 14, 6, 0, 0); c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); line(c, 2, -2, 18, -22, '#2f7a45', 2.5); c.restore();
    face(c, 0, 24, 6.5, t);
    sparkle(c, 52, 16, 7, '#ffd23f');
  };
  A.pollution = (c, t) => {
    ell(c, 0, 62, 72, 8, 'rgba(0,0,0,.12)');
    rr(c, -72, -8, 144, 66, 12, '#6c7a4a', INK, 3);
    c.beginPath(); c.moveTo(-68, 6); c.bezierCurveTo(-30, -6, 30, 22, 68, 8); c.lineTo(68, 52); c.bezierCurveTo(30, 62, -30, 46, -68, 54); c.closePath(); c.fillStyle = '#7a7d4a'; c.fill();
    ell(c, 20, 30, 30, 8, 'rgba(60,40,10,.35)');
    c.save(); c.translate(-34, 20 + Math.sin(t * 2) * 2); c.rotate(-0.4); rr(c, -6, -16, 12, 30, 4, 'rgba(200,230,200,.8)', INK, 2.5); rr(c, -3, -22, 6, 8, 2, '#e0584f', INK, 2); c.restore();
    rr(c, 38, -30, 22, 28, 3, '#a05a3a', INK, 2.5);
    for (let i = 0; i < 4; i++) { const p = (t * 0.35 + i * 0.25) % 1; c.globalAlpha = (1 - p) * 0.85; ell(c, 20 + i * 10 + Math.sin(t + i) * 6, -34 - p * 34, 12 + p * 10, 9 + p * 7, '#8a8f98', null); } c.globalAlpha = 1;
    face(c, 0, 24, 8, t, 'sad');
  };
  A.drought = (c, t) => {
    ell(c, 0, 62, 72, 8, 'rgba(0,0,0,.1)');
    rr(c, -72, 6, 144, 58, 8, '#d9a768', INK, 3);
    c.strokeStyle = '#8a5a2c'; c.lineWidth = 3; c.lineCap = 'round';
    for (const pts of [[[-60, 20], [-40, 30], [-46, 44], [-26, 54]], [[-10, 12], [4, 28], [-6, 40], [14, 58]], [[30, 18], [46, 26], [40, 42], [60, 52]], [[-30, 30], [0, 34]], [[20, 36], [34, 32]]]) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke(); }
    c.save(); c.translate(-48, -10); c.rotate(0.15); line(c, 0, 20, 0, -8, '#6e5a2a', 4); line(c, 0, 4, 12, -12, '#6e5a2a', 3.5); line(c, 0, 8, -12, -6, '#6e5a2a', 3.5); ell(c, 14, -14, 5, 3, '#a58a3a'); ell(c, -13, -8, 5, 3, '#a58a3a'); c.restore();
    const sg = c.createRadialGradient(34, -34, 3, 34, -34, 38); sg.addColorStop(0, '#fff3a8'); sg.addColorStop(1, 'rgba(255,200,40,0)'); c.fillStyle = sg; c.beginPath(); c.arc(34, -34, 38, 0, TAU); c.fill();
    ell(c, 34, -34, 22, 22, '#ffb92e', INK, 3); face(c, 34, -36, 6, t, 'sad');
    ell(c, -6, -42, 5, 7, 'rgba(120,180,230,.0)');
  };
  A.dam = (c, t) => {
    ell(c, 0, 62, 74, 8, 'rgba(0,0,0,.12)');
    poly(c, [[-74, 56], [-74, -34], [-52, -34], [-52, 56]], '#79c35a', INK, 3); poly(c, [[74, 56], [74, -34], [52, -34], [52, 56]], '#79c35a', INK, 3);
    rr(c, -52, -36, 104, 28, 2, '#2f8fdc', INK, 0); c.beginPath(); wavy(c, -56, 56, -34, 2, 24, t * 2); c.lineTo(56, -8); c.lineTo(-56, -8); c.fillStyle = '#3f9de6'; c.fill();
    rr(c, -52, -12, 104, 52, 2, '#c3c8d0', INK, 3);
    for (let i = 0; i < 4; i++) line(c, -52, 2 + i * 12, 52, 2 + i * 12, 'rgba(0,0,0,.18)', 2);
    rr(c, -18, 26, 36, 16, 3, '#6f7a8a', INK, 2.5);
    c.fillStyle = 'rgba(86,176,248,.9)'; for (let i = 0; i < 4; i++) { const p = (t * 1.1 + i * 0.25) % 1; c.fillRect(-14 + i * 9, 40 + p * 16, 5, 10); }
    c.beginPath(); wavy(c, -52, 52, 56, 3, 22, -t * 3); c.lineTo(52, 66); c.lineTo(-52, 66); c.fillStyle = '#2b87d6'; c.fill();
    face(c, 0, 10, 8, t);
  };
  A.watertower = (c, t) => {
    ell(c, 0, 62, 56, 8, 'rgba(0,0,0,.12)');
    for (const s of [-1, 1]) { line(c, s * 26, -4, s * 36, 58, INK, 7); line(c, s * 26, -4, s * 36, 58, '#aeb7c3', 3.5); }
    line(c, -30, 22, 32, 44, INK, 3); line(c, 30, 22, -32, 44, INK, 3);
    rr(c, -40, -56, 80, 54, 12, '#cfe0f2', INK, 3.5);
    rr(c, -40, -40, 80, 8, 0, 'rgba(60,140,210,.5)'); 
    poly(c, [[-46, -52], [0, -78], [46, -52]], '#6f8fb0', INK, 3.5);
    rr(c, -40, -56, 80, 54, 12, null, INK, 3.5);
    face(c, 0, -26, 8.5, t);
    ell(c, 0, -30, 0, 0, null);
    drop(c, 56, -52, 7, '#9ad8ff'); 
  };
  A.treatment = (c, t) => {
    ell(c, 0, 62, 74, 8, 'rgba(0,0,0,.12)');
    rr(c, -70, 8, 52, 50, 6, '#cfd6df', INK, 3); rr(c, -62, 22, 36, 32, 3, '#9a8a5a');
    rr(c, 18, 8, 52, 50, 6, '#cfd6df', INK, 3); rr(c, 26, 22, 36, 32, 3, '#5ab4f4');
    rr(c, -18, 26, 36, 10, 2, '#8a96a6', INK, 2.5);
    c.fillStyle = 'rgba(150,120,70,.8)'; for (let i = 0; i < 3; i++) { const p = (t * 0.6 + i * 0.33) % 1; ell(c, -18 + i * 10, 14 + p * 14, 3, 3, '#8a6a3a'); }
    for (let i = 0; i < 5; i++) { rr(c, -58 + i * 6, 40, 3, 12, 1, 'rgba(0,0,0,.2)'); }
    drop(c, 44, -26, 20, '#aee3ff'); face(c, 44, -22, 5.5, t);
    sparkle(c, 70, -40 + Math.sin(t * 3) * 3, 8, '#fff'); sparkle(c, 20, -54, 6, '#ffd23f');
    line(c, 0, 8, 0, -10, INK, 5); rr(c, -24, -22, 48, 12, 5, '#8a96a6', INK, 2.5);
  };

  /* extra generic pictures for the word editor */
  A.drop = (c, t) => { ell(c, 0, 62, 40, 6, 'rgba(0,0,0,.1)'); drop(c, 0, 4 + Math.sin(t * 2) * 2, 46); face(c, 0, 14, 9, t); };
  A.fish = (c, t) => { c.save(); c.translate(0, Math.sin(t * 2) * 3); poly(c, [[-48, 0], [-76, -26], [-70, 0], [-76, 26]], '#ff9f43', INK, 3); ell(c, 0, 0, 56, 36, '#ffb35c', INK, 3); ell(c, -4, 14, 34, 14, 'rgba(255,255,255,.4)'); face(c, 22, -6, 8, t); c.restore(); };
  A.boat = (c, t) => { c.save(); c.translate(0, Math.sin(t * 1.6) * 3); c.rotate(Math.sin(t * 1.2) * 0.05); poly(c, [[-56, 10], [56, 10], [40, 40], [-40, 40]], '#c05a4a', INK, 3); line(c, 0, 10, 0, -58, INK, 4); poly(c, [[4, -56], [4, 2], [46, 2]], '#fff', INK, 3); poly(c, [[-4, -40], [-4, 2], [-34, 2]], '#ffe08a', INK, 3); c.restore(); c.beginPath(); wavy(c, -70, 70, 46, 3, 30, t * 2); c.strokeStyle = '#3f9de6'; c.lineWidth = 5; c.stroke(); };
  A.bucket = (c, t) => { ell(c, 0, 62, 50, 7, 'rgba(0,0,0,.1)'); c.beginPath(); c.arc(0, -10, 38, Math.PI, 0); c.strokeStyle = INK; c.lineWidth = 4; c.stroke(); poly(c, [[-46, -6], [46, -6], [36, 58], [-36, 58]], '#ffb347', INK, 3); ell(c, 0, -6, 46, 9, '#6cc4fb', INK, 3); face(c, 0, 22, 8, t); };

  const ART_IDS = ['glacier', 'stream', 'river', 'lake', 'runoff', 'freshwater', 'infiltration', 'groundwater', 'aquifer', 'watershed', 'erosion', 'flood', 'wetland', 'transpiration',
    'ocean', 'saltwater', 'evaporation', 'watervapor', 'condensation', 'cloud', 'precipitation', 'rainfall', 'atmosphere', 'collection', 'icecap', 'watercycle',
    'canal', 'channel', 'reservoir', 'irrigation', 'conservation', 'pollution', 'drought', 'dam', 'watertower', 'treatment', 'drop', 'fish', 'boat', 'bucket'];

  /* draw one picture. size = pixel width of the 140-unit box. */
  function drawArt(c, id, x, y, size, t, opts) {
    opts = opts || {};
    const fn = A[id] || A.drop;
    c.save(); c.translate(x, y); const s = size / 150; c.scale(s, s);
    if (opts.halo !== false) {
      const g = c.createRadialGradient(0, 0, 20, 0, 0, 105); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.7, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 105, 0, TAU); c.fill();
    }
    if (opts.silhouette) { c.filter = 'brightness(0) opacity(.35)'; }
    c.lineJoin = 'round'; c.lineCap = 'round';
    fn(c, t || 0);
    c.restore();
  }
  window.Art = { draw: drawArt, ids: ART_IDS, fns: A, util: { sparkle, drop, cloud, face, ell, rr, poly, wavy, tree, INK, C } };
})();

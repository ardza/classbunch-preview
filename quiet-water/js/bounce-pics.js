/* Bouncing Pictures: its own Quiet Time Fun scene (console switch qt-bounce-pics: Free, starts Off). It is not part of any unit.
   - The teacher adds up to 5 pictures (meant for their own face making different expressions, but any picture works).
     Each one is cropped into a big round ball with a colored border. With no pictures, friendly smiley faces drawn in code are used.
   - The balls bounce around the area between the top toolbar and the bottom of the screen with soft, smooth physics.
   - One ball at the start of a session, then one more every EVERY seconds of quiet, up to CAP balls (the pictures are reused).
   - Too loud (the engine's latched "too loud"): no new balls and the balls slow down; they speed up again when the room calms.
     Pause holds everything where it is. Start (a new session) clears the balls and starts again with one.
   - Reduced motion: the balls drift gently (about a fifth of the speed) and new balls fade in instead of popping in.
   - Pictures are stored by the existing Quiet Time pictures code (pics.js): localStorage "qw:pics:v1" (and the teacher's account when signed in).
     This file stores nothing of its own and has no upload path of its own: it uses Pics.pick() and reads Pics.list().
   - A Fun scene like the lava lamp: App.scene.draw(c, t, w, h) and update(dt, loud, speed, mode) are called from the app's one loop.
   It hooks into App from here (scene, funMeta, openFun, closeFunPanels, renderFunStart) so main.js stays untouched. */
(function () {
  const $ = s => document.querySelector(s);
  const ID = 'bounce-pics', KEY = 'qt-bounce-pics';
  const MAX_PICS = 5, CAP = 12, EVERY = 15, IDLE_BALLS = 3, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const NOTE = "Use your own photos. Please don't upload pictures of students.";

  Object.assign(I18N.dicts.en, {
    bpName: 'Bouncing Pictures', bpBlurb: 'Round picture balls bounce around, and more join in the longer the room stays quiet.',
    bpSub: 'One round ball bounces around the screen. The longer the room stays quiet, the more balls join in. Get loud and new balls wait while the bouncing slows down.',
    bpSettings: 'Pictures', bpPanel: 'Your pictures', bpNote: NOTE, bpTip: 'Try a different face in each picture!',
    bpAdd: 'Add your pictures', bpAddMore: 'Add another picture', bpCount: '{n} of 5 pictures', bpNone: 'No pictures yet, so the smiley faces are bouncing for now.',
    bpFull: 'You have 5 pictures. Remove one to add another.', bpExtra: 'Only the first 5 pictures are used.', bpRemoveN: 'Remove picture {n}', bpShared: 'These are the same pictures that float in the other Quiet Time scenes, so removing one here removes it from all of them.', bpAdded: 'Picture added. It is now a bouncing ball!'
  });
  Object.assign(I18N.dicts.es, {
    bpName: 'Imágenes que rebotan', bpBlurb: 'Bolas con imágenes rebotan por la pantalla, y se suman más mientras el salón sigue en silencio.',
    bpSub: 'Una bola redonda rebota por la pantalla. Mientras más tiempo esté callado el salón, más bolas se suman. Si hay ruido, las bolas nuevas esperan y el rebote se hace más lento.',
    bpSettings: 'Imágenes', bpPanel: 'Tus imágenes', bpNote: 'Usa tus propias fotos. Por favor, no subas fotos de estudiantes.', bpTip: '¡Prueba una cara distinta en cada imagen!',
    bpAdd: 'Agrega tus imágenes', bpAddMore: 'Agregar otra imagen', bpCount: '{n} de 5 imágenes', bpNone: 'Todavía no hay imágenes, así que por ahora rebotan las caritas sonrientes.',
    bpFull: 'Tienes 5 imágenes. Quita una para agregar otra.', bpExtra: 'Solo se usan las primeras 5 imágenes.', bpRemoveN: 'Quitar la imagen {n}', bpShared: 'Estas son las mismas imágenes que flotan en las otras escenas de Quiet Time; al borrar una aquí, desaparece de todas las escenas.', bpAdded: 'Imagen agregada. ¡Ahora es una bola que rebota!'
  });
  Object.assign(I18N.dicts.fr, {
    bpName: 'Images rebondissantes', bpBlurb: 'Des balles-images rebondissent, et d’autres s’ajoutent tant que la classe reste calme.',
    bpSub: 'Une balle ronde rebondit sur l’écran. Plus la classe reste calme longtemps, plus il y a de balles. S’il y a du bruit, les nouvelles balles attendent et les rebonds ralentissent.',
    bpSettings: 'Images', bpPanel: 'Vos images', bpNote: 'Utilisez vos propres photos. Merci de ne pas téléverser de photos d’élèves.', bpTip: 'Essayez une grimace différente sur chaque image !',
    bpAdd: 'Ajouter vos images', bpAddMore: 'Ajouter une autre image', bpCount: '{n} images sur 5', bpNone: 'Pas encore d’images : ce sont les visages souriants qui rebondissent pour l’instant.',
    bpFull: 'Vous avez 5 images. Retirez-en une pour en ajouter une autre.', bpExtra: 'Seules les 5 premières images sont utilisées.', bpRemoveN: 'Retirer l’image {n}', bpShared: 'Ce sont les mêmes images qui flottent dans les autres scènes de Quiet Time : si vous en retirez une ici, elle disparaîtra de toutes les scènes.', bpAdded: 'Image ajoutée. C’est maintenant une balle qui rebondit !'
  });
  const t = (k, v) => I18N.t(k, v);

  const BORDERS = ['#ff7a59', '#ffc83d', '#3cc6a0', '#4aa8ff', '#b07cff', '#ff6fae'];
  const SKINS = ['#ffd43b', '#ffb8cf', '#9fe6ff', '#bdf7a8', '#ffcf8a'];
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = () => !!(mq && mq.matches);

  /* ---------- the switch (same rule as the other add-ons: Off unless the console says On; tier comes from the console) ---------- */
  function on() {
    const W = window.MASwitches, F = window.MAFeatures;
    if (!W || typeof W.isOff !== 'function') return false;
    if (W.isOff(KEY) || (typeof W.isSoon === 'function' && W.isSoon(KEY))) return false;
    if (F && typeof F.locked === 'function' && F.locked(KEY)) return false;
    return true;
  }

  /* ---------- state ---------- */
  const S = { balls: [], quiet: 0, session: 0, mode: 'idle', f: 1, nextId: 1, sig: '', picSig: '', area: null, r: 60 };
  let rngState = 20261208;
  const rnd = () => { rngState = (rngState + 0x6D2B79F5) >>> 0; let x = rngState; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

  /* ---------- the pictures (read from the existing Quiet Time pictures store) ---------- */
  const imgs = new Map();   // src -> Image
  function faces() {
    const list = (window.Pics && Pics.list) ? Pics.list().slice(0, MAX_PICS) : [];
    if (!list.length) return [0, 1, 2, 3, 4].map(i => ({ key: 's' + i, smiley: i }));
    return list.map((p, i) => ({ key: 'p' + p.id, src: p.src, idx: i }));
  }
  function picCount() { return (window.Pics && Pics.count) ? Pics.count() : 0; }
  function imageFor(src) {
    let im = imgs.get(src);
    if (!im) { im = new Image(); im.src = src; imgs.set(src, im); if (imgs.size > 20) imgs.delete(imgs.keys().next().value); }
    return im;
  }

  /* ---------- the play area: between the toolbar and the bottom (meter bar) ---------- */
  function measureTop(stageTop) {
    const tb = $('#topbar'); if (!tb) return 0;
    let r = tb.getBoundingClientRect();
    if (!r.height) {   // hidden on the start card: measure it where it will be once the session starts
      const s = tb.style, was = [s.display, s.visibility];
      s.display = 'flex'; s.visibility = 'hidden'; r = tb.getBoundingClientRect(); s.display = was[0]; s.visibility = was[1];
    }
    let bottom = r.bottom;
    const sp = $('#simPanel');   // the demo-mode volume slider sits just under the toolbar: keep the balls below it too
    if (sp && !sp.hidden) { const q = sp.getBoundingClientRect(); if (q.height) bottom = Math.max(bottom, q.bottom); }
    return Math.max(0, bottom - stageTop);
  }
  function measureBottom(stageTop, h) {
    let bottom = h - Math.max(10, h * 0.015);
    const m = $('#meterbar');
    if (m && !m.hidden) { const r = m.getBoundingClientRect(); if (r.height && r.top - stageTop > h * 0.5) bottom = Math.min(bottom, r.top - stageTop - 8); }
    return bottom;
  }
  function stageWH() { const s = $('#stage'); return { w: (s && s.clientWidth) || 1, h: (s && s.clientHeight) || 1 }; }
  function ensureArea(w, h, force) {
    const app = $('#app'), m = $('#meterbar'), sp = $('#simPanel');
    const sig = [w, h, sp && !sp.hidden ? 1 : 0, app ? app.dataset.screen : '', window.App && App.paused ? 1 : 0, m && !m.hidden ? 1 : 0, I18N.lang || ''].join('|');
    if (!force && sig === S.sig && S.area) return S.area;
    S.sig = sig;
    const st = $('#stage'), stageTop = st ? st.getBoundingClientRect().top : 0;
    const top = Math.min(measureTop(stageTop) + 8, h * 0.6), bottom = Math.max(top + 80, measureBottom(stageTop, h));
    const old = S.area, a = { left: 0, right: w, top, bottom, w, h };
    const side = Math.min(w, bottom - top);
    const r = clamp(side * 0.12, 30, 125);
    S.area = a; S.r = Math.min(r, (bottom - top) / 2 - 4, w / 2 - 4);
    for (const b of S.balls) {   // keep every ball inside after a resize
      if (old && old.right > 0) { b.x = left(a) + (b.x - left(old)) / Math.max(1, old.right - left(old)) * (a.right - left(a)); b.y = a.top + (b.y - old.top) / Math.max(1, old.bottom - old.top) * (a.bottom - a.top); }
      b.r = S.r * b.k; fitBall(b);
    }
    return a;
  }
  const left = a => a.left;
  function fitBall(b) { const a = S.area; b.x = clamp(b.x, a.left + b.r, a.right - b.r); b.y = clamp(b.y, a.top + b.r, a.bottom - b.r); }
  const baseSpeed = () => { const a = S.area; return clamp(0.22 * Math.min(a.w, a.bottom - a.top), 70, 300); };

  /* ---------- balls ---------- */
  const KS = [1, 0.9, 0.96, 0.86, 1];
  function spawn(count) {
    const a = S.area || ensureArea(stageWH().w, stageWH().h, true), fl = faces();
    for (let n = 0; n < count && S.balls.length < CAP; n++) {
      const i = S.balls.length, k = KS[i % KS.length], r = S.r * k;
      let best = null, bestOv = Infinity;
      for (let tries = 0; tries < 30; tries++) {
        const x = a.left + r + rnd() * Math.max(1, a.right - a.left - 2 * r), y = a.top + r + rnd() * Math.max(1, a.bottom - a.top - 2 * r);
        let ov = 0; for (const o of S.balls) ov += Math.max(0, o.r + r - Math.hypot(o.x - x, o.y - y));
        if (ov < bestOv) { bestOv = ov; best = { x, y }; if (ov === 0) break; }
      }
      const ang = (rnd() * 0.5 + 0.08 + Math.floor(rnd() * 4) * 0.5) * Math.PI + 0.2, v = baseSpeed();
      const face = i % fl.length;
      S.balls.push({ id: S.nextId++, x: best.x, y: best.y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, r, k, face, color: BORDERS[(i + (fl[face].idx || 0)) % BORDERS.length], age: 0 });
    }
  }
  function reset() { S.balls = []; S.quiet = 0; S.session++; S.f = 1; }
  const wantBalls = mode => mode === 'idle' ? IDLE_BALLS : clamp(1 + Math.floor(S.quiet / EVERY), 1, CAP);

  function step(dt, f) {
    const a = S.area, V = baseSpeed() * f;
    for (const b of S.balls) {
      b.age += dt;
      // relax toward the target speed so balls never stall or run away after a bounce
      const sp = Math.hypot(b.vx, b.vy) || 1, tgt = baseSpeed(), nsp = sp + (tgt - sp) * Math.min(1, dt * 1.5);
      b.vx *= nsp / sp; b.vy *= nsp / sp;
      b.x += b.vx * dt * f; b.y += b.vy * dt * f;
      if (b.x < a.left + b.r) { b.x = a.left + b.r; b.vx = Math.abs(b.vx); }
      if (b.x > a.right - b.r) { b.x = a.right - b.r; b.vx = -Math.abs(b.vx); }
      if (b.y < a.top + b.r) { b.y = a.top + b.r; b.vy = Math.abs(b.vy); }
      if (b.y > a.bottom - b.r) { b.y = a.bottom - b.r; b.vy = -Math.abs(b.vy); }
    }
    for (let i = 0; i < S.balls.length; i++) for (let j = i + 1; j < S.balls.length; j++) {   // soft equal-mass bounces between balls
      const p = S.balls[i], q = S.balls[j]; let dx = q.x - p.x, dy = q.y - p.y; const d = Math.hypot(dx, dy), m = p.r + q.r;
      if (d >= m || d < 1e-6) continue;
      dx /= d; dy /= d;
      const push = (m - d) / 2; p.x -= dx * push; p.y -= dy * push; q.x += dx * push; q.y += dy * push;
      const rv = (q.vx - p.vx) * dx + (q.vy - p.vy) * dy;
      if (rv < 0) { p.vx += rv * dx; p.vy += rv * dy; q.vx -= rv * dx; q.vy -= rv * dy; }
      fitBall(p); fitBall(q);
    }
  }

  function update(dt, loud, speed, mode) {
    dt = clamp(+dt || 0, 0, 0.2); mode = mode || 'idle';
    const { w, h } = stageWH(), A = window.App, E = A && A.engine;
    ensureArea(w, h);
    if (mode === 'listening' && S.mode === 'idle') reset();   // a new session: clear the balls and start with one
    const was = S.mode; S.mode = mode;
    const isLoud = !!(loud || (E && E.tooLoud && mode === 'listening'));
    if (mode === 'paused') return;                             // Pause holds everything
    // smooth slow-down while loud, smooth speed-up when calm; reduced motion drifts at a fifth of the speed
    const target = (isLoud ? 0.3 : 1) * (reduced() ? 0.2 : 1);
    S.f += (target - S.f) * (1 - Math.exp(-dt / 0.5));
    if (mode === 'listening' && !isLoud) S.quiet += dt * clamp(+speed || 1, 1, 200);
    const want = wantBalls(mode);
    if (mode === 'idle' && was !== 'idle') S.balls = S.balls.slice(0, IDLE_BALLS);
    if (!isLoud && S.balls.length < want) spawn(want - S.balls.length);
    const n = Math.max(1, Math.ceil(dt / (1 / 60)));
    for (let i = 0; i < n; i++) step(dt / n, S.f);
  }

  /* ---------- drawing ---------- */
  const sprites = new Map();   // face key + pixel size -> canvas
  function drawSmiley(g, cx, cy, R, kind) {
    const gr = g.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    gr.addColorStop(0, '#fffbe0'); gr.addColorStop(0.25, SKINS[kind]); gr.addColorStop(1, SKINS[kind]);
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,110,130,.35)';
    g.beginPath(); g.arc(cx - R * 0.55, cy + R * 0.2, R * 0.14, 0, TAU); g.arc(cx + R * 0.55, cy + R * 0.2, R * 0.14, 0, TAU); g.fill();
    const ink = '#3b2a1e'; g.fillStyle = ink; g.strokeStyle = ink; g.lineCap = 'round'; g.lineWidth = R * 0.075;
    const eye = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };
    const arc = (x, y, rr, a0, a1) => { g.beginPath(); g.arc(x, y, rr, a0, a1); g.stroke(); };
    const ex = R * 0.34, ey = cy - R * 0.2;
    if (kind === 0) { eye(cx - ex, ey, R * 0.085, R * 0.12); eye(cx + ex, ey, R * 0.085, R * 0.12); arc(cx, cy + R * 0.02, R * 0.5, 0.2 * Math.PI, 0.8 * Math.PI); }
    else if (kind === 1) { eye(cx - ex, ey, R * 0.09, R * 0.13); eye(cx + ex, ey, R * 0.09, R * 0.13);
      g.beginPath(); g.moveTo(cx - R * 0.48, cy + R * 0.12); g.quadraticCurveTo(cx, cy + R * 0.12, cx + R * 0.48, cy + R * 0.12); g.arc(cx, cy + R * 0.12, R * 0.48, 0, Math.PI); g.closePath(); g.fill();
      g.fillStyle = '#ff7b8a'; g.beginPath(); g.ellipse(cx, cy + R * 0.52, R * 0.22, R * 0.11, 0, 0, TAU); g.fill(); }
    else if (kind === 2) { arc(cx - ex, ey + R * 0.04, R * 0.12, 1.05 * Math.PI, 1.95 * Math.PI); eye(cx + ex, ey, R * 0.085, R * 0.12); arc(cx, cy + R * 0.02, R * 0.5, 0.2 * Math.PI, 0.8 * Math.PI); }
    else if (kind === 3) { arc(cx - ex, ey + R * 0.06, R * 0.13, 1.1 * Math.PI, 1.9 * Math.PI); arc(cx + ex, ey + R * 0.06, R * 0.13, 1.1 * Math.PI, 1.9 * Math.PI); arc(cx, cy + R * 0.14, R * 0.3, 0.2 * Math.PI, 0.8 * Math.PI); }
    else { eye(cx - ex, ey, R * 0.1, R * 0.14); eye(cx + ex, ey, R * 0.1, R * 0.14); arc(cx - ex, ey - R * 0.3, R * 0.14, 1.15 * Math.PI, 1.85 * Math.PI); arc(cx + ex, ey - R * 0.3, R * 0.14, 1.15 * Math.PI, 1.85 * Math.PI);
      g.beginPath(); g.ellipse(cx, cy + R * 0.38, R * 0.13, R * 0.17, 0, 0, TAU); g.fill(); }
  }
  function spriteFor(face, color, d) {
    const D = Math.max(16, Math.ceil(d / 8) * 8), ky = face.key + '|' + color + '|' + D;
    const im = face.src ? imageFor(face.src) : null, ready = !face.src || (im.complete && im.naturalWidth > 0);
    let cv = sprites.get(ky); if (cv && (cv._ready || !ready)) return cv;
    cv = document.createElement('canvas'); cv.width = cv.height = D; cv._ready = ready;
    const g = cv.getContext('2d'), c0 = D / 2, R = D / 2, bw = Math.max(4, R * 0.1), wh = Math.max(2, R * 0.04), ri = R - bw - wh;
    g.fillStyle = color; g.beginPath(); g.arc(c0, c0, R, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(c0, c0, R - bw, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.arc(c0, c0, ri, 0, TAU); g.clip();
    if (!face.src) drawSmiley(g, c0, c0, ri, face.smiley);
    else if (ready) {   // crop to a square from the middle ("cover"), then to a circle
      const s = Math.min(im.naturalWidth, im.naturalHeight), sx = (im.naturalWidth - s) / 2, sy = (im.naturalHeight - s) / 2;
      g.imageSmoothingQuality = 'high'; g.drawImage(im, sx, sy, s, s, c0 - ri, c0 - ri, ri * 2, ri * 2);
    } else { g.fillStyle = '#dfe9f7'; g.fillRect(0, 0, D, D); }
    g.restore();
    if (sprites.size > 60) sprites.clear();
    sprites.set(ky, cv); return cv;
  }
  const easeOutBack = x => { const c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  function draw(c, tm, w, h) {
    const a = ensureArea(w, h), dpr = Math.min(2, window.devicePixelRatio || 1);
    watchPics();
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2b2f7e'); g.addColorStop(0.55, '#3c63b9'); g.addColorStop(1, '#38a6b8');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.07)';
    for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(((i * 0.17 + 0.08) % 1) * w, h * (0.15 + ((i * 37) % 70) / 100), Math.min(w, h) * (0.08 + (i % 3) * 0.05), 0, TAU); c.fill(); }
    const fl = faces(), red = reduced();
    c.save();
    for (const b of S.balls) {
      const fc = fl[b.face % fl.length], grow = clamp(b.age / 0.7, 0, 1), sc = red ? 1 : clamp(easeOutBack(grow), 0, 1.08), d = b.r * 2 * sc;
      if (d < 2) continue;
      const sp = spriteFor(fc, b.color, b.r * 2 * dpr);
      c.globalAlpha = red ? grow : 1;
      c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.arc(b.x, b.y + d * 0.045, d / 2, 0, TAU); c.fill();   // a plain offset circle instead of shadowBlur (cheap on slow devices)
      c.drawImage(sp, b.x - d / 2, b.y - d / 2, d, d);
    }
    c.restore();
  }

  /* ---------- the setup panel ---------- */
  let panel = null, opener = null, openerId = '', lastDel = -1;
  function openPanel() {
    if (panel && panel.isConnected) return;
    const el = UI.el;
    panel = el('aside', { id: 'bouncePanel', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('bpPanel') });
    opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    openerId = opener && opener.id ? opener.id : '';   // the start card is rebuilt when pictures change, so remember the id, not just the node
    $('#app').append(panel); renderPanel();
    setTimeout(() => { const x = panel && panel.querySelector('.lp-x'); x && x.focus(); }, 30);
  }
  function closePanel() {
    if (!panel) return; panel.remove(); panel = null;
    let back = opener; opener = null;
    if (!(back && back.isConnected) && openerId) back = document.getElementById(openerId);   // the card was rebuilt: find the new button with the same id
    openerId = '';
    if (!(back && back.isConnected)) back = $('#funColorsBtn') || $('#funStartBtn');
    if (back && back.isConnected && typeof back.focus === 'function') back.focus({ preventScroll: true });
  }
  function addPictures() {
    if (picCount() >= MAX_PICS) { UI.toast(t('bpFull')); return; }
    if (window.Pics) Pics.pick();
  }
  function renderPanel() {
    if (!panel) return;
    const el = UI.el, list = (window.Pics && Pics.list) ? Pics.list() : [], n = list.length, body = panel.querySelector('.lp-body'), st = body ? body.scrollTop : 0;
    panel.textContent = '';
    const thumbs = el('div', { class: 'bp-thumbs', id: 'bpThumbs' }, ...list.map((p, i) => el('div', { class: 'bp-thumb' + (i >= MAX_PICS ? ' unused' : ''), 'data-id': String(p.id) },
      el('img', { src: p.src, alt: '', draggable: 'false' }),
      el('button', { class: 'bp-del', 'aria-label': t('bpRemoveN', { n: i + 1 }), title: t('bpRemoveN', { n: i + 1 }), 'aria-describedby': 'bpShared', 'data-i': String(i), onclick: () => { lastDel = i; Pics.remove(p.id); } }, '×'))));
    panel.append(
      el('div', { class: 'lp-head' }, el('h2', { text: '📷 ' + t('bpPanel') }), el('button', { class: 'lp-x', 'aria-label': t('close'), onclick: () => closePanel() }, '×')),
      el('div', { class: 'lp-body' },
        el('p', { class: 'lp-note bp-note', id: 'bpNote', text: t('bpNote') }),
        el('p', { class: 'lp-note', text: t('bpTip') }),
        el('p', { class: 'bp-count', id: 'bpCount', text: n ? t('bpCount', { n: Math.min(n, MAX_PICS) }) : t('bpNone') }),
        n ? thumbs : null,
        n ? el('p', { class: 'lp-note bp-shared', id: 'bpShared', text: t('bpShared') }) : null,
        n > MAX_PICS ? el('p', { class: 'lp-note', text: t('bpExtra') }) : null,
        el('button', { class: 'bp-add', id: 'bpAdd', onclick: addPictures }, '🖼️ ' + t(n ? 'bpAddMore' : 'bpAdd'))));
    const nb = panel.querySelector('.lp-body'); if (nb) nb.scrollTop = st;
    if (lastDel >= 0 && !panel.contains(document.activeElement)) {   // a deleted thumbnail took the focused button with it
      const dels = [...panel.querySelectorAll('.bp-del')];
      const next = dels[Math.min(lastDel, dels.length - 1)] || panel.querySelector('#bpAdd') || panel.querySelector('.lp-x');
      if (next) next.focus({ preventScroll: true });
    }
    lastDel = -1;
  }
  const focusables = () => panel ? [...panel.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(n => n.getClientRects().length) : [];
  document.addEventListener('keydown', e => {
    if (!panel || !panel.isConnected) return;
    if (e.key === 'Escape') { closePanel(); return; }
    if (e.key !== 'Tab') return;
    const f = focusables(); if (!f.length) return;   // keep Tab inside the panel
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : (i === -1 || i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  });

  /* pictures changed (added or removed): refresh the panel, the start card and the balls' faces */
  function watchPics() {
    const sig = (window.Pics && Pics.list ? Pics.list() : []).map(p => p.id).join(',');
    if (sig === S.picSig) return; const first = S.picSig === ''; S.picSig = sig;
    sprites.clear();
    const fl = faces(); S.balls.forEach(b => { b.face = b.face % fl.length; });
    if (panel && panel.isConnected) renderPanel();
    const A = window.App;
    if (!first && A && A.funId === ID && A.mode === 'fun' && !A.running && window.UI && UI.renderFunStart) UI.renderFunStart();
  }

  /* ---------- hooks into the app (main.js stays as it is) ---------- */
  const A = window.App;
  if (A) {
    const sd = Object.getOwnPropertyDescriptor(A, 'scene');
    if (sd && sd.get) Object.defineProperty(A, 'scene', { configurable: true, enumerable: sd.enumerable, get() { return (this.funId === ID && window.BouncePics) ? window.BouncePics : sd.get.call(this); } });
    const fm = A.funMeta;
    A.funMeta = function () {
      if (this.funId === ID) return { name: t('bpName'), sub: t('bpSub'), options: () => openPanel(), optionsLabel: t('bpPanel'), optionsIcon: '📷', setBtnId: 'setBouncePics', tbId: 'tbBouncePics', tbKey: 'bpSettings' };
      return fm.apply(this, arguments);
    };
    const cp = A.closeFunPanels; A.closeFunPanels = function () { closePanel(); return cp.apply(this, arguments); };
    const of = A.openFun;
    A.openFun = function (id) {
      if (id === ID && !on()) { const r = this.showChooser(); syncSceneFlag(); return r; }   // Off by default: no switch scripts, or the console has it Off
      const r = of.apply(this, arguments); syncSceneFlag(); return r;
    };
  }
  const toast = window.UI && UI.toast;
  if (toast) UI.toast = function (msg) {   // pics.js says "Drag it, resize it..." which is about the floating pictures; here the picture becomes a ball
    if (window.App && App.mode === 'fun' && App.funId === ID && msg === I18N.t('picAdded')) msg = t('bpAdded');
    return toast.apply(this, arguments);
  };
  const rfs = window.UI && UI.renderFunStart;
  if (rfs) UI.renderFunStart = function () {   // the start card of this scene: the note and a clear "Add your pictures" button
    rfs.apply(this, arguments);
    if (!window.App || App.funId !== ID) return;
    const card = $('#funstart .fs-card'), start = $('#funStartBtn'); if (!card || !start) return;
    const box = UI.el('div', { class: 'bp-start', id: 'bpStartBox' }, UI.el('p', { class: 'bp-note', id: 'bpStartNote', text: t('bpNote') }),
      picCount() ? null : UI.el('button', { class: 'bp-add', id: 'bpStartAdd', onclick: addPictures }, '🖼️ ' + t('bpAdd')));
    card.insertBefore(box, start);
  };
  /* Keep the floating-pictures layer (the other scenes' decorations) from covering the balls. body[data-bp-scene] is set when this scene is
     entered and cleared when it is left: no timer. The scene counts only while its switch is On. */
  function syncSceneFlag() {
    const A2 = window.App, active = !!(A2 && A2.mode === 'fun' && A2.funId === ID && on());
    document.body.toggleAttribute('data-bp-scene', active);
  }
  if (A) {
    const sc = A.showChooser; A.showChooser = function () { const r = sc.apply(this, arguments); syncSceneFlag(); return r; };
    const ou = A.openUnit; A.openUnit = function () { const r = ou.apply(this, arguments); Promise.resolve(r).then(syncSceneFlag, syncSceneFlag); return r; };
  }

  /* ---------- look ---------- */
  const css = document.createElement('style'); css.id = 'bpStyle';
  css.textContent = [
    '#bouncePanel{position:absolute;z-index:55;right:0;top:0;bottom:0;width:clamp(360px,36vw,560px);display:flex;flex-direction:column;background:#17132bf2;color:#fff;border-left:4px solid #ffffff66;border-radius:26px 0 0 26px;box-shadow:-10px 0 40px #000a;font-size:21px}',
    '@media (max-width:820px){#bouncePanel{width:100vw;border-radius:0}}',
    '#bouncePanel .bp-note,#funstart .bp-note{font-size:19px;font-weight:800;line-height:1.3;margin:6px 0}',
    '#funstart .bp-note{color:inherit;opacity:.95}',
    '.bp-count{font-size:21px;font-weight:800;margin:10px 0}',
    '.bp-thumbs{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin:10px 0 16px}',
    '.bp-thumb{position:relative;aspect-ratio:1/1;border-radius:50%;border:5px solid #ffc83d;background:#fff;box-shadow:0 4px 14px #0008}',
    '.bp-thumb img{display:block;width:100%;height:100%;border-radius:50%;object-fit:cover;pointer-events:none}',
    '.bp-thumb.unused{opacity:.45}',
    '.bp-del{position:absolute;right:-10px;top:-10px;width:48px;height:48px;border-radius:50%;border:4px solid #fff;background:#d23b3b;color:#fff;font-size:30px;font-weight:900;line-height:1;padding:0;display:flex;align-items:center;justify-content:center;cursor:pointer}',
    '.bp-add{min-height:52px;border:3px solid #fff;background:#1f62d1;color:#fff;border-radius:16px;padding:10px 20px;font-size:21px;font-weight:800;cursor:pointer;margin-top:8px}',
    '#funstart .bp-start{display:flex;flex-direction:column;align-items:center;gap:8px;margin:10px 0}',
    '#item-bounce-pics[data-ma-off]{display:none !important}',   // Off by default: set below when there are no switch scripts; accounts-switches.js clears it when the console has the scene On
    '#bouncePanel .bp-shared{font-size:17px;color:#cfc8ff;margin:2px 0 6px}',
    '#bouncePanel :focus-visible{outline:4px solid #ffd23f;outline-offset:3px}',
    'body[data-bp-scene] #picLayer{display:none}'
  ].join('\n');
  document.head.append(css);

  window.BouncePics = {
    KEY, ID, CAP, EVERY, MAX_PICS, IDLE_BALLS, NOTE, on, update, draw, reset, openPanel, closePanel, renderPanel, addPictures, syncSceneFlag,
    balls: () => S.balls.map(b => ({ id: b.id, x: b.x, y: b.y, r: b.r, vx: b.vx, vy: b.vy, face: b.face })),
    area: () => S.area && { left: S.area.left, right: S.area.right, top: S.area.top, bottom: S.area.bottom, w: S.area.w, h: S.area.h },
    quiet: () => S.quiet, session: () => S.session, mode: () => S.mode, factor: () => S.f, radius: () => S.r,
    faces: () => faces().map(f => ({ key: f.key, smiley: f.smiley == null ? null : f.smiley, picture: !!f.src })), reduced
  };

  /* the Fun choice: its tile is hidden by default (the switch scripts show it only when the console has it On) */
  const SVG = '<svg viewBox="0 0 200 160" aria-hidden="true" focusable="false"><rect x="6" y="6" width="188" height="148" rx="22" fill="#2f4aa8"/><circle cx="66" cy="70" r="36" fill="#ffd43b" stroke="#fff" stroke-width="6"/><circle cx="54" cy="62" r="5" fill="#3b2a1e"/><circle cx="78" cy="62" r="5" fill="#3b2a1e"/><path d="M50 78Q66 96 82 78" fill="none" stroke="#3b2a1e" stroke-width="5" stroke-linecap="round"/><circle cx="134" cy="104" r="26" fill="#ffb8cf" stroke="#fff" stroke-width="6"/><circle cx="126" cy="98" r="4" fill="#3b2a1e"/><circle cx="142" cy="98" r="4" fill="#3b2a1e"/><path d="M122 110Q134 122 146 110" fill="none" stroke="#3b2a1e" stroke-width="4" stroke-linecap="round"/><circle cx="150" cy="44" r="16" fill="#9fe6ff" stroke="#fff" stroke-width="5"/></svg>';
  if (window.Hub && !Hub.has('fun', ID)) Hub.register('fun', { id: ID, name: () => I18N.t('bpName'), blurb: () => I18N.t('bpBlurb'), icon: SVG, open() { App.openFun(ID); } });
  const chooser = $('#chooser');
  if (chooser && window.MutationObserver) {
    const hideIfNoSwitches = () => { const tl = document.getElementById('item-' + ID); if (tl && !window.MASwitches && !tl.hasAttribute('data-ma-off')) tl.setAttribute('data-ma-off', '1'); };
    new MutationObserver(hideIfNoSwitches).observe(chooser, { childList: true, subtree: true }); hideIfNoSwitches();
  }
})();

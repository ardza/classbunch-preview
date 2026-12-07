/* Water background: the Commissioner's painted landscape (assets/backgrounds/water.webp, 1920x1080, the same
   size as the stage, so it is drawn 1:1 and the stage's contain-fit is the only transform; nothing is cropped).
   Used by the Water chapters and by every unit that falls back to the 'water' scene (custom units and units
   not in Units.backgrounds). The 4 mapped units keep their own images.
   Fallback: while the file is loading, or if it is missing or fails to decode, Scenes draws the coded landscape
   exactly as before (Scenes.registerImage handles that).
   RIVER_PATH follows the river in the IMAGE (fitted to its water pixels, from the snow-melt stream on the big
   mountain down through the valley into the sea), in 1920x1080 stage coordinates. The coded scene keeps its
   own RIVER in scenes.js for the fallback. */
(function () {
  const URL_ = 'assets/backgrounds/water.webp';
  const RIVER_CTRL = [[327, 336], [333, 354], [346, 390], [367, 426], [392, 462], [416, 492], [443, 522], [500, 556], [540, 569], [580, 576], [620, 582], [660, 590], [700, 602], [740, 617], [780, 639], [820, 662], [860, 678], [900, 690], [940, 696], [980, 694], [1020, 686], [1060, 674], [1100, 664], [1140, 657], [1180, 654], [1220, 658], [1260, 664], [1300, 678], [1340, 696], [1380, 714], [1420, 729], [1460, 739], [1500, 748], [1560, 757], [1600, 766], [1640, 776]];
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
    out.push(pts[pts.length - 1].slice()); return out;
  }
  const RIVER_PATH = catmull(RIVER_CTRL, 10);
  const LEN = [0];
  for (let i = 1; i < RIVER_PATH.length; i++) LEN.push(LEN[i - 1] + Math.hypot(RIVER_PATH[i][0] - RIVER_PATH[i - 1][0], RIVER_PATH[i][1] - RIVER_PATH[i - 1][1]));
  /* point at fraction u (0 = top of the stream, 1 = the sea) by distance along the river */
  function pointAt(u) {
    const d = Math.max(0, Math.min(1, u)) * LEN[LEN.length - 1];
    let i = 1; while (i < LEN.length - 1 && LEN[i] < d) i++;
    const a = RIVER_PATH[i - 1], b = RIVER_PATH[i], seg = (LEN[i] - LEN[i - 1]) || 1, f = (d - LEN[i - 1]) / seg;
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  }
  function ready() { return !!(window.Scenes && Scenes.imageState && Scenes.imageState('water') === 'ready'); }

  /* The start-screen preview is painted once; if it was painted with the coded fallback before the image
     finished loading, repaint the start screen once the image is ready (keeps keyboard focus on the same control).
     Also refresh when the current chapter is a mapped unit whose own image is not ready, because that unit
     falls back to the Water painting. Other scenes (a mapped unit whose image is ready, or a scene with no
     registered image) are left alone. */
  function usesWaterPainting(scene) {
    if (scene === 'water') return true;
    const s = Scenes.imageState(scene);
    return s === 'loading' || s === 'missing';
  }
  function refreshPreviewWhenReady(tries) {
    if (!window.Scenes || !Scenes.imageState) return;
    const st = Scenes.imageState('water');
    if (st === 'loading' && tries < 200) { setTimeout(() => refreshPreviewWhenReady(tries + 1), 50); return; }
    if (st !== 'ready') return;
    const app = document.getElementById('app');
    if (!app || app.dataset.screen !== 'start' || !document.querySelector('canvas.start-preview')) return;
    if (typeof App === 'undefined' || App.running || App.isFun || !window.Chapters || !Chapters.current() || !usesWaterPainting(Chapters.current().scene)) return;
    if (typeof UI === 'undefined' || typeof UI.refreshStart !== 'function') return;
    const focusId = document.activeElement && document.activeElement.id;
    UI.refreshStart();
    if (focusId) { const el = document.getElementById(focusId); if (el && el !== document.activeElement) el.focus({ preventScroll: true }); }
  }

  if (window.Scenes && typeof Scenes.registerImage === 'function') {
    Scenes.registerImage('water', URL_);
    setTimeout(() => refreshPreviewWhenReady(0), 0);
  }
  window.WaterBg = { url: URL_, RIVER_CTRL, RIVER_PATH, pointAt, ready };
})();

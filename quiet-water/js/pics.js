/* Pictures on Quiet Time: add a picture from a file, by paste (Ctrl+V) or by dragging it onto the scene. Works in every scene.
   The picture is read and drawn in the browser. A small copy is saved in localStorage (qw:pics:v1). When the teacher is signed in, that copy is saved to the account so it follows them. Move it by dragging,
   resize with the corner handle, remove with the red x. Small pictures are remembered in this browser (localStorage "qw:pics:v1");
   a picture that is too big to remember stays until the page is closed. */
(function () {
  const $ = s => document.querySelector(s);
  const t = (k, v) => I18N.t(k, v);
  const el = (...a) => UI.el(...a);
  Object.assign(I18N.dicts.en, { addPicture: 'Add picture', picture: 'Picture', removePicture: 'Remove picture', resizePicture: 'Resize picture', picTooMany: 'That is enough pictures for one scene. Remove one first.', picNotImage: 'That file is not a picture.', picSessionOnly: 'Added. It is too big to remember, so it stays until you close this page.', picAdded: 'Picture added. Drag it, resize it, or tap the red x to remove it.', picFailed: 'That picture could not be opened.' });
  Object.assign(I18N.dicts.es, { addPicture: 'Agregar imagen', picture: 'Imagen', removePicture: 'Quitar imagen', resizePicture: 'Cambiar tamaño', picTooMany: 'Ya hay suficientes imágenes. Quita una primero.', picNotImage: 'Ese archivo no es una imagen.', picSessionOnly: 'Agregada. Es muy grande para recordarla; se queda hasta cerrar la página.', picAdded: 'Imagen agregada. Arrástrala, cambia su tamaño o toca la x roja para quitarla.', picFailed: 'No se pudo abrir esa imagen.' });
  Object.assign(I18N.dicts.fr, { addPicture: 'Ajouter une image', picture: 'Image', removePicture: "Retirer l'image", resizePicture: "Redimensionner l'image", picTooMany: "Assez d'images pour une scène. Retirez-en une d'abord.", picNotImage: "Ce fichier n'est pas une image.", picSessionOnly: "Ajoutée. Elle est trop grande pour être gardée, elle reste jusqu'à la fermeture de la page.", picAdded: 'Image ajoutée. Faites-la glisser, redimensionnez-la ou touchez la croix rouge pour la retirer.', picFailed: "Impossible d'ouvrir cette image." });

  const KEY = 'qw:pics:v1', MAX_PICS = 6, MAX_DIM = 1400, MAX_ONE = 900000, MAX_SAVE = 3000000;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let pics = [], layer = null, selId = null, nextId = 1, input = null;

  function readSaved() { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter(p => p && typeof p.src === 'string' && p.src.startsWith('data:image/')) : []; } catch (e) { return []; } }
  /* Console switch edit-qt-pictures (Premium / Off): add, move and remove your own pictures. */
  const picsBlocked = show => !!(window.Store && Store.editBlocked && Store.editBlocked(show, 'edit-qt-pictures'));
  function persist() {
    if (picsBlocked(false)) return false;
    const keep = pics.filter(p => p.keep).map(p => ({ src: p.src, x: p.x, y: p.y, w: p.w }));
    try { if (keep.length) localStorage.setItem(KEY, JSON.stringify(keep)); else localStorage.removeItem(KEY); return true; } catch (e) { return false; }
  }
  const keptBytes = () => pics.reduce((n, p) => n + (p.keep ? p.src.length : 0), 0);

  /* read a File, shrink it, and return a data URL (webp keeps see-through pictures see-through; jpeg is the fallback) */
  function toDataUrl(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        try {
          let scale = Math.min(1, MAX_DIM / Math.max(img.naturalWidth, img.naturalHeight)), out = '';
          for (let i = 0; i < 4; i++) {
            const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * scale)); c.height = Math.max(1, Math.round(img.naturalHeight * scale));
            const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
            out = c.toDataURL('image/webp', 0.86);
            if (!out.startsWith('data:image/webp')) { x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); out = c.toDataURL('image/jpeg', 0.86); }
            if (out.length <= MAX_ONE) break; scale *= 0.75;
          }
          URL.revokeObjectURL(url); resolve({ src: out, w: img.naturalWidth, h: img.naturalHeight });
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }

  function stageSize() { const s = $('#stage'); return { w: s.clientWidth || 1, h: s.clientHeight || 1 }; }
  function select(id) { selId = id; if (!layer) return; layer.querySelectorAll('.pic').forEach(n => n.classList.toggle('sel', +n.dataset.id === id)); }
  function place(p, n) { n.style.left = (p.x * 100) + '%'; n.style.top = (p.y * 100) + '%'; n.style.width = (p.w * 100) + '%'; }
  function keepInside(p, n) { const S = stageSize(), top = Math.min(0.2, ($('#topbar').offsetHeight || 0) / S.h); p.x = clamp(p.x, 0, Math.max(0, 1 - p.w)); p.y = clamp(p.y, top, Math.max(top, 1 - (n.offsetHeight || 1) / S.h)); }   // stays inside the scene and below the top bar

  function build(p) {
    const n = el('div', { class: 'pic', tabindex: '0', role: 'img', 'aria-label': t('picture'), 'data-id': String(p.id) });
    const img = el('img', { src: p.src, alt: '', draggable: 'false' });
    const del = el('button', { class: 'pdel', 'aria-label': t('removePicture'), title: t('removePicture') }, '×');
    const grip = el('span', { class: 'pgrip', role: 'button', 'aria-label': t('resizePicture'), title: t('resizePicture') }, '⤡');
    n.append(img, del, grip); place(p, n); layer.append(n);
    let d = null;
    n.addEventListener('pointerdown', e => {
      if (e.target === del) return;
      select(p.id); e.preventDefault(); n.focus({ preventScroll: true }); n.setPointerCapture(e.pointerId);
      const S = stageSize();
      d = { mode: e.target === grip ? 'rz' : 'mv', sx: e.clientX, sy: e.clientY, x: p.x, y: p.y, w: p.w, S, moved: false };
    });
    n.addEventListener('pointermove', e => {
      if (!d) return; const dx = (e.clientX - d.sx) / d.S.w, dy = (e.clientY - d.sy) / d.S.h; d.moved = true;
      if (d.mode === 'mv') { p.x = d.x + dx; p.y = d.y + dy; }
      else { p.w = clamp(d.w + dx, 0.06, 1 - p.x); }
      place(p, n); keepInside(p, n); place(p, n);
    });
    const end = () => { if (d && d.moved) persist(); d = null; };
    n.addEventListener('pointerup', end); n.addEventListener('pointercancel', end);
    del.addEventListener('pointerdown', e => e.stopPropagation());
    del.addEventListener('click', () => remove(p.id));
    n.addEventListener('keydown', e => {
      const k = e.key, st = 0.02; let hit = true;
      if (k === 'ArrowLeft') p.x -= st; else if (k === 'ArrowRight') p.x += st; else if (k === 'ArrowUp') p.y -= st; else if (k === 'ArrowDown') p.y += st;
      else if (k === '+' || k === '=') p.w = Math.min(1 - p.x, p.w + st); else if (k === '-') p.w = Math.max(0.06, p.w - st);
      else if (k === 'Delete' || k === 'Backspace') { remove(p.id); return; } else hit = false;
      if (hit) { e.preventDefault(); place(p, n); keepInside(p, n); place(p, n); persist(); }
    });
    return n;
  }
  function remove(id) { if (picsBlocked(true)) return; const i = pics.findIndex(p => p.id === id); if (i < 0) return; pics.splice(i, 1); const n = layer.querySelector(`.pic[data-id="${id}"]`); if (n) n.remove(); if (selId === id) selId = null; persist(); }

  async function addFiles(files) {
    if (picsBlocked(true)) return;
    const list = [...files].filter(f => f.type && f.type.startsWith('image/'));
    if (!list.length) { if (files.length) UI.toast(t('picNotImage')); return; }
    for (const f of list) {
      if (pics.length >= MAX_PICS) { UI.toast(t('picTooMany')); break; }
      let r; try { r = await toDataUrl(f); } catch (e) { UI.toast(t('picFailed')); continue; }
      const S = stageSize(), aspect = r.w / r.h;
      const w = clamp(Math.min(0.32, (0.5 * S.h * aspect) / S.w), 0.1, 0.5);
      const p = { id: nextId++, src: r.src, w, x: clamp(0.5 - w / 2 + (pics.length % 3) * 0.04, 0, 1 - w), y: clamp(0.18 + (pics.length % 3) * 0.04, 0, 0.6), keep: false };
      p.keep = r.src.length <= MAX_ONE && keptBytes() + r.src.length <= MAX_SAVE;
      pics.push(p); const n = build(p); keepInside(p, n); place(p, n); select(p.id);
      if (p.keep && !persist()) { p.keep = false; }
      UI.toast(p.keep ? t('picAdded') : t('picSessionOnly'));
    }
  }

  window.Pics = {
    pick() { if (picsBlocked(true)) return; if (!input) return; input.value = ''; input.click(); },
    add: addFiles,
    count: () => pics.length, ids: () => pics.map(p => p.id),
    list: () => pics.map(p => ({ id: p.id, src: p.src })),   // read-only view (Bouncing Pictures turns these into balls)
    remove(id) { remove(id); },
    state: () => pics.map(p => ({ id: p.id, x: p.x, y: p.y, w: p.w, keep: p.keep })),
    clear() { pics.slice().forEach(p => remove(p.id)); }
  };

  document.addEventListener('DOMContentLoaded', () => {
    layer = el('div', { id: 'picLayer' }); const st = $('#stage'); st.insertBefore(layer, $('#notesLayer'));
    input = el('input', { type: 'file', accept: 'image/*', multiple: 'multiple', id: 'picInput', hidden: 'hidden', 'aria-hidden': 'true', tabindex: '-1' });
    input.addEventListener('change', () => { if (input.files && input.files.length) addFiles(input.files); });
    document.body.append(input);
    for (const s of readSaved().slice(0, MAX_PICS)) { const p = { id: nextId++, src: s.src, x: Number.isFinite(+s.x) ? +s.x : 0.3, y: Number.isFinite(+s.y) ? +s.y : 0.2, w: clamp(Number.isFinite(+s.w) ? +s.w : 0.3, 0.06, 1), keep: true }; pics.push(p); build(p); }
    document.addEventListener('pointerdown', e => { if (!e.target.closest('.pic')) select(null); }, true);
    /* paste (Ctrl+V) and drag-and-drop */
    document.addEventListener('paste', e => { const fs = e.clipboardData && e.clipboardData.files; if (fs && fs.length && [...fs].some(f => f.type.startsWith('image/'))) { e.preventDefault(); addFiles(fs); } });
    const app = $('#app');
    ['dragenter', 'dragover'].forEach(ev => app.addEventListener(ev, e => { if (e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; app.classList.add('dropping'); } }));
    ['dragleave', 'drop'].forEach(ev => app.addEventListener(ev, e => { if (ev === 'dragleave' && app.contains(e.relatedTarget)) return; app.classList.remove('dropping'); }));
    app.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } });
  });
})();

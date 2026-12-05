/* Under construction / Coming soon placeholder card.
   One small reusable helper: drop a card like this next to other cards and it stays out of the way until a console switch turns it On.

     <div data-uc="tile-tools-construction"></div>                  put this where the card should go (the page script turns it into the card), or
     MAConstruction.tile({ key: 'tile-fun-construction', className: 'choice' })   returns the card element for you to append.

   The card never opens anything. Pressing it shows a short friendly "Coming soon" note.
   Each card is tied to one console switch (its key). It starts hidden and only shows once the account scripts have read that switch from the
   server and found it On (accounts-switches.js shows or hides every [data-ma-tile]). Without those scripts it simply stays hidden.
   Everything is plain DOM (no inner HTML from outside), text is 16px or bigger, the icon is a drawing made for this site (a traffic cone). */
(function (root) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg', counter = 0;
  var COPY = { title: 'Under construction', text: 'Something new is being built here. Come back soon!', tag: 'Coming soon', noteTitle: 'Coming soon!', noteText: 'We are still building this one. Check back soon for something new!', ok: 'OK, got it' };

  function svgEl(name, attrs) { var e = document.createElementNS(NS, name); Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); }); return e; }
  /* a traffic cone with two white stripes on a square base, and a little yellow hard hat sitting on a hook beside it */
  function icon() {
    var s = svgEl('svg', { viewBox: '0 0 120 90', 'aria-hidden': 'true', focusable: 'false', class: 'uc-icon' });
    s.appendChild(svgEl('rect', { x: '14', y: '74', width: '60', height: '10', rx: '3', fill: '#3b3b4f' }));
    s.appendChild(svgEl('path', { d: 'M44 8 L62 74 L26 74 Z', fill: '#ff7a1a', stroke: '#b34700', 'stroke-width': '3', 'stroke-linejoin': 'round' }));
    s.appendChild(svgEl('path', { d: 'M38 34 L50 34 L52 44 L36 44 Z', fill: '#ffffff' }));
    s.appendChild(svgEl('path', { d: 'M32 56 L56 56 L58 66 L30 66 Z', fill: '#ffffff' }));
    s.appendChild(svgEl('path', { d: 'M78 62 C78 40 90 30 100 30 C110 30 118 40 118 62 Z', fill: '#ffd43b', stroke: '#8a6a00', 'stroke-width': '3', 'stroke-linejoin': 'round' }));
    s.appendChild(svgEl('rect', { x: '74', y: '60', width: '48', height: '8', rx: '4', fill: '#ffd43b', stroke: '#8a6a00', 'stroke-width': '3' }));
    s.appendChild(svgEl('rect', { x: '96', y: '28', width: '8', height: '22', rx: '3', fill: '#ffe98a', stroke: '#8a6a00', 'stroke-width': '2' }));
    return s;
  }

  var cssDone = false;
  function addCss() {
    if (cssDone || document.getElementById('maUcCss')) { cssDone = true; return; }
    cssDone = true;
    var st = document.createElement('style'); st.id = 'maUcCss';
    st.textContent = [
      '.uc-tile{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;box-sizing:border-box;width:100%;padding:14px 12px;font:700 16px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;color:#26243a;background:repeating-linear-gradient(135deg,#fff8dc 0 14px,#fff1b8 14px 28px);border:3px dashed #8a6a00;border-radius:16px;cursor:pointer}',
      '.uc-tile[hidden]{display:none !important}',
      '.uc-tile:focus-visible{outline:4px solid #1b4fd8;outline-offset:3px}',
      '.uc-tile .uc-icon{width:96px;height:72px}',
      '.uc-tile .uc-title{font-size:20px;font-weight:800;color:#26243a}',
      '.uc-tile .uc-text{font-size:16px;font-weight:700;color:#3a3a4a}',
      '.uc-tile .uc-tag{display:inline-block;padding:2px 12px;border-radius:999px;background:#26243a;color:#fff;font-size:16px;font-weight:800}',
      '.uc-tile.uc-choice{flex:1 1 255px;max-width:420px;width:auto;min-height:min(34.5vh,322px);justify-content:center;border-radius:30px;padding:20px 16px}',
      '.uc-tile.uc-choice .uc-icon{width:150px;height:112px}',
      '.uc-slot{display:contents}',
      '#maUcNote{position:fixed;inset:0;z-index:100004;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,22,40,.55);font:18px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#26243a}',
      '#maUcNote[hidden]{display:none !important}',
      '#maUcNote .box{width:min(440px,100%);background:#fff;border:3px solid #8a6a00;border-radius:20px;padding:24px;text-align:center;box-shadow:0 16px 48px rgba(0,0,0,.3)}',
      '#maUcNote .uc-icon{width:110px;height:82px}',
      '#maUcNote h2{font-size:26px;margin:6px 0 8px}',
      '#maUcNote p{font-size:18px;margin:0 0 16px}',
      '#maUcNote button{font:700 18px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;min-height:48px;padding:10px 24px;border-radius:12px;border:2px solid #0d3b66;background:#0d3b66;color:#fff;cursor:pointer}',
      '#maUcNote button:focus-visible{outline:4px solid #1b4fd8;outline-offset:3px}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }

  /* the friendly note (one shared dialog) */
  function showNote(opener) {
    addCss();
    var m = document.getElementById('maUcNote');
    if (!m) {
      m = document.createElement('div'); m.id = 'maUcNote'; m.setAttribute('role', 'alertdialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'maUcNoteT'); m.setAttribute('aria-describedby', 'maUcNoteP'); m.hidden = true;
      var box = document.createElement('div'); box.className = 'box';
      var h = document.createElement('h2'); h.id = 'maUcNoteT'; h.textContent = COPY.noteTitle;
      var p = document.createElement('p'); p.id = 'maUcNoteP'; p.textContent = COPY.noteText;
      var ok = document.createElement('button'); ok.type = 'button'; ok.id = 'maUcNoteOk'; ok.textContent = COPY.ok;
      box.appendChild(icon()); box.appendChild(h); box.appendChild(p); box.appendChild(ok); m.appendChild(box); document.body.appendChild(m);
      var close = function () { m.hidden = true; if (m._prev && m._prev.focus) { try { m._prev.focus(); } catch (e) {} } };
      ok.addEventListener('click', close);
      m.addEventListener('click', function (e) { if (e.target === m) close(); });
      m.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === 'Tab') { e.preventDefault(); ok.focus(); } });
    }
    m._prev = opener || document.activeElement; m.hidden = false; document.getElementById('maUcNoteOk').focus();
  }

  /* opts: key (the console switch), className (extra classes), title/text/tag (optional wording) */
  function tile(opts) {
    opts = opts || {}; addCss();
    var id = 'uc-' + (++counter);
    var b = document.createElement('button'); b.type = 'button'; b.className = 'uc-tile' + (opts.className ? ' ' + opts.className : '');
    b.setAttribute('data-ma-tile', opts.key || ''); b.setAttribute('aria-describedby', id + '-t'); b.hidden = true;
    b.appendChild(icon());
    var t = document.createElement('span'); t.className = 'uc-title'; t.textContent = opts.title || COPY.title;
    var x = document.createElement('span'); x.className = 'uc-text'; x.id = id + '-t'; x.textContent = opts.text || COPY.text;
    var g = document.createElement('span'); g.className = 'uc-tag'; g.textContent = opts.tag || COPY.tag;
    b.appendChild(t); b.appendChild(x); b.appendChild(g);
    b.addEventListener('click', function (e) { e.preventDefault(); showNote(b); });
    return b;
  }

  /* turn every <div data-uc="switch-key"> into a card */
  function mount(scope) {
    Array.prototype.forEach.call((scope || document).querySelectorAll('[data-uc]'), function (slot) {
      if (slot.getAttribute('data-uc-done')) return;
      slot.setAttribute('data-uc-done', '1');
      var t = tile({ key: slot.getAttribute('data-uc'), className: slot.getAttribute('data-uc-class') || '' });
      slot.appendChild(t);
    });
  }

  root.MAConstruction = { tile: tile, mount: mount, showNote: showNote };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mount(); }); else mount();
})(window);

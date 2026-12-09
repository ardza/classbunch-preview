/* Games: "No teams" mode. Each turn picks a random student from the teacher's class, and nobody is picked twice until everyone has had a turn.
   The class list is the site's own (js/classes.js, saved as "ma:classes:v1": the same list the dashboard's Student picker and Class jobs use),
   so there is no second roster. The picker moment is a big full-screen card that reads from the back of the room.
   The "used so far" bag is kept for the whole tab session (sessionStorage "gamepick:bag:v1", which holds only names already in the class list and
   goes away when the tab closes), so Play again and a changed game keep going where the last turn left off; when the bag is empty it refills.
   Pure part for tests: MAGamePicker.createBag(names, rng, used). URL for tests: ?seed=N repeats the same picks. */
(function (root) {
  'use strict';
  var BAG_KEY = 'gamepick:bag:v1';
  var SETTINGS_LINK = { href: null, text: 'Add your students in Settings' };

  function seeded() {
    var n = 0; try { n = parseInt(new URLSearchParams(location.search).get('seed'), 10) || 0; } catch (e) {}
    if (!n) return function () { if (root.crypto && crypto.getRandomValues) { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; } return Math.random(); };
    var a = n >>> 0;
    return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ---------- the no-repeat bag (no page in it) ---------- */
  /* names: the class list. used: names already picked in this round. draw() never returns a name twice until every name has been drawn,
     then the bag refills (and says so with refilled: true). A name added or removed in the class list joins or leaves the bag. */
  function createBag(names, rng, used) {
    var bag = { names: [], used: [], rng: rng || Math.random };
    bag.sync = function (list) {
      var seen = {}; bag.names = (list || []).filter(function (n) { if (!n || seen[n]) return false; seen[n] = true; return true; });
      bag.used = bag.used.filter(function (n) { return bag.names.indexOf(n) >= 0; });
      return bag;
    };
    bag.left = function () { return bag.names.filter(function (n) { return bag.used.indexOf(n) < 0; }); };
    bag.draw = function () {
      if (!bag.names.length) return null;
      var refilled = false, pool = bag.left();
      if (!pool.length) {   // everyone has had a turn: refill, and do not open the new round with the student who just went
        var prev = bag.used[bag.used.length - 1]; bag.used = []; pool = bag.names.slice(); refilled = true;
        if (pool.length > 1) pool = pool.filter(function (n) { return n !== prev; });
      }
      var name = pool[Math.floor(bag.rng() * pool.length)];
      bag.used.push(name);
      return { name: name, refilled: refilled, left: bag.left().length, total: bag.names.length };
    };
    bag.used = (used || []).slice();
    return bag.sync(names);
  }

  /* ---------- the class list ---------- */
  function C() { return root.MAClasses || null; }
  function roster() { var c = C(); try { return c ? c.students() : []; } catch (e) { return []; } }
  function classId() { var c = C(); try { return c ? c.currentId() : ''; } catch (e) { return ''; } }
  function classList() { var c = C(); try { return c ? c.classes() : []; } catch (e) { return []; } }
  function settingsHref() { return (location.pathname.indexOf('/games/') >= 0 ? '../../' : '') + 'settings/#classListSettings'; }

  /* one bag per page, kept in sessionStorage per class */
  var shared = null, rng = seeded();
  function readSaved() { try { var v = JSON.parse(sessionStorage.getItem(BAG_KEY) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
  function writeSaved() { try { sessionStorage.setItem(BAG_KEY, JSON.stringify({ cls: classId(), used: shared ? shared.used : [] })); } catch (e) {} }
  function bag() {
    var list = roster(), saved = readSaved(), id = classId();
    if (!shared) shared = createBag(list, rng, saved && saved.cls === id ? saved.used : []);
    else {
      if (shared.cls !== id) shared.used = [];
      shared.sync(list);
    }
    shared.cls = id; return shared;
  }
  function next() { var b = bag(), r = b.draw(); writeSaved(); return r; }
  function reset() { shared = null; try { sessionStorage.removeItem(BAG_KEY); } catch (e) {} }
  function enabled() { return roster().length > 0; }

  /* ---------- the "who plays" note on a setup screen ---------- */
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'class') e.className = attrs[k]; else if (k === 'text') e.textContent = attrs[k]; else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  /* Fills box with: a class chooser (when there is more than one class) and either how it works or a friendly note with a link
     to add students. The game can always be played anyway: Start works with or without names. */
  function paintNote(box, onChange) {
    box.textContent = ''; box.classList.add('gp-note');
    var n = roster().length, cl = classList();
    if (n && cl.length > 1) {
      var id = 'gpClass' + Math.random().toString(36).slice(2, 6), sel = h('select', { id: id, class: 'gp-select' });
      cl.forEach(function (c) { var o = h('option', { value: c.id, text: c.name + ' (' + c.students.length + ')' }); if (c.id === classId()) o.selected = true; sel.appendChild(o); });
      sel.addEventListener('change', function () { C().setCurrent(sel.value); paintNote(box, onChange); if (onChange) onChange(); });
      box.appendChild(h('label', { class: 'gp-label', for: id, text: 'Class: ' })); box.appendChild(sel);
    }
    if (n) {
      var b = bag();
      box.appendChild(h('p', { class: 'gp-text', 'data-gp': 'ready', text: n + (n === 1 ? ' student' : ' students') + ' in your class. Each turn picks one at random, and nobody goes twice until everyone has had a turn.' + (b.used.length ? ' (' + b.left().length + ' still waiting right now.)' : '') }));
    } else {
      box.appendChild(h('p', { class: 'gp-text', 'data-gp': 'empty', text: 'There are no students in your class list yet, so there is nobody to pick.' }));
      box.appendChild(h('a', { class: 'gp-link', href: settingsHref(), text: SETTINGS_LINK.text }));
      box.appendChild(h('p', { class: 'gp-text', text: 'Or just press Start to play without names.' }));
    }
  }

  /* ---------- the picker moment ---------- */
  var openEl = null;
  /* Shows one student's name very large. opts.noSpin skips the name shuffle. done() runs when the teacher taps Let's go (or presses Enter / Esc). */
  function moment(pick, opts, done) {
    opts = opts || {}; if (openEl) closeMoment();
    var reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var prev = document.activeElement;
    var len = String(pick.name || '').length;
    var name = h('p', { class: 'gp-name' + (len > 40 ? ' xlong' : len > 14 ? ' long' : ''), id: 'gpName', 'aria-hidden': 'true', text: reduce || opts.noSpin ? pick.name : '' });
    var live = h('p', { class: 'sr', id: 'gpLive', role: 'status' });
    var sub = h('p', { class: 'gp-sub', id: 'gpSub', text: '' });
    var go = h('button', { type: 'button', class: 'gp-go', id: 'gpGo', text: "Let's go" });
    var card = h('div', { class: 'gp-card' }, [h('p', { class: 'gp-lead', text: 'Up next' }), name, sub, go, live]);
    var wrap = h('div', { class: 'gp-moment', id: 'gpMoment', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Student picked' }, [card]);
    document.body.appendChild(wrap); openEl = wrap;
    var timer = 0, steps = 0, list = roster();
    function settle() {
      clearTimeout(timer); name.textContent = pick.name; wrap.classList.add('set');
      sub.textContent = pick.refilled ? 'Everyone has had a turn, so the names start fresh.' : (pick.left + (pick.left === 1 ? ' student is' : ' students are') + ' still waiting for a first turn this round.');
      if (pick.total <= 1) sub.textContent = '';
      live.textContent = pick.name + ' is up.'; go.disabled = false; go.focus();
    }
    go.disabled = !(reduce || opts.noSpin);
    if (reduce || opts.noSpin || list.length < 2) settle();
    else (function step() { steps++; if (steps >= 14) { settle(); return; } name.textContent = list[Math.floor(Math.random() * list.length)]; timer = setTimeout(step, 70 + steps * 14); })();
    function finish() { if (!openEl) return; closeMoment(); if (prev && prev.focus && document.contains(prev)) { try { prev.focus({ preventScroll: true }); } catch (e) {} } if (done) done(pick); }
    go.addEventListener('click', finish);
    wrap.addEventListener('keydown', function (e) { if (e.key === 'Enter' && go.disabled) { e.preventDefault(); settle(); } else if (e.key === 'Tab') { e.preventDefault(); go.focus(); } });
    wrap._esc = function (e) { if (e.key === 'Escape' || e.key === 'Esc') { e.stopImmediatePropagation(); e.preventDefault(); if (go.disabled) settle(); else finish(); } };
    root.addEventListener('keydown', wrap._esc, true);
    wrap._stop = function () { clearTimeout(timer); };
    return wrap;
  }
  function closeMoment() { if (!openEl) return; if (openEl._stop) openEl._stop(); root.removeEventListener('keydown', openEl._esc, true); openEl.remove(); openEl = null; }

  /* A turn for a no-teams game: draws the next student and shows the moment. Returns { name, ... } or null when the class list is empty
     (then nothing is shown and the game plays on without names). */
  function turn(opts, done) {
    var p = next(); if (!p) { if (done) done(null); return null; }
    moment(p, opts, done); return p;
  }

  root.MAGamePicker = { createBag: createBag, roster: roster, classId: classId, enabled: enabled, bag: bag, next: next, reset: reset, paintNote: paintNote, moment: moment, closeMoment: closeMoment, turn: turn, settingsHref: settingsHref };
})(window);

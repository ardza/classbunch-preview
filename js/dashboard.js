// Judge, 2026-12-12: Edit dashboard option "Show noise meter in Present" (showNoiseInPresent in ma:dashboard:v2, default ON) and the Free-only ClassBunch™ badge (switch dashboard-brand-badge)
// Judge, 2026-12-12: HOLD_H rows up to 1280px re-measured with inline weather (no weather card); saved layouts say so and change nothing when browser storage is full
// Flex, 2026-12-12: renderSwitcher makes the #dashTop row itself (shared ensureDashTop), so layout chips show on pages without #dashTop
// Flex, 2026-12-12: Drawing board caps (50 KB per drawing, 150 KB per dashboard): a full one takes no new lines, shows a note, erases nothing; rebased onto main 308078b with inline weather using the high label
/* ClassBunch classroom dashboard: a customizable widget board.
   Plain JavaScript, no libraries. Typed content is saved in localStorage, and to the teacher's account when signed in so it can follow them.
   Optional network requests: the weather widget (js/weather.js) and the school lunch widget (js/lunch.js). */
(function () {
  'use strict';
  var KEY = 'ma:dashboard:v2', OLD_KEY = 'ma:dashboard:v1';
  var C = window.MACount, W = window.MAWeather, L = window.MALunch, CV = window.MACountView, D = window.MADistrict;
  function activeCalendar() { return (D && D.calendar()) || window.MA_CALENDAR; }

  /* ---------- tiny helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function h(tag, attrs) {
    var e = document.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v === false || v == null) return;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null || c === false) continue; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
    return e;
  }
  var uidN = 0;
  function uid() { uidN++; return 'w' + Math.random().toString(36).slice(2, 7) + uidN.toString(36); }
  function rnd(n) { if (window.crypto && crypto.getRandomValues) { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; } return Math.floor(Math.random() * n); }
  function shuffle(arr) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- widget types (the library) ---------- */
  var NOTE_COLORS = ['yellow', 'mint', 'pink', 'blue'];
  /* Today's focus: most characters the editor takes, and its text sizes (auto = as big as fits; the default, not stored) */
  /* Drawing board sizes and colors (see BUILD.sketch); here because the saved board is cleaned (sketchClean) when it is first read */
  var SKETCH_W = 1000, SKETCH_H = 625, SKETCH_MAX_BYTES = 50000, SKETCH_BOARD_MAX_BYTES = 150000, SKETCH_MAX_STROKES = 400, SKETCH_MAX_PTS = 600, SKETCH_MIN_STEP = 4;
  /* c: 0 is the eraser (it paints the board color), 1-4 the pens */
  var SKETCH_COLORS = [{ name: 'Eraser', css: '#ffffff' }, { name: 'Black', css: '#1d2433' }, { name: 'Red', css: '#d23c3c' }, { name: 'Blue', css: '#2463c9' }, { name: 'Green', css: '#23874a' }];
  var SKETCH_PEN = 7, SKETCH_ERASER = 34;
  var FOCUS_MAX = 200, FOCUS_SIZES = ['auto', 's', 'm', 'l'], FOCUS_SIZE_NAMES = { auto: 'Auto', s: 'Small', m: 'Medium', l: 'Large' };
  var TYPES = {
    header: { title: 'Date & clock', icon: '🕘', desc: 'Big live date, 12-hour clock and a greeting.', single: true, sizes: ['l'], size: 'l', editable: false, init: function () { return {}; } },
    focus: { title: "Today's focus", icon: '🎯', desc: 'One big sentence: what we are learning or doing today.', single: true, size: 'm', editable: true, init: function () { return { text: '' }; } },
    agenda: { title: "Today's schedule", icon: '📋', desc: 'An editable list of the day, with checkboxes.', single: true, size: 's', editable: true, init: function () { return { items: [] }; }, item: { agenda: { id: '', time: '', text: '', done: false } } },
    timer: { title: 'Timer', icon: '⏱️', desc: 'Countdown timer with presets and a chime.', single: true, size: 's', editable: false, init: function () { return { mins: 5, sound: true, endAt: 0, rem: 300000, running: false, done: false }; } },
    countdown: { title: 'Countdown', icon: '🎒', desc: 'Pick which countdowns to show: last day of school, next break, any break or day off, or your own dates.', single: true, size: 'm', editable: true, init: function () { return { items: ['last', 'next'] }; } },
    /* weather is no longer a card: its entry in the layout means "show the small weather next to the greeting" (see placeWeather) */
    weather: { title: "Today's weather", icon: '⛅', desc: 'A small weather line next to the greeting: an icon, the temperature now and today’s high for El Cajon, in °F.', single: true, size: 's', editable: false, init: function () { return {}; } },
    lunch: { title: "Today's Lunch", icon: '🍽️', desc: 'Today’s elementary school lunch menu for the selected school district.', single: true, size: 's', editable: false, init: function () { return {}; } },
    notes: { title: 'Message board', icon: '📌', desc: 'A daily message plus colored sticky notes.', single: true, size: 'm', editable: true, init: function () { return { message: '', notes: [] }; }, item: { notes: { id: '', text: '', color: 'yellow' } } },
    sketch: { title: 'Drawing board', icon: '🖍️', desc: 'A little board to draw on with a finger, pen or mouse: a few colors, an eraser and Clear. The drawing stays with your dashboard.', single: true, size: 'm', editable: false, init: function () { return { s: [] }; } },
    jobs: { title: 'Class jobs', icon: '🧹', desc: 'Class jobs, like Helper of the day. Rename, remove or add your own; pick names from your class list.', single: true, size: 's', editable: true, init: function () { return { jobs: defaultJobs() }; }, item: { jobs: { id: '', name: '', who: '' } } },
    quiet: { title: 'Quiet Time', icon: '🤫', desc: 'Link card to the Quiet Time noise monitor.', single: true, size: 's', editable: false, init: function () { return {}; } },
    pages: { title: 'My pages', icon: '🔗', desc: 'Links to the pages on this site.', single: true, size: 's', editable: false, init: function () { return {}; } }
  };
  /* shortcut widgets for the classroom tools: a big tile that opens the tool page (they hold no content) */
  var TOOL_WIDGETS = [['tool-base-ten', 'base-ten', '🧱'], ['tool-fractions', 'fractions', '🍰'], ['tool-number-line', 'number-line', '📏'], ['tool-ten-frame', 'ten-frame', '🔴'], ['tool-hundred-chart', 'hundred-chart', '💯'], ['tool-scoreboard', 'scoreboard', '🏆'], ['tool-xy-axis', 'xy-axis', '📈'], ['tool-dice', 'dice', '🎲'], ['tool-spinner', 'spinner', '🎡'], ['tool-games', 'games', '🎮'], ['tool-document', 'document', '📄'], ['tool-whiteboard', 'whiteboard', '🖍']];
  var TI = window.MAToolIcons || {};
  TOOL_WIDGETS.forEach(function (w) {
    var t = TI[w[1]] || { title: w[1], href: 'classroom-tools/' + w[1] + '/', desc: '' };
    TYPES[w[0]] = { title: t.title, icon: w[2], desc: 'Shortcut tile that opens the ' + t.title + (w[1] === 'games' ? ' page.' : ' tool.'), single: true, size: 's', editable: false, init: function () { return {}; } };
  });
  /* a teacher's own link (console switch widget-link, Free, starts Off): a big tile that opens a website she picked, in a new tab */
  TYPES.link = { title: 'My link', icon: '🔗', desc: 'A big button that opens a website you chose, in a new tab.', single: false, size: 's', editable: false, init: function () { return { name: '', url: '' }; } };
  function defaultJobs() { return [{ id: 'helper-day', name: 'Helper of the day', who: '' }]; }
  /* ---------- shortcuts: the built-in tool tiles plus her own links, all added through one "Add a shortcut" entry ----------
     Built-in shortcuts keep their old card types (tool-*) and empty data, so boards saved before this change load as they are.
     A renamed built-in keeps its type and stores { name }; her own link is type 'link' with { name, url }. */
  var SHORTCUT_TYPES = TOOL_WIDGETS.map(function (w) { return w[0]; });
  var SKETCH_SWITCH = 'widget-sketch';
  var LINK_SWITCH = 'widget-link', SC_NAME_MAX = 40, SC_URL_MAX = 500;
  function isShortcut(type) { return type === 'link' || SHORTCUT_TYPES.indexOf(type) >= 0; }
  function cleanName(v) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, SC_NAME_MAX); }
  /* her own link: only http: and https: web addresses. a bare address with no https:// in front gets https:// added. Everything else (javascript:, data:, file:, mailto: ...) is refused. */
  function checkUrl(raw) {
    var v = String(raw == null ? '' : raw).trim();
    if (!v) return { error: 'empty' };
    if (v.length > SC_URL_MAX) return { error: 'long' };
    if (/\s/.test(v)) return { error: 'bad' };
    if (v.slice(0, 2) === '//') return { error: 'relative' };   /* protocol-relative (//example.com): ask for the full address instead of guessing https */
    if (!/^[a-z][a-z0-9+.\-]*:/i.test(v)) v = 'https://' + v;
    var u; try { u = new URL(v); } catch (e) { return { error: 'bad' }; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return { error: 'scheme' };
    if (!u.hostname || u.username || u.password || /[\s%]/.test(u.hostname)) return { error: 'bad' };
    if (u.href.length > SC_URL_MAX) return { error: 'long' };
    return { url: u.href };
  }
  var URL_ERRORS = {
    empty: 'Please type a web address, with https:// at the start.',
    long: 'That web address is too long. Please try a shorter one.',
    relative: 'Please type the whole web address, with https:// at the start.',
    bad: 'That doesn’t look like a web address. Try one with https:// at the start.',
    scheme: 'Only web addresses that start with https:// or http:// can be used here.'
  };
  /* her own links are a console switch (widget-link). Off, Coming soon, locked, or no switch scripts at all: the picker shows only the built-ins. Tiers come from the console, never from here. */
  function customOn() {
    var S = window.MASwitches; if (!S || typeof S.isOff !== 'function') return false;
    if (S.isOff(LINK_SWITCH) || (typeof S.isSoon === 'function' && S.isSoon(LINK_SWITCH))) return false;
    if (window.MAFeatures && typeof MAFeatures.locked === 'function' && MAFeatures.locked(LINK_SWITCH)) return false;
    return true;
  }
  /* the Drawing board is its own console switch (widget-sketch, starts Free and Off). Off, Coming soon, locked, or no switch scripts at all:
     no card on the board and no row in the add list (a saved drawing is kept, untouched, in case the switch comes back on). Tiers come from the console. */
  function sketchOn() {
    var S = window.MASwitches; if (!S || typeof S.isOff !== 'function') return false;
    if (S.isOff(SKETCH_SWITCH) || (typeof S.isSoon === 'function' && S.isSoon(SKETCH_SWITCH))) return false;
    if (window.MAFeatures && typeof MAFeatures.locked === 'function' && MAFeatures.locked(SKETCH_SWITCH)) return false;
    return true;
  }
  var LIB_ORDER = ['header', 'focus', 'agenda', 'timer', 'countdown', 'weather', 'lunch', 'notes', 'jobs', 'sketch', 'quiet', 'pages', 'shortcut'];
  /* Fresh teacher dashboard (nothing saved on this device yet): Date & clock header, then Message board, Timer, Today's schedule, Today's weather. */
  var DEFAULT_LAYOUT = [['header'], ['notes', 'm'], ['timer', 's'], ['agenda', 's'], ['weather', 's']];
  /* Homepage preview: the same dashboard as a signed-out visitor sees it (the site's landing page sits on top until sign-in). Exactly these four, in this order,
     no Date & clock header. Shown only while nothing is saved yet; a saved board is never changed by it. An untouched preview is not written to storage (see saveNow). */
  var PREVIEW_LAYOUT = [['notes', 'm'], ['timer', 's'], ['agenda', 's'], ['weather', 's']];
  var MAXW = 4, MAXH = 8;   // widest card = 4 columns (the board has 1 to 4), tallest = 8 row units
  var SIZE_NAMES = { s: 'Small', m: 'Medium', l: 'Large' };

  function cleanObj(tpl, v) {
    var o = {}; v = v && typeof v === 'object' ? v : {};
    Object.keys(tpl).forEach(function (k) {
      var t = tpl[k], x = v[k];
      o[k] = typeof t === 'string' ? (typeof x === 'string' ? x.slice(0, 600) : t) : typeof t === 'boolean' ? (typeof x === 'boolean' ? x : t) : typeof t === 'number' ? (typeof x === 'number' && isFinite(x) ? x : t) : t;
    });
    return o;
  }
  function cleanData(type, d) {
    var T = TYPES[type], base = T.init(), out = {}; d = d && typeof d === 'object' ? d : {};
    if (type === 'link') { var cu = checkUrl(d.url), ln = cleanName(d.name); if (!ln && cu.url) ln = new URL(cu.url).hostname.replace(/^www\./, '').slice(0, SC_NAME_MAX); return { name: ln, url: cu.url || '' }; }
    if (SHORTCUT_TYPES.indexOf(type) >= 0) { var nm = cleanName(d.name); return nm ? { name: nm } : {}; }   // built-in shortcut: empty, or only her own name for it
    if (type === 'countdown') return { items: C.cleanRefs(d.items) };
    if (type === 'sketch') return { s: sketchClean(d.s) };
    if (type === 'jobs' && typeof d.helper === 'string') {   // first preview: a fixed "Helper of the day" row above the jobs; it is now just the first job
      var js = Array.isArray(d.jobs) ? d.jobs.slice() : [];
      d = { jobs: [{ id: 'helper-day', name: 'Helper of the day', who: d.helper.slice(0, 40) }].concat(js) };
    }
    Object.keys(base).forEach(function (k) {
      var t = base[k], x = d[k];
      if (Array.isArray(t)) { var tpl = T.item && T.item[type]; out[k] = Array.isArray(x) && tpl ? x.slice(0, 60).map(function (i) { var o = cleanObj(tpl, i); if (!o.id) o.id = uid(); return o; }) : []; }
      else if (typeof t === 'object' && t) out[k] = t;
      else out[k] = typeof t === 'string' ? (typeof x === 'string' ? x.slice(0, 600) : t) : typeof t === 'boolean' ? (typeof x === 'boolean' ? x : t) : (typeof x === 'number' && isFinite(x) ? x : t);
    });
    if (type === 'timer') { out.mins = Math.max(1, Math.min(180, Math.round(out.mins) || 5)); if (out.rem > out.mins * 60000 || out.rem < 0) out.rem = out.mins * 60000; }
    if (type === 'notes') out.notes.forEach(function (n) { if (NOTE_COLORS.indexOf(n.color) < 0) n.color = 'yellow'; });
    if (type === 'focus' && FOCUS_SIZES.indexOf(d.fs) > 0) out.fs = d.fs;   // text size: small / medium / large saved; auto (the default) is not stored
    return out;
  }
  /* Console switches (Premium / Off) for editing: a person who is locked out, or a switch that is Off, cannot change things.
     Without the accounts scripts nothing is blocked. */
  function blk(key, show) { return !!(window.MAFeatures && MAFeatures.blocked && MAFeatures.blocked(key, show)); }
  var WIDGET_EDIT = { focus: 'edit-widget-focus', agenda: 'edit-widget-agenda', notes: 'edit-widget-notes', jobs: 'edit-widget-jobs', countdown: 'edit-widget-countdown' };
  function mk(type, size) { return { id: uid(), type: type, size: size || TYPES[type].size, d: TYPES[type].init() }; }
  function sanitizeLayout(arr) {
    var seen = {}, singles = {}, out = [];
    /* the Student picker was removed from the homepage: saved boards and named layouts load without it, and the other cards close up.
       Pickers are dropped BEFORE the 40-card cap, so a picker never uses up a place and pushes a real card out. */
    (Array.isArray(arr) ? arr : []).filter(function (it) { return !(it && it.type === 'picker'); }).slice(0, 40).forEach(function (it) {
      if (!it || !TYPES[it.type]) return;
      var T = TYPES[it.type]; if (T.single && singles[it.type]) return; singles[it.type] = true;
      var id = typeof it.id === 'string' && /^[a-z0-9]{3,24}$/i.test(it.id) && !seen[it.id] ? it.id : uid(); seen[id] = true;
      var o = { id: id, type: it.type, size: T.sizes ? T.sizes[0] : (['s', 'm', 'l'].indexOf(it.size) >= 0 ? it.size : T.size), d: cleanData(it.type, it.d) };
      /* custom corner-drag widths/heights were removed: S / M / L are the only sizes (old saved w/h are dropped so no widget stays oddly tall) */
      if (o.type === 'link' && (!o.d.url || !o.d.name)) return;   // her own link with no usable web address is dropped, never shown
      out.push(o);
    });
    sketchBoardTrim(out);
    return out;
  }
  function defaultState() { return { v: 2, layout: DEFAULT_LAYOUT.map(function (t) { return mk(t[0], t[1]); }), roster: [], used: [], last: '', noRepeat: true }; }
  function cleanRoster(r) { return (Array.isArray(r) ? r : []).filter(function (x) { return typeof x === 'string' && x.trim(); }).map(function (x) { return x.trim().slice(0, 60); }).slice(0, 60); }

  /* her own countdowns live in the shared countdown store (the same ones the Countdown page edits) */
  function addCustom(name, date, noSchool) {
    var u = C.loadUser(), id = C.newId(); u.custom.push({ id: id, name: String(name).trim().slice(0, 60) || 'Countdown', date: date, noSchool: !!noSchool }); C.saveUser(u); return 'event:' + id;
  }
  /* the first preview had "School countdown" and "Event countdown" widgets; both are now the one Countdown widget */
  var upgraded = false;
  function upgradeLegacy(arr) {
    if (!Array.isArray(arr)) return arr;
    return arr.map(function (it) {
      if (!it || typeof it !== 'object') return it;
      if (it.type === 'schoolcount') { upgraded = true; return { id: it.id, type: 'countdown', size: it.size, d: { items: ['last', 'next'] } }; }
      if (it.type === 'eventcount') {
        upgraded = true; var d = it.d || {}, items = [];
        if (typeof d.label === 'string' && d.label.trim() && typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date)) items = [addCustom(d.label, d.date, false)];
        return { id: it.id, type: 'countdown', size: it.size, d: { items: items } };
      }
      return it;
    });
  }
  function migrateV1(o) {   // the first preview stored one fixed set of widgets
    var s = defaultState(); s.layout = []; var hid = o.hidden || {};
    (Array.isArray(o.order) ? o.order : []).forEach(function (t) {
      if (hid[t]) return; var type = t; if (!TYPES[type]) return;
      var it = mk(type), d = it.d;
      if (type === 'focus') d.text = o.focus || '';
      if (type === 'agenda') d.items = o.agenda || [];
      if (type === 'notes') { d.message = o.message || ''; d.notes = o.notes || []; }
      if (type === 'countdown' && o.countdown && C.isIso(o.countdown.date)) { var ev0 = addCustom(String(o.countdown.label || 'Countdown'), o.countdown.date); d.items = [ev0]; }
      if (type === 'jobs') { d.jobs = [{ id: 'helper-day', name: 'Helper of the day', who: String(o.helper || '').slice(0, 40) }].concat(Array.isArray(o.jobs) ? o.jobs : []); }
      if (type === 'timer' && o.timer) d.mins = o.timer.mins;
      s.layout.push(it);
    });
    s.roster = cleanRoster(o.roster); s.noRepeat = o.noRepeat !== false;
    s.layout.unshift(mk('header')); return normalize(s);
  }
  function normalize(s) {
    var n = { v: 2, layout: sanitizeLayout(s.layout), roster: cleanRoster(s.roster), used: [], last: typeof s.last === 'string' ? s.last.slice(0, 60) : '', noRepeat: s.noRepeat !== false };
    if (s.showNoiseInPresent === false) n.showNoiseInPresent = false;   // Edit dashboard: hide the noise meter circle in Present (missing = shown, so old boards keep it)
    n.used = (Array.isArray(s.used) ? s.used : []).filter(function (x) { return n.roster.indexOf(x) >= 0; });
    return n;
  }
  var savedBoard = false;   // true once this device has a saved dashboard (loaded from storage, or saved by this page)
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var s = JSON.parse(raw); if (s && s.v === 2 && Array.isArray(s.layout)) { savedBoard = true; s.layout = upgradeLegacy(s.layout); return normalize(s); } }
      var old = localStorage.getItem(OLD_KEY);
      if (old) { var o = JSON.parse(old); if (o && typeof o === 'object') { savedBoard = true; return migrateV1(o); } }
    } catch (e) { /* blocked or corrupt storage: start fresh */ }
    return defaultState();
  }
  var state = load();
  /* Which board? Three things decide it:
       - the device's saved teacher board: ma:dashboard:v2 (or the old v1). It syncs with the account.
       - a remembered or current sign-in.
       - the homepage preview: what a signed-out visitor sees when this device has no saved teacher board.
     A signed-out visitor's edits to the preview are kept on this device in their own key, ma:accounts:home-preview. That key is one the
     accounts sync never sends (its SKIP rule skips every ma:accounts: key), and it is never copied into ma:dashboard:v2, so a board that
     started from the preview can never become, or be pushed to, a teacher's account board. Signing in with no saved teacher board shows
     the fresh teacher default. A separate key (rather than a preview-origin mark inside ma:dashboard:v2) means no accounts-sync.js change. */
  var PREVIEW_KEY = 'ma:accounts:home-preview', SESSION_KEY = 'ma:accounts:session';
  function accountsOn() { return window.MA_ACCOUNTS_ON === 1 || !!window.MAAccounts; }
  function rememberedSession() { try { var c = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); return !!(c && c.id); } catch (e) { return false; } }
  /* The accounts script adds html.ma-acc-in when signed in, but it starts on DOMContentLoaded, after this file has drawn the grid. The
     remembered sign-in (ma:accounts:session) is there from the start, so a signed-in teacher never sees the preview flash. */
  function signedIn() { return document.documentElement.classList.contains('ma-acc-in') || rememberedSession(); }
  /* The accounts script has answered the sign-in check: MAAccounts.pending is false, or it has already marked <html> signed in. */
  function signInSettled() { var A = window.MAAccounts; return !accountsOn() || document.documentElement.classList.contains('ma-acc-in') || !!(A && A.pending === false); }
  function previewMode() { return !savedBoard && !signedIn(); }
  /* Held board: a remembered sign-in (or the accounts script still checking) and no saved teacher board on this device. The account may
     have a board that sync has not brought yet, so the grid waits (a calm placeholder, same height) instead of drawing the preview.
     Released when a teacher board is in storage, when the visitor turns out to be signed out, or when the sign-in check and its pull are done. */
  var held = false, heldSave = false, holdReleased = false, holdTimer = null, holdPoll = null, lastStoredRaw = null;
  function readStoredTeacher() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var s = JSON.parse(raw); if (s && s.v === 2 && Array.isArray(s.layout)) { s.layout = upgradeLegacy(s.layout); return normalize(s); } }
      var old = localStorage.getItem(OLD_KEY);
      if (old) { var o = JSON.parse(old); if (o && typeof o === 'object') return migrateV1(o); }
    } catch (e) { /* blocked or corrupt */ }
    return null;
  }
  function storedRaw() { try { return localStorage.getItem(KEY) || localStorage.getItem(OLD_KEY); } catch (e) { return null; } }
  function readPreviewBoard() {
    try {
      var s = JSON.parse(localStorage.getItem(PREVIEW_KEY) || 'null');
      if (s && s.v === 2 && Array.isArray(s.layout)) { var n = normalize(s); return n.layout.length ? n : null; }
      if (s && s.v === 2 && s.empty === true) return { v: 2, layout: [], roster: [], used: [], last: '', noRepeat: true, empty: true };   // the visitor removed every preview card
    } catch (e) { /* ignore */ }
    return null;
  }
  /* While the preview shows, state.layout IS the preview (so the timer, weather and edits all work on the cards on screen); previewState keeps
     the rest of the preview's saved state (roster...). The teacher's board waits in teacherLayout / teacherState. Saving (saveNow):
       - the preview (untouched or changed) is written only to the preview key, and only once the visitor changed it;
       - starting, pausing or resetting the Timer, or its sound, in the preview is not a change: those are not kept across visits anyway;
       - the held board is never written. */
  var previewLayout = null, previewState = null, teacherLayout = null, teacherState = null, showingPreview = false, previewStartSig = null;
  (function initBoards() {
    teacherState = state; teacherLayout = state.layout;
    var pb = readPreviewBoard();
    if (pb && pb.layout.length) { previewState = pb; previewLayout = pb.layout; }
    else { previewState = defaultState(); previewLayout = PREVIEW_LAYOUT.map(function (t) { return mk(t[0], t[1]); }); }
    lastStoredRaw = storedRaw();
    held = !savedBoard && !holdReleased && (rememberedSession() || (accountsOn() && !signInSettled()));
  })();
  var RUNTIME = ['running', 'done', 'endAt', 'rem', 'sound'];   // timer state that is not a layout change
  function layoutForSig(layout) {
    return (layout || []).map(function (it) {
      if (!it || it.type !== 'timer' || !it.d) return it;
      var d = {}; Object.keys(it.d).forEach(function (k) { if (RUNTIME.indexOf(k) < 0) d[k] = it.d[k]; });
      return { id: it.id, type: it.type, size: it.size, w: it.w, h: it.h, d: d };
    });
  }
  function layoutSigFull() { try { return JSON.stringify(layoutForSig(state.layout)); } catch (e) { return ''; } }
  function optSig() { return state && state.showNoiseInPresent === false ? '|noise-off' : ''; }   // a changed dashboard option counts as an edit, so it is saved
  function previewUntouched() { return previewStartSig !== null && layoutSigFull() + optSig() === previewStartSig; }
  var teacherStartSig = null;
  function teacherUntouched() { return teacherStartSig !== null && layoutSigFull() + optSig() === teacherStartSig; }
  /* The fallback teacher default: a signed-in teacher whose account board has not come yet (no saved teacher board on this device).
     While it shows, nothing built on it is ever written to ma:dashboard:v2: sync would stamp that write as newer than the account's board and
     push it, and the account's board (and its text) would be lost on the server. Edits stay on screen. What happens next:
       - the account's board arrives: it is adopted and shown (the edits made on the fallback are not carried over: the account's content wins);
       - the account has no board: once accounts sync has finished a pull for this sign-in (MAAccounts.pulled, event 'ma:sync-pulled'),
         a changed default is saved as before (right away, or on pagehide). No pull done yet (slow, offline): nothing is written.
     Timer start/pause/reset and sound, and Class jobs picks, are not layout edits: they never save the default at all. */
  var fallbackDirty = false, lateArrived = false, lateSig = null, teacherLayoutApplied = false;
  function pullDone() {
    if (!accountsOn()) return true;   // no accounts script on this page: nothing can bring a board
    var A = window.MAAccounts;
    return !!(A && A.pulled === true);
  }
  function onFallback() { return accountsOn() && signedIn() && !showingPreview && !savedBoard && !lateArrived; }
  function layoutEdited() { return teacherLayoutApplied || !teacherUntouched(); }
  /* Timer on screen -> the account board's Timer, on screen only (not written: a carried Timer must not be pushed inside the account board). */
  function carryTimerState(from, to) {
    var src = (from || []).filter(function (it) { return it && it.type === 'timer' && it.d; });
    var dst = (to || []).filter(function (it) { return it && it.type === 'timer' && it.d; });
    var moved = false;
    for (var i = 0; i < src.length && i < dst.length; i++) RUNTIME.forEach(function (k) {
      if (k in src[i].d) { if (dst[i].d[k] !== src[i].d[k]) moved = true; dst[i].d[k] = src[i].d[k]; } else if (k in dst[i].d) { delete dst[i].d[k]; moved = true; }
    });
    return moved;
  }
  /* pagehide / save: storage holds a board this page has not shown (sync wrote it between two polls): take it before anything is written. */
  function adoptLateOnLeave() {
    if (!onFallback()) return;
    var raw = storedRaw();
    if (raw && raw !== lastStoredRaw) { lastStoredRaw = raw; adoptStoredTeacher(true); }
  }
  function usePreviewState() { if (state !== previewState) { previewState.layout = previewLayout; state = previewState; } state.layout = previewLayout; }
  function useTeacherState() { if (state !== teacherState) { teacherState.layout = teacherLayout; state = teacherState; } state.layout = teacherLayout; }
  function syncPreview() {
    var want = !held && previewMode();
    if (want && !showingPreview) {
      if (state !== previewState && state !== teacherState) teacherState = state;
      if (state === teacherState) teacherLayout = state.layout;
      usePreviewState(); showingPreview = true;
      if (previewStartSig === null) previewStartSig = layoutSigFull();
    } else if (!want && showingPreview) {
      previewLayout = state.layout; previewState = state;
      if (!previewUntouched()) { try { localStorage.setItem(PREVIEW_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }   // keep the visitor's preview edits on this device
      useTeacherState();   // signed in (or a saved teacher board): the teacher's board, the fresh teacher default if nothing is saved
      showingPreview = false;
    }
    pullRoster();   // the class list lives in its own key: whichever board is on screen uses the current class (Class jobs)
    if (grid) grid.classList.toggle('home-preview', showingPreview);
    if (grid) { if (showingPreview) grid.setAttribute('data-home-preview', '1'); else grid.removeAttribute('data-home-preview'); }
    if (grid) { if (held) grid.setAttribute('data-board-hold', '1'); else grid.removeAttribute('data-board-hold'); }
  }
  function pullRoster() { if (window.MAClasses) state.roster = MAClasses.students(); }
  function pushRoster() { if (window.MAClasses) MAClasses.setStudents(state.roster); }
  pullRoster();
  document.addEventListener('ma:classes', function () {
    var prev = state.roster.slice();
    pullRoster();
    if (JSON.stringify(prev) !== JSON.stringify(state.roster) && grid) renderGrid();
  });
  if (upgraded) { upgraded = false; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } lastStoredRaw = storedRaw(); }
  var saveT;
  function save() { clearTimeout(saveT); saveT = setTimeout(saveNow, 150); }
  function saveNow() {
    if (held) { heldSave = true; return; }   // held board: nothing written yet; tried again when the hold ends
    if (showingPreview && previewMode()) {
      if (previewUntouched()) return;   // an untouched homepage preview is never saved
      previewState = state; previewLayout = state.layout;
      try { localStorage.setItem(PREVIEW_KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
      return;   // a visitor's preview edits are kept locally, in the preview key (never ma:dashboard:v2, never the account)
    }
    adoptLateOnLeave();   // a late account board in storage that was not shown yet: take it before writing, so it is never written over
    if (onFallback() && !pullDone()) {   // fallback default, no pull finished yet (the account board may be on its way): keep the edit on screen, write nothing
      if (layoutEdited()) fallbackDirty = true;
      return;
    }
    if (signedIn() && !showingPreview && !savedBoard && !lateArrived && !layoutEdited()) return;   // Timer / Class jobs picks, or leaving the page, on the untouched default never save it
    if (lateSig !== null) { if (layoutSigFull() === lateSig) return; lateSig = null; }   // a late account board is stored as sync wrote it: neither a carried Timer nor leaving the page re-writes it
    fallbackDirty = false;
    savedBoard = true;
    teacherState = state; teacherLayout = state.layout;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
    lastStoredRaw = storedRaw();   // our own write is not a board that sync brought in
  }
  var leavingPage = false;
  /* Reset my account (accounts-sync.js, 42da5e6): the reset time is in ma:accounts:meta (resetAt) and ma:accounts:reset. A page that was already open
     (another tab, or kept for the Back button) when the account was reset elsewhere must not save its old board back when it is left. Read defensively:
     no accounts script or no stamp means 0, and the guard does nothing. */
  function resetStamp() {
    var m = 0, r = 0;
    try { m = +(JSON.parse(localStorage.getItem('ma:accounts:meta') || 'null') || {}).resetAt || 0; } catch (e) { m = 0; }
    try { r = parseInt(localStorage.getItem('ma:accounts:reset') || '0', 10) || 0; } catch (e) { r = 0; }
    return Math.max(m, r);
  }
  var resetAtLoad = resetStamp();
  window.addEventListener('pagehide', function () { if (resetStamp() > resetAtLoad) return; leavingPage = true; try { saveNow(); } finally { leavingPage = false; } });

  var editing = {};          // widget id -> content edit (pencil) on
  var layoutEdit = false;    // "Edit dashboard" mode
  var present = false;
  var grid = $('#grid');
  function inst(id) { return state.layout.filter(function (x) { return x.id === id; })[0]; }
  function titleOf(it) {
    var T = TYPES[it.type]; if (isShortcut(it.type) && it.d && it.d.name) return it.d.name;
    if (T.single) return T.title;
    var same = state.layout.filter(function (x) { return x.type === it.type; });
    return same.length > 1 ? T.title + ' ' + (same.indexOf(it) + 1) : T.title;
  }
  function announce(msg) { var a = $('#announce'); a.textContent = ''; setTimeout(function () { a.textContent = msg; }, 30); }

  /* ---------- clock, date, greeting ---------- */
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var lastMinute = -1;
  function tickClock() {
    var n = new Date(), hr = n.getHours(), mi = n.getMinutes(), se = n.getSeconds(), h12 = hr % 12 || 12;
    var hm = $('#clockHM');
    if (hm) {
      hm.textContent = h12 + ':' + (mi < 10 ? '0' : '') + mi;
      $('#clockAP').textContent = hr < 12 ? 'AM' : 'PM';
      $('#clockSec').textContent = ':' + (se < 10 ? '0' : '') + se;
      $('#weekday').textContent = WD[n.getDay()] + ',';
      $('#dateRest').textContent = MO[n.getMonth()] + ' ' + n.getDate() + ', ' + n.getFullYear();
      $('#greeting').textContent = hr < 12 ? 'Good morning, class!' : hr < 17 ? 'Good afternoon, class!' : 'Good evening!';
    }
    if (mi !== lastMinute) {
      lastMinute = mi;
      document.title = h12 + ':' + (mi < 10 ? '0' : '') + mi + ' ' + (hr < 12 ? 'AM' : 'PM') + ' · ' + (window.MATeacher ? MATeacher.school() : "ClassBunch™");
      updateCountdowns(); maybeRefreshWeather(); maybeRefreshLunch();
    }
    updateTimers();
  }

  /* ---------- card shell + layout controls ---------- */
  function iconBtn(cls, label, text, fn, extra) { return h('button', Object.assign({ type: 'button', class: 'icon-btn ' + cls, 'aria-label': label, title: label, text: text, onclick: fn }, extra || {})); }
  function dimClasses(it) { return 'size-' + it.size + (it.w ? ' w-' + it.w : '') + (it.h ? ' h-' + it.h : ''); }
  function applyDims(c, it) { c.className = c.className.replace(/\s*\b(size-[sml]|w-\d|h-\d)\b/g, '') + ' ' + dimClasses(it); }
  function gridCols() { return Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(' ').length); }
  function rowMetrics() { var cs = getComputedStyle(grid), rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; return { row: 5.5 * rem, gap: parseFloat(cs.rowGap) || 0 }; }
  function colsOf(it) { var n = gridCols(); return Math.min(n, it.w || (it.size === 'l' ? n : it.size === 'm' ? 2 : 1)); }
  function rowsOf(it, c) { if (it.h) return it.h; var m = rowMetrics(); return Math.max(1, Math.min(MAXH, Math.round((c.getBoundingClientRect().height + m.gap) / (m.row + m.gap)))); }
  function dimsText(it, c) { var n = gridCols(), r = rowsOf(it, c); return titleOf(it) + ' is ' + colsOf(it) + ' of ' + n + ' column' + (n === 1 ? '' : 's') + ' wide and ' + r + ' row' + (r === 1 ? '' : 's') + ' tall'; }
  function syncSizeBtns(c, it) { $$('.size-btn', c).forEach(function (b) { var on = b.getAttribute('data-size') === it.size && !it.w; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
  function setDims(it, c, w, hh, say) {   // w or hh may be null (keep); saves and updates the card in place
    if (w != null) { it.w = Math.max(1, Math.min(MAXW, w)); it.size = it.w === 1 ? 's' : it.w === 2 ? 'm' : 'l'; }
    if (hh != null) it.h = Math.max(1, Math.min(MAXH, hh));
    applyDims(c, it); syncSizeBtns(c, it); save(); if (say) announce(dimsText(it, c)); fitSoon();
  }
  function startResize(e, c, it) {
    if (e.button != null && e.button !== 0) return; e.preventDefault();
    var handle = e.currentTarget, r0 = c.getBoundingClientRect(), pid = e.pointerId, m = rowMetrics(), n = gridCols(), g = grid.getBoundingClientRect();
    var cgap = parseFloat(getComputedStyle(grid).columnGap) || 0, colW = (g.width - (n - 1) * cgap) / n;
    var start = { w: it.w, h: it.h, size: it.size }, badge = h('span', { class: 'resize-badge', 'aria-hidden': 'true' }); c.appendChild(badge); document.body.classList.add('resizing'); c.classList.add('is-resizing');
    try { handle.setPointerCapture(pid); } catch (x) {}
    function move(ev) {
      if (ev.pointerId !== pid) return;
      var w = Math.max(1, Math.min(n, Math.round((ev.clientX - r0.left + cgap) / (colW + cgap)))), hh = Math.max(1, Math.min(MAXH, Math.round((ev.clientY - r0.top + m.gap) / (m.row + m.gap))));
      if (w !== it.w || hh !== it.h) { it.w = Math.min(w, MAXW); it.h = hh; it.size = it.w === 1 ? 's' : it.w === 2 ? 'm' : 'l'; applyDims(c, it); }
      badge.textContent = colsOf(it) + ' × ' + it.h;
    }
    function end(ev) {
      if (ev.pointerId !== pid) return;
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); document.removeEventListener('keydown', key, true);
      try { handle.releasePointerCapture(pid); } catch (x) {}
      badge.remove(); document.body.classList.remove('resizing'); c.classList.remove('is-resizing');
      if (ev.type === 'pointercancel') { it.w = start.w; it.h = start.h; it.size = start.size; if (it.w == null) delete it.w; if (it.h == null) delete it.h; applyDims(c, it); }
      else { save(); announce(dimsText(it, c)); }
      syncSizeBtns(c, it); fitSoon();
    }
    function key(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); end({ type: 'pointercancel', pointerId: pid }); } }
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end); document.addEventListener('keydown', key, true);
  }
  function card(it, body) {
    var T = TYPES[it.type], title = titleOf(it), isEd = !!editing[it.id], isHeader = it.type === 'header';
    var sec = h('section', { class: 'card card-' + it.type + ' ' + dimClasses(it) + (isEd ? ' is-editing' : '') + (layoutEdit ? ' layout-on' : ''), 'data-id': it.id, 'data-type': it.type, 'aria-label': isHeader ? 'Date and clock' : null, 'aria-labelledby': isHeader ? null : 'h-' + it.id });
    if (layoutEdit) {
      var bar = h('div', { class: 'layout-bar', role: 'group', 'aria-label': 'Arrange ' + title });
      var handle = h('button', { type: 'button', class: 'drag-handle', 'aria-label': 'Move ' + title + '. Drag me, or press the arrow keys', title: 'Drag to move (or use the arrow keys)', text: '⠿' });
      handle.addEventListener('keydown', function (e) {
        var k = e.key, d = k === 'ArrowUp' || k === 'ArrowLeft' ? -1 : k === 'ArrowDown' || k === 'ArrowRight' ? 1 : 0;
        if (d) { e.preventDefault(); moveBy(it.id, d); } else if (k === 'Home') { e.preventDefault(); moveTo(it.id, 0); } else if (k === 'End') { e.preventDefault(); moveTo(it.id, state.layout.length - 1); }
      });
      handle.addEventListener('pointerdown', function (e) { startDrag(e, sec, it); });
      bar.append(handle, iconBtn('mv', 'Move ' + title + ' earlier', '↑', function () { moveBy(it.id, -1); }), iconBtn('mv', 'Move ' + title + ' later', '↓', function () { moveBy(it.id, 1); }));
      if (!T.sizes) {
        var sg = h('div', { class: 'size-group', role: 'group', 'aria-label': 'Size of ' + title });
        ['s', 'm', 'l'].forEach(function (z) { sg.appendChild(h('button', { type: 'button', class: 'size-btn' + (it.size === z ? ' on' : ''), 'data-size': z, 'aria-pressed': it.size === z ? 'true' : 'false', 'aria-label': SIZE_NAMES[z] + ' size for ' + title, title: SIZE_NAMES[z], text: z.toUpperCase(), onclick: function () { setSize(it.id, z); } })); });
        bar.appendChild(sg);
      }
      if (isShortcut(it.type)) bar.appendChild(h('button', { type: 'button', class: 'rename-btn', 'aria-label': 'Rename ' + title, title: 'Rename ' + title, 'aria-haspopup': 'dialog', onclick: function () { openRename(it.id, this); } }, h('span', { 'aria-hidden': 'true', text: '✎' }), ' Rename'));
      bar.appendChild(h('button', { type: 'button', class: 'remove-btn', 'aria-label': 'Remove ' + title, title: 'Remove ' + title, onclick: function () { removeInst(it.id); } }, h('span', { 'aria-hidden': 'true', text: '✕' }), ' Remove'));
      sec.appendChild(bar);
    }
    if (!isHeader) {
      var head = h('div', { class: 'card-head' }, h('h2', { id: 'h-' + it.id, text: title }));
      if (T.editable) head.appendChild(h('div', { class: 'card-actions' }, iconBtn('edit' + (isEd ? ' on' : ''), (isEd ? 'Done editing ' : 'Edit ') + title, isEd ? '✓' : '✎', function () { var wk = WIDGET_EDIT[it.type]; if (!editing[it.id] && wk && blk(wk, true)) return; editing[it.id] = !editing[it.id]; rerender(it.id, isEd ? null : '.edit-first'); }, WIDGET_EDIT[it.type] ? { 'aria-pressed': isEd ? 'true' : 'false', 'data-ma-edit': WIDGET_EDIT[it.type], 'data-ma-edit-badge': 'no' } : { 'aria-pressed': isEd ? 'true' : 'false' })));
      sec.appendChild(head);
    }
    sec.appendChild(body); return sec;
  }
  function rerender(id, focusSel) {
    var it = inst(id), old = $('.card[data-id="' + id + '"]', grid); if (!it || !old) return;
    var ae = document.activeElement;
    if (ae && ae !== document.body && old.contains(ae)) { ae.blur(); old = $('.card[data-id="' + id + '"]', grid); if (!old) return; }   // blur can fire a change event that re-renders
    var fresh = build(it); grid.replaceChild(fresh, old);
    var f = focusSel ? $(focusSel, fresh) : $('.icon-btn.edit', fresh); if (f) f.focus();
    afterRender();
  }
  function empty(text) { return h('p', { class: 'hint', text: text }); }
  function ta(label, value, oninput, cls, ph, rows) {
    var t = h('textarea', { class: cls || '', rows: String(rows || 3), 'aria-label': label, placeholder: ph || '', maxlength: '600' });
    t.value = value; t.addEventListener('input', function () { oninput(t.value); save(); }); return t;
  }

  /* ---------- arrange: move, size, remove, add ---------- */
  function moveTo(id, to) {
    if (blk('edit-dashboard-layout', true)) return;
    var i = state.layout.indexOf(inst(id)); if (i < 0) return; to = Math.max(0, Math.min(state.layout.length - 1, to)); if (to === i) return;
    var it = state.layout.splice(i, 1)[0]; state.layout.splice(to, 0, it); save(); renderGrid();
    var hd = $('.card[data-id="' + id + '"] .drag-handle'); if (hd) hd.focus();
    announce(titleOf(it) + ' moved to position ' + (to + 1) + ' of ' + state.layout.length);
  }
  function moveBy(id, d) {   // steps over entries with no card on screen (inline weather, a switched-off widget), so every press visibly moves the card
    var i = state.layout.indexOf(inst(id)); if (i < 0) return; var j = i + d;
    while (state.layout[j] && !$('.card[data-id="' + state.layout[j].id + '"]', grid)) j += d;   // no card on screen: inline weather, a switched-off widget
    moveTo(id, j);
  }
  function setSize(id, z) {
    if (blk('edit-dashboard-layout', true)) return;
    var it = inst(id); if (!it || (it.size === z && !it.w && !it.h)) return; it.size = z; delete it.w; delete it.h; save();
    var c = $('.card[data-id="' + id + '"]', grid);
    if (c) { applyDims(c, it); syncSizeBtns(c, it); }
    announce(titleOf(it) + ' is now ' + SIZE_NAMES[z].toLowerCase()); afterRender();
  }
  var undoSnap = null, toastT;
  function toast(msg, undoFn) {
    var t = $('#toast'); t.textContent = ''; t.appendChild(h('span', { text: msg }));
    if (undoFn) t.appendChild(h('button', { type: 'button', class: 'btn small', text: 'Undo', onclick: function () { undoFn(); t.hidden = true; } }));
    t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; placeBrand(); }, 12000);
    placeBrand();   // the ClassBunch badge steps up out of the toast's way when they would meet
  }
  function removeInst(id) {
    if (blk('edit-dashboard-layout', true)) return;
    var it = inst(id); if (!it) return; var i = state.layout.indexOf(it), title = titleOf(it);
    state.layout.splice(i, 1); delete editing[id]; save(); renderGrid();
    var next = state.layout[Math.min(i, state.layout.length - 1)], f = next && $('.card[data-id="' + next.id + '"] .drag-handle'); if (f) f.focus(); else { var ab = $('#addBtn'); if (ab) ab.focus(); }
    announce(title + ' removed'); renderLibrary();
    toast('Removed ' + title + '.', function () { if (state.layout.some(function (x) { return x.type === it.type && TYPES[it.type].single; })) return; state.layout.splice(Math.min(i, state.layout.length), 0, it); save(); renderGrid(); renderLibrary(); announce(title + ' restored'); });
  }
  /* Bring a card that was just added into view, clear of the "Added …" toast on phones.
     scrollIntoView({ block: 'nearest' }) runs before the rebuilt countdown and weather cards have filled in, so on a phone
     the page grows above the new card and leaves it below the fold, behind the toast. So instead: work out where the page
     should be (the whole card inside the viewport, and above the toast when the toast overlaps it sideways), scroll there
     smoothly, and check again for a few seconds whenever the page height changes. If the teacher scrolls or presses a key
     meanwhile, leave the page where they put it. */
  var revealStop = null;
  function revealAdded(c) {
    if (revealStop) revealStop();
    var doc = document.scrollingElement || document.documentElement, PAD = 12, WATCH_MS = 6000;
    var t0 = Date.now(), lastH = -1, stableSince = t0, raf = 0, anim = null, stopped = false;
    function onUser(e) {
      if (e.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'Escape'].indexOf(e.key) >= 0) return;
      stop();
    }
    function stop() {
      if (stopped) return; stopped = true; revealStop = null;
      if (raf) cancelAnimationFrame(raf);
      ['wheel', 'touchmove', 'keydown', 'mousedown'].forEach(function (ev) { window.removeEventListener(ev, onUser, true); });
    }
    revealStop = stop;
    ['wheel', 'touchmove', 'keydown', 'mousedown'].forEach(function (ev) { window.addEventListener(ev, onUser, { passive: true, capture: true }); });
    function target() {
      var r = c.getBoundingClientRect(), t = $('#toast'), tr = t && !t.hidden ? t.getBoundingClientRect() : null, vh = window.innerHeight;
      var overlapX = tr && tr.height > 0 && tr.top < vh && tr.bottom > 0 && tr.left < r.right - 1 && tr.right > r.left + 1;
      var limit = overlapX ? Math.min(vh, tr.top) - PAD : vh, y = window.scrollY;   // the gap is only needed above the toast
      if (r.height > limit) y += r.top;                      // taller than the clear area: show the top of the card
      else if (r.bottom > limit) y += r.bottom - limit;      // below the fold or behind the toast: bring its bottom up
      else if (r.top < 0) y += r.top;                        // above the viewport: bring its top down
      return Math.max(0, Math.min(doc.scrollHeight - vh, y));
    }
    function glide(y) {
      var from = window.scrollY, dist = y - from; if (Math.abs(dist) < 1) return;
      if (reduceMotion) { window.scrollTo(0, y); return; }
      var start = performance.now(), dur = Math.min(600, 250 + Math.abs(dist) * 0.15);
      anim = { y: y };
      (function step(now) {
        if (stopped || !anim || anim.y !== y) return;
        var k = Math.min(1, (now - start) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        window.scrollTo(0, from + dist * e);
        if (k < 1) requestAnimationFrame(step); else anim = null;
      })(start);
    }
    function tick() {
      raf = 0; if (stopped) return;
      if (!c.isConnected) return stop();
      var now = Date.now(), sh = doc.scrollHeight;
      if (sh !== lastH) { lastH = sh; stableSince = now; }
      if (!anim && now - stableSince >= 120) { var y = target(); if (Math.abs(y - window.scrollY) > 1) glide(y); }
      if (now - t0 > WATCH_MS) return stop();
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
  }
  function addType(type, data) {
    if (blk('edit-dashboard-layout', true)) return;
    if (type === 'sketch' && !sketchOn()) return;
    var T = TYPES[type]; if (T.single && state.layout.some(function (x) { return x.type === type; })) return;
    var it = mk(type), pos = type === 'header' ? 0 : state.layout.length;
    if (type === 'countdown' && state.layout.some(function (x) { return x.type === 'countdown'; })) { it.d.items = []; editing[it.id] = !blk('edit-widget-countdown', false); }   // a second countdown card starts by asking what to count down to
    if (data) it.d = cleanData(type, data);
    state.layout.splice(pos, 0, it); save(); renderGrid(); renderLibrary();
    var c = $('.card[data-id="' + it.id + '"]'); if (c) { revealAdded(c); if (isShortcut(type)) { c.setAttribute('tabindex', '-1'); c.focus({ preventScroll: true }); } else { var hd = $('.drag-handle', c); if (hd) hd.focus({ preventScroll: true }); } }
    announce(titleOf(it) + ' added'); toast('Added ' + titleOf(it) + '.');
  }

  /* drag and drop (mouse, pen and touch via pointer events; arrows on the handle are the keyboard way) */
  function startDrag(e, cardEl, it) {
    if (e.button != null && e.button !== 0) return; e.preventDefault();
    var handle = e.currentTarget, rect = cardEl.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
    var before = $$('.card', grid).map(function (c) { return c.getAttribute('data-id'); }), cancelled = false;   // the cards on screen (no inline weather, no switched-off card)
    try { handle.setPointerCapture(e.pointerId); } catch (x) {}   // keeps touch/mouse events flowing; listeners are on document because moving the card in the DOM drops capture
    var ghost = cardEl.cloneNode(true); $$('[id]', ghost).forEach(function (n) { n.removeAttribute('id'); });
    ghost.classList.add('drag-ghost'); ghost.style.cssText = 'position:fixed;left:' + rect.left + 'px;top:' + rect.top + 'px;width:' + rect.width + 'px;height:' + rect.height + 'px;margin:0;z-index:90;pointer-events:none;';
    document.body.appendChild(ghost); cardEl.classList.add('drag-source'); document.body.classList.add('dragging');
    var px = sx, py = sy, raf = 0;
    function place() {
      ghost.style.transform = 'translate(' + (px - sx) + 'px,' + (py - sy) + 'px) rotate(1deg)';
      var cards = $$('.card', grid);
      for (var i = 0; i < cards.length; i++) {
        var c = cards[i]; if (c === cardEl) continue; var r = c.getBoundingClientRect();
        if (px >= r.left && px <= r.right && py >= r.top && py <= r.bottom) {
          var ci = cards.indexOf(cardEl), ti = i;
          if (ci < ti) grid.insertBefore(cardEl, c.nextSibling); else grid.insertBefore(cardEl, c);
          break;
        }
      }
    }
    function scroller() {
      if (!document.body.classList.contains('dragging')) return;
      var vh = window.innerHeight; if (py < 70) window.scrollBy(0, -14); else if (py > vh - 70) window.scrollBy(0, 14);
      raf = requestAnimationFrame(scroller);
    }
    function move(ev) { if (ev.pointerId !== e.pointerId) return; px = ev.clientX; py = ev.clientY; place(); }
    function end(ev) {
      if (ev.pointerId !== e.pointerId) return;
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); document.removeEventListener('keydown', key, true);
      try { handle.releasePointerCapture(e.pointerId); } catch (x) {}
      cancelAnimationFrame(raf); ghost.remove(); cardEl.classList.remove('drag-source'); document.body.classList.remove('dragging');
      var order = $$('.card', grid).map(function (c) { return c.getAttribute('data-id'); });
      if (cancelled || ev.type === 'pointercancel') order = before;
      if (order.join() !== before.join()) {
        state.layout = order.map(inst).filter(Boolean).concat(state.layout.filter(function (x) { return before.indexOf(x.id) < 0; })); save(); renderGrid();   // entries with no card on screen (inline weather, a switched-off widget) are kept
        var hd = $('.card[data-id="' + it.id + '"] .drag-handle'); if (hd) hd.focus({ preventScroll: true });
        announce(titleOf(it) + ' moved to position ' + (order.indexOf(it.id) + 1) + ' of ' + order.length);
      } else renderGrid();
    }
    function key(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); cancelled = true; end({ type: 'pointercancel', pointerId: e.pointerId }); } }
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end); document.addEventListener('keydown', key, true);
    place(); raf = requestAnimationFrame(scroller);
  }

  /* ---------- widget builders ---------- */
  var BUILD = {};
  BUILD.header = function (it) {
    return card(it, h('div', { class: 'hero' },
      h('div', { class: 'hero-text' }, h('div', { class: 'greet-row' }, h('p', { class: 'greeting', id: 'greeting', text: 'Hello, class!' })), h('p', { class: 'date', id: 'dateLine' }, h('span', { class: 'weekday', id: 'weekday' }), ' ', h('span', { id: 'dateRest' }))),
      h('div', { class: 'clock-wrap' }, h('div', { class: 'clock', role: 'timer', 'aria-label': 'Current time' }, h('span', { class: 'clock-hm', id: 'clockHM', text: '--:--' }), h('span', { class: 'clock-side' }, h('span', { class: 'clock-ampm', id: 'clockAP' }), h('span', { class: 'clock-sec', id: 'clockSec' }))))));
  };

  /* Today's focus always fits, with no scrolling, in normal view and in Present mode: the text shrinks to fit its box (never below 16px) as
     you type. Text size: Auto (the default, as big as fits) or Small / Medium / Large (that size, or smaller if it would not fit). Still too
     long at 16px: the editor holds at most FOCUS_MAX characters and the view ends the last line that fits with "…" (full text in its title). */
  BUILD.focus = function (it) {
    var body = h('div', { class: 'body' }), fs = it.d.fs || 'auto';
    if (editing[it.id]) {
      var t = ta("Today's focus or objective", it.d.text, function (v) { it.d.text = v; fitFocusEl(t, t, fs); }, 'edit-first big-text focus-input', 'What are we learning or doing today?');
      t.setAttribute('maxlength', String(FOCUS_MAX)); t.setAttribute('data-fs', fs);
      var grp = h('div', { class: 'focus-size', role: 'group', 'aria-label': 'Text size for Today\'s focus' }, h('span', { class: 'focus-size-label', 'aria-hidden': 'true', text: 'Text size' }));
      FOCUS_SIZES.forEach(function (z) {
        grp.appendChild(h('button', { type: 'button', class: 'focus-size-btn', 'data-fs': z, 'aria-pressed': z === fs ? 'true' : 'false', text: FOCUS_SIZE_NAMES[z], onclick: function () {
          fs = z; if (z === 'auto') delete it.d.fs; else it.d.fs = z; save();
          $$('.focus-size-btn', grp).forEach(function (bt) { bt.setAttribute('aria-pressed', bt.getAttribute('data-fs') === z ? 'true' : 'false'); });
          t.setAttribute('data-fs', z); fitFocusEl(t, t, z); announce('Text size ' + FOCUS_SIZE_NAMES[z].toLowerCase());
        } }));
      });
      body.append(t, grp);
    } else if (it.d.text.trim()) {
      body.appendChild(h('div', { class: 'focus-box', 'data-fs': fs }, h('p', { class: 'focus-text', text: it.d.text })));
    } else body.appendChild(empty("Press ✎ to write today's focus or objective."));
    return card(it, body);
  };
  var FOCUS_CAP = { auto: 3.2, l: 2.4, m: 1.8, s: 1.3 }, FOCUS_CAP_PRESENT = { auto: 4.4, l: 3.2, m: 2.4, s: 1.6 };   // the biggest each size may be, in rem
  /* el: the text (p or textarea); box: what must not overflow (its max-height / height is set in css/site.css) */
  function fitFocusEl(el, box, fs) {
    if (!el || !box || !el.isConnected) return;
    var rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, caps = present ? FOCUS_CAP_PRESENT : FOCUS_CAP;
    var hi = Math.max(16, (caps[fs] || caps.auto) * rem), lo = 16;
    el.classList.remove('focus-clamped'); el.style.webkitLineClamp = ''; el.removeAttribute('title');
    function fits() { return box.scrollHeight <= box.clientHeight + 1 && box.scrollWidth <= box.clientWidth + 1; }
    function set(px) { el.style.fontSize = px.toFixed(1) + 'px'; }
    set(hi); if (fits()) return;
    set(lo);
    if (!fits()) {
      if (el.tagName === 'TEXTAREA') return;   // the editor: FOCUS_MAX keeps this from happening; it never cuts what she typed
      var lh = parseFloat(getComputedStyle(el).lineHeight) || lo * 1.2, lines = Math.max(1, Math.floor((box.clientHeight + 1) / lh));
      el.classList.add('focus-clamped'); el.style.webkitLineClamp = String(lines); el.title = el.textContent;
      return;
    }
    for (var i = 0; i < 9; i++) { var mid = (lo + hi) / 2; set(mid); if (fits()) lo = mid; else hi = mid; }
    set(lo);
  }
  function fitFocusAll() {
    if (!grid) return;
    $$('.card-focus .focus-box', grid).forEach(function (bx) { fitFocusEl($('.focus-text', bx), bx, bx.getAttribute('data-fs') || 'auto'); });
    $$('.card-focus .focus-input', grid).forEach(function (t) { fitFocusEl(t, t, t.getAttribute('data-fs') || 'auto'); });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitFocusAll(); });

  BUILD.agenda = function (it) {
    var body = h('div', { class: 'body' }), items = it.d.items, ed = !!editing[it.id], list = h('ul', { class: 'agenda' });
    items.forEach(function (x, idx) {
      var li = h('li', { class: x.done ? 'done' : '' });
      if (ed) {
        var ti = h('input', { type: 'text', class: 'time-in' + (idx === 0 ? ' edit-first' : ''), 'aria-label': 'Time for item ' + (idx + 1), placeholder: '8:30', maxlength: '14', value: x.time || '' });
        ti.addEventListener('input', function () { x.time = ti.value; save(); });
        var tx = h('input', { type: 'text', class: 'text-in', 'aria-label': 'What happens at item ' + (idx + 1), placeholder: 'What is happening?', maxlength: '80', value: x.text || '' });
        tx.addEventListener('input', function () { x.text = tx.value; save(); });
        li.append(ti, tx, iconBtn('', 'Remove item ' + (idx + 1), '✕', function () { items.splice(idx, 1); save(); rerender(it.id); }));
      } else {
        var cb = h('input', { type: 'checkbox', id: 'ag-' + x.id, 'aria-label': 'Done: ' + (x.text || 'item ' + (idx + 1)) }); cb.checked = !!x.done;
        cb.addEventListener('change', function () { x.done = cb.checked; li.className = x.done ? 'done' : ''; save(); });
        li.append(cb, h('label', { for: 'ag-' + x.id, class: 'ag-label' }, x.time ? h('span', { class: 'ag-time', text: x.time }) : null, h('span', { class: 'ag-text', text: x.text || '(untitled)' })));
      }
      list.appendChild(li);
    });
    if (!items.length) body.appendChild(empty('No schedule yet. Press ✎ to add what is happening today.')); else body.appendChild(list);
    if (ed) body.appendChild(h('button', { type: 'button', class: 'btn small', text: '+ Add item', onclick: function () { items.push({ id: uid(), time: '', text: '', done: false }); save(); rerender(it.id); var ins = $$('.card[data-id="' + it.id + '"] .text-in'); if (ins.length) ins[ins.length - 1].focus(); } }));
    else if (items.some(function (x) { return x.done; })) body.appendChild(h('button', { type: 'button', class: 'btn small ghost', text: 'Clear checkmarks', onclick: function () { items.forEach(function (x) { x.done = false; }); save(); rerender(it.id); } }));
    return card(it, body);
  };

  /* timer (each timer widget keeps its own time) */
  var audioCtx;
  function chime(on) {
    if (!on) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); var t0 = audioCtx.currentTime;
      [660, 880, 1100].forEach(function (f, i) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(audioCtx.destination);
        var s = t0 + i * 0.45; g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.25, s + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.4); o.start(s); o.stop(s + 0.42);
      });
    } catch (e) { /* no audio: the visual alert still shows */ }
  }
  function fmtT(ms) { var s = Math.ceil(ms / 1000), m = Math.floor(s / 60); s = s % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  var RING = 2 * Math.PI * 54;
  BUILD.timer = function (it) {
    var T = it.d, pid = 'tm-' + it.id;
    var presets = h('div', { class: 'chips', role: 'group', 'aria-label': 'Timer length in minutes' });
    [1, 5, 10].forEach(function (m) { presets.appendChild(h('button', { type: 'button', class: 'chip' + (T.mins === m ? ' on' : ''), 'aria-pressed': T.mins === m ? 'true' : 'false', text: m + ' min', 'data-ma-edit': 'edit-timer-presets', 'data-ma-edit-badge': 'no', onclick: function () { setMins(it, m); } })); });
    var custom = h('input', { type: 'number', id: pid + '-in', min: '1', max: '180', value: String(T.mins), 'aria-label': 'Custom timer minutes', 'data-ma-edit': 'edit-timer-presets', 'data-ma-edit-badge': 'no' });
    custom.addEventListener('change', function () { setMins(it, Math.max(1, Math.min(180, parseInt(custom.value, 10) || 5))); });
    var chk = h('input', { type: 'checkbox' }); chk.checked = !!T.sound; chk.addEventListener('change', function () { T.sound = chk.checked; save(); if (chk.checked) chime(true); });
    var art = h('div', { class: 'ring-art', 'aria-hidden': 'true' });
    art.innerHTML = '<svg class="ring" viewBox="0 0 120 120" focusable="false"><circle class="ring-bg" cx="60" cy="60" r="54"/><circle class="ring-fg" cx="60" cy="60" r="54" transform="rotate(-90 60 60)" stroke-dasharray="' + RING.toFixed(2) + '"/></svg>';
    var body = h('div', { class: 'body timer-body' },
      h('div', { class: 'ring-wrap' }, art, h('div', { class: 'ring-text t-text', text: fmtT(T.rem) })),
      h('p', { class: 'timer-status t-status', role: 'status' }),
      h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn primary t-go', onclick: function () { toggleTimer(it); }, text: T.running ? 'Pause' : 'Start' }), h('button', { type: 'button', class: 't-reset btn ghost', onclick: function () { resetTimer(it); }, text: 'Reset' })),
      presets,
      h('div', { class: 'timer-opts' }, h('label', { class: 'inline', for: pid + '-in', text: 'Custom minutes' }), custom, h('label', { class: 'check' }, chk, h('span', { text: 'Chime' }))));
    var c = card(it, body); return c;
  };
  function setMins(it, m) { if (blk('edit-timer-presets', true)) { rerender(it.id, '.t-go'); return; } var T = it.d; T.mins = m; T.running = false; T.done = false; T.rem = m * 60000; save(); rerender(it.id, '.t-go'); }
  function toggleTimer(it) {
    var T = it.d;
    if (T.running) { T.rem = Math.max(0, T.endAt - Date.now()); T.running = false; }
    else { if (T.rem <= 0) T.rem = T.mins * 60000; T.endAt = Date.now() + T.rem; T.running = true; T.done = false; try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) {} }
    save(); updateTimers();
  }
  function resetTimer(it) { var T = it.d; T.running = false; T.done = false; T.rem = T.mins * 60000; save(); updateTimers(); }
  function updateTimers() {
    state.layout.forEach(function (it) {
      if (it.type !== 'timer') return; var c = $('.card[data-id="' + it.id + '"]', grid); if (!c) return; var T = it.d, txt = $('.t-text', c);
      if (T.running) { T.rem = T.endAt - Date.now(); if (T.rem <= 0) { T.rem = 0; T.running = false; T.done = true; save(); chime(T.sound); } }
      txt.textContent = fmtT(Math.max(0, T.rem));
      var ring = $('.ring-fg', c); if (ring) ring.setAttribute('stroke-dashoffset', (RING * (1 - Math.max(0, T.rem) / (T.mins * 60000))).toFixed(2));
      var go = $('.t-go', c); if (go) go.textContent = T.running ? 'Pause' : (T.rem > 0 && T.rem < T.mins * 60000 ? 'Resume' : 'Start');
      var st = $('.t-status', c), msg = T.done ? "Time's up!" : ''; if (st && st.textContent !== msg) st.textContent = msg;
      c.classList.toggle('alarm', !!T.done);
    });
  }

  /* countdown widget: she chooses which countdowns it shows (several widgets allowed) */
  function fmtD(s) { return C.fmt(s, true); }
  BUILD.countdown = function (it) {
    var D = it.d, body = h('div', { class: 'body' });
    if (editing[it.id]) {
      var u = C.loadUser(), cal = C.build(activeCalendar(), u), r = C.compute(cal, C.todayPT()), cat = C.catalog(r), groups = [];
      cat.forEach(function (c) { var g = groups.filter(function (x) { return x.name === c.group; })[0]; if (!g) { g = { name: c.group, items: [] }; groups.push(g); } g.items.push(c); });
      body.appendChild(h('p', { class: 'hint', text: 'Tick the countdowns to show on this card.' }));
      groups.forEach(function (g) {
        var fs = h('fieldset', { class: 'cd-pick' }, h('legend', { text: g.name }));
        g.items.forEach(function (c, i) {
          var cb = h('input', { type: 'checkbox', 'data-ref': c.ref }); cb.checked = D.items.indexOf(c.ref) >= 0; if (i === 0 && g === groups[0]) cb.className = 'edit-first';
          cb.addEventListener('change', function () { var on = {}; $$('.cd-pick input:checked', $('.card[data-id="' + it.id + '"]', grid)).forEach(function (x) { on[x.getAttribute('data-ref')] = 1; }); D.items = D.items.filter(function (x) { return on[x] || !cat.some(function (k) { return k.ref === x; }); }); cat.forEach(function (k) { if (on[k.ref] && D.items.indexOf(k.ref) < 0) D.items.push(k.ref); }); save(); });
          fs.appendChild(h('label', { class: 'check' }, cb, h('span', { text: c.name })));
        });
        body.appendChild(fs);
      });
      if (!groups.some(function (g) { return g.name === 'My countdowns'; })) body.appendChild(h('p', { class: 'hint', text: 'You have no countdowns of your own yet. Add one below.' }));
      var nm = h('input', { type: 'text', class: 'cd-add-name', 'aria-label': 'Name of your new countdown', placeholder: 'Field trip, birthday, test…', maxlength: '40' }), dt = h('input', { type: 'date', class: 'cd-add-date', 'aria-label': 'Date of your new countdown' });
      var msg = h('p', { class: 'hint cd-add-msg', role: 'status' });
      function add() {
        if (!nm.value.trim() || !C.isIso(dt.value)) { msg.textContent = 'Type a name and pick a date first.'; return; }
        var ref = addCustom(nm.value, dt.value); D.items.push(ref); save(); rerender(it.id, '.cd-add-name'); announce('Added the countdown ' + nm.value.trim());
      }
      [nm, dt].forEach(function (x) { x.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); add(); } }); });
      body.appendChild(h('div', { class: 'cd-add' }, h('strong', { text: 'Add your own countdown' }), h('label', { class: 'field' }, h('span', { text: 'Name' }), nm), h('label', { class: 'field' }, h('span', { text: 'Date' }), dt), h('button', { type: 'button', class: 'btn small primary', text: '+ Add countdown', onclick: add }), msg));
    } else {
      body.append(h('div', { class: 'cd-blocks' }), h('p', { class: 'cd-foot' }, h('a', { href: 'countdown/', text: 'See all dates and breaks →' })));
    }
    var c = card(it, body); setTimeout(updateCountdowns, 0); return c;
  };
  function updateCountdowns() {
    if (!C || !activeCalendar()) return;
    var u = C.loadUser(), cal = C.build(activeCalendar(), u), r = C.compute(cal, C.todayPT());
    state.layout.forEach(function (it) {
      if (it.type !== 'countdown') return; var box = $('.card[data-id="' + it.id + '"] .cd-blocks', grid); if (!box) return;
      var n = CV.renderRefs(box, r, it.d.items, { compact: true });
      if (!n) box.appendChild(empty('Press ✎ to choose what to count down to.'));
    });
  }

  /* message board */
  BUILD.notes = function (it) {
    var D = it.d, body = h('div', { class: 'body' }), ed = !!editing[it.id];
    if (ed) { var m = ta('Daily message', D.message, function (v) { D.message = v; }, 'edit-first', 'A message for the class today', 2); body.appendChild(h('label', { class: 'field' }, h('span', { text: 'Daily message' }), m)); }
    else if (D.message.trim()) body.appendChild(h('p', { class: 'message', text: D.message }));
    var wall = h('ul', { class: 'notes' });
    D.notes.forEach(function (n, idx) {
      var li = h('li', { class: 'note ' + n.color });
      if (ed) {
        var t = ta('Note ' + (idx + 1), n.text, function (v) { n.text = v; }, 'note-in', 'Write a note', 2);
        li.append(t, h('div', { class: 'note-tools' }, iconBtn('', 'Change color of note ' + (idx + 1), '🎨', function () { n.color = NOTE_COLORS[(NOTE_COLORS.indexOf(n.color) + 1) % NOTE_COLORS.length]; save(); li.className = 'note ' + n.color; }), iconBtn('', 'Delete note ' + (idx + 1), '✕', function () { D.notes.splice(idx, 1); save(); rerender(it.id); })));
      } else li.appendChild(h('p', { text: n.text || '' }));
      wall.appendChild(li);
    });
    if (D.notes.length) body.appendChild(wall);
    if (!D.notes.length && !D.message.trim() && !ed) body.appendChild(empty('Press ✎ to post a daily message or sticky notes.'));
    if (ed) body.appendChild(h('button', { type: 'button', class: 'btn small', text: '+ Add note', onclick: function () { D.notes.push({ id: uid(), text: '', color: NOTE_COLORS[D.notes.length % NOTE_COLORS.length] }); save(); rerender(it.id); var ins = $$('.card[data-id="' + it.id + '"] .note-in'); if (ins.length) ins[ins.length - 1].focus(); } }));
    return card(it, body);
  };

  /* ---------- Drawing board (widget-sketch), a lite whiteboard ----------
     Saved INSIDE the card's own state in ma:dashboard:v2 (no new storage or sync key) as stroke data, never as an image:
       d.s = [ { c: color number, w: width, p: [x, y, x, y, ...] }, ... ]
     x is 0-1000 and y is 0-625 (a 16:10 board), whole numbers, so a drawing looks the same at any card size. Points closer than 4 units are
     skipped while drawing (simplified). Size caps, on this device: one drawing may use at most SKETCH_MAX_BYTES (about 50 KB as JSON), and all
     the Drawing boards on the dashboard together at most SKETCH_BOARD_MAX_BYTES (about 150 KB). A full drawing or a full dashboard takes no new
     lines (the line just drawn is not kept) and a short note says how to make room; nothing already drawn is ever removed to make space.
     On load every stroke is checked (shape, types, ranges) and anything wrong is left out, so a bad or oversized saved board (made by hand,
     not by drawing here) is trimmed to the per-drawing cap and can never break the dashboard. */
  /* (the SKETCH_* sizes and colors are set near the top, before the saved board is read) */
  var sketchOnNow = null, sketchTool = {};   // sketchTool[card id] = chosen color number (not saved)
  function sketchBytes(strokes) { try { return JSON.stringify(strokes).length; } catch (e) { return Infinity; } }
  function sketchCap(strokes) {   // drop the oldest strokes until the drawing fits; returns how many were dropped
    var n = 0; while (strokes.length && (strokes.length > SKETCH_MAX_STROKES || sketchBytes(strokes) > SKETCH_MAX_BYTES)) { strokes.shift(); n++; }
    return n;
  }
  /* the line about to be added: too big for this drawing ('card') or for all the drawings on the dashboard together ('board')? */
  function sketchFull(D, extra) {
    var add = extra ? sketchBytes(extra) + 1 : 0;
    if (D.s.length >= SKETCH_MAX_STROKES || sketchBytes(D.s) + add > SKETCH_MAX_BYTES) return 'card';
    var total = add + sketchBytes(D.s);
    (state.layout || []).forEach(function (x) { if (x && x.type === 'sketch' && x.d && x.d !== D && Array.isArray(x.d.s)) total += sketchBytes(x.d.s); });
    return total > SKETCH_BOARD_MAX_BYTES ? 'board' : '';
  }
  var SKETCH_FULL_MSG = { card: 'This drawing is full. Undo or clear some lines to keep drawing.', board: 'This board is full of drawings. Clear one to keep drawing.' };
  /* load time only: a board made by hand (or an old copy) with Drawing boards that together are past SKETCH_BOARD_MAX_BYTES is trimmed to fit, card by card
     in order, oldest strokes first, so the dashboard still opens and stays small. Drawing here can never get there: a full dashboard takes no new lines. */
  function sketchBoardTrim(layout) {
    var left = SKETCH_BOARD_MAX_BYTES;
    layout.forEach(function (x) {
      if (!x || x.type !== 'sketch' || !x.d || !Array.isArray(x.d.s)) return;
      while (x.d.s.length && sketchBytes(x.d.s) > left) x.d.s.shift();
      left -= x.d.s.length ? sketchBytes(x.d.s) : 0;
    });
  }
  /* bytes the OTHER Drawing boards on the dashboard use (this card's own are checked separately) */
  function sketchOthersBytes(it) {
    var n = 0; (state.layout || []).forEach(function (x) { if (x && x !== it && x.type === 'sketch' && x.d && Array.isArray(x.d.s)) n += sketchBytes(x.d.s); });
    return n;
  }
  function sketchClean(arr) {
    if (!Array.isArray(arr)) return [];
    var out = [];
    for (var i = 0; i < arr.length && i < SKETCH_MAX_STROKES * 2; i++) {
      var st = arr[i]; if (!st || typeof st !== 'object' || Array.isArray(st)) continue;
      var c = st.c, w = st.w, p = st.p;
      if (typeof c !== 'number' || c !== Math.floor(c) || c < 0 || c >= SKETCH_COLORS.length) continue;
      if (typeof w !== 'number' || !isFinite(w) || w < 1 || w > 80) continue;
      if (!Array.isArray(p) || p.length < 2 || p.length % 2 || p.length > SKETCH_MAX_PTS * 2) continue;
      var pts = [], okp = true;
      for (var k = 0; k < p.length; k += 2) {
        var x = p[k], y = p[k + 1];
        if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) { okp = false; break; }
        pts.push(Math.max(0, Math.min(SKETCH_W, Math.round(x))), Math.max(0, Math.min(SKETCH_H, Math.round(y))));
      }
      if (okp) out.push({ c: c, w: Math.round(w), p: pts });
    }
    sketchCap(out);
    return out;
  }
  function sketchDraw(cv, strokes, live) {
    var dpr = window.devicePixelRatio || 1, cw = cv.clientWidth, ch = cv.clientHeight; if (!cw || !ch) return;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    var g = cv.getContext('2d'); if (!g) return;
    var sc = Math.min(cw / SKETCH_W, ch / SKETCH_H), ox = (cw - SKETCH_W * sc) / 2, oy = (ch - SKETCH_H * sc) / 2;
    cv._map = { sc: sc, ox: ox, oy: oy };
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    g.fillStyle = '#ffffff'; g.fillRect(ox, oy, SKETCH_W * sc, SKETCH_H * sc);
    g.save(); g.beginPath(); g.rect(ox, oy, SKETCH_W * sc, SKETCH_H * sc); g.clip();
    g.lineCap = 'round'; g.lineJoin = 'round';
    (live ? strokes.concat([live]) : strokes).forEach(function (st) {
      var p = st.p; g.strokeStyle = SKETCH_COLORS[st.c].css; g.lineWidth = st.w * sc; g.beginPath(); g.moveTo(ox + p[0] * sc, oy + p[1] * sc);
      if (p.length === 2) g.lineTo(ox + p[0] * sc + 0.01, oy + p[1] * sc);   // a single tap: a dot
      for (var k = 2; k < p.length; k += 2) g.lineTo(ox + p[k] * sc, oy + p[k + 1] * sc);
      g.stroke();
    });
    g.restore();
  }
  function sketchRedrawAll() { $$('.card-sketch .sketch-canvas', grid).forEach(function (cv) { var it = inst(cv.getAttribute('data-id')); if (it) sketchDraw(cv, it.d.s); }); }
  BUILD.sketch = function (it) {
    var D = it.d, body = h('div', { class: 'body sketch-body' });
    if (sketchTool[it.id] === undefined) sketchTool[it.id] = 1;
    var msg = h('p', { class: 'sketch-msg', role: 'status', 'aria-live': 'polite' });
    var tools = h('div', { class: 'sketch-tools', role: 'group', 'aria-label': 'Drawing tools' });
    function pick(c) { sketchTool[it.id] = c; $$('.sketch-tool', tools).forEach(function (b) { var on = +b.getAttribute('data-c') === c; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
    SKETCH_COLORS.forEach(function (col, c) {
      if (!c) return;
      tools.appendChild(h('button', { type: 'button', class: 'sketch-tool sketch-pen', 'data-c': String(c), 'aria-label': col.name + ' pen', title: col.name + ' pen', 'aria-pressed': 'false', onclick: function () { pick(c); } }, h('span', { class: 'sketch-dot', 'aria-hidden': 'true', style: 'background:' + col.css })));
    });
    tools.appendChild(h('button', { type: 'button', class: 'sketch-tool sketch-eraser', 'data-c': '0', 'aria-label': 'Eraser', title: 'Eraser', 'aria-pressed': 'false', onclick: function () { pick(0); } }, h('span', { 'aria-hidden': 'true', text: '🧽' }), h('span', { class: 'sketch-tool-txt', text: 'Eraser' })));
    tools.appendChild(h('button', { type: 'button', class: 'sketch-act sketch-undo', 'aria-label': 'Undo the last line', title: 'Undo the last line', onclick: function () {
      if (!D.s.length) { msg.textContent = 'Nothing to undo yet.'; return; }
      D.s.pop(); save(); sketchDraw(cv, D.s); msg.textContent = '';
    } }, h('span', { 'aria-hidden': 'true', text: '↶' }), h('span', { class: 'sketch-tool-txt', text: 'Undo' })));
    /* Clear needs two taps (the first one asks "Tap again to clear" for 3 seconds), and the toast still offers Undo */
    var armed = null, clr = h('button', { type: 'button', class: 'sketch-act sketch-clear', text: 'Clear', onclick: function () {
      if (!D.s.length) { msg.textContent = 'The board is already clean.'; return; }
      if (!armed) { clr.textContent = 'Tap again to clear'; clr.classList.add('armed'); armed = setTimeout(disarm, 3000); return; }
      disarm(); var was = D.s.slice(); D.s = []; save(); sketchDraw(cv, D.s); msg.textContent = '';
      announce('Board cleared'); toast('Board cleared.', function () {
        if (sketchOthersBytes(it) + sketchBytes(was) > SKETCH_BOARD_MAX_BYTES) { msg.textContent = SKETCH_FULL_MSG.board; return; }   // the other drawings took the room meanwhile: nothing is overwritten
        D.s = was; save(); sketchRedrawAll();
      });
    } });
    function disarm() { clearTimeout(armed); armed = null; clr.textContent = 'Clear'; clr.classList.remove('armed'); }
    tools.appendChild(clr);
    var cv = h('canvas', { class: 'sketch-canvas', 'data-id': it.id, role: 'img', 'aria-label': 'Drawing board. Draw with a finger, a pen or the mouse.' });
    var live = null, pid = null, capped = '';   // capped: set while a line stops growing because the drawing or the dashboard is full
    function at(e) {
      var r = cv.getBoundingClientRect(), m = cv._map || { sc: 1, ox: 0, oy: 0 };
      return [Math.max(0, Math.min(SKETCH_W, Math.round((e.clientX - r.left - cv.clientLeft - m.ox) / m.sc))), Math.max(0, Math.min(SKETCH_H, Math.round((e.clientY - r.top - cv.clientTop - m.oy) / m.sc)))];
    }
    function finish() {
      if (!live) return;
      var full = sketchFull(D, live);
      if (full) { live = null; msg.textContent = SKETCH_FULL_MSG[full]; sketchDraw(cv, D.s); return; }   // full: the new line is not kept, nothing drawn before is touched
      D.s.push(live); live = null; msg.textContent = capped ? SKETCH_FULL_MSG[capped] : '';
      save(); sketchDraw(cv, D.s);
    }
    cv.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button > 0) return;
      e.preventDefault(); if (live) finish();
      capped = ''; var full = sketchFull(D); if (full) { msg.textContent = SKETCH_FULL_MSG[full]; return; }   // no room: do not start a line
      pid = e.pointerId; try { cv.setPointerCapture(pid); } catch (x) { /* older browsers */ }
      var c = sketchTool[it.id] || 0, pt = at(e); live = { c: c, w: c ? SKETCH_PEN : SKETCH_ERASER, p: pt }; sketchDraw(cv, D.s, live);
    });
    cv.addEventListener('pointermove', function (e) {
      if (!live || e.pointerId !== pid) return; e.preventDefault();
      var evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e]; if (!evs.length) evs = [e];
      evs.forEach(function (ev) {
        if (!live || capped) return;   // a full drawing stops growing the line (what fit is kept; nothing older is removed)
        var pt = at(ev), p = live.p, lx = p[p.length - 2], ly = p[p.length - 1];
        if (Math.abs(pt[0] - lx) + Math.abs(pt[1] - ly) < SKETCH_MIN_STEP) return;
        p.push(pt[0], pt[1]);
        var fl = sketchFull(D, live); if (fl) { p.length -= 2; capped = fl; msg.textContent = SKETCH_FULL_MSG[fl]; return; }
        if (p.length >= SKETCH_MAX_PTS * 2) { var c = live.c, w = live.w; finish(); var f2 = sketchFull(D); if (f2) { capped = f2; msg.textContent = SKETCH_FULL_MSG[f2]; return; } live = { c: c, w: w, p: pt.slice() }; }   // a very long line is saved in parts
      });
      sketchDraw(cv, D.s, live);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { cv.addEventListener(ev, function (e) { if (e.pointerId === pid) { pid = null; finish(); } }); });
    body.append(tools, h('div', { class: 'sketch-wrap' }, cv), msg);
    pick(sketchTool[it.id]);
    var sec = card(it, body);
    setTimeout(function () { sketchDraw(cv, D.s); }, 0);
    return sec;
  };
  window.addEventListener('resize', function () { setTimeout(sketchRedrawAll, 150); });
  /* the switch list arrives after the first draw (or the console changes it): show or hide the card and the add-list row */
  setInterval(function () { if (sketchOnNow !== null && sketchOn() !== sketchOnNow && grid && !held) { renderGrid(); if (lib && !lib.hidden) renderLibrary(); } }, 700);

  /* class jobs: every job (the default "Helper of the day" too) can be renamed, removed or re-added */
  BUILD.jobs = function (it) {
    var D = it.d, body = h('div', { class: 'body' }), ed = !!editing[it.id];
    var list = h('ul', { class: 'jobs' });
    D.jobs.forEach(function (j, idx) {
      var li = h('li');
      if (ed) {
        var n = h('input', { type: 'text', class: 'job-in' + (idx === 0 ? ' edit-first' : ''), 'aria-label': 'Job ' + (idx + 1) + ' name', placeholder: 'Job (for example Door holder)', maxlength: '40', value: j.name || '' }); n.addEventListener('input', function () { j.name = n.value; save(); });
        var w = h('input', { type: 'text', class: 'who-in', 'aria-label': 'Who has job ' + (idx + 1), placeholder: 'Who?', maxlength: '40', value: j.who || '' }); w.addEventListener('input', function () { j.who = w.value; save(); });
        li.append(n, w, iconBtn('', 'Remove job ' + (idx + 1), '✕', function () { D.jobs.splice(idx, 1); save(); rerender(it.id); }));
      } else li.append(h('span', { class: 'job-name', text: j.name || '(untitled)' }), h('span', { class: 'job-who', text: j.who || '–' }),
        h('button', { type: 'button', class: 'btn small job-pick', 'aria-label': 'Pick a student for ' + (j.name || 'this job'), text: 'Pick', onclick: function () { if (!state.roster.length) { say(it, 'Add names to your class list in Settings first.'); return; } j.who = state.roster[rnd(state.roster.length)]; save(); rerender(it.id, '.card-jobs li:nth-child(' + (idx + 1) + ') .job-pick'); } }));
      list.appendChild(li);
    });
    body.appendChild(D.jobs.length ? list : empty(ed ? 'No jobs. Add one below, or reset to the default.' : 'No class jobs yet. Press ✎ to add one.'));
    if (ed) {
      var armed = false, rb = h('button', { type: 'button', class: 'btn small ghost', text: 'Reset to default jobs', onclick: function () { if (!armed) { armed = true; rb.textContent = 'Click again to replace all jobs'; return; } D.jobs = defaultJobs(); save(); rerender(it.id); } });
      body.append(h('div', { class: 'job-tools' }, h('button', { type: 'button', class: 'btn small', text: '+ Add job', onclick: function () { D.jobs.push({ id: uid(), name: '', who: '' }); save(); rerender(it.id); var ins = $$('.card[data-id="' + it.id + '"] .job-in'); if (ins.length) ins[ins.length - 1].focus(); } }), rb));
    } else if (D.jobs.length) body.append(h('button', { type: 'button', class: 'btn small ghost', text: 'Shuffle helpers', onclick: function () { if (!state.roster.length) { say(it, 'Add names to your class list in Settings first.'); return; } var names = shuffle(state.roster); D.jobs.forEach(function (j, i) { j.who = names[i % names.length]; }); save(); rerender(it.id, '.card-jobs .btn.ghost'); say(it, D.jobs.length > names.length ? 'More jobs than students, so some names repeat.' : 'Helpers shuffled.'); } }), h('p', { class: 'hint jobs-msg', role: 'status' }));
    return card(it, body);
  };
  function say(it, m) { var c = $('.card[data-id="' + it.id + '"]', grid), e = c && $('.jobs-msg', c); if (!e && c) { e = h('p', { class: 'hint jobs-msg', role: 'status' }); $('.body', c).appendChild(e); } if (e) e.textContent = m; }

  /* links */
  BUILD.quiet = function (it) {
    var art = h('div', { class: 'wave', 'aria-hidden': 'true' });
    art.innerHTML = '<svg viewBox="0 0 200 70" preserveAspectRatio="none" focusable="false"><path d="M0 30 Q25 10 50 30 T100 30 T150 30 T200 30 V70 H0Z" fill="#ffffff" opacity=".35"/><path d="M0 42 Q25 24 50 42 T100 42 T150 42 T200 42 V70 H0Z" fill="#ffffff" opacity=".55"/><path d="M0 54 Q25 38 50 54 T100 54 T150 54 T200 54 V70 H0Z" fill="#ffffff"/></svg>';
    return card(it, h('div', { class: 'body' }, art, h('p', { class: 'quiet-text', text: 'Noise-level monitor with two parts. Units: shy vocabulary words come out while the room is quiet (Chapter 1 is Water). Fun: a glowing lava lamp that floats when it is quiet, a monkey chain that grows while it is quiet and falls when it is loud, and a balloon house that lifts into the sky as balloons are added.' }), h('a', { class: 'btn primary', href: 'quiet-water/', text: 'Open Quiet Time' })));
  };
  BUILD.pages = function (it) {
    return card(it, h('div', { class: 'body' }, h('ul', { class: 'links' },
      h('li', null, h('a', { href: 'countdown/', text: 'Countdown' }), h('span', { text: 'last day of school and breaks' })),
      h('li', null, h('a', { href: 'quiet-water/', text: 'Quiet Time' }), h('span', { text: 'Units and Fun, a classroom noise monitor' })),
      h('li', null, h('a', { href: 'classroom-tools/', text: 'Tools' }), h('span', { text: 'base-ten blocks, fractions, number line, ten-frame, 100 chart, scoreboard, x-y grid, spinning wheel, dice, document, whiteboard' })),
      h('li', null, h('a', { href: 'games/', text: 'Games' }), h('span', { 'data-ma-game-list': '', text: "Matching, Password, Word Guess, Word Scramble, Sandy's Slice Shop, Tug-of-War Math, Cactus Garden, Hour Hand Heights and Lily Pad Leap" })),
      h('li', null, h('a', { href: 'settings/', text: 'Settings' }), h('span', { text: 'themes and more' })))));
  };

  TOOL_WIDGETS.forEach(function (w) {
    BUILD[w[0]] = function (it) {
      var t = TI[w[1]] || { title: TYPES[w[0]].title, href: 'classroom-tools/' + w[1] + '/', svg: '' }, ico = h('span', { class: 'tool-ico', 'aria-hidden': 'true' });
      ico.innerHTML = t.svg || '';
      var name = titleOf(it), a = h('a', { class: 'tool-tile', href: t.href, 'aria-label': 'Open ' + name }, ico, h('strong', { text: name }), h('span', { class: 'go', 'aria-hidden': 'true', text: 'Open →' }));
      return card(it, h('div', { class: 'body' }, a));
    };
  });
  /* her own link: name with textContent only, the address checked again, opens in a new tab with no opener and no referrer */
  BUILD.link = function (it) {
    var name = titleOf(it), cu = checkUrl(it.d && it.d.url), host = '';
    if (!cu.url) return card(it, h('div', { class: 'body' }, h('p', { class: 'hint', text: 'This link can’t be opened. Rename it or remove it in Edit dashboard.' })));
    try { host = new URL(cu.url).hostname.replace(/^www\./, ''); } catch (e) { host = ''; }
    var a = h('a', { class: 'tool-tile link-tile', href: cu.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Open ' + name + ' in a new tab' },
      h('span', { class: 'tool-ico link-ico', 'aria-hidden': 'true', text: '🔗' }), h('strong', { text: name }), h('span', { class: 'link-host', text: host }), h('span', { class: 'go', 'aria-hidden': 'true', text: 'Open ↗' }));
    return card(it, h('div', { class: 'body' }, a));
  };

  /* school lunch (MealViewer; same add/remove/size/present chrome as the other cards) */
  BUILD.lunch = function (it) {
    var body = h('div', { class: 'body lunch' }, h('p', { class: 'hint lunch-loading', text: 'Loading today’s lunch…' }));
    var c = card(it, body); setTimeout(function () { loadLunch(false); }, 0); return c;
  };
  function setLunchTitle(title) {
    $$('.card-lunch h2[id]', grid).forEach(function (el) { el.textContent = title; });
  }
  function lunchList(names) {

    var e = h('ul', { class: 'lunch-list lunch-n' + (names && names.length ? names.length : 0) });
    (names || []).forEach(function (n) {
      var temp = L.tempOf(n), label = temp === 'cold' ? 'Cold' : 'Hot';
      var ico = h('span', { class: 'lunch-temp lunch-temp-' + temp, 'aria-label': label, title: label });
      ico.innerHTML = temp === 'cold' ? L.iconCold() : L.iconHot();
      e.appendChild(h('li', { class: 'lunch-item' }, ico, h('span', { class: 'lunch-name', text: n })));
    });
    return e;
  }
  function lunchCredit(res) {
    var href = (res && res.page) || (L.page && L.page()) || L.PAGE;
    var text = (res && res.credit) || (L.credit && L.credit()) || L.CREDIT;
    return h('p', { class: 'lunch-credit' }, h('a', { href: href, target: '_blank', rel: 'noopener noreferrer', text: text }));
  }
  function lunchEmptyMessage(res) {
    if (res && res.status === 'no-school') return 'No school';
    if (res && res.status === 'not-posted') return 'Menu not posted yet';
    return 'No school lunch today';
  }
  function paintLunch(res) {
    $$('.card-lunch .body', grid).forEach(function (body) {
      body.textContent = '';
      if (!res || !res.ok) {
        body.append(
          h('p', { class: 'lunch-fail', role: 'status', text: 'Can’t load the lunch menu right now.' }),
          h('button', { type: 'button', class: 'btn small', text: 'Try again', onclick: function () { loadLunch(true); } }),
          lunchCredit(res)
        );
        return;
      }
      var todayMains = res.lunch ? L.mains(res.lunch.items) : [];
      var nextMains = (!todayMains.length && res.next) ? L.mains(res.next.items) : [];
      setLunchTitle(nextMains.length ? "Next school day's lunch" : "Today's Lunch");
      if (todayMains.length) {
        body.append(lunchList(todayMains));
      } else {
        body.append(h('p', { class: 'lunch-status', role: 'status', text: lunchEmptyMessage(res) }));
        if (nextMains.length) body.append(lunchList(nextMains));
      }
      body.append(lunchCredit(res));
    });
  }
  var lunchBusy = false, lunchGen = 0;
  function loadLunch(force) {
    if (!$('.card-lunch', grid) || !L) return;
    var gen = ++lunchGen; lunchBusy = true;
    L.get({ force: force }).then(function (r) {
      if (gen !== lunchGen) return;
      lunchBusy = false;
      if (r && r.district && D && r.district !== D.id()) return;
      paintLunch(r);
    });
  }
  function maybeRefreshLunch() {
    if (!$('.card-lunch', grid) || !L) return;
    if (L.cachedAge() >= L.TTL || (L.cachedDate() && L.cachedDate() !== L.todayISO())) loadLunch(false);
  }
  function onDistrictChange() { updateCountdowns(); loadLunch(true); }
  document.addEventListener('ma:district', onDistrictChange);
  window.addEventListener('storage', function (e) { if (e.key === 'ma:settings:v1') onDistrictChange(); });

  /* weather (optional outside request) */
  /* Today's weather: no card any more. It shows as a small item to the right of the "Good morning…" greeting in the Date & clock header,
     or, on a board without that header (the homepage preview), in the slim row above the board (#dashTop). The layout keeps its weather
     entry, so saved boards and named layouts that had the old weather card keep weather (now inline) and leave no empty hole; a board
     without it shows no weather and makes no weather request. Same data source and settings (js/weather.js). */
  var WX_SWITCH = 'widget-weather', wxAllowedNow = null;
  /* console switch widget-weather: 'off' (Off or Coming soon: hidden), 'locked' (not in this account's plan: a small Premium button, no
     weather request), or 'on'. Tiers come from the console, never from here. */
  function wxAllowed() {
    var S = window.MASwitches;
    if (S && typeof S.isOff === 'function' && (S.isOff(WX_SWITCH) || (typeof S.isSoon === 'function' && S.isSoon(WX_SWITCH)))) return 'off';
    if (window.MAFeatures && typeof MAFeatures.locked === 'function' && MAFeatures.locked(WX_SWITCH)) return 'locked';
    return 'on';
  }
  function wxEntry() { return state.layout.filter(function (x) { return x && x.type === 'weather'; })[0] || null; }
  function syncDashTop() {
    var top = $('#dashTop'); if (!top) return;
    top.hidden = !Array.prototype.some.call(top.children, function (c) { return !c.hidden && c.childNodes.length > 0; });
  }
  /* the slim row above the board (#dashTop): the page may not carry it (the real index.html does not), so make it just before the board */
  function ensureDashTop() {
    var top = $('#dashTop');
    if (!top && grid && grid.parentNode) { top = h('div', { class: 'dash-top', id: 'dashTop' }); top.hidden = true; grid.parentNode.insertBefore(top, grid); }
    return top;
  }
  function placeWeather() {
    var old = $('#wxInline'); if (old) old.remove();
    wxAllowedNow = wxAllowed();
    var it = !held && wxEntry(), top = $('#dashTop');
    if (it) top = ensureDashTop();   // the page may not carry the row (older index.html): make it
    if (it && wxAllowedNow !== 'off') {
      var row = $('.card-header .greet-row', grid), host = row;
      if (!host && top) { host = $('#dashTopWx', top); if (!host) { host = h('div', { class: 'dash-top-wx', id: 'dashTopWx' }); top.insertBefore(host, top.firstChild); } }
      if (host) {
        var el = h('div', { class: 'wx-inline' + (row ? '' : ' wx-inline-top'), id: 'wxInline', role: 'group', 'aria-label': "Today's weather", 'data-id': it.id }, h('div', { class: 'wxi-body' }, h('span', { class: 'wxi-loading', text: 'Loading weather…' })));
        if (wxAllowedNow === 'locked') { $('.wxi-body', el).textContent = ''; $('.wxi-body', el).appendChild(h('button', { type: 'button', class: 'btn small ghost wxi-locked', onclick: function () { blk(WX_SWITCH, true); } }, h('span', { 'aria-hidden': 'true', text: '⛅ ' }), 'Weather (Premium)')); }
        if (layoutEdit) el.appendChild(h('button', { type: 'button', class: 'btn small ghost wxi-remove', 'aria-label': "Remove Today's weather", title: "Remove Today's weather", onclick: function () { removeInst(it.id); } }, h('span', { 'aria-hidden': 'true', text: '✕' }), ' Remove'));
        host.appendChild(el);
        if (wxAllowedNow === 'on') setTimeout(function () { loadWeather(false); }, 0);
      }
    }
    syncDashTop();
  }
  /* Chalkboard's original weather icons (images/weather/, see its README) for the weather kinds js/weather.js reports (NWS or Open-Meteo) */
  var WX_ART = { sun: 'sunny', moon: 'night-clear', partly: 'partly-cloudy', cloud: 'cloudy', fog: 'fog', drizzle: 'rain', rain: 'rain', snow: 'snow', storm: 'storm' };
  function wxArt(d) { if (d && /wind|breez|gust/i.test(d.label || '')) return 'windy'; return (d && WX_ART[d.icon]) || ''; }
  function paintInlineWeather(res) {   // the same class names as the old card (wx-icon, wx-temp, wx-label, wx-high, wx-meta), sized small in css/site.css
    var el = $('#wxInline'), body = el && $('.wxi-body', el); if (!body || $('.wxi-locked', body)) return;
    body.textContent = ''; el.classList.toggle('wxi-is-fail', !(res && res.ok)); el.removeAttribute('title');
    if (!res || !res.ok) {
      body.append(h('span', { class: 'wx-fail', role: 'status', text: 'Weather unavailable' }), h('button', { type: 'button', class: 'btn small wxi-retry', text: 'Try again', onclick: function () { loadWeather(true); } }));
      return;
    }
    var d = W.describe(res.code, res.isDay), ico = h('span', { class: 'wx-icon', 'data-icon': d.icon, 'aria-hidden': 'true' }), art = wxArt(d);
    if (art) { ico.setAttribute('data-art', art); ico.appendChild(h('img', { src: 'images/weather/weather-' + art + '.svg', alt: '', width: '64', height: '64', decoding: 'async' })); }
    else ico.innerHTML = W.svg(d.icon);   // no matching icon (e.g. partly cloudy at night): the built-in one
    var t = Math.round(res.temp), hi = Math.round(res.high), when = W.PLACE.name + ' · ' + (res.stale ? 'last updated ' : 'updated ') + wxTime(res.at);
    el.title = when;
    body.append(ico,
      h('span', { class: 'wx-temp', 'aria-label': 'Now ' + t + ' degrees Fahrenheit', text: t + '°F' }),
      h('span', { class: 'wx-label', text: d.label }),
      h('span', { class: 'wx-high', text: (typeof W.highLabel === 'function' ? W.highLabel(res) : 'Today’s high') + ' ' + hi + '°F' }),
      h('span', { class: 'wx-meta sr', text: when }),
      h('button', { type: 'button', class: 'icon-btn wx-refresh', 'aria-label': 'Refresh weather', title: 'Refresh weather', text: '⟳', onclick: function () { loadWeather(true); } }));
  }
  function wxTime(ms) { var d = new Date(ms), hr = d.getHours(), mi = d.getMinutes(); return (hr % 12 || 12) + ':' + (mi < 10 ? '0' : '') + mi + ' ' + (hr < 12 ? 'AM' : 'PM'); }
  function paintWeather(res) {
    $$('.card-weather .body', grid).forEach(function (body) {
      body.textContent = '';
      if (!res || !res.ok) {
        body.append(h('p', { class: 'wx-fail', role: 'status', text: 'Weather unavailable' }), h('p', { class: 'hint', text: 'Can’t reach the weather service right now.' }), h('button', { type: 'button', class: 'btn small', text: 'Try again', onclick: function () { loadWeather(true); } }));
        return;
      }
      var d = W.describe(res.code, res.isDay), ico = h('div', { class: 'wx-icon', 'data-icon': d.icon }); ico.innerHTML = W.svg(d.icon);
      body.append(
        h('div', { class: 'wx-main' }, ico, h('div', { class: 'wx-text' }, h('p', { class: 'wx-temp', 'aria-label': 'Now ' + Math.round(res.temp) + ' degrees Fahrenheit', text: Math.round(res.temp) + '°F' }), h('p', { class: 'wx-label', text: d.label }))),
        h('p', { class: 'wx-high', text: (typeof W.highLabel === 'function' ? W.highLabel(res) : 'Today’s high') + ' ' + Math.round(res.high) + '°F' }),
        h('p', { class: 'wx-meta' }, W.PLACE.name + ' · ' + (res.stale ? 'last updated ' : 'updated ') + wxTime(res.at) + ' ', h('button', { type: 'button', class: 'icon-btn wx-refresh', 'aria-label': 'Refresh weather', title: 'Refresh weather', text: '⟳', onclick: function () { loadWeather(true); } })));
    });
  }
  var wxBusy = false;
  function loadWeather(force) {
    var wi = $('#wxInline'), wiOn = !!wi && !$('.wxi-locked', wi);
    if ((!$('.card-weather', grid) && !wiOn) || wxBusy) return; wxBusy = true;
    W.get({ force: force }).then(function (r) { wxBusy = false; paintWeather(r); paintInlineWeather(r); });
  }
  function maybeRefreshWeather() { if (($('.card-weather', grid) || (wxAllowedNow === 'on' && $('#wxInline'))) && W.cachedAge() >= W.TTL) loadWeather(false); }

  function build(it) { return BUILD[it.type](it); }
  function afterRender() { tickClock(); updateTimers(); fitFocusAll(); fitSoon(); if (layoutEdit) renderLayouts(); else if (typeof renderSwitcher === 'function' && layoutsStore) renderSwitcher(); }
  /* Held placeholder: as tall as the teacher default board that replaces it, so the footer does not jump when the board appears. The heights are
     the measured board heights (default board, weather inline so no weather card; Judge re-measured the rows up to 1280 wide on Dec 12, the wider rows are not changed yet) at a few window widths AND heights (from 1000px wide the cards grow with the window height
     too), and the placeholder interpolates between them in both directions, so it changes smoothly (no step except the ones the real board
     has where its columns change, at 640 and 1000). In px on purpose: the root font size grows with the window (clamp on html), and so do the cards. */
  var HOLD_VH = [700, 800, 900, 1080];
  var HOLD_H = [[320, [982, 982, 982, 982]], [390, [888, 888, 888, 888]], [480, [882, 882, 882, 882]], [639, [863, 863, 863, 863]],
    [640, [733, 733, 733, 733]], [768, [690, 690, 690, 712]], [999, [730, 739, 764, 801]], [1000, [760, 768, 789, 801]], [1280, [822, 838, 852, 926]],
    [1600, [897, 952, 978, 1021]], [1920, [944, 965, 1042, 1085]], [2560, [1131, 1154, 1178, 1197]]];
  function lerpRow(vals, H) {
    var t = HOLD_VH;
    if (H <= t[0]) return vals[0];
    for (var i = 1; i < t.length; i++) if (H <= t[i]) return vals[i - 1] + (vals[i] - vals[i - 1]) * (H - t[i - 1]) / (t[i] - t[i - 1]);
    return vals[vals.length - 1];
  }
  function holdMinHeight() {
    var w = window.innerWidth || 1280, H = window.innerHeight || 800, t = HOLD_H;
    if (w <= t[0][0]) return Math.round(lerpRow(t[0][1], H)) + 'px';
    for (var i = 1; i < t.length; i++) {
      if (w <= t[i][0]) { var a = t[i - 1], b = t[i], ha = lerpRow(a[1], H), hb = lerpRow(b[1], H); return Math.round(ha + (hb - ha) * (w - a[0]) / (b[0] - a[0])) + 'px'; }
    }
    return Math.round(lerpRow(t[t.length - 1][1], H)) + 'px';
  }
  function renderGrid() {
    grid.textContent = ''; grid.classList.toggle('layout-edit', layoutEdit);
    syncPreview();
    if (held) {   // calm placeholder while a remembered sign-in is checked: same height as the board, no cards, no layout jump
      grid.appendChild(h('div', { class: 'empty-board board-hold', role: 'status', 'aria-live': 'polite', style: 'min-height:' + holdMinHeight() + ';display:flex;align-items:center;justify-content:center' }, h('p', { text: 'Loading your dashboard…' })));
      placeWeather(); afterRender(); return;
    }
    sketchOnNow = sketchOn();
    var cards = state.layout.filter(function (it) { return it.type !== 'weather' && (it.type !== 'sketch' || sketchOnNow); });   // weather shows inline (placeWeather), never as a card; the Drawing board only while its switch is on
    cards.forEach(function (it) { grid.appendChild(build(it)); });
    placeWeather();
    if (!cards.length) grid.appendChild(h('div', { class: 'empty-board' }, h('p', { text: 'Your dashboard is empty.' }), h('button', { type: 'button', class: 'btn primary', text: 'Add widgets', onclick: function () { setLayoutEdit(true); $('#addBtn').click(); } })));
    afterRender();
  }

  /* ---------- edit dashboard: library, erase content, sample content ---------- */
  var editBar = $('#editBar'), lib = $('#library'), editBtn = $('#editBtn');
  function setLayoutEdit(on) {
    if (on && blk('edit-dashboard-layout', true)) return;
    layoutEdit = on; editBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); editBtn.textContent = on ? 'Done editing' : 'Edit dashboard';
    editBar.hidden = !on; if (!on) { closeShortcutMenu(false); lib.hidden = true; $('#addBtn').setAttribute('aria-expanded', 'false'); }
    document.body.classList.toggle('editing-layout', on); renderGrid(); announce(on ? 'Edit mode on. Use the handles to drag or the arrow keys to reorder widgets.' : 'Edit mode off');
    if (on) { renderLayouts(); var a = $('#addBtn'); if (a) a.focus(); }
  }
  editBtn.setAttribute('data-ma-edit', 'edit-dashboard-layout');
  editBtn.addEventListener('click', function () { setLayoutEdit(!layoutEdit); });
  $('#editDone').addEventListener('click', function () { setLayoutEdit(false); editBtn.focus(); });
  $('#addBtn').addEventListener('click', function () { var o = lib.hidden; if (!o) closeShortcutMenu(false); lib.hidden = !o; this.setAttribute('aria-expanded', o ? 'true' : 'false'); if (o) { renderLibrary(); var f = $('.lib-add:not([disabled])', lib); if (f) f.focus(); } });
  $('#libClose').addEventListener('click', function () { closeShortcutMenu(false); lib.hidden = true; $('#addBtn').setAttribute('aria-expanded', 'false'); $('#addBtn').focus(); });
  lib.addEventListener('keydown', function (e) { if (e.key === 'Escape') { lib.hidden = true; $('#addBtn').setAttribute('aria-expanded', 'false'); $('#addBtn').focus(); } });
  function renderLibrary() {
    var list = $('#libList'); list.textContent = '';
    LIB_ORDER.forEach(function (type) {
      if (type === 'shortcut') {
        var desc = customOn() ? 'A big button on your dashboard that opens one of our tools, the Games page, or a website you choose.' : 'A big button on your dashboard that opens one of our tools or the Games page.';
        list.appendChild(h('li', { class: 'lib-item lib-shortcut', 'data-type': 'shortcut' }, h('span', { class: 'lib-ic', 'aria-hidden': 'true', text: '⭐' }), h('div', { class: 'lib-txt' }, h('strong', { text: 'Add a shortcut' }), h('span', { text: desc })),
          h('button', { type: 'button', class: 'btn small lib-add primary', id: 'scOpen', 'aria-label': 'Add a shortcut', 'aria-haspopup': 'dialog', text: '+ Add', onclick: function () { openShortcutMenu(this); } })));
        return;
      }
      if (type === 'sketch' && !sketchOn()) return;   // Drawing board switch Off (or Coming soon / locked): not in the add list
      var T = TYPES[type], count = state.layout.filter(function (x) { return x.type === type; }).length, blocked = T.single && count > 0;
      var add = h('button', { type: 'button', class: 'btn small lib-add' + (blocked ? '' : ' primary'), 'aria-label': blocked ? null : 'Add ' + T.title, disabled: blocked, text: blocked ? 'On dashboard ✓' : '+ Add', onclick: function () { addType(type); } });
      list.appendChild(h('li', { class: 'lib-item', 'data-type': type }, h('span', { class: 'lib-ic', 'aria-hidden': 'true', text: T.icon }), h('div', { class: 'lib-txt' }, h('strong', { text: T.title }), h('span', { text: T.desc })), add));
    });
  }
  function note(m) { $('#editNote').textContent = m; }

  /* ---------- the "Add a shortcut" menu (also used to rename a shortcut) ----------
     A small dialog inside the library panel, so the Premium and Off marks on the built-in tiles still apply.
     Keyboard: Tab stays inside, Up / Down move between choices, Esc closes and focus goes back to the button that opened it. Every button is 44px or taller. */
  var scMenu = null, scOpener = null, scView = '', scRenameId = '';
  function scFocusables() { return scMenu ? $$('button:not([disabled]), input, [href]', scMenu).filter(function (e) { return !e.closest('[hidden]') && e.offsetParent !== null; }) : []; }
  function scKey(e) {
    if (!scMenu || scMenu.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeShortcutMenu(true); return; }
    var f = scFocusables(), i = f.indexOf(document.activeElement);
    if (e.key === 'Tab' && f.length) {
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
      return;
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && document.activeElement && document.activeElement.tagName === 'BUTTON' && f.length) {
      e.preventDefault(); var n = (i + (e.key === 'ArrowDown' ? 1 : -1) + f.length) % f.length; f[n].focus();
    }
  }
  function closeShortcutMenu(restore) {
    if (!scMenu) return;
    scMenu.remove(); scMenu = null; scView = ''; document.removeEventListener('keydown', scKey, true); document.body.classList.remove('sc-open');
    var o = scOpener; scOpener = null;
    if (restore) {
      if (o && !document.body.contains(o)) o = scRenameId ? $('.card[data-id="' + scRenameId + '"] .rename-btn') : $('#scOpen');
      if (o) try { o.focus(); } catch (e) {}
    }
    scRenameId = '';
  }
  function scShell(titleText, inBody) {
    if (scMenu) scMenu.remove();
    var box = h('div', { class: 'confirm-box sc-box', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'scTitle' }, h('h2', { id: 'scTitle', text: titleText }), h('div', { class: 'sc-body', id: 'scBody' }), h('div', { class: 'btn-row sc-foot', id: 'scFoot' }));
    scMenu = h('div', { class: 'confirm-scrim sc-scrim', id: 'scMenu', onclick: function (e) { if (e.target === scMenu) closeShortcutMenu(true); } }, box);
    (inBody || !lib || lib.hidden ? document.body : lib).appendChild(scMenu); document.body.classList.add('sc-open');   // inside the library so the Premium / Off marks reach the built-ins; Rename opens on the page itself
    document.removeEventListener('keydown', scKey, true); document.addEventListener('keydown', scKey, true);
    return { body: $('#scBody', scMenu), foot: $('#scFoot', scMenu), title: $('#scTitle', scMenu) };
  }
  function scFootButtons(foot, back) {
    foot.textContent = '';
    if (back) foot.appendChild(h('button', { type: 'button', class: 'btn', id: 'scBack', text: 'Back', onclick: function () { scShowHome(); } }));
    foot.appendChild(h('button', { type: 'button', class: 'btn', id: 'scClose', text: 'Close', onclick: function () { closeShortcutMenu(true); } }));
  }
  function openShortcutMenu(opener) {
    if (blk('edit-dashboard-layout', true)) return;
    scOpener = opener || $('#scOpen'); scRenameId = '';
    if (customOn()) scShowHome(); else scShowBuiltIns(false);
  }
  function scShowHome() {
    var s = scShell('Add a shortcut'); scView = 'home';
    s.body.append(h('p', { class: 'sc-lead', text: 'What would you like to add?' }),
      h('div', { class: 'sc-choices' },
        h('button', { type: 'button', class: 'sc-choice', id: 'scPickBuiltIn', onclick: function () { scShowBuiltIns(true); } }, h('span', { class: 'sc-choice-ic', 'aria-hidden': 'true', text: '🧰' }), h('span', { class: 'sc-choice-txt' }, h('strong', { text: 'Pick one of our shortcuts' }), h('span', { text: 'Our classroom tools and the Games page' }))),
        h('button', { type: 'button', class: 'sc-choice', id: 'scPickCustom', onclick: function () { scShowCustom(); } }, h('span', { class: 'sc-choice-ic', 'aria-hidden': 'true', text: '🔗' }), h('span', { class: 'sc-choice-txt' }, h('strong', { text: 'Add your own link' }), h('span', { text: 'A website you use with your class' })))));
    scFootButtons(s.foot, false); $('#scPickBuiltIn').focus();
  }
  function scShowBuiltIns(back) {
    var s = scShell('Add a shortcut'); scView = 'builtin';
    var ul = h('ul', { class: 'lib-list sc-list', id: 'scList', 'aria-label': 'Our shortcuts' });
    SHORTCUT_TYPES.forEach(function (type) {
      var T = TYPES[type], on = state.layout.some(function (x) { return x.type === type; });
      var add = h('button', { type: 'button', class: 'btn small lib-add' + (on ? '' : ' primary'), 'aria-label': on ? T.title + ' is already on your dashboard' : 'Add ' + T.title, disabled: on, text: on ? 'Added ✓' : '+ Add', onclick: function () { closeShortcutMenu(false); addType(type); } });
      ul.appendChild(h('li', { class: 'lib-item', 'data-type': type }, h('span', { class: 'lib-ic', 'aria-hidden': 'true', text: T.icon }), h('div', { class: 'lib-txt' }, h('strong', { text: T.title })), add));
    });
    s.body.append(h('p', { class: 'sc-lead', text: 'Pick a shortcut for your dashboard.' }), ul);
    scFootButtons(s.foot, back);
    var f = $('.lib-add:not([disabled])', ul) || $('#scClose', scMenu); if (f) f.focus();
  }
  function scForm(s, opts) {
    var err = h('p', { class: 'sc-err', id: 'scErr', role: 'alert', hidden: true });
    var name = h('input', { type: 'text', id: 'scName', maxlength: String(SC_NAME_MAX), autocomplete: 'off', placeholder: opts.namePh || '', 'aria-describedby': 'scErr' });
    name.value = opts.name || '';
    var form = h('form', { class: 'sc-form', id: 'scForm', novalidate: true }, h('label', { for: 'scName', text: opts.nameLabel }), name);
    var url = null;
    if (opts.url) {
      url = h('input', { type: 'text', id: 'scUrl', inputmode: 'url', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'https://', 'aria-describedby': 'scUrlHint scErr' });
      form.append(h('label', { for: 'scUrl', text: 'Web address' }), url, h('p', { class: 'sc-hint', id: 'scUrlHint', text: 'It opens in a new tab.' }));
    }
    if (opts.hint) form.appendChild(h('p', { class: 'sc-hint', text: opts.hint }));
    form.append(err, h('div', { class: 'btn-row' }, h('button', { type: 'submit', class: 'btn primary', id: 'scSave', text: opts.save })));
    function showErr(m, field) { err.textContent = m; err.hidden = false; [name, url].forEach(function (x) { if (x) x.removeAttribute('aria-invalid'); }); if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); } }
    form.addEventListener('submit', function (e) { e.preventDefault(); opts.submit(name, url, showErr); });
    s.body.appendChild(form); name.focus();
  }
  function scShowCustom() {
    if (!customOn()) { scShowBuiltIns(false); return; }
    var s = scShell('Add your own link'); scView = 'custom';
    scForm(s, { nameLabel: 'Name on the button', namePh: 'e.g. Class library', url: true, save: 'Add link', submit: function (name, url, showErr) {
      var n = cleanName(name.value); if (!n) return showErr('Please give your link a name.', name);
      var cu = checkUrl(url.value); if (!cu.url) return showErr(URL_ERRORS[cu.error] || URL_ERRORS.bad, url);
      if (!customOn()) return showErr('Adding your own links is turned off for now.', null);
      if (state.layout.length >= 40) return showErr('Your dashboard is full. Remove a widget to add another.', null);
      closeShortcutMenu(false); addType('link', { name: n, url: cu.url });
    } });
    scFootButtons(s.foot, true);
  }
  function openRename(id, opener) {
    if (blk('edit-dashboard-layout', true)) return;
    var it = inst(id); if (!it || !isShortcut(it.type)) return;
    var orig = TYPES[it.type].title, isLink = it.type === 'link';
    scOpener = opener || null; scRenameId = id;
    var s = scShell('Rename shortcut', true); scView = 'rename';
    scForm(s, { nameLabel: 'Shortcut name', name: (it.d && it.d.name) || '', namePh: isLink ? '' : orig, save: 'Save name',
      hint: isLink ? '' : 'Leave it empty to use the original name, ' + orig + '.', submit: function (name, url, showErr) {
        var n = cleanName(name.value);
        if (isLink && !n) return showErr('Please give your link a name.', name);
        var cur = inst(id); if (!cur) { closeShortcutMenu(true); return; }
        if (isLink) cur.d.name = n; else cur.d = n && n !== orig ? { name: n } : {};
        save(); renderGrid(); renderLibrary(); closeShortcutMenu(true);
        announce('Shortcut renamed to ' + titleOf(cur)); toast('Renamed to ' + titleOf(cur) + '.');
      } });
    scFootButtons(s.foot, false);
    $('#scClose', scMenu).textContent = 'Cancel';
  }

  /* ---------- Erase content: wipe what was typed, keep widgets, order, sizes, theme and settings ---------- */
  function eraseContent() {
    var snap = clone(state), snapCd = C.loadUser();
    state.layout.forEach(function (it) {
      var d = it.d;
      if (it.type === 'focus') d.text = '';
      if (it.type === 'agenda') d.items = [];
      if (it.type === 'notes') { d.message = ''; d.notes = []; }
      if (it.type === 'jobs') d.jobs.forEach(function (j) { j.who = ''; });
      if (it.type === 'timer') { d.running = false; d.done = false; d.endAt = 0; d.rem = d.mins * 60000; }
      if (it.type === 'countdown') d.items = ['last', 'next'];
      if (it.type === 'sketch') d.s = [];
    });
    state.used = []; state.last = '';
    var cu = C.loadUser(); cu.custom = []; C.saveUser(cu);
    editing = {}; saveNow(); renderGrid(); renderLibrary(); updateTimers(); note('All widget content erased. Your widgets stay.');
    toast('Content erased. Your widgets stay.', function () { state = normalize(snap); C.saveUser(snapCd); editing = {}; saveNow(); renderGrid(); renderLibrary(); updateTimers(); note('Erase undone.'); });
  }
  $('#eraseBtn').addEventListener('click', function () {
    var opener = this, old = $('#eraseConfirm'); if (old) old.remove();
    function close() { scrim.remove(); document.removeEventListener('keydown', onKey, true); try { opener.focus(); } catch (e) {} }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    var go = h('button', { type: 'button', class: 'btn primary danger-btn', id: 'eraseYes', text: 'Erase content', onclick: function () { close(); eraseContent(); } });
    var scrim = h('div', { class: 'confirm-scrim', id: 'eraseConfirm' }, h('div', { class: 'confirm-box', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'eraseT', 'aria-describedby': 'eraseD' },
      h('h2', { id: 'eraseT', text: 'Clear all widget content?' }),
      h('p', { id: 'eraseD', text: 'Your widgets stay. This erases what you typed or picked: the message board, sticky notes, focus, schedule, helpers picked for jobs, the timer and your own countdowns. Your class list, layout and settings are kept. You can undo it right after.' }),
      h('div', { class: 'btn-row' }, go, h('button', { type: 'button', class: 'btn', id: 'eraseNo', text: 'Cancel', onclick: close }))));
    document.body.appendChild(scrim); document.addEventListener('keydown', onKey, true); $('#eraseNo').focus();
  });

  /* optional demo content, clearly labelled, for empty widgets only */
  $('#sampleBtn').addEventListener('click', function () {
    var snap = clone(state), n = 0;
    state.layout.forEach(function (it) {
      var d = it.d;
      if (it.type === 'focus' && !d.text) { d.text = 'Sample: I can explain why water matters to people, plants and animals.'; n++; }
      if (it.type === 'agenda' && !d.items.length) { d.items = [['8:30', 'Morning meeting'], ['9:00', 'Reading'], ['10:15', 'Math'], ['11:30', 'Lunch and recess'], ['12:30', 'Science: our water unit'], ['2:15', 'Pack up']].map(function (a) { return { id: uid(), time: a[0], text: a[1], done: false }; }); n++; }
      if (it.type === 'notes' && !d.message && !d.notes.length) { d.message = 'Sample message: Remember your water bottle today!'; d.notes = [{ id: uid(), text: 'Sample note: library books are due Friday.', color: 'yellow' }]; n++; }
      if (it.type === 'jobs' && !d.jobs.length) { d.jobs = ['Line leader', 'Door holder', 'Paper passer'].map(function (x) { return { id: uid(), name: x, who: '' }; }); n++; }
    });
    if (!state.roster.length && state.layout.some(function (x) { return x.type === 'jobs'; })) { state.roster = 'Student A,Student B,Student C,Student D,Student E,Student F'.split(','); pushRoster(); n++; }
    saveNow(); renderGrid(); note(n ? 'Sample content added to empty widgets.' : 'Nothing to fill: every widget already has content.');
    if (n) toast('Added sample content.', function () { state = normalize(snap); saveNow(); renderGrid(); });
  });


  /* ---------- saved dashboard layouts (arrangement only; saved to the account when signed in) ---------- */
  var LAYOUTS_KEY = 'ma:layouts:v1', LAYOUTS_MAX = 12, LAYOUTS_NAME_MAX = 30, layoutsRenaming = '';
  function layoutSig(arr) {
    return sanitizeLayout(arr).map(function (it) { return it.type + ':' + it.size; }).join('|');
  }
  function cleanSavedLayout(L) {
    if (!L || typeof L !== 'object') return null;
    var name = String(L.name || '').replace(/\s+/g, ' ').trim().slice(0, LAYOUTS_NAME_MAX);
    if (!name) return null;
    var id = typeof L.id === 'string' && /^[a-z0-9]{3,24}$/i.test(L.id) ? L.id : uid();
    return { id: id, name: name, items: sanitizeLayout(L.items) };
  }
  function loadLayoutsStore() {
    try {
      var raw = JSON.parse(localStorage.getItem(LAYOUTS_KEY) || 'null');
      if (!raw || raw.v !== 1 || !Array.isArray(raw.layouts)) return { v: 1, layouts: [], active: '' };
      var layouts = raw.layouts.slice(0, LAYOUTS_MAX).map(cleanSavedLayout).filter(Boolean);
      var active = typeof raw.active === 'string' ? raw.active : '';
      if (active && !layouts.some(function (L) { return L.id === active; })) active = '';
      return { v: 1, layouts: layouts, active: active };
    } catch (e) { return { v: 1, layouts: [], active: '' }; }
  }
  /* true when the list was written, false when the browser refused (storage full or blocked) */
  function saveLayoutsStore() {
    var ok = true;
    try { localStorage.setItem(LAYOUTS_KEY, JSON.stringify({ v: 1, layouts: layoutsStore.layouts, active: layoutsStore.active })); } catch (e) { ok = false; }
    layoutsRaw = layoutsRawNow();
    return ok;
  }
  var LAYOUTS_FULL = 'That layout could not be saved because your browser storage is full. Try clearing a drawing or deleting an old layout, then save again.';
  function layoutsFull(msg) { msg = msg || LAYOUTS_FULL; note(msg); toast(msg); announce(msg); return msg; }
  /* the saved-layouts value as stored, to notice when sync (signed in) brings a new list without an event in this tab */
  function layoutsRawNow() { try { return localStorage.getItem(LAYOUTS_KEY); } catch (e) { return null; } }
  var layoutsRaw = layoutsRawNow();
  var layoutsStore = loadLayoutsStore();
  function activeSavedLayout() { return layoutsStore.layouts.filter(function (L) { return L.id === layoutsStore.active; })[0] || null; }
  function layoutsDirty() { var L = activeSavedLayout(); return !!(L && layoutSig(state.layout) !== layoutSig(L.items)); }
  function snapshotLayoutItems() { return clone(state.layout).map(function (it) { return { id: it.id, type: it.type, size: it.size, d: it.d }; }); }
  function cleanLayoutName(name) { return String(name || '').replace(/\s+/g, ' ').trim().slice(0, LAYOUTS_NAME_MAX); }

  function saveLayoutAs(name) {
    name = cleanLayoutName(name);
    if (!name) return 'Type a name for this layout, up to 30 characters.';
    if (layoutsStore.layouts.length >= LAYOUTS_MAX) return 'You already have ' + LAYOUTS_MAX + ' layouts, the maximum. Delete one to save another.';
    var L = { id: uid(), name: name, items: snapshotLayoutItems() }, prevActive = layoutsStore.active;
    layoutsStore.layouts.push(L);
    layoutsStore.active = L.id;
    if (!saveLayoutsStore()) { layoutsStore.layouts.pop(); layoutsStore.active = prevActive; return layoutsFull(); }   // nothing was saved: take it back out
    layoutsRenaming = '';
    renderLayouts();
    announce('Saved layout ' + name);
    note('Saved “' + name + '.”');
    return '';
  }
  function saveLayoutChanges() {
    var L = activeSavedLayout(); if (!L) return;
    var oldItems = L.items;
    L.items = snapshotLayoutItems();
    if (!saveLayoutsStore()) { L.items = oldItems; layoutsFull('Your changes to “' + L.name + '” could not be saved because your browser storage is full. Try clearing a drawing or deleting an old layout, then save again.'); return; }
    renderLayouts();
    announce('Saved changes to ' + L.name);
    note('Saved changes to “' + L.name + '.”');
  }
  function applySavedLayout(L, chipToast) {
    if (!L) return;
    state.layout = sanitizeLayout(clone(L.items));
    layoutsStore.active = L.id;
    layoutsRenaming = '';
    var kept = saveLayoutsStore();
    teacherLayoutApplied = true;
    saveNow();
    editing = {};
    renderGrid();
    renderLibrary();
    renderLayouts();
    announce('Switched to ' + L.name);
    note('Switched to “' + L.name + '.”');
    if (!kept && !chipToast) layoutsFull('Switched to “' + L.name + ',” but your browser storage is full, so this layout may not be remembered. Try clearing a drawing or deleting an old layout.');
    return kept;
  }
  function renameSavedLayout(id, name) {
    var L = layoutsStore.layouts.filter(function (x) { return x.id === id; })[0];
    name = cleanLayoutName(name);
    if (!L || !name) return false;
    var oldName = L.name;
    L.name = name;
    if (!saveLayoutsStore()) { L.name = oldName; layoutsFull('The new name could not be saved because your browser storage is full. Try clearing a drawing or deleting an old layout.'); return false; }
    layoutsRenaming = '';
    renderLayouts();
    announce('Renamed layout to ' + name);
    return true;
  }
  function deleteSavedLayout(id) {
    var L = layoutsStore.layouts.filter(function (x) { return x.id === id; })[0]; if (!L) return;
    var oldList = layoutsStore.layouts, oldActive = layoutsStore.active;
    layoutsStore.layouts = layoutsStore.layouts.filter(function (x) { return x.id !== id; });
    if (layoutsStore.active === id) layoutsStore.active = '';
    if (!saveLayoutsStore()) { layoutsStore.layouts = oldList; layoutsStore.active = oldActive; layoutsFull('The layout could not be deleted because your browser storage is full. Try clearing a drawing, then delete it again.'); return; }
    if (layoutsRenaming === id) layoutsRenaming = '';
    renderLayouts();
    announce('Deleted layout ' + L.name);
    note('Deleted “' + L.name + '.” The widgets on the dashboard are unchanged.');
  }
  function confirmDeleteLayout(L, opener) {
    var old = $('#layoutDelConfirm'); if (old) old.remove();
    function close() { scrim.remove(); document.removeEventListener('keydown', onKey, true); try { if (opener) opener.focus(); } catch (e) {} }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    var go = h('button', { type: 'button', class: 'btn primary danger-btn', id: 'layoutDelYes', text: 'Delete layout', onclick: function () { close(); deleteSavedLayout(L.id); } });
    var scrim = h('div', { class: 'confirm-scrim', id: 'layoutDelConfirm' }, h('div', { class: 'confirm-box', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'layoutDelT', 'aria-describedby': 'layoutDelD' },
      h('h2', { id: 'layoutDelT', text: 'Delete “' + L.name + '”?' }),
      h('p', { id: 'layoutDelD', text: 'This removes the saved layout only. The widgets on the dashboard stay as they are.' }),
      h('div', { class: 'btn-row' }, go, h('button', { type: 'button', class: 'btn', id: 'layoutDelNo', text: 'Cancel', onclick: close }))));
    document.body.appendChild(scrim); document.addEventListener('keydown', onKey, true); $('#layoutDelNo').focus();
  }

  function renderLayouts() {
    var list = $('#layoutsList'), empty = $('#layoutsEmpty'), form = $('#layoutsSaveForm'), cap = $('#layoutsCap'), dirtyBox = $('#layoutsDirty');
    renderSwitcher();
    if (!list) return;
    list.textContent = '';
    var full = layoutsStore.layouts.length >= LAYOUTS_MAX;
    if (empty) empty.hidden = layoutsStore.layouts.length > 0;
    if (cap) cap.hidden = !full;
    if (form) {
      var nameIn = $('#layoutsName'), btn = $('#layoutsSaveBtn');
      if (nameIn) nameIn.disabled = full;
      if (btn) btn.disabled = full;
    }
    var active = activeSavedLayout(), dirty = layoutsDirty();
    if (dirtyBox) {
      dirtyBox.hidden = !dirty;
      if (dirty && active) {
        var msg = $('#layoutsDirtyMsg');
        if (msg) msg.textContent = '“' + active.name + '” has been edited since you switched to it. Save these changes, or save as a new layout?';
      }
    }
    layoutsStore.layouts.forEach(function (L) {
      var isA = L.id === layoutsStore.active, isD = isA && dirty, renaming = layoutsRenaming === L.id;
      var li = h('li', { class: 'layouts-item' + (isA ? ' is-active' : '') + (isD ? ' is-modified' : ''), 'data-id': L.id });
      var main = h('div', { class: 'layouts-item-main' });
      if (renaming) {
        var inp = h('input', { type: 'text', class: 'layouts-rename-in', maxlength: String(LAYOUTS_NAME_MAX), value: L.name, 'aria-label': 'New name for ' + L.name });
        main.appendChild(inp);
        var actions = h('div', { class: 'layouts-item-actions' },
          h('button', { type: 'button', class: 'btn primary', text: 'Save name', onclick: function () { if (!renameSavedLayout(L.id, inp.value)) inp.focus(); } }),
          h('button', { type: 'button', class: 'btn ghost', text: 'Cancel', onclick: function () { layoutsRenaming = ''; renderLayouts(); } })
        );
        li.appendChild(main); li.appendChild(actions); list.appendChild(li); setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 0);
        return;
      }
      main.appendChild(h('strong', { class: 'layouts-item-name', text: L.name }));
      if (isA) main.appendChild(h('span', { class: 'layouts-badge', text: 'Active' }));
      if (isD) main.appendChild(h('span', { class: 'layouts-badge layouts-badge-mod', text: 'Modified' }));
      var actions = h('div', { class: 'layouts-item-actions' });
      if (!isA) actions.appendChild(h('button', { type: 'button', class: 'btn primary layouts-switch', text: 'Switch', 'aria-label': 'Switch to ' + L.name, onclick: function () { applySavedLayout(L); } }));
      actions.appendChild(h('button', { type: 'button', class: 'btn ghost layouts-rename', text: 'Rename', 'aria-label': 'Rename ' + L.name, onclick: function () { layoutsRenaming = L.id; renderLayouts(); } }));
      actions.appendChild(h('button', { type: 'button', class: 'btn ghost layouts-delete', text: 'Delete', 'aria-label': 'Delete ' + L.name, onclick: function () { confirmDeleteLayout(L, this); } }));
      li.appendChild(main); li.appendChild(actions); list.appendChild(li);
    });
  }

  /* ---------- one-tap layout switcher on the dashboard ----------
     A row of chips in #dashTop (above the board, by the greeting): one per saved layout; tap one to switch to it. Same saved-layouts store
     (ma:layouts:v1) and the same switch as the Layouts panel (applySavedLayout), so it works in the signed-out homepage preview (the switched
     board is kept in ma:accounts:home-preview, which sync skips) and signed in (layouts follow the account). Hidden with no saved layouts, in
     Present mode, and when the console switch dashboard-layouts is Off, Coming soon or locked for this account (tiers come from the console). */
  var layoutsOkNow = null;
  function layoutsAllowed() {
    var S = window.MASwitches, k = 'dashboard-layouts';
    if (S && typeof S.isOff === 'function' && (S.isOff(k) || (typeof S.isSoon === 'function' && S.isSoon(k)))) return false;
    if (window.MAFeatures && typeof MAFeatures.locked === 'function' && MAFeatures.locked(k)) return false;
    return true;
  }
  function renderSwitcher() {
    var top = ensureDashTop(); if (!top) return;   // boards without weather never made the row before (Bug Guy P2)
    var box = $('#layoutChips', top);
    if (!box) { box = h('div', { class: 'layout-chips', id: 'layoutChips', role: 'group', 'aria-label': 'Switch layout' }); top.appendChild(box); }
    layoutsOkNow = layoutsAllowed();
    var show = !held && !present && layoutsOkNow && layoutsStore.layouts.length > 0;
    box.textContent = ''; box.hidden = !show;
    if (show) {
      box.appendChild(h('span', { class: 'layout-chips-label', 'aria-hidden': 'true', text: 'Layouts' }));
      layoutsStore.layouts.forEach(function (L) {
        var on = L.id === layoutsStore.active && !layoutsDirty();
        box.appendChild(h('button', { type: 'button', class: 'layout-chip' + (on ? ' on' : ''), 'data-id': L.id, 'aria-pressed': on ? 'true' : 'false', title: on ? L.name + ' (showing now)' : 'Switch to ' + L.name, text: L.name, onclick: function () {
          if (L.id === layoutsStore.active && !layoutsDirty()) return;   // already showing
          var before = clone(state.layout), beforeActive = layoutsStore.active;
          var kept = applySavedLayout(L, true);
          toast(kept ? 'Switched to “' + L.name + '.”' : 'Switched to “' + L.name + ',” but your browser storage is full, so this layout may not be remembered. Try clearing a drawing or deleting an old layout.', function () {   // one tap is easy to do by accident: Undo brings the board back as it was
            state.layout = sanitizeLayout(before); layoutsStore.active = beforeActive; saveLayoutsStore(); saveNow();
            editing = {}; renderGrid(); renderLibrary(); renderLayouts(); announce('Back to the board you had');
          });
          var again = $('#layoutChips .layout-chip[data-id="' + L.id + '"]'); if (again) again.focus();
        } }));
      });
    }
    top.hidden = !Array.prototype.some.call(top.children, function (c) { return !c.hidden && c.childNodes.length > 0; });
  }
  /* sync brought a new list, or the console switch list arrived: redraw the chips (and the open Layouts panel, unless a rename is being typed) */
  function checkLayoutsStore() {
    var raw = layoutsRawNow();
    if (raw !== layoutsRaw) { layoutsRaw = raw; layoutsStore = loadLayoutsStore(); renderSwitcher(); if (layoutEdit && !layoutsRenaming) renderLayouts(); return; }
    if (layoutsOkNow !== null && layoutsAllowed() !== layoutsOkNow) renderSwitcher();
  }
  setInterval(checkLayoutsStore, 500);

  if ($('#layoutsSaveForm')) {
    $('#layoutsSaveForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var err = saveLayoutAs($('#layoutsName').value);
      if (err) { note(err); announce(err); return; }
      $('#layoutsName').value = '';
    });
  }
  if ($('#layoutsSaveChanges')) $('#layoutsSaveChanges').addEventListener('click', function () { saveLayoutChanges(); });
  if ($('#layoutsSaveAsNew')) $('#layoutsSaveAsNew').addEventListener('click', function () { var n = $('#layoutsName'); if (n) { n.focus(); n.select(); } if ($('#layoutsSaveForm')) $('#layoutsSaveForm').scrollIntoView({ block: 'nearest' }); });

  window.MALayouts = { KEY: LAYOUTS_KEY, MAX: LAYOUTS_MAX, NAME_MAX: LAYOUTS_NAME_MAX };

  /* ---------- present mode ---------- */
  var wake;
  function setPresent(on) {
    present = on; document.body.classList.toggle('present', on); winFs = on && winFsNow(); var pb = $('#presentBtn');
    pb.setAttribute('aria-pressed', on ? 'true' : 'false'); pb.textContent = on ? 'Exit present' : 'Present'; $('#exitPresent').hidden = !on;
    if (on) { if (layoutEdit) setLayoutEdit(false); editing = {}; renderGrid(); } else renderSwitcher();
    syncDashExtras();
    fitSoon(); if (on) { setTimeout(fitSoon, 1800); setTimeout(fitSoon, 6000); }
    try { if (on && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { wake = l; }).catch(function () {}); if (!on && wake) { wake.release(); wake = null; } } catch (e) {}
  }
  function enterPresent() {
    setPresent(true); var el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (rq) { try { var p = rq.call(el); if (p && p.catch) p.catch(function () {}); } catch (e) {} } $('#exitPresent').focus();
  }
  function exitPresent() { setPresent(false); if (document.fullscreenElement || document.webkitFullscreenElement) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} } $('#presentBtn').focus(); }
  $('#presentBtn').addEventListener('click', function () { present ? exitPresent() : enterPresent(); });
  $('#exitPresent').addEventListener('click', exitPresent);
  /* Leaving full screen any way (the browser's own Esc, its exit control, F11) must end Present so the menu (Edit dashboard, Present) comes back.
     Safari and older Chromium send only webkitfullscreenchange and set only webkitFullscreenElement, so listen to both and check both.
     F11 is the browser's window full screen: no fullscreenchange at all, only the display-mode media query, so watch that too. */
  function inFs() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  var winFs = false;
  function onFsChange() { if (!inFs() && present) setPresent(false); }   // the browser left (element) full screen: leave Present too
  document.addEventListener('fullscreenchange', onFsChange); document.addEventListener('webkitfullscreenchange', onFsChange);
  var dmq = window.matchMedia ? matchMedia('(display-mode: fullscreen)') : null;
  function winFsNow() { return !!(dmq && dmq.matches); }
  function onDisplayMode() { if (winFsNow()) { if (present) winFs = true; return; } if (present && winFs && !inFs()) setPresent(false); }
  if (dmq) { if (dmq.addEventListener) dmq.addEventListener('change', onDisplayMode); else if (dmq.addListener) dmq.addListener(onDisplayMode); }
  /* Full screen (Present's own, the browser's, or F11): html.ma-dash-fs hides the footer links completely, so they never float in the middle
     of the screen under a short board (css/site.css). Present mode hides them too (body.present). */
  function syncFsClass() { document.documentElement.classList.toggle('ma-dash-fs', inFs() || winFsNow()); }
  document.addEventListener('fullscreenchange', syncFsClass); document.addEventListener('webkitfullscreenchange', syncFsClass);
  if (dmq) { if (dmq.addEventListener) dmq.addEventListener('change', syncFsClass); else if (dmq.addListener) dmq.addListener(syncFsClass); }
  syncFsClass();
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && present) exitPresent(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { if (present && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { wake = l; }).catch(function () {}); tickClock(); maybeRefreshWeather(); } });

  /* ---------- Edit dashboard option: "Show noise meter in Present" (Judge, 2026-12-12) ----------
     Saved with the teacher's dashboard (ma:dashboard:v2 showNoiseInPresent; only false is stored, missing = shown, so every old board keeps it).
     Off: body.dash-hide-noise-present, and css/site.css hides the small noise meter circle (.lf-open) ONLY while the dashboard is presenting
     (body.present on this page). Nothing else is touched: the meter itself, normal mode, and every other tool's Present mode stay as they are. */
  function noiseInPresent() { return !(state && state.showNoiseInPresent === false); }
  var noiseOpt = null;
  (function buildNoiseOpt() {
    var row = editBar && editBar.querySelector('.editbar-row'); if (!row) return;
    var cb = h('input', { type: 'checkbox', id: 'optNoisePresent' });
    noiseOpt = h('div', { class: 'dash-opts' }, h('label', { class: 'dash-opt', for: 'optNoisePresent' }, cb, h('span', { text: 'Show noise meter in Present' })));
    row.parentNode.insertBefore(noiseOpt, row.nextSibling);
    cb.checked = noiseInPresent();
    cb.addEventListener('change', function () {
      if (blk('edit-dashboard-layout', true)) { cb.checked = noiseInPresent(); return; }
      if (cb.checked) delete state.showNoiseInPresent; else state.showNoiseInPresent = false;
      save(); syncDashExtras();
      announce(cb.checked ? 'The noise meter circle shows in Present mode' : 'The noise meter circle is hidden in Present mode');
    });
  })();

  /* ---------- ClassBunch badge for Free plans (Judge, 2026-12-12; console switch dashboard-brand-badge, starts Off and Free) ----------
     A small pill: brand/logo/logo-icon.svg (24 x 24) and the live text "ClassBunch\u2122" (16px), 40px tall. Shown only while the switch is On
     (Off, Coming soon or no switch list on the page: hidden). FAILS CLOSED to showing it: signed out, Free, any plan that is not Premium, and a
     Premium plan the server has not confirmed on this page load all see it; only a confirmed Premium account hides it.
     Normal mode: a link to the homepage. Present mode: no link, out of the tab order, pointer-events none.
     Place: bottom right (16px in). It never sits on anything: in Present it goes just left of the Exit present button on the same bottom line;
     a site banner corner note or a toast in that corner lifts it above them; the Mountain climber's right column moves it in by 46px; the footer
     keeps its text clear of it (padding-right) and, in Present, the board keeps a strip free at the bottom (css/site.css). */
  var BRAND_SWITCH = 'dashboard-brand-badge', brandEl = null, brandW = 0;
  function brandPremium() {
    var A = window.MAAccounts, u = A && A.user;
    if (!u || !A.confirmed) return false;
    return u.plan === 'premium' || !!u.vip || !!(u.billing && u.billing.vip);
  }
  function brandOn() {
    var S = window.MASwitches; if (!S || typeof S.isOff !== 'function') return false;
    if (S.isOff(BRAND_SWITCH) || (typeof S.isSoon === 'function' && S.isSoon(BRAND_SWITCH))) return false;
    return !brandPremium();
  }
  function shownEl(e) { if (!e || e.hidden) return null; var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return null; var r = e.getBoundingClientRect(); return r.width && r.height ? r : null; }
  function placeBrand() {
    var b = brandEl; if (!b || b.hidden) return;
    var vw = window.innerWidth, vh = window.innerHeight, gap = 10, w = b.offsetWidth || 170, ht = b.offsetHeight || 40;
    var right = 16 + (document.documentElement.classList.contains('nmc-pad-right') ? 46 : 0), bottom = 16;
    if (w !== brandW) { brandW = w; document.documentElement.style.setProperty('--dash-badge-w', w + 'px'); }
    var ex = present ? shownEl($('#exitPresent')) : null;
    if (ex) {
      var r2 = vw - ex.left + gap;
      if (vw - r2 - w >= 76) { right = r2; bottom = Math.max(16, vh - ex.bottom + (ex.height - ht) / 2); }   // same bottom line, just left of Exit present
      else bottom = vh - ex.top + gap;   // too narrow: sit above it
    }
    for (var pass = 0; pass < 2; pass++) {
      ['.sbn-corner', '#toast'].forEach(function (sel) {
        var r = shownEl($(sel)); if (!r) return;
        var L = vw - right - w, R = vw - right, T = vh - bottom - ht, B = vh - bottom;
        if (r.left < R && r.right > L && r.top < B && r.bottom > T) bottom = vh - r.top + gap;
      });
    }
    b.style.right = Math.round(right) + 'px'; b.style.bottom = Math.round(bottom) + 'px';
  }
  function renderBrand() {
    var on = brandOn();
    document.body.classList.toggle('dash-badge-on', on);
    if (!brandEl) {
      if (!on) return;
      brandEl = h('a', { class: 'dash-badge', id: 'dashBadge' },
        h('img', { src: 'brand/logo/logo-icon.svg', alt: '', width: '24', height: '24', decoding: 'async' }),
        h('span', { class: 'dash-badge-name', text: 'ClassBunch\u2122' }));
      document.body.appendChild(brandEl);
    }
    if (brandEl.hidden !== !on) brandEl.hidden = !on;
    if (present) {
      if (brandEl.hasAttribute('href')) { brandEl.removeAttribute('href'); brandEl.removeAttribute('aria-label'); brandEl.setAttribute('aria-disabled', 'true'); brandEl.setAttribute('tabindex', '-1'); }
    } else if (!brandEl.hasAttribute('href')) {
      brandEl.setAttribute('href', './'); brandEl.setAttribute('aria-label', 'ClassBunch\u2122 home'); brandEl.removeAttribute('aria-disabled'); brandEl.removeAttribute('tabindex');
    }
    placeBrand();
  }
  function syncDashExtras() {
    document.body.classList.toggle('dash-hide-noise-present', !noiseInPresent());
    var cb = noiseOpt && noiseOpt.querySelector('input');
    if (cb && document.activeElement !== cb && cb.checked !== noiseInPresent()) cb.checked = noiseInPresent();
    renderBrand();
  }
  setInterval(syncDashExtras, 400);   // a board sync brought, a sign-in, the plan check and the switch list all settle on their own time
  window.addEventListener('ma-acc-state', syncDashExtras);
  window.addEventListener('ma:sync-pulled', syncDashExtras);
  window.addEventListener('resize', placeBrand);

  /* fit to the projector: in present mode shrink text a little until nothing scrolls */
  var fitT;
  function resetFill() {
    var g = $('#grid'); if (!g) return; g.style.gridTemplateRows = ''; g.style.gridAutoRows = '';
    Array.prototype.forEach.call(g.querySelectorAll('.card-weather .wx-text, .card-weather .wx-high, .card-weather .wx-meta, .card-weather .wx-fail, .card-notes .message, .card-notes .notes'), function (k) { k.style.zoom = ''; });
  }
  function fillCards() {
    /* present mode: scale up ONLY the text of the weather card and the message board card (never the other cards); weather's row may grow ~18%, the message board must stay inside its current box, and the page never scrolls */
    var g = $('#grid'); if (!g || typeof document.body.style.zoom === 'undefined') return;
    var doc = document.scrollingElement || document.documentElement;
    function scaleText(c, sel, hi, growth) {
      if (!c) return; var kids = Array.prototype.slice.call(c.querySelectorAll(sel)); if (!kids.length) return;
      function setZ(z) { kids.forEach(function (x) { x.style.zoom = z === 1 ? '' : z.toFixed(3); }); }
      setZ(1); var h0 = c.getBoundingClientRect().height, lo = 1;
      function over() { return c.getBoundingClientRect().height > h0 * growth + 1 || doc.scrollHeight > window.innerHeight + 1 || c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1; }
      for (var i = 0; i < 10; i++) { var mid = (lo + hi) / 2; setZ(mid); if (over()) hi = mid; else lo = mid; }
      setZ(Math.max(1, lo * 0.96));
    }
    scaleText(g.querySelector('.card-notes'), '.message, .notes', 2.2, 1);
    scaleText(g.querySelector('.card-weather'), '.wx-text, .wx-high, .wx-meta, .wx-fail', 1.6, 1.18);
  }
  function fit() {
    var r = document.documentElement; r.style.fontSize = ''; resetFill(); fitFocusAll(); if (!present || window.innerWidth < 1000) return;
    var fs = parseFloat(getComputedStyle(r).fontSize), doc = document.scrollingElement || document.documentElement;
    while (doc.scrollHeight > window.innerHeight + 1 && fs > 16) { var next = fs * 0.96; if (next < 16) { r.style.fontSize = '16px'; break; } fs = next; r.style.fontSize = fs.toFixed(2) + 'px'; fitFocusAll(); }
    fillCards(); fitFocusAll(); sketchRedrawAll();
  }
  function fitSoon() { clearTimeout(fitT); fitT = setTimeout(fit, 120); }
  window.addEventListener('resize', fitSoon);
  ['input', 'change', 'click'].forEach(function (ev) { document.addEventListener(ev, function () { if (present) fitSoon(); }); });

  /* ---------- go ---------- */
  /* Hold / release and adopting the account board.
     - While held, poll storage: sync writes the account's board into ma:dashboard:v2 (without an event in this tab).
     - Once the sign-in check has answered (MAAccounts.pending false) and the visitor is signed in, give the pull a moment (HOLD_AFTER_CHECK_MS),
       then show the teacher board: the account's board if it arrived, else the fresh teacher default.
     - Signed out (check answered, no sign-in): the preview.
     - A signed-in teacher with no saved teacher board who has not changed anything on screen adopts a board that sync brings later. */
  var HOLD_AFTER_CHECK_MS = 1500;
  /* late: the fallback default was on screen and the account's board came after it. The account board replaces it, as stored: nothing is
     written back. Edits made on the fallback are dropped (the account's content wins). A Timer that is running on the fallback is carried to the
     account board's Timer on screen only; it is not saved into the board until the board is really edited. */
  function adoptStoredTeacher(late) {
    var st = readStoredTeacher(); if (!st) return false;
    var dropped = false, carried = false;
    if (late && !showingPreview) {
      dropped = fallbackDirty || layoutEdited();
      lateArrived = true; fallbackDirty = false;
      try { lateSig = JSON.stringify(layoutForSig(st.layout)); } catch (e) { lateSig = null; }
      carried = carryTimerState(state.layout, st.layout);
    }
    teacherState = st; teacherLayout = st.layout; savedBoard = true; lastStoredRaw = storedRaw();
    if (!showingPreview) { state = st; }
    if (dropped) { try { toast('Your saved board is back. Changes made while it loaded weren’t kept.'); } catch (e) { /* ignore */ } }
    return true;
  }
  function releaseHold() {
    if (!held) return;
    held = false; holdReleased = true;
    clearTimeout(holdTimer);   // keep polling: a board that sync brings later is still adopted
    editing = {}; renderGrid();
    if (heldSave && !savedBoard) { heldSave = false; saveNow(); }   // a save asked for while held (not the account's board): now it goes through the usual checks
    heldSave = false;
  }
  function checkBoards() {
    if (wxAllowedNow !== null && wxAllowed() !== wxAllowedNow) placeWeather();   // the console switch list arrived or changed: show or hide the inline weather
    var raw = storedRaw();
    if (raw && raw !== lastStoredRaw) {
      lastStoredRaw = raw;
      if (signedIn() && !showingPreview && (held || onFallback())) {
        adoptStoredTeacher(!held); releaseHold(); editing = {}; renderGrid(); return;
      }
    }
    if (fallbackDirty && onFallback() && pullDone()) { fallbackDirty = false; saveNow(); }   // no account board came: the edited default is saved now
    if (!held) return;
    if (savedBoard) { releaseHold(); return; }
    if (!signedIn() && signInSettled()) { releaseHold(); return; }   // the check says signed out: the preview
    if (signedIn() && signInSettled() && accountsOn() && pullDone()) { clearTimeout(holdTimer); holdTimer = null; adoptStoredTeacher(); releaseHold(); return; }   // the pull is done: its board (if any) is in storage now, no need to wait
    if (signedIn() && signInSettled() && !holdTimer) holdTimer = setTimeout(function () { holdTimer = null; if (held) { adoptStoredTeacher(); releaseHold(); } }, HOLD_AFTER_CHECK_MS);
  }
  /* sign-in / sign-out without a reload: swap between the homepage preview and the teacher's board */
  function previewChanged() {
    var wasPreview = showingPreview, wasHeld = held;
    if (!held && !holdReleased && !savedBoard && signedIn() && !signInSettled() && accountsOn()) held = true;   // signed in from the landing while the check runs
    checkBoards();
    syncPreview();
    if (wasPreview !== showingPreview || wasHeld !== held) { editing = {}; renderGrid(); }
  }
  window.addEventListener('ma-acc-state', previewChanged);
  window.addEventListener('ma:sync-pulled', previewChanged);   // a pull finished: adopt the account board it brought, or save an edited default (no board came)
  new MutationObserver(previewChanged).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  holdPoll = setInterval(checkBoards, 250);
  if (held) checkBoards();
  renderGrid(); setInterval(tickClock, 250);
  try { teacherStartSig = JSON.stringify(layoutForSig(teacherLayout)); } catch (e) { teacherStartSig = null; }
  syncDashExtras();
  if (location.search.indexOf('present=1') >= 0) setPresent(true);
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && location.search.indexOf('nosw=1') < 0) navigator.serviceWorker.register('sw.js').then(function (r) { r.update(); }).catch(function () {});
  window.MA = { get state() { return state; }, save: saveNow, erase: eraseContent, checkUrl: checkUrl, customLinksOn: customOn };
})();

/* Live whiteboard (Premium, feature switch "whiteboard-live"). Draw on one device (an iPad) and every other device signed
   into the same account with Live on (the projected computer) shows it about a second later.
   Only runs on the signed-in copies of the site (MA_ACCOUNTS_ON + accounts-sync.js); on the plain site it does nothing.
   How it works: short polls to api/index.php?a=wb-live, only while this page is open, visible and Live is on.
   Each poll sends just the changes since the last one (put / del / clear / bg events) and gets just the events after the last
   sequence number it saw. Every 1.2 s while active, 2 s when quiet; backs off on errors and when the server says 429.
   Pictures: the picture itself is shrunk here (longest side 1600 px, WebP or JPEG, aiming under 400 KB) and sent once with
   wb-live-img-put; then a normal put {t:'image', key, x, y, w, h} moves it around like any other item. Other devices fetch it
   with GET wb-live-img (same account only) and keep it in their own IndexedDB. A picture background stays on this device.
   Test hook: MAWB.live. */
(function () {
  'use strict';
  var W = window.MAWB; if (!W || !W.liveApi || !window.MA_ACCOUNTS_ON) return;
  var L = W.liveApi, KEY = 'whiteboard-live', PREF = 'mawb-live';   // not an ma: key, so Live on/off is never copied to other devices
  var IMG_SIDE = 1600, IMG_AIM = 400000, IMG_MAX = 1000000;
  var BOARD = 'main', ACTIVE_MS = 1200, QUIET_MS = 2000, QUIET_AFTER = 30000, MAX_EV = 40, MAX_BYTES = 180000, MAX_PTS = 2000, NUDGE_GAP = 700;
  var $ = function (s) { return document.querySelector(s); };
  function A() { return window.MAAccounts; }
  function rid() { var c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', s = ''; for (var i = 0; i < 12; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }

  var st = {
    on: false, joined: false, seq: 0, base: {}, baseN: 0, baseBg: null, src: rid(), timer: 0, inflight: false, fails: 0,
    lastAct: 0, inbox: [], status: 'off', polls: 0, blockPush: false, pollMs: ACTIVE_MS, lastSent: 0,
    up: {}, upTries: {}, upBusy: false, down: [], downBusy: {}, downDone: {}, downWait: 0, downTimer: 0, imgsUp: 0, imgsDown: 0
  };

  /* ---------- UI: the Live switch next to Present, plus a small chip on the board for Present mode ---------- */
  var css = [
    '.wb-live{display:inline-flex;align-items:center;gap:10px;flex-wrap:wrap}',
    '.wb-live[hidden]{display:none!important}',
    '.tbtn.wb-live-btn{min-height:48px;min-width:44px;font-size:18px;gap:8px}',
    '.wb-live-dot{width:14px;height:14px;border-radius:50%;background:#9aa3ad;box-shadow:inset 0 0 0 2px #0002;flex:none}',
    '.wb-live-btn[aria-pressed=true] .wb-live-dot{background:#3ddc6a}',
    '.wb-live[data-state=reconnecting] .wb-live-dot,.wb-live[data-state=connecting] .wb-live-dot{background:#f2c200}',
    '.wb-live-status{font-size:16px;font-weight:700;color:var(--ink,#26243a)}',
    '.wb-live[data-state=connected] .wb-live-status{color:#176b3a}',
    '.wb-live[data-state=reconnecting] .wb-live-status,.wb-live[data-state=error] .wb-live-status{color:#9a3a00}',
    '.wb-live-btn.ma-locked{border-style:dashed}',
    '.wb-live-lock{font:700 16px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;background:#fff3c4;color:#5a4300;border:2px solid #e0b100;border-radius:999px;padding:3px 10px;white-space:nowrap}',
    '.wb-live-chip{position:absolute;top:10px;right:10px;z-index:5;display:inline-flex;align-items:center;gap:8px;font:800 16px/1 system-ui,-apple-system,"Segoe UI",sans-serif;background:#fff;color:#176b3a;border:2px solid #176b3a;border-radius:999px;padding:6px 12px;pointer-events:none;box-shadow:0 2px 8px #0003}',
    '.wb-live-chip[hidden]{display:none!important}',
    '.wb-live-chip i{width:12px;height:12px;border-radius:50%;background:#3ddc6a}',
    '.wb-live-chip[data-state=reconnecting]{color:#9a3a00;border-color:#9a3a00}.wb-live-chip[data-state=reconnecting] i{background:#f2c200}'
  ].join('\n');
  var box, btn, lab, stat, lock, chip;
  function build() {
    if (box) return;
    var sty = document.createElement('style'); sty.id = 'wbLiveCss'; sty.textContent = css; document.head.appendChild(sty);
    box = document.createElement('div'); box.className = 'wb-live'; box.id = 'wbLiveBox'; box.hidden = true;
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'tbtn wb-live-btn'; btn.id = 'wbLive'; btn.setAttribute('aria-pressed', 'false');
    btn.title = 'Live: show what you draw on your other screens (same account) about a second later';
    var dot = document.createElement('span'); dot.className = 'wb-live-dot'; dot.setAttribute('aria-hidden', 'true');
    lab = document.createElement('span'); lab.id = 'wbLiveLab'; lab.textContent = 'Live: Off';
    lock = document.createElement('span'); lock.className = 'wb-live-lock'; lock.textContent = '🔒 Premium'; lock.hidden = true;
    btn.appendChild(dot); btn.appendChild(lab); btn.appendChild(lock);
    stat = document.createElement('span'); stat.className = 'wb-live-status'; stat.id = 'wbLiveStatus'; stat.setAttribute('role', 'status'); stat.setAttribute('aria-live', 'polite');
    box.appendChild(btn); box.appendChild(stat);
    var acts = $('#wbHead .tool-actions'); if (acts) acts.insertBefore(box, acts.firstChild); else document.body.appendChild(box);
    chip = document.createElement('div'); chip.className = 'wb-live-chip'; chip.id = 'wbLiveChip'; chip.hidden = true; chip.setAttribute('aria-hidden', 'true');
    chip.appendChild(document.createElement('i')); chip.appendChild(document.createTextNode('Live'));
    var host = $('#wbBoard'); if (host) host.appendChild(chip);
    btn.addEventListener('click', function () {
      if (locked()) { if (window.MAFeatures && window.MAFeatures.showModal) window.MAFeatures.showModal(KEY); return; }
      st.on ? turnOff(true) : turnOn(true);
    });
  }
  function signedIn() { return !!(A() && A().user); }
  function switchedOff() { return !!(window.MASwitches && (window.MASwitches.isOff(KEY) || window.MASwitches.isOff('tool-whiteboard'))); }
  function locked() { return !(A() && A().can && A().can(KEY)); }
  var TEXT = { off: 'Live is off', connecting: 'Live, connecting…', connected: 'Live, connected', paused: 'Paused (tab hidden)', reconnecting: 'Live, reconnecting…', locked: 'Live is part of Premium', error: '' };
  function setStatus(s, msg) {
    st.status = s; if (!box) return;
    box.setAttribute('data-state', s);
    stat.textContent = msg || TEXT[s] || '';
    var on = st.on && s !== 'locked';
    btn.setAttribute('aria-pressed', String(on)); lab.textContent = s === 'locked' ? 'Live' : on ? 'Live: On' : 'Live: Off';
    lock.hidden = s !== 'locked'; btn.classList.toggle('ma-locked', s === 'locked');
    btn.setAttribute('aria-label', s === 'locked' ? 'Live whiteboard (Premium feature)' : on ? 'Live is on. Turn Live off' : 'Turn Live on');
    chip.hidden = !(on && (s === 'connected' || s === 'reconnecting')); chip.setAttribute('data-state', s);
  }
  /* show / hide / lock the switch as the account state changes */
  function refreshUi() {
    build();
    if (!signedIn() || switchedOff()) { if (st.on) turnOff(false); box.hidden = true; return; }
    box.hidden = false;
    if (locked()) { if (st.on) turnOff(false); setStatus('locked'); return; }
    if (st.status === 'locked') setStatus('off');
    if (!st.on && pref() && !document.hidden) turnOn(false);   // Live was on last time on this device
    else if (!st.on) setStatus('off');
  }
  function pref(v) { try { if (v === undefined) return localStorage.getItem(PREF) === '1'; if (v) localStorage.setItem(PREF, '1'); else localStorage.removeItem(PREF); } catch (e) { } return false; }

  /* ---------- on / off ---------- */
  function turnOn(user) {
    if (locked() || !signedIn()) return;
    var b = L.ensure(); if (!b) { setTimeout(function () { if (!st.on) turnOn(user); }, 300); return; }
    st.on = true; st.fails = 0; st.lastAct = Date.now(); if (user) pref(true);
    if (!st.joined) { st.seq = 0; st.base = {}; st.baseN = 0; st.baseBg = b.bg; st.joinClear = false; st.inbox = []; }
    setStatus(document.hidden ? 'paused' : 'connecting');
    if (user) L.say('Live is on. This board shows on your other screens signed into this account.');
    schedule(0); setTimeout(pull, 0);
  }
  function turnOff(user) {
    st.on = false; clearTimeout(st.timer); st.timer = 0; if (user) pref(false);
    setStatus(locked() && signedIn() ? 'locked' : 'off');
    if (user) L.say('Live is off. This board stays on this screen only.');
  }

  /* ---------- the loop ---------- */
  function schedule(ms) {
    clearTimeout(st.timer); st.timer = 0;
    if (!st.on || document.hidden) return;
    st.timer = setTimeout(tick, Math.max(0, ms));
  }
  function nextDelay() {
    if (st.fails) { var d = Math.min(30000, 1500 * Math.pow(2, st.fails - 1)); return d + Math.floor(Math.random() * 500); }
    return Date.now() - st.lastAct < QUIET_AFTER ? st.pollMs : QUIET_MS;
  }
  function tick() {
    st.timer = 0;
    if (!st.on || document.hidden) return;
    if (st.inflight) return;   // the reply schedules the next one
    var acc = A(); if (!acc || !acc.user || !acc.csrf) { schedule(300); return; }   // wait for the account check (CSRF token)
    var b = L.liveBoard(); if (!b) { turnOff(false); L.say('The Live board was deleted, so Live is off. Turn it on again to start a new one.', true); return; }
    if (!L.idle()) { schedule(150); return; }   // mid-stroke or typing: wait until the pen lifts
    if (st.inbox.length) applyInbox(b);
    var ops = st.joined && !st.blockPush ? diff(b) : [];
    var body = { board: BOARD, src: st.src, since: st.seq, ev: ops.map(function (o) { return o.ev; }) };
    st.inflight = true; st.polls++; st.lastSent = Date.now();
    acc.api('wb-live', body).then(function (j) { st.inflight = false; done(j, ops); }, function () { st.inflight = false; done({ ok: false, offline: true }, ops); });
  }
  function done(j, ops) {
    if (!st.on) return;
    var b = L.liveBoard();
    if (j && j.ok) {
      st.fails = 0;
      if (j.poll_ms >= 500 && j.poll_ms <= 5000) st.pollMs = j.poll_ms;
      ops.forEach(commitOp); if (ops.length) st.lastAct = Date.now();
      var first = !st.joined;
      if (Array.isArray(j.ev) && j.ev.length) {
        var mine = 0;
        j.ev.forEach(function (x) { if (x.src === st.src) mine++; else st.inbox.push(x.e); });
        if (first && !st.joinClear && st.inbox.length) { st.joinClear = true; st.inbox.unshift({ k: 'clear' }); }   // joining a session that already has strokes: show exactly those
        if (j.ev.length > mine) st.lastAct = Date.now();
      }
      if (typeof j.seq === 'number' && j.seq >= st.seq) st.seq = j.seq;
      if (j.more) { setStatus('connecting'); if (b && L.idle()) applyInbox(b); schedule(250); return; }   // still catching up
      if (first) { st.joined = true; if (b && !st.inbox.length) { st.base = {}; st.baseN = 0; st.baseBg = null; } }   // empty session: this board is shared as it is
      if (b && L.idle()) applyInbox(b);
      setStatus('connected');
      var again = st.pending; st.pending = false; schedule(again ? 300 : nextDelay());
      return;
    }
    var err = j && j.error;
    if (err === 'signed_out') { turnOff(false); setStatus('error', 'Live stopped: please sign in again.'); return; }
    if (err === 'premium') { turnOff(false); setStatus('locked'); return; }
    if (err === 'off') { turnOff(false); setStatus('error', 'Live is turned off for now.'); return; }
    if (err === 'img_missing' && typeof j.index === 'number' && ops[j.index]) {   // the server no longer has that picture (a Clear on another device): send it again, twice at most
      var mk = j.key || (ops[j.index].ev.o && ops[j.index].ev.o.key);
      if ((st.upTries[mk] = (st.upTries[mk] || 0) + 1) > 2) { st.up[mk] = 'skip'; commitOp(ops[j.index]); } else delete st.up[mk];
      schedule(200); return;
    }
    if (err === 'bad_event' && typeof j.index === 'number' && ops[j.index]) { commitOp(ops[j.index]); schedule(200); return; }   // skip the one change the server will never take
    if (err === 'too_big' && typeof j.index === 'number' && ops[j.index]) { commitOp(ops[j.index]); L.say('One item was too big to send live.', true); schedule(200); return; }
    if (err === 'board_full') { st.blockPush = true; setStatus('error', 'The live board is full. Clear it to keep going.'); schedule(QUIET_MS); return; }
    st.fails++;
    var wait = nextDelay();
    if (err === 'rate_limited') wait = Math.max(wait, ((j.retry_after | 0) || 2) * 1000 + Math.floor(Math.random() * 400));
    setStatus('reconnecting');
    schedule(wait);
  }

  /* ---------- outgoing: what changed on the Live board since the last sync ---------- */
  var IDRE = /^[A-Za-z0-9_-]{1,40}$/, KEYRE = /^[A-Za-z0-9_-]{1,60}$/, WAIT = {};
  function r1(v) { return Math.round(v * 10) / 10; }
  function slim(o) {
    if (!IDRE.test(o.id)) return null;
    if (o.t === 'image') {
      var u = st.up[o.key];
      if (u === 'done') return { t: 'image', id: o.id, key: o.key, x: r1(o.x), y: r1(o.y), w: r1(o.w), h: r1(o.h) };
      if (u === 'skip' || !KEYRE.test(o.key || '')) return null;   // could not be sent: it stays on this device
      upload(o.key); return WAIT;   // not on the server yet: send the picture first, the put follows on a later poll
    }
    if (o.t === 'stroke') {
      var p = o.pts, step = Math.ceil(p.length / MAX_PTS), pts = [];
      for (var i = 0; i < p.length; i += step) pts.push([r1(p[i][0]), r1(p[i][1])]);
      if (step > 1 && (p.length - 1) % step) pts.push([r1(p[p.length - 1][0]), r1(p[p.length - 1][1])]);
      if (pts.length > MAX_PTS) pts.length = MAX_PTS;
      return { t: 'stroke', id: o.id, kind: o.kind, color: o.color, w: o.w, pts: pts };
    }
    if (o.t === 'shape') return { t: 'shape', id: o.id, kind: o.kind, color: o.color, w: o.w, x1: r1(o.x1), y1: r1(o.y1), x2: r1(o.x2), y2: r1(o.y2) };
    if (o.t === 'text') { if (!String(o.text || '').trim()) return null; return { t: 'text', id: o.id, x: r1(o.x), y: r1(o.y), w: o.w, text: String(o.text).slice(0, 5000), fs: o.fs, color: o.color }; }
    return null;
  }
  function diff(b) {
    var out = [], bytes = 0, seen = {}, objs = b.objs, i;
    function add(ev, apply) { var n = JSON.stringify(ev).length; if (out.length >= MAX_EV || (out.length && bytes + n > MAX_BYTES)) { st.pending = true; return false; } out.push({ ev: ev, apply: apply }); bytes += n; return true; }
    var live = objs;
    if (!live.length && st.baseN > 0) { if (!add({ k: 'clear' }, { clear: true })) return out; }
    else {
      var dels = [];
      for (i = 0; i < live.length; i++) seen[live[i].id] = 1;
      Object.keys(st.base).forEach(function (id) { if (!seen[id]) dels.push(id); });
      for (i = 0; i < dels.length; i += 200) { var chunk = dels.slice(i, i + 200); if (!add({ k: 'del', ids: chunk }, { del: chunk })) return out; }
    }
    for (i = 0; i < live.length; i++) {
      var o = live[i]; if (st.base[o.id] === o) continue;
      var sl = slim(o);
      if (sl === WAIT) continue;   // its picture is on the way up; the upload asks for a poll when it is done
      if (!sl) { if (!st.base[o.id]) st.baseN++; st.base[o.id] = o; continue; }   // never sendable: remember it so it is not tried again
      if (!add({ k: 'put', o: sl }, { put: o })) return out;
    }
    if (b.bg !== st.baseBg && st.baseBg !== null) add({ k: 'bg', bg: b.bg }, { bg: b.bg });
    else if (st.baseBg === null) st.baseBg = b.bg;
    return out;
  }
  function commitOp(op) {
    var a = op.apply;
    if (a.clear) { st.base = {}; st.baseN = 0; st.blockPush = false; st.up = {}; st.upTries = {}; }   // Clear also deleted the pictures on the server
    if (a.del) a.del.forEach(function (id) { if (st.base[id]) { delete st.base[id]; st.baseN--; } });
    if (a.put) { if (!st.base[a.put.id]) st.baseN++; st.base[a.put.id] = a.put; }
    if (a.bg) st.baseBg = a.bg;
  }

  /* ---------- incoming: apply other devices' events to the Live board ---------- */
  function applyInbox(b) {
    var evs = st.inbox; st.inbox = []; if (!evs.length) return;
    L.apply(b, function (bb) {
      evs.forEach(function (e) {
        if (!e || typeof e !== 'object') return;
        if (e.k === 'clear') { bb.objs = []; st.base = {}; st.baseN = 0; st.blockPush = false; st.up = {}; st.upTries = {}; }
        else if (e.k === 'del' && Array.isArray(e.ids)) { var gone = {}; e.ids.forEach(function (id) { gone[id] = 1; if (st.base[id]) { delete st.base[id]; st.baseN--; } }); bb.objs = bb.objs.filter(function (o) { return !gone[o.id]; }); }
        else if (e.k === 'put' && e.o) {
          var c = L.clean(e.o); if (!c) return;
          if (c.t === 'image') { st.up[c.key] = 'done'; want(c.key); }   // the server has it; fetch it if this device does not
          var at = -1; for (var i = 0; i < bb.objs.length; i++) if (bb.objs[i].id === c.id) { at = i; break; }
          if (at >= 0) bb.objs[at] = c; else bb.objs.push(c);
          if (!st.base[c.id]) st.baseN++; st.base[c.id] = c;
        }
        else if (e.k === 'bg' && typeof e.bg === 'string') { bb.bg = e.bg; st.baseBg = e.bg; }
      });
    });
  }

  /* ---------- pictures: send one (shrunk first), fetch the ones other devices sent ---------- */
  function api() { return window.MA_ACCOUNTS_API || '/_test-accounts/api/index.php'; }
  function imgUrl(a, key) { return api() + '?a=' + a + '&board=' + BOARD + '&k=' + encodeURIComponent(key); }
  function toBlob(c, type, q) { return new Promise(function (res) { c.toBlob(function (b) { res(b); }, type, q); }); }
  /* longest side 1600 px; WebP keeps see-through parts (JPEG on browsers that cannot make WebP, on white); smaller until under 400 KB */
  function shrink(blob) {
    var dec = window.createImageBitmap ? createImageBitmap(blob) : new Promise(function (res, rej) { var u = URL.createObjectURL(blob), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); res(im); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('decode')); }; im.src = u; });
    return dec.then(function (d) {
      var w0 = d.naturalWidth || d.width, h0 = d.naturalHeight || d.height, side = IMG_SIDE, q = 0.85, best = null;
      function pass() {
        var k = Math.min(1, side / Math.max(w0, h0)), w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
        var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d');
        return toBlob(c, 'image/webp', q).then(function (probe) {
          var webp = !!probe && probe.type === 'image/webp';
          if (!webp) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
          x.drawImage(d, 0, 0, w, h);
          return toBlob(c, webp ? 'image/webp' : 'image/jpeg', q);
        }).then(function (b) {
          if (b && (!best || b.size < best.size)) best = b;
          if (b && b.size <= IMG_AIM) return b;
          if (q > 0.55) q -= 0.15; else if (side > 600) { side = Math.round(side * 0.75); q = 0.8; } else return best;
          return pass();
        });
      }
      return pass();
    }).then(function (b) { if (!b || b.size > IMG_MAX) throw new Error('big'); return b; });
  }
  function upload(key) {
    if (st.up[key] || st.upBusy) return;
    var acc = A(); if (!acc || !acc.csrf) return;
    st.up[key] = 'busy'; st.upBusy = true;
    function fin(state, msg, retryMs) {
      st.upBusy = false;
      if (state) st.up[key] = state; else delete st.up[key];
      if (msg) L.say(msg, true);
      schedule(retryMs || 60);
    }
    L.imageBlob(key).then(function (blob) {
      if (!blob) { fin('skip'); return; }   // not stored on this device (private window): nothing to send
      return shrink(blob).then(function (small) {
        return fetch(imgUrl('wb-live-img-put', key), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': small.type, 'X-Requested-With': 'ma-accounts', 'X-CSRF-Token': acc.csrf, Accept: 'application/json' }, body: small })
          .then(function (r) { return r.json().catch(function () { return { ok: false, status: r.status }; }); })
          .then(function (j) {
            if (!st.on) { fin(null); return; }
            if (j && j.ok) { st.imgsUp++; fin('done'); return; }
            var e = j && j.error;
            if (e === 'too_many_pictures') fin('skip', 'The live board has as many pictures as it can hold. Clear it to add more. This picture stays on this screen.');
            else if (e === 'too_big') fin('skip', 'That picture is too big to send live. It stays on this screen.');
            else if (e === 'no_gd') fin('skip', 'Pictures cannot be sent live right now. This picture stays on this screen.');
            else if (e === 'not_image') fin('skip', 'That picture could not be sent live. It stays on this screen.');
            else if (e === 'rate_limited') fin(null, '', ((j.retry_after | 0) || 2) * 1000 + 300);
            else if (e === 'premium' || e === 'off' || e === 'signed_out') fin(null, '', QUIET_MS);   // the poll reply turns Live off and says why
            else fin(null, '', 3000);   // offline, or no server here: try again later; the picture stays on this screen meanwhile
          }, function () { fin(null, '', 3000); });
      }, function () { fin('skip', 'That picture is too big to send live. It stays on this screen.'); });
    }, function () { fin('skip'); });
  }
  /* incoming pictures: up to 30 at once (the fetch cap is 30 per 10 s, separate from strokes, so a full board loads in one go); skip ones this device already has */
  var GET_N = 30;
  function want(key) { if (!KEYRE.test(key) || st.downDone[key] || st.down.indexOf(key) >= 0 || st.downBusy[key] || L.hasImage(key)) return; st.down.push(key); setTimeout(pull, 0); }
  function pull() {
    if (!st.on) return;
    var wait = (st.downWait || 0) - Date.now();
    if (wait > 0) {   // a 429 set a shared wait: no picture fetch starts until it is over, even if other pictures just finished
      if (!st.downTimer) st.downTimer = setTimeout(function () { st.downTimer = 0; pull(); }, wait);
      return;
    }
    if (st.downTimer) { clearTimeout(st.downTimer); st.downTimer = 0; }
    var inflight = 0, k; for (k in st.downBusy) if (st.downBusy[k]) inflight++;
    for (var i = 0; i < st.down.length && inflight < GET_N; i++) {
      var key = st.down[i]; if (st.downBusy[key]) continue;
      st.downBusy[key] = 1; inflight++;
      (function (key) {
        function next(drop, ms) { delete st.downBusy[key]; if (drop) { st.down = st.down.filter(function (x) { return x !== key; }); st.downDone[key] = 1; } setTimeout(pull, ms || 0); }
        L.imageBlob(key).then(function (have) {
          if (have) { L.addImage(key, have).then(function () { next(true); }, function () { next(true); }); return; }   // already stored here
          return fetch(imgUrl('wb-live-img', key), { credentials: 'same-origin', headers: { 'X-Requested-With': 'ma-accounts' } }).then(function (r) {
            if (r.status === 200) return r.blob().then(function (b) { return L.addImage(key, b); }).then(function () { st.imgsDown++; next(true); }, function () { next(true); });
            if (r.status === 429) {
              var ra = parseInt(r.headers.get('Retry-After'), 10) || 2;
              var until = Date.now() + ra * 1000 + 300;
              if (until > (st.downWait || 0)) st.downWait = until;   // one shared wait for every picture
              next(false);   // clear this picture's loading state; pull() will not start any fetch until downWait
              return;
            }
            next(true);   // gone (a Clear, or older than a day): it shows as an empty box, like a picture that never loaded
          }, function () { next(false, 3000); });
        }, function () { next(false, 1000); });   // local lookup failed: clear loading state and try again shortly
      })(key);
    }
  }

  /* ---------- wiring ---------- */
  W.onChange = function (b) { if (st.on && b === L.liveBoard()) { st.lastAct = Date.now(); if (!st.inflight) schedule(Math.max(60, NUDGE_GAP - (Date.now() - st.lastSent))); else st.pending = true; } };
  document.addEventListener('visibilitychange', function () {
    if (!st.on) return;
    if (document.hidden) { clearTimeout(st.timer); st.timer = 0; setStatus('paused'); }
    else { setStatus(st.joined ? 'connected' : 'connecting'); st.lastAct = Date.now(); schedule(0); }
  });
  window.addEventListener('pagehide', function () { clearTimeout(st.timer); st.timer = 0; });
  window.addEventListener('ma-acc-state', refreshUi);
  /* MASwitches loads after this script; look again once it is there */
  var tries = 0; (function again() { refreshUi(); if (!window.MASwitches && tries++ < 20) setTimeout(again, 500); })();

  W.live = {
    state: function () { var b = L.liveBoard(); var busy = 0, k; for (k in st.downBusy) if (st.downBusy[k]) busy++; return { on: st.on, status: st.status, joined: st.joined, seq: st.seq, polls: st.polls, fails: st.fails, src: st.src, n: b ? L.count(b) : 0, live: !!b && L.isCurrent(b), timer: !!st.timer, imgsUp: st.imgsUp, imgsDown: st.imgsDown, up: Object.assign({}, st.up), down: st.down.length, downBusy: busy, downWait: st.downWait || 0 }; },
    on: function () { turnOn(true); }, off: function () { turnOff(true); }, poke: function () { schedule(0); pull(); }
  };
})();

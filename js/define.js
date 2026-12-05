/* Free dictionary look-up for vocab / custom-unit editors.
   Uses dictionaryapi.dev (no key). Never overwrites a teacher-typed definition.
   Auto-fills the first clean noun meaning across all API entries, or the first
   clean sense of any part of speech. Crude, sexual, adult, drug, prison, vulgar,
   offensive, slur, and labelled slang/obsolete/archaic senses are skipped. */
(function (root) {
  var API = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
  var KEY = 'ma:define:v1';
  var MAX = 250;
  var TTL = 30 * 24 * 60 * 60 * 1000;
  var TIMEOUT = 8000;

  function norm(w) {
    return String(w || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 40);
  }
  function isWord(w) {
    w = norm(w);
    return w.length >= 2 && /^[a-z][a-z0-9'-]*( [a-z][a-z0-9'-]*)?$/.test(w) && w.length <= 40;
  }
  function readCache() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || '{}');
      return o && typeof o === 'object' ? o : {};
    } catch (e) { return {}; }
  }
  function writeCache(o) {
    try {
      var keys = Object.keys(o);
      if (keys.length > MAX) {
        keys.sort(function (a, b) { return (o[a].t || 0) - (o[b].t || 0); });
        keys.slice(0, keys.length - MAX).forEach(function (k) { delete o[k]; });
      }
      localStorage.setItem(KEY, JSON.stringify(o));
    } catch (e) { /* quota / private mode */ }
  }
  function fromCache(word) {
    var o = readCache()[word];
    if (!o || (Date.now() - (o.t || 0)) > TTL) return null;
    return o;
  }
  function putCache(word, rec) {
    var o = readCache();
    o[word] = rec;
    writeCache(o);
  }

  function tidy(s) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    // First sentence if it's long and has a clear period.
    var sent = s.match(/^([\s\S]{20,140}?[a-z0-9)])\.\s+[A-Z]/);
    if (sent && s.length > 140) s = sent[1] + '.';
    if (s.length > 160) {
      s = s.slice(0, 157).replace(/\s+\S*$/, '');
      if (!/[.!?]$/.test(s)) s += '…';
    }
    return s;
  }
  var LABEL_RE = /\(\s*(?:[^)]*\b)?(?:vulgar|slang|offensive|derogatory|obsolete|archaic|pejorative|slur)\b[^)]*\)/i;
  var LABEL_START = /^(?:an? )?(?:vulgar|slang|offensive|derogatory|obsolete|archaic|pejorative|slur)\b/i;
  var ADULT_RE = /\b(vulgar|offensive|obscene|sexual|vulgarity|penis|vagina|vulva|rectum|anus|semen|erotic|pornograph(?:y|ic)?|copulat(?:e|ion)|erection|genitals?)\b/i;
  var DRUG_RE = /\b(cocaine|heroin|methamphetamine|marijuana|cannabis|narcotic)\b/i;
  var PRISON_CRUDE = /\b(for use in prison|prison slang|conceal(?:ed|ing)? in the rectum)\b/i;
  function isBadSense(raw) {
    var d = String(raw || '');
    if (!d.trim()) return true;
    if (ADULT_RE.test(d) || DRUG_RE.test(d) || PRISON_CRUDE.test(d)) return true;
    if (LABEL_RE.test(d) || LABEL_START.test(d.trim())) return true;
    return false;
  }
  /* First clean noun across every API entry; otherwise the first clean sense
     of any part of speech. Returns null if nothing is suitable for a classroom. */
  function pickDef(data) {
    if (!Array.isArray(data) || !data.length) return null;
    var nouns = [], others = [];
    var e, i, j, meanings, defs, d, text, pos, rec;
    for (e = 0; e < data.length; e++) {
      meanings = data[e] && data[e].meanings;
      if (!Array.isArray(meanings)) continue;
      for (i = 0; i < meanings.length; i++) {
        defs = meanings[i].definitions || [];
        pos = meanings[i].partOfSpeech || '';
        for (j = 0; j < defs.length; j++) {
          d = defs[j] && defs[j].definition;
          if (isBadSense(d)) continue;
          text = tidy(d);
          if (!text) continue;
          rec = { def: text, pos: pos };
          if (String(pos).toLowerCase() === 'noun') nouns.push(rec);
          else others.push(rec);
        }
      }
    }
    return nouns[0] || others[0] || null;
  }

  function lookup(word) {
    word = norm(word);
    if (!isWord(word)) {
      return Promise.resolve({ ok: false, word: word, error: 'invalid' });
    }
    var kid = kidDef(word);
    if (kid) return Promise.resolve({ ok: true, word: word, def: kid.def, pos: kid.pos, override: true });
    var hit = fromCache(word);
    if (hit) {
      if (hit.miss) return Promise.resolve({ ok: false, word: word, error: 'not-found', cached: true });
      if (hit.def) return Promise.resolve({ ok: true, word: word, def: hit.def, pos: hit.pos || '', cached: true });
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return Promise.resolve({ ok: false, word: word, error: 'offline' });
    }
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) try { ctrl.abort(); } catch (e) {} }, TIMEOUT);
    return fetch(API + encodeURIComponent(word), {
      signal: ctrl ? ctrl.signal : undefined,
      credentials: 'omit',
      referrerPolicy: 'no-referrer'
    }).then(function (res) {
      if (res.status === 404) {
        putCache(word, { miss: true, t: Date.now() });
        return { ok: false, word: word, error: 'not-found' };
      }
      if (!res.ok) return { ok: false, word: word, error: 'http' };
      return res.json().then(function (data) {
        var picked = pickDef(data);
        if (!picked) {
          putCache(word, { miss: true, t: Date.now() });
          return { ok: false, word: word, error: 'not-found' };
        }
        putCache(word, { def: picked.def, pos: picked.pos, t: Date.now() });
        return { ok: true, word: word, def: picked.def, pos: picked.pos };
      });
    }).catch(function () {
      return { ok: false, word: word, error: 'network' };
    }).then(function (r) {
      clearTimeout(timer);
      return r;
    });
  }

  /* KID_DEFS (content QA): the starter-list words whose first dictionary meaning is wrong, odd or too hard for
     kids (for example "lake" or "cloud" or "ice cap"). They are answered here, before the cache and before the API.
     Keep in step with quiet-water/js/words.js and js/games-data.js. Own wording. */
  var KID_DEFS = {
    'lake': 'A large body of water with land all around it. Most lakes hold fresh water.',
    'cloud': 'A floating group of tiny water drops or ice crystals that form when water vapor condenses.',
    'ice cap': 'A thick dome of ice and snow that covers land near the North Pole or South Pole.',
    'pollution': 'Harmful stuff like trash, oil or chemicals that makes water, air or land dirty and unsafe.',
    'factor': 'A number you multiply to get another number.',
    'product': 'The answer when you multiply.',
    'difference': 'The answer when you subtract.',
    'equation': 'A math sentence with an equals sign.',
    'perimeter': 'The distance around a shape.',
    'collection': 'When fallen water gathers in oceans, lakes, rivers and underground, ready to start the cycle again.',
    'watershed': 'All the land where rain and melting snow drain into the same river, lake or stream.',
    'reservoir': 'A human-made lake where water is stored so a town can use it later.',
    'erosion': 'When wind, water or ice slowly wears away rock and soil and carries it somewhere else.',
    'infiltration': 'When water soaks down through the soil and seeps into the ground.',
    'runoff': 'Rain or melted snow that flows over the ground instead of soaking in, carrying water downhill.',
    'transpiration': 'When plants pull water up through their roots and release it as water vapor from their leaves.',
    'condensation': 'When water vapor cools down and turns back into tiny drops of liquid water, like on a cold glass.',
    'irrigation': 'Bringing water to crops through ditches, pipes or sprinklers so they can grow.',
    'conservation': 'Using water wisely and not wasting it, so there is enough for people, plants and animals.',
    'river': 'A large, flowing body of fresh water that travels downhill and empties into a lake or the ocean.',
    'dam': 'A strong wall built across a river to hold back water and make a reservoir.',
    'channel': 'A narrow stretch of water, or the deep path a river cuts, that carries water between two places.',
    'wetland': 'Land that is soaked or covered with water for much of the year, like a marsh or a swamp.',
    'rainfall': 'Drops of liquid water that fall from clouds. Rainfall is measured in inches or centimeters.',
    'water vapor': 'Water in the form of a gas. You cannot see it, but it is in the air all around us.',
    'water treatment': 'A place where dirty water is cleaned with filters so it is safe to drink.'
  };
  function kidDef(word) {
    return Object.prototype.hasOwnProperty.call(KID_DEFS, word) ? { def: KID_DEFS[word], pos: 'noun' } : null;
  }

  function formatDef(r) {
    if (!r || !r.ok || !r.def) return '';
    if (r.pos) return r.pos + ' — ' + r.def;
    return r.def;
  }

  function setStatus(el, kind, text) {
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || '';
    el.setAttribute('data-define', kind || '');
  }

  function bindFields(termEl, defEl, statusEl, opts) {
    opts = opts || {};
    if (!termEl || !defEl) return;
    var t = 0, seq = 0;
    var lastAutoWord = '';
    var lastAutoDef = '';
    var userEdited = false;

    function currentWord() { return norm(termEl.value); }
    function currentDef() { return String(defEl.value || '').trim(); }
    function mayFill() {
      var d = currentDef();
      if (!d) return true;
      if (userEdited) return false;
      return d === lastAutoDef && lastAutoWord !== currentWord();
    }

    defEl.addEventListener('input', function () {
      var d = currentDef();
      if (d && d !== lastAutoDef) userEdited = true;
      if (!d) userEdited = false;
    });

    function run(force) {
      var word = currentWord();
      if (!isWord(word)) {
        if (!currentDef()) setStatus(statusEl, '', '');
        return;
      }
      if (!mayFill()) return;
      var my = ++seq;
      setStatus(statusEl, 'busy', 'Looking up…');
      lookup(word).then(function (r) {
        if (my !== seq) return;
        if (!mayFill() && currentDef() && currentDef() !== lastAutoDef) {
          setStatus(statusEl, '', '');
          return;
        }
        if (r.ok) {
          var text = formatDef(r);
          defEl.value = text;
          lastAutoWord = word;
          lastAutoDef = text;
          userEdited = false;
          setStatus(statusEl, 'ok', '');
          if (typeof opts.onFilled === 'function') opts.onFilled(text, r);
          try { defEl.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
        } else if (r.error === 'not-found' || r.error === 'invalid') {
          setStatus(statusEl, 'miss', 'No definition found, type your own');
        } else if (r.error === 'offline') {
          setStatus(statusEl, 'err', 'Offline — type your own definition');
        } else {
          setStatus(statusEl, 'err', 'Couldn’t look that up, type your own');
        }
      });
    }

    function schedule() {
      clearTimeout(t);
      t = setTimeout(function () { run(false); }, 550);
    }
    termEl.addEventListener('input', schedule);
    termEl.addEventListener('blur', function () {
      clearTimeout(t);
      run(false);
    });
    return { lookup: function () { run(true); }, schedule: schedule };
  }

  function splitPair(line) {
    var s = String(line || '').trim();
    if (!s) return null;
    var m;
    if (s.indexOf('|') >= 0) {
      m = s.indexOf('|');
      return { word: s.slice(0, m).trim(), def: s.slice(m + 1).trim() };
    }
    if (s.indexOf('\t') >= 0) {
      m = s.indexOf('\t');
      return { word: s.slice(0, m).trim(), def: s.slice(m + 1).trim() };
    }
    if ((m = s.search(/\s[=–—-]\s/)) >= 0) {
      return { word: s.slice(0, m).trim(), def: s.slice(m + 3).trim() };
    }
    return { word: s, def: '' };
  }

  function bindPairTextarea(ta, statusEl, opts) {
    opts = opts || {};
    if (!ta) return;
    var timer = 0, seq = 0;

    function linesOf() { return String(ta.value || '').split(/\r?\n/); }

    function apply(word, text) {
      var lines = linesOf();
      var i, p, next = lines.slice();
      var changed = false;
      for (i = 0; i < lines.length; i++) {
        p = splitPair(lines[i]);
        if (!p || norm(p.word) !== word) continue;
        if (p.def) continue; /* never overwrite a meaning already in the line */
        next[i] = p.word + ' | ' + text;
        changed = true;
      }
      if (changed) {
        var start = ta.selectionStart, end = ta.selectionEnd;
        ta.value = next.join('\n');
        try { ta.setSelectionRange(start, end); } catch (e) {}
        try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
        if (typeof opts.onFilled === 'function') opts.onFilled(word, text);
      }
    }

    function pending() {
      var out = [];
      var seen = Object.create(null);
      linesOf().forEach(function (line) {
        var p = splitPair(line);
        if (!p || !isWord(p.word) || p.def) return;
        var w = norm(p.word);
        if (seen[w]) return;
        seen[w] = true;
        out.push(w);
      });
      return out;
    }

    function run() {
      var words = pending();
      if (!words.length) return;
      var my = ++seq;
      setStatus(statusEl, 'busy', 'Looking up…');
      var i = 0, filled = 0, missed = 0, failed = 0;
      function next() {
        if (my !== seq) return;
        if (i >= words.length) {
          if (filled && !missed && !failed) setStatus(statusEl, 'ok', '');
          else if (missed && !filled && !failed) setStatus(statusEl, 'miss', 'No definition found, type your own');
          else if (failed && !filled) setStatus(statusEl, 'err', 'Couldn’t look that up, type your own');
          else if (filled) setStatus(statusEl, 'ok', '');
          else setStatus(statusEl, '', '');
          return;
        }
        var word = words[i++];
        lookup(word).then(function (r) {
          if (my !== seq) return;
          if (r.ok) { apply(word, formatDef(r)); filled++; }
          else if (r.error === 'not-found' || r.error === 'invalid') missed++;
          else failed++;
          next();
        });
      }
      next();
    }

    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(run, 650);
    }
    ta.addEventListener('input', schedule);
    ta.addEventListener('blur', function () { clearTimeout(timer); run(); });
    return { lookup: run, schedule: schedule };
  }

  function ensureStatus(afterEl, id) {
    if (!afterEl || !afterEl.parentNode) return document.getElementById(id);
    var el = document.getElementById(id);
    if (el) return el;
    el = document.createElement('p');
    el.id = id;
    el.className = 'define-status';
    el.hidden = true;
    el.setAttribute('aria-live', 'polite');
    afterEl.parentNode.insertBefore(el, afterEl.nextSibling);
    return el;
  }

  function ensureLookUp(afterEl, id, label) {
    if (!afterEl || !afterEl.parentNode) return document.getElementById(id);
    var el = document.getElementById(id);
    if (el) return el;
    el = document.createElement('button');
    el.type = 'button';
    el.id = id;
    el.className = 'define-lookup';
    el.textContent = label || 'Look up';
    afterEl.parentNode.insertBefore(el, afterEl.nextSibling);
    return el;
  }

  function wirePairEditor(opts) {
    opts = opts || {};
    var ta = document.getElementById('edText');
    if (!ta || ta.getAttribute('data-define-wired')) return null;
    ta.setAttribute('data-define-wired', '1');
    var after = (ta.closest && ta.closest('label')) || ta;
    var status = ensureStatus(after, 'edDefStatus');
    var btn = ensureLookUp(status, 'edLookUp', 'Look up meanings');
    var api = bindPairTextarea(ta, status, opts);
    if (btn && api) btn.addEventListener('click', function () { api.lookup(); });
    return api;
  }

  root.MADefine = {
    lookup: lookup,
    pickDef: pickDef,
    formatDef: formatDef,
    isWord: isWord,
    norm: norm,
    bindFields: bindFields,
    bindPairTextarea: bindPairTextarea,
    wirePairEditor: wirePairEditor,
    KEY: KEY
  };
})(window);

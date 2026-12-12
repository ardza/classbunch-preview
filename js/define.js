// Judge, 2026-12-12: compound words (gunfire, sexist), Cyrillic/Greek lookalikes and spaced-out letters (k.i.l.l) are blocked too; only real part-of-speech words count as a starter-meaning prefix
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
  /* KID_SAFE_BLOCK: words and phrases that must never appear in an auto-filled meaning (whole words, any capitals).
     Covers sexual and adult topics, drugs and alcohol, violence and gore, weapons, slurs, profanity, and dictionary
     labels such as vulgar, offensive, slang or derogatory. When in doubt a sense is skipped: if no clean sense is left,
     the meaning stays empty for the teacher to type. This list is only read by code; it is never shown on a page. */
  var KID_SAFE_BLOCK = {
    sexual: ['sex', 'sexual', 'sexually', 'sexy', 'sexuality', 'intercourse', 'prostitut*', 'hooker', 'hookers', 'brothel', 'nude', 'nudes', 'nudity',
      'naked', 'nakedness', 'undress*', 'stripper', 'erotic', 'erotica', 'porn', 'pornograph*', 'obscen*', 'lewd', 'lust', 'lustful', 'orgasm',
      'masturbat*', 'condom', 'condoms', 'penis', 'vagina', 'vulva', 'genital', 'genitals', 'genitalia', 'breast', 'breasts', 'nipple', 'nipples',
      'buttock', 'buttocks', 'butt', 'butts', 'anus', 'rectum', 'semen', 'sperm', 'testicle', 'testicles', 'scrotum', 'pubic', 'phallus',
      'copulat*', 'erection', 'rape', 'raped', 'raping', 'rapist', 'incest', 'molest*', 'pedophil*', 'paedophil*', 'fetish', 'brothels',
      'whore', 'whores', 'slut', 'sluts', 'harlot', 'concubine', 'virginity', 'seduc*', 'arous*'],
    drugs: ['drug', 'drugs', 'cocaine', 'heroin', 'methamphetamine', 'meth', 'marijuana', 'marihuana', 'cannabis', 'narcotic', 'narcotics', 'opium',
      'opioid', 'opioids', 'lsd', 'ecstasy', 'crack cocaine', 'hallucinogen*', 'intoxicat*', 'drunk', 'drunken', 'drunkenness', 'alcohol', 'alcoholic',
      'alcoholism', 'beer', 'wine', 'liquor', 'whisky', 'whiskey', 'vodka', 'tobacco', 'cigarette', 'cigarettes', 'cigar', 'cigars', 'nicotine',
      'vape', 'vaping', 'overdose'],
    violence: ['kill', 'kills', 'killed', 'killing', 'killer', 'killers', 'murder', 'murders', 'murdered', 'murdering', 'murderer', 'murderers',
      'death', 'deaths', 'dead', 'deadly', 'die', 'dies', 'died', 'dying', 'slay', 'slain', 'slaughter', 'slaughtered', 'massacre', 'suicide',
      'wound', 'wounds', 'wounded', 'injure', 'injured', 'injury', 'injuries', 'blood', 'bloody', 'bleed', 'bleeding', 'gore', 'gory', 'corpse',
      'corpses', 'shoot', 'shoots', 'shooting', 'shot', 'stab', 'stabbed', 'stabbing', 'torture', 'tortured', 'beat up', 'strangle', 'strangled',
      'choke', 'choked', 'violent', 'violence', 'assault', 'assaulted', 'attack', 'attacked', 'abuse', 'abused', 'war', 'wars', 'warfare',
      'execute', 'executed', 'execution', 'hang', 'hanged', 'hanging', 'lynch*', 'terroris*', 'kidnap*', 'fight', 'fights', 'fighting', 'fought',
      'punch', 'punched', 'hit', 'hits', 'hitting', 'destroy', 'destroyed'],
    weapons: ['gun', 'guns', 'rifle', 'rifles', 'pistol', 'pistols', 'bullet', 'bullets', 'bomb', 'bombs', 'bombing', 'explos*', 'grenade', 'missile',
      'weapon', 'weapons', 'sword', 'swords', 'dagger', 'knife', 'knives', 'ammunition', 'ammo'],
    slurs: ['nigger', 'nigga', 'fag', 'fags', 'faggot', 'fagots', 'queer', 'retard', 'retarded', 'spic', 'chink', 'kike', 'coon', 'wetback', 'gook',
      'tranny', 'cripple', 'gypsy', 'negro', 'negroes', 'negro woman', 'squaw', 'redskin'],
    profanity: ['damn', 'damned', 'dammit', 'hell', 'crap', 'shit', 'shitty', 'fuck', 'fucked', 'fucking', 'fucker', 'bitch', 'bitches', 'bastard',
      'ass', 'asses', 'asshole', 'arse', 'piss', 'pissed', 'dick', 'dicks', 'cock', 'cocks', 'tit', 'tits', 'bollocks', 'bugger', 'goddamn',
      'excrement', 'feces', 'faeces', 'urine', 'urinate', 'poop', 'fart', 'farts'],
    labels: ['vulgar', 'vulgarity', 'offensive', 'offensively', 'slang', 'derogatory', 'obscene', 'pejorative', 'slur', 'taboo', 'coarse', 'informal insult',
      'obsolete', 'archaic', 'informal', 'colloquial', 'euphemism', 'euphemistic', 'humorous', 'jocular', 'dialect', 'chiefly british informal',
      'disparaging', 'contemptuous', 'insult', 'insulting', 'profane', 'profanity', 'ethnic slur', 'racial']
  };
  /* Missing roots named in review: porn, sext, drug (and a few close forms). */
  ['porn', 'porno', 'sext', 'sexting'].forEach(function (w) { if (KID_SAFE_BLOCK.sexual.indexOf(w) < 0) KID_SAFE_BLOCK.sexual.push(w); });
  ['firearm', 'firearms'].forEach(function (w) { if (KID_SAFE_BLOCK.weapons.indexOf(w) < 0) KID_SAFE_BLOCK.weapons.push(w); });
  ['drug', 'drugged', 'stoned'].forEach(function (w) { if (KID_SAFE_BLOCK.drugs.indexOf(w) < 0) KID_SAFE_BLOCK.drugs.push(w); });

  /* ---- normalizer used for every typed word and every sense ----
     1. NFKC (fullwidth and other compatibility letters become plain letters)
     2. drop zero-width and other format characters, and accents
     3. lower case
     4. Cyrillic and Greek lookalike letters become the plain letter they imitate (Cyrillic a, e, o, p, c, x, y, i, j, k, m, t, v-like b, n-like h; Greek a, e, o, p, v, t, k, i, u, x)
     5. common digit / symbol swaps: 1 -> i or l, 3 -> e, 0 -> o, 4 -> a, 5 -> s, 7 -> t, @ -> a, $ -> s */
  var HOMOGLYPHS = {
    '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p', '\u0441': 'c', '\u0445': 'x', '\u0443': 'y', '\u0456': 'i', '\u0458': 'j',
    '\u043a': 'k', '\u043c': 'm', '\u0442': 't', '\u0432': 'b', '\u043d': 'h', '\u0455': 's', '\u0501': 'd', '\u04cf': 'l', '\u051b': 'q',
    '\u051d': 'w', '\u04bb': 'h', '\u0475': 'v',
    '\u03b1': 'a', '\u03b5': 'e', '\u03bf': 'o', '\u03c1': 'p', '\u03bd': 'v', '\u03c4': 't', '\u03ba': 'k', '\u03b9': 'i', '\u03c5': 'u', '\u03c7': 'x', '\u03c2': 's'
  };
  var LEET = { '1': 'il', '3': 'e', '0': 'o', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };
  function baseNormalize(text) {
    var d = String(text == null ? '' : text);
    try { d = d.normalize('NFKC'); } catch (e) {}
    d = d.replace(/[\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]/g, '');
    try { d = d.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
    d = d.toLowerCase().replace(/[\u2019']/g, '');
    return d.replace(/[\u0430\u0435\u043e\u0440\u0441\u0445\u0443\u0456\u0458\u043a\u043c\u0442\u0432\u043d\u0455\u0501\u04cf\u051b\u051d\u04bb\u0475\u03b1\u03b5\u03bf\u03c1\u03bd\u03c4\u03ba\u03b9\u03c5\u03c7\u03c2]/g, function (c) { return HOMOGLYPHS[c] || c; });
  }
  /* Every leet reading of the text (capped so a long text cannot blow up). */
  function leetVariants(d) {
    var outs = [''], i, j, k, ch, opts, next;
    for (i = 0; i < d.length; i++) {
      ch = d[i];
      opts = Object.prototype.hasOwnProperty.call(LEET, ch) ? LEET[ch] : ch;
      next = [];
      for (j = 0; j < outs.length; j++) for (k = 0; k < opts.length; k++) next.push(outs[j] + opts[k]);
      outs = next.length > 32 ? next.slice(0, 32) : next;
    }
    return outs;
  }
  /* Roots and phrases, split into single roots and multi-word phrases. A trailing * means "this start". */
  var ROOTS = {}, PREFIX_ROOTS = [], PHRASES = [], COMPOUND_TAILS = ['man', 'men', 'woman', 'women', 'shed', 'bath', 'lust', 'hound', 'person', 'people'];
  (function buildRoots() {
    var k, i, w, star;
    for (k in KID_SAFE_BLOCK) if (Object.prototype.hasOwnProperty.call(KID_SAFE_BLOCK, k)) {
      for (i = 0; i < KID_SAFE_BLOCK[k].length; i++) {
        w = KID_SAFE_BLOCK[k][i].toLowerCase();
        star = /\*$/.test(w);
        w = w.replace(/\*$/, '');
        if (w.indexOf(' ') >= 0) { PHRASES.push(w); continue; }
        if (star) PREFIX_ROOTS.push(w); else ROOTS[w] = 1;
      }
    }
  })();
  function rootHit(tok) {
    var i;
    if (Object.prototype.hasOwnProperty.call(ROOTS, tok)) return true;
    for (i = 0; i < PREFIX_ROOTS.length; i++) if (tok.indexOf(PREFIX_ROOTS[i]) === 0) return true;
    return false;
  }
  /* Stems of one token: the token, minus -s/-es/-ed/-ing/-er/-ers/-ings (up to twice), with doubled
     consonants undone (stabbing -> stabb -> stab), plus y -> i changes (bodies). */
  function stemsOf(tok) {
    var out = {}, queue = [tok], n = 0, cur, sufs = ['ings', 'ers', 'ing', 'ed', 'es', 'er', 's'], i, st, dd;
    while (queue.length && n < 40) {
      cur = queue.shift(); n++;
      if (out[cur]) continue;
      out[cur] = 1;
      for (i = 0; i < sufs.length; i++) {
        if (cur.length - sufs[i].length >= 3 && cur.slice(-sufs[i].length) === sufs[i]) {
          st = cur.slice(0, -sufs[i].length);
          queue.push(st);
          dd = /(bb|dd|gg|ll|mm|nn|pp|rr|tt|zz)$/.exec(st);
          if (dd) queue.push(st.slice(0, -1));
          if (/i$/.test(st) && /^(es|ed)$/.test(sufs[i])) queue.push(st.slice(0, -1) + 'y');
        }
      }
      if (/ied$/.test(cur) && cur.length >= 5) queue.push(cur.slice(0, -3) + 'y');
    }
    return Object.keys(out);
  }
  /* Innocent words that happen to contain a blocked root once endings are stripped. */
  var SAFE_WORDS = { butter: 1, butterfly: 1, butterflies: 1, buttermilk: 1, buttercup: 1, assess: 1, assessed: 1, assesses: 1, assessing: 1, assessment: 1, assessments: 1, asset: 1, assets: 1 };
  /* Compounds and endings built on a strong blocked word (gunfire, bombshell, murderous, nudist, sexist, drugstore, warlord, shootout, knifed):
     a strong head followed by exactly one known joining piece. Only these heads, so words like assist, classic or grape are untouched. */
  var COMPOUND_HEADS = ['gun', 'bomb', 'knife', 'knif', 'murder', 'nud', 'sex', 'drug', 'war', 'shoot', 'shot', 'kill', 'blood', 'stab'];
  var COMPOUND_JOINS = { fire: 1, shot: 1, shots: 1, point: 1, shell: 1, shells: 1, out: 1, store: 1, stores: 1, lord: 1, lords: 1, powder: 1, gun: 1, ist: 1, ists: 1, ism: 1, ous: 1, ed: 1, ing: 1, er: 1, ers: 1, s: 1, es: 1 };
  function headJoinBlocked(st) {
    var i, head;
    for (i = 0; i < COMPOUND_HEADS.length; i++) {
      head = COMPOUND_HEADS[i];
      if (st.length > head.length && st.indexOf(head) === 0 && Object.prototype.hasOwnProperty.call(COMPOUND_JOINS, st.slice(head.length))) return true;
    }
    return false;
  }
  function tokenBlocked(tok) {
    if (Object.prototype.hasOwnProperty.call(SAFE_WORDS, tok)) return false;
    var stems = stemsOf(tok), i, j, st, root;
    for (i = 0; i < stems.length; i++) {
      st = stems[i];
      if (rootHit(st) || headJoinBlocked(st)) return true;
      /* compounds: a blocked root at the start or end of the token, next to a known joining word */
      for (j = 0; j < COMPOUND_TAILS.length; j++) {
        var tail = COMPOUND_TAILS[j];
        if (st.length > tail.length + 2 && st.slice(-tail.length) === tail && rootHit(st.slice(0, -tail.length))) return true;
        if (st.length > tail.length + 2 && st.indexOf(tail) === 0 && rootHit(st.slice(tail.length))) return true;
      }
    }
    return false;
  }
  function variantBlocked(v) {
    var tokens = v.split(/[^a-z0-9@$]+/).filter(Boolean), i, j;
    for (i = 0; i < tokens.length; i++) if (tokenBlocked(tokens[i])) return true;
    /* phrases such as "beat up" */
    var joined = ' ' + tokens.join(' ') + ' ';
    for (j = 0; j < PHRASES.length; j++) if (joined.indexOf(' ' + PHRASES[j] + ' ') >= 0) return true;
    return false;
  }
  /* Spaced or dotted letters (k i l l, k.i.l.l, k-i-l-l, k.i.l.l.ing): runs of single letters are read as one word,
     alone and with the word right after the run. Checked on the plain text, not the digit swaps, so sums like "4 + 5 + 5" are left alone. */
  function spacedBlocked(d) {
    var tokens = d.split(/[^a-z0-9]+/).filter(Boolean), i = 0, j, k, run, joined, next;
    while (i < tokens.length) {
      if (!/^[a-z]$/.test(tokens[i])) { i++; continue; }
      j = i; while (j < tokens.length && j - i < 16 && /^[a-z]$/.test(tokens[j])) j++;
      run = tokens.slice(i, j);
      for (k = 0; k < run.length - 1; k++) {
        for (var m = k + 2; m <= run.length; m++) {
          joined = run.slice(k, m).join('');
          if (joined.length < 3) continue;
          if (tokenBlocked(joined)) return true;
          next = m === run.length ? tokens[j] : undefined;
          if (next !== undefined && /^[a-z]+$/.test(next) && tokenBlocked(joined + next)) return true;
        }
      }
      i = j;
    }
    return false;
  }
  /* True when text holds a blocked word or phrase (or is empty). Same normalizer for typed words and senses. */
  function isBlockedText(text) {
    var d = baseNormalize(text);
    if (!d.trim()) return true;
    if (spacedBlocked(d)) return true;
    var vs = leetVariants(d), i;
    for (i = 0; i < vs.length; i++) if (variantBlocked(vs[i])) return true;
    return false;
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
    if (isBlockedText(d)) return true;
    return false;
  }
  /* First clean noun across every API entry; otherwise the first clean sense
     of any part of speech. Returns null if nothing is suitable for a classroom. */
  /* Every clean sense, nouns first, then the rest, each in dictionary order. */
  function cleanSenses(data) {
    if (!Array.isArray(data) || !data.length) return [];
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
    return nouns.concat(others);
  }
  function pickDef(data) {
    var all = cleanSenses(data);
    return all[0] || null;
  }

  function lookup(word) {
    var raw = word;
    word = norm(word);
    /* Hand-checked kid-friendly overrides come first (some of these words are on the block list, but their override is fine for kids). */
    var kid = isWord(word) ? kidDef(word) : null;
    if (kid) return Promise.resolve({ ok: true, word: word, def: kid.def, pos: kid.pos, override: true, cands: [{ def: kid.def, pos: kid.pos }] });
    /* A word on the kid-safe list is never looked up and never filled (checked on the normalized text, so disguised spellings count too). */
    if (String(raw == null ? '' : raw).trim() && isBlockedText(raw)) return Promise.resolve({ ok: false, word: word, error: 'blocked', blocked: true });
    if (!isWord(word)) {
      return Promise.resolve({ ok: false, word: word, error: 'invalid' });
    }
    var hit = fromCache(word);
    if (hit) {
      if (hit.miss) return Promise.resolve({ ok: false, word: word, error: 'not-found', cached: true });
      var cachedCands = (Array.isArray(hit.cands) ? hit.cands : (hit.def ? [{ def: hit.def, pos: hit.pos || '' }] : [])).filter(function (c) { return c && c.def && !isBlockedText(c.def); });
      if (cachedCands.length) return Promise.resolve({ ok: true, word: word, def: cachedCands[0].def, pos: cachedCands[0].pos || '', cached: true, cands: cachedCands });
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
        var cands = cleanSenses(data).slice(0, 12);
        var picked = cands[0];
        if (!picked) {
          putCache(word, { miss: true, t: Date.now() });
          return { ok: false, word: word, error: 'not-found' };
        }
        putCache(word, { def: picked.def, pos: picked.pos, cands: cands, t: Date.now() });
        return { ok: true, word: word, def: picked.def, pos: picked.pos, cands: cands };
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
    'water treatment': 'A place where dirty water is cleaned with filters so it is safe to drink.',
    'kid': 'A child; a young person.',
    'kids': 'Children; young people.',
    'extinct': 'No longer living anywhere on Earth, like the dinosaurs.',
    'war': 'When countries or large groups of people use armies against each other.',
    'battle': 'When two armies or sides meet to try to win.',
    'predator': 'An animal that hunts other animals for food.',
    'prey': 'An animal that is hunted by another animal for food.'
  };
  function kidDef(word) {
    return Object.prototype.hasOwnProperty.call(KID_DEFS, word) ? { def: KID_DEFS[word], pos: 'noun' } : null;
  }

  function formatDef(r) {
    if (!r || !r.ok || !r.def) return '';
    if (r.pos) return r.pos + ' — ' + r.def;
    return r.def;
  }

  /* Keep an auto-filled meaning inside a field's character limit (the Quiet Time unit maker keeps 140),
     cutting at a word break so it never ends mid-word. */
  function fitTo(text, max) {
    text = String(text || '');
    max = +max;
    if (!max || text.length <= max) return text;
    var m = /^([a-z]+ \u2014 )([\s\S]*)$/i.exec(text);
    var prefix = m ? m[1] : '', body = m ? m[2] : text;
    var room = max - prefix.length - 1;           /* room for the meaning itself, leaving space for the ellipsis */
    if (room < MIN_BODY) return '';               /* only the part of speech would fit: give up on this sense */
    var cut = body.slice(0, room).replace(/\s+\S*$/, '').replace(/[\s,;:\u2014-]+$/, '');
    /* A hard cut is only used when it still shows most of the room; if the word-break cut left almost nothing, give up on this sense. */
    if (cut.length < Math.max(MIN_BODY, Math.floor(room * 0.5))) {
      var hard = body.slice(0, room).replace(/[\s,;:\u2014-]+$/, '');
      if (cut.length < MIN_BODY && !/\s/.test(body.slice(0, room + 1).trim()) && hard.length >= MIN_BODY) cut = hard;   /* one very long word */
      else return '';
    }
    return prefix + cut + '\u2026';
  }
  var MIN_BODY = 12;

  /* The first clean sense whose fitted text is a real meaning (never just "noun\u2026"). '' if none fits. */
  function fitResult(r, max) {
    var cands = (r && Array.isArray(r.cands) && r.cands.length) ? r.cands : (r && r.def ? [{ def: r.def, pos: r.pos || '' }] : []);
    var clean = [], i, c, full;
    for (i = 0; i < cands.length; i++) {
      c = cands[i];
      if (c && c.def && !isBlockedText(c.def)) clean.push(formatDef({ ok: true, def: c.def, pos: c.pos }));
    }
    /* 1) the first clean sense that fits whole */
    for (i = 0; i < clean.length; i++) if (!max || clean[i].length <= max) return clean[i];
    /* 2) otherwise the first clean sense that can be shortened to a real meaning */
    for (i = 0; i < clean.length; i++) { full = fitTo(clean[i], max); if (full) return full; }
    return '';
  }

  var BLOCKED_MSG = 'I can\u2019t suggest a meaning for this word. Please type your own.';

  function setStatus(el, kind, text) {
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || '';
    el.setAttribute('data-define', kind || '');
    /* Inside a scrolling pop-up, keep a message that is just out of sight in view (no smooth scrolling). */
    if (text && el.classList && el.classList.contains('ue-row-status')) {
      keepInView(el);
      /* Layout can still settle (fonts, keyboard, focus moving to the next field), so check again a few times. */
      [60, 250, 600].forEach(function (ms) { setTimeout(function () { if (!el.hidden) keepInView(el); }, ms); });
    }
  }
  function keepInView(el) {
      try {
        var box = el.closest('.mb');
        if (box && box.scrollHeight > box.clientHeight) {
          var r = el.getBoundingClientRect(), br = box.getBoundingClientRect();
          if (r.bottom > br.bottom) box.scrollTop += r.bottom - br.bottom + 8;
          else if (r.top < br.top) box.scrollTop -= br.top - r.top + 8;
        }
      } catch (e) {}
  }

  function bindFields(termEl, defEl, statusEl, opts) {
    opts = opts || {};
    if (!termEl || !defEl) return;
    var t = 0, seq = 0;
    var lastAutoWord = '';
    var lastAutoDef = '';
    var userEdited = false;
    /* A saved meaning that auto define filled earlier (the row remembers it) counts as auto, so changing the word
       clears it and looks the new word up. A meaning the teacher typed is never replaced. */
    var savedAuto = opts.autoWord ? norm(opts.autoWord) : '';
    function isAuto() {
      var d = currentDef();
      if (!d) return false;
      if (d === lastAutoDef) return true;
      return !!savedAuto && !userEdited && d === String(opts.autoDef || '').trim();
    }
    function autoOwner() { return lastAutoDef && currentDef() === lastAutoDef ? lastAutoWord : savedAuto; }

    function currentWord() { return norm(termEl.value); }
    function currentDef() { return String(defEl.value || '').trim(); }
    function markAuto(on) {
      if (typeof opts.onAutoChange === 'function') opts.onAutoChange(on, on ? lastAutoWord : '');
    }
    function mayFill() {
      var d = currentDef();
      if (!d) return true;
      if (userEdited) return false;
      if (isAuto()) return autoOwner() !== currentWord();
      return false;
    }

    defEl.addEventListener('input', function (e) {
      var d = currentDef();
      if (d && d !== lastAutoDef && !(savedAuto && d === String(opts.autoDef || '').trim())) { userEdited = true; savedAuto = ''; markAuto(false); }
      if (!d) userEdited = false;
      /* The teacher is typing a meaning: an old "type your own" note is no longer needed. */
      if (e && e.isTrusted !== false && statusEl && !statusEl.hidden && statusEl.getAttribute('data-define') !== 'busy') setStatus(statusEl, '', '');
    });

    /* The word changed and the meaning on screen is an old auto meaning for another word: clear it now. */
    function clearStale() {
      if (!currentDef() || userEdited) return;
      if (isAuto() && autoOwner() !== currentWord()) {
        defEl.value = '';
        lastAutoDef = '';
        savedAuto = '';
        markAuto(false);
        try { defEl.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
      }
    }

    function run(force) {
      var word = currentWord();
      clearStale();
      if (!isWord(word)) {
        if (!currentDef()) setStatus(statusEl, '', '');
        return;
      }
      if (!mayFill()) return;
      var my = ++seq;
      setStatus(statusEl, 'busy', 'Looking up\u2026');
      lookup(word).then(function (r) {
        if (my !== seq) return;
        clearStale();
        if (!mayFill()) {
          setStatus(statusEl, '', '');
          return;
        }
        var text = r.ok ? fitResult(r, opts.maxLen) : '';
        if (r.ok && text) {
          defEl.value = text;
          lastAutoWord = word;
          lastAutoDef = text;
          userEdited = false;
          savedAuto = '';
          setStatus(statusEl, 'ok', '');
          markAuto(true);
          if (typeof opts.onFilled === 'function') opts.onFilled(text, r);
          try { defEl.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
        } else if (r.blocked || r.error === 'blocked') {
          setStatus(statusEl, 'blocked', BLOCKED_MSG);
        } else if (r.ok || r.error === 'not-found' || r.error === 'invalid') {
          setStatus(statusEl, 'miss', 'No definition found, type your own');
        } else if (r.error === 'offline') {
          setStatus(statusEl, 'err', 'Offline \u2014 type your own definition');
        } else {
          setStatus(statusEl, 'err', 'Couldn\u2019t look that up, type your own');
        }
      });
    }

    function schedule() {
      clearStale();
      clearTimeout(t);
      t = setTimeout(function () { run(false); }, 550);
    }
    termEl.addEventListener('input', schedule);
    termEl.addEventListener('blur', function () {
      clearTimeout(t);
      run(false);
    });
    return { lookup: function () { run(true); }, schedule: schedule, isAuto: isAuto };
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

    /* The line the teacher is typing on right now (null when the box is not focused). A word is only looked up
       once they move off that line, or press Look up, so "sun" is never filled in while "sunflower" is being typed. */
    function caretLine() {
      var focused = false;
      try { focused = document.activeElement === ta; } catch (e) {}
      if (!focused) return -1;
      var pos = ta.selectionStart || 0;
      return String(ta.value || '').slice(0, pos).split(/\r?\n/).length - 1;
    }

    function apply(word, text) {
      var lines = linesOf();
      var i, p, next = lines.slice();
      var changed = false;
      var here = caretLine();
      var start = ta.selectionStart, end = ta.selectionEnd;
      var shiftStart = 0, shiftEnd = 0, offs = [], run = 0, delta;
      for (i = 0; i < lines.length; i++) { offs.push(run); run += lines[i].length + 1; }
      function lineAt(pos) {
        var k = 0;
        for (i = 0; i < offs.length; i++) { if (offs[i] <= pos) k = i; }
        return k;
      }
      var startLine = lineAt(start), endLine = lineAt(end);
      for (i = 0; i < lines.length; i++) {
        if (i === here) continue;
        p = splitPair(lines[i]);
        if (!p || norm(p.word) !== word) continue;
        if (p.def) continue; /* never overwrite a meaning already in the line */
        next[i] = p.word + ' | ' + text;
        delta = next[i].length - lines[i].length;
        if (i < startLine) shiftStart += delta;
        if (i < endLine) shiftEnd += delta;
        changed = true;
      }
      if (changed) {
        ta.value = next.join('\n');
        try { ta.setSelectionRange(start + shiftStart, end + shiftEnd); } catch (e) {}
        try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
        if (typeof opts.onFilled === 'function') opts.onFilled(word, text);
      }
    }

    function pending() {
      var out = [];
      var seen = Object.create(null);
      var here = caretLine();
      linesOf().forEach(function (line, idx) {
        if (idx === here) return;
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
      var i = 0, filled = 0, missed = 0, failed = 0, blockedN = 0;
      function next() {
        if (my !== seq) return;
        if (i >= words.length) {
          if (filled && !missed && !failed) setStatus(statusEl, 'ok', '');
          else if (blockedN && !filled && !missed && !failed) setStatus(statusEl, 'blocked', BLOCKED_MSG);
          else if (missed && !filled && !failed) setStatus(statusEl, 'miss', 'No definition found, type your own');
          else if (failed && !filled) setStatus(statusEl, 'err', 'Couldn’t look that up, type your own');
          else if (filled) setStatus(statusEl, 'ok', '');
          else setStatus(statusEl, '', '');
          return;
        }
        var word = words[i++];
        lookup(word).then(function (r) {
          if (my !== seq) return;
          if (r.ok) { var ft = fitResult(r, opts.maxLen); if (ft) { apply(word, ft); filled++; } else missed++; }
          else if (r.blocked || r.error === 'blocked') blockedN++;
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


  /* Save check for EVERY meaning (auto-filled, typed or pasted). A meaning that is one of the site's own starter meanings is kept,
     because a few starter meanings use ordinary words such as "hit" or "dead" in a harmless way. */
  var STARTER_OK = null;
  function starterKey(t) { return baseNormalize(t).replace(/\s+/g, ' ').trim(); }
  function starterMeanings() {
    if (STARTER_OK) return STARTER_OK;
    STARTER_OK = {};
    function add(t) { if (typeof t === 'string' && t) STARTER_OK[starterKey(t)] = 1; }
    function walk(o, depth) {
      if (!o || typeof o !== 'object' || depth > 6) return;
      if (Array.isArray(o)) {
        if (o.length === 2 && typeof o[0] === 'string' && typeof o[1] === 'string') { add(o[0]); add(o[1]); return; }
        o.forEach(function (x) { walk(x, depth + 1); });
        return;
      }
      Object.keys(o).forEach(function (k) {
        var v = o[k];
        if (typeof v === 'string') { if (/^(def|definition|meaning)$/.test(k)) add(v); }
        else walk(v, depth + 1);
      });
    }
    try { walk(root.MAGamesData, 0); walk(root.WATER_DEFAULT, 0); walk(root.WATER_PART2_DEFAULT, 0); walk(root.Chapters, 0); walk(root.UNIT_LIBRARY, 0); } catch (e) {}
    Object.keys(KID_DEFS).forEach(function (k) { add(KID_DEFS[k]); });
    return STARTER_OK;
  }
  /* only a real part of speech may stand before the dash in an auto-filled "noun — meaning" */
  var STARTER_POS_PREFIX = /^(?:noun|verb|adjective|adverb|pronoun|preposition|conjunction|interjection|article|determiner|exclamation|numeral|abbreviation|contraction|particle|prefix|suffix) \u2014 /;
  function isStarterMeaning(text) {
    var k = starterKey(text);
    if (!k) return false;
    var m = starterMeanings();
    if (m[k]) return true;
    /* auto fill writes "noun — meaning" */
    var cut = k.replace(STARTER_POS_PREFIX, '');
    return cut !== k && !!m[cut];
  }
  /* True when a meaning must not be saved. */
  function meaningBlocked(text) {
    if (!String(text == null ? '' : text).trim()) return false;
    if (!isBlockedText(text)) return false;
    return !isStarterMeaning(text);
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
    KEY: KEY,
    isBlockedText: isBlockedText,
    fitTo: fitTo,
    fitResult: fitResult,
    meaningBlocked: meaningBlocked
  };
})(window);

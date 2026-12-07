/* Teacher name: swaps the default name in every page's header, title, footer and share tags.
   Saved in the same settings object as the theme (localStorage "ma:settings:v1", field teacherName). Empty = the default name.
   Loaded right after the site header on every page, so the header is correct before it is first painted. */
(function (root) {
  'use strict';
  /* The pages carry the product name BRAND ("ClassBunch™") wherever the classroom's name shows. With no teacher name it stays
     BRAND; once a teacher types a name it becomes "<Name>'s Classroom". DEFAULT is the plain product name (no ™) used as the
     teacher-name default. Names come from js/site-config.js when it is loaded, with the same values built in. */
  var SC = root.MASite || {};
  var KEY = 'ma:settings:v1', DEFAULT = SC.SITE_SHORT || 'ClassBunch', BRAND = SC.SITE_NAME || 'ClassBunch\u2122', TOKEN = BRAND, MAXLEN = 40;
  var SPOTS = '.brand, footer, #sitefoot, .site-footer, .sr, [data-cb-name]';
  var textTpl = new WeakMap(), attrTpl = new WeakMap(), titleTpl = null;
  function readAll() { try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } }
  function clean(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, MAXLEN); }
  function isBrand(n) { return !n || n === DEFAULT || n === BRAND; }
  function get() { var n = clean(readAll().teacherName); return isBrand(n) ? DEFAULT : n; }
  function isDefault() { return get() === DEFAULT; }
  /* Possessive: "Mrs. Jones" becomes "Mrs. Jones'", "Mr. Lee" becomes "Mr. Lee's". A name typed already ending in 's or ' is kept as typed.
     With no name set, the classroom's name is the product name itself (BRAND), not a possessive. */
  function poss() { var n = get(); if (isDefault()) return BRAND; if (/['\u2019]s?$/i.test(n)) return n; return /s$/i.test(n) ? n + "'" : n + "'s"; }
  function school() { return isDefault() ? BRAND : poss() + ' Classroom'; }
  function swap(s) { return s.split(TOKEN).join(school()); }
  function save(v) {
    var s = readAll(), n = clean(v); s.v = 1;
    if (!isBrand(n)) s.teacherName = n; else delete s.teacherName;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked: still applies until the page closes */ }
    return isBrand(n) ? DEFAULT : n;
  }
  function apply() {
    var t = document.title;
    if (t.indexOf(TOKEN) >= 0) titleTpl = t;
    if (titleTpl) document.title = swap(titleTpl);
    /* only the places that name the classroom: share titles, the header brand, footers and hidden page headings.
       Running prose that mentions the product (descriptions, help text, legal pages) keeps "ClassBunch\u2122". */
    if (document.documentElement) document.documentElement.classList.toggle('cb-brand', isDefault());
    Array.prototype.forEach.call(document.querySelectorAll('meta[property="og:title"][content],meta[property="og:site_name"][content],meta[property="og:image:alt"][content],meta[name="twitter:title"][content],meta[name="apple-mobile-web-app-title"][content]'), function (m) {
      var c = m.getAttribute('content'), o = attrTpl.get(m);
      if (!o && c.indexOf(TOKEN) >= 0) { o = c; attrTpl.set(m, o); }
      if (o) m.setAttribute('content', swap(o));
    });
    if (!document.body) return;
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) {
      var p = n.parentNode && n.parentNode.nodeName; if (p === 'SCRIPT' || p === 'STYLE' || p === 'TEXTAREA') continue;
      if (!textTpl.get(n) && !(n.parentNode.closest && n.parentNode.closest(SPOTS))) continue;
      var o = textTpl.get(n), v = n.nodeValue;
      if (!o && v.indexOf(TOKEN) >= 0) { o = v; textTpl.set(n, o); }
      if (o) { var r = swap(o); if (r !== v) n.nodeValue = r; }
    }
  }
  function set(v) { if (root.MAFeatures && root.MAFeatures.blocked && root.MAFeatures.blocked('edit-teacher-name', true)) return get(); var n = save(v); apply(); try { document.dispatchEvent(new CustomEvent('ma:name', { detail: { name: n } })); } catch (e) { } return n; }
  root.MATeacher = { DEFAULT: DEFAULT, BRAND: BRAND, MAXLEN: MAXLEN, get: get, set: set, isDefault: isDefault, possessive: poss, school: school, apply: apply, clean: clean };
  apply();
  document.addEventListener('DOMContentLoaded', apply);
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(); });
})(window);

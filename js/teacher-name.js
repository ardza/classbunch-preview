/* Teacher name: swaps the default name in every page's header, title, footer and share tags.
   Saved in the same settings object as the theme (localStorage "ma:settings:v1", field teacherName). Empty = the default name.
   Loaded right after the site header on every page, so the header is correct before it is first painted. */
(function (root) {
  'use strict';
  var KEY = 'ma:settings:v1', DEFAULT = 'Mrs. Ardagna', TOKEN = "Mrs. Ardagna's", MAXLEN = 40;
  var textTpl = new WeakMap(), attrTpl = new WeakMap(), titleTpl = null;
  function readAll() { try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } }
  function clean(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, MAXLEN); }
  function get() { return clean(readAll().teacherName) || DEFAULT; }
  function isDefault() { return get() === DEFAULT; }
  /* Possessive: "Mrs. Jones" becomes "Mrs. Jones'", "Mrs. Ardagna" becomes "Mrs. Ardagna's". A name typed already ending in 's or ' is kept as typed. */
  function poss() { var n = get(); if (/['\u2019]s?$/i.test(n)) return n; return /s$/i.test(n) ? n + "'" : n + "'s"; }
  function school() { return poss() + ' Classroom'; }
  function swap(s) { return s.split(TOKEN).join(poss()); }
  function save(v) {
    var s = readAll(), n = clean(v); s.v = 1;
    if (n && n !== DEFAULT) s.teacherName = n; else delete s.teacherName;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked: still applies until the page closes */ }
    return n || DEFAULT;
  }
  function apply() {
    var t = document.title;
    if (t.indexOf(TOKEN) >= 0) titleTpl = t;
    if (titleTpl) document.title = swap(titleTpl);
    Array.prototype.forEach.call(document.querySelectorAll('meta[content]'), function (m) {
      var c = m.getAttribute('content'), o = attrTpl.get(m);
      if (!o && c.indexOf(TOKEN) >= 0) { o = c; attrTpl.set(m, o); }
      if (o) m.setAttribute('content', swap(o));
    });
    if (!document.body) return;
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) {
      var p = n.parentNode && n.parentNode.nodeName; if (p === 'SCRIPT' || p === 'STYLE' || p === 'TEXTAREA') continue;
      var o = textTpl.get(n), v = n.nodeValue;
      if (!o && v.indexOf(TOKEN) >= 0) { o = v; textTpl.set(n, o); }
      if (o) { var r = swap(o); if (r !== v) n.nodeValue = r; }
    }
  }
  function set(v) { if (root.MAFeatures && root.MAFeatures.blocked && root.MAFeatures.blocked('edit-teacher-name', true)) return get(); var n = save(v); apply(); try { document.dispatchEvent(new CustomEvent('ma:name', { detail: { name: n } })); } catch (e) { } return n; }
  root.MATeacher = { DEFAULT: DEFAULT, MAXLEN: MAXLEN, get: get, set: set, isDefault: isDefault, possessive: poss, school: school, apply: apply, clean: clean };
  apply();
  document.addEventListener('DOMContentLoaded', apply);
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(); });
})(window);

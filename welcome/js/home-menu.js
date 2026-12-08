/* Homepage (/welcome/) section menu for screens up to 980px (ClassBunch QA, Dec 7).
   The button toggles the section links. Esc closes the menu and puts focus back on the button.
   Choosing a link or tapping outside closes it. Above 980px the links are always shown. */
(function () {
  'use strict';
  var btn = document.getElementById('homeMenuBtn'), nav = document.getElementById('homeNav');
  if (!btn || !nav) return;
  var mq = window.matchMedia('(max-width:980px)');
  function isOpen() { return btn.getAttribute('aria-expanded') === 'true'; }
  function setOpen(on) {
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    nav.classList.toggle('is-open', on);
  }
  btn.addEventListener('click', function () { setOpen(!isOpen()); });
  nav.addEventListener('click', function (e) { if (e.target.closest('a') && isOpen()) setOpen(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen()) { setOpen(false); btn.focus(); }
  });
  document.addEventListener('click', function (e) {
    if (isOpen() && !nav.contains(e.target) && !btn.contains(e.target)) setOpen(false);
  });
  var onChange = function () { if (!mq.matches && isOpen()) setOpen(false); };
  if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
})();

/* Tools dropdown in the site nav: open/close on click, outside click, and keyboard. */
(function () {
  'use strict';
  function items(menu) { return Array.prototype.slice.call(menu.querySelectorAll('a')); }
  function place(btn, menu) {
    menu.style.left = '0';
    menu.style.right = 'auto';
    var r = menu.getBoundingClientRect();
    if (r.right > window.innerWidth - 8) {
      menu.style.left = 'auto';
      menu.style.right = '0';
    }
    r = menu.getBoundingClientRect();
    if (r.left < 8) {
      menu.style.left = '0';
      menu.style.right = 'auto';
    }
  }
  function bind(root) {
    if (root.getAttribute('data-nav-dd') === '1') return;
    var btn = root.querySelector('.nav-dd-btn');
    var menu = root.querySelector('.nav-dd-menu');
    if (!btn || !menu) return;
    root.setAttribute('data-nav-dd', '1');
    function isOpen() { return !menu.hasAttribute('hidden'); }
    function open() {
      menu.removeAttribute('hidden');
      btn.setAttribute('aria-expanded', 'true');
      place(btn, menu);
    }
    function close(focusBtn) {
      if (!isOpen()) return;
      menu.setAttribute('hidden', '');
      btn.setAttribute('aria-expanded', 'false');
      menu.style.left = '';
      menu.style.right = '';
      if (focusBtn) btn.focus();
    }
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (isOpen()) close(); else open();
    });
    btn.addEventListener('keydown', function (e) {
      var list = items(menu);
      if (e.key === 'ArrowDown' || e.key === 'Down') {
        e.preventDefault();
        open();
        if (list[0]) list[0].focus();
      } else if (e.key === 'ArrowUp' || e.key === 'Up') {
        e.preventDefault();
        open();
        if (list.length) list[list.length - 1].focus();
      } else if (e.key === 'Escape' || e.key === 'Esc') {
        if (isOpen()) { e.preventDefault(); close(true); }
      }
    });
    menu.addEventListener('keydown', function (e) {
      var list = items(menu);
      var i = list.indexOf(document.activeElement);
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        close(true);
      } else if (e.key === 'ArrowDown' || e.key === 'Down') {
        e.preventDefault();
        if (list.length) list[(i + 1 + list.length) % list.length].focus();
      } else if (e.key === 'ArrowUp' || e.key === 'Up') {
        e.preventDefault();
        if (list.length) list[(i - 1 + list.length) % list.length].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        if (list[0]) list[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        if (list.length) list[list.length - 1].focus();
      } else if (e.key === 'Tab') {
        close();
      }
    });
    document.addEventListener('pointerdown', function (e) {
      if (isOpen() && !root.contains(e.target)) close();
    });
    document.addEventListener('focusin', function (e) {
      if (isOpen() && !root.contains(e.target)) close();
    });
    window.addEventListener('resize', function () { if (isOpen()) place(btn, menu); });
  }
  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('.nav-item-tools'), bind);
  }
  init();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
})();

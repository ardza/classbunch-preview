/* 100 chart: tap numbers to color them, count by 2/3/4/5/10, and hide some numbers to find. */
(function () {
  'use strict';
  var $ = MATools.$, grid = $('#grid'), cells = [], marks = {}, hidden = {}, skip = 0;
  function build() {
    for (var n = 1; n <= 100; n++) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'hc-cell'; b.dataset.n = n; b.textContent = n; grid.appendChild(b); cells[n] = b;
    }
    var sk = $('#skips');
    [2, 3, 4, 5, 10].forEach(function (k) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'tbtn'; b.dataset.k = k; b.textContent = k; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Count by ' + k);
      b.addEventListener('click', function () { skip = skip === k ? 0 : k; render(); say(skip ? 'Counting by ' + k + '. ' + Math.floor(100 / k) + ' numbers are colored.' : ''); }); sk.appendChild(b);
    });
    render();
  }
  function say(t) { $('#status').textContent = t; }
  function render() {
    for (var n = 1; n <= 100; n++) {
      var c = cells[n], h = !!hidden[n];
      c.classList.toggle('mark', !!marks[n]); c.classList.toggle('cnt', !!skip && n % skip === 0); c.classList.toggle('hide', h);
      c.textContent = h ? '?' : n; c.setAttribute('aria-label', h ? 'Hidden number, row ' + Math.ceil(n / 10) + ' column ' + (((n - 1) % 10) + 1) : String(n));
    }
    document.querySelectorAll('#skips .tbtn').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.k === skip); });
  }
  grid.addEventListener('click', function (e) {
    var b = e.target.closest('.hc-cell'); if (!b) return; var n = +b.dataset.n;
    if (hidden[n]) { delete hidden[n]; say(n + '!'); } else if (marks[n]) delete marks[n]; else marks[n] = 1;
    render();
  });
  $('#hideBtn').addEventListener('click', function () {
    hidden = {}; var left = 12;
    while (left) { var n = 1 + Math.floor(Math.random() * 100); if (!hidden[n]) { hidden[n] = 1; delete marks[n]; left--; } }
    render(); say('12 numbers are hidden. Tap a ? after you guess it.');
  });
  $('#clearBtn').addEventListener('click', function () { marks = {}; hidden = {}; skip = 0; render(); say(''); });
  window.MAHundred = { get hidden() { return Object.keys(hidden).length; }, get skip() { return skip; } };
  build();
})();

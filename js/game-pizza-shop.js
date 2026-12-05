/* Sandy's Slice Shop: teams take turns. Read the order, top that many equal slices, then Serve it.
   Chef Sandy (a desert jackrabbit) runs the shop. First team to serve 5 right orders wins; the class high score is the fewest turns. */
(function () {
  'use strict';
  var MG = window.MAMathGames, el = MG.el, NS = 'http://www.w3.org/2000/svg';
  var TARGET = 5, CX = 320, CY = 340, R = 290;
  var order = null, topped = [], orderNo = 0;

  function s(tag, attrs) { var e = document.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); }); return e; }
  function gcd(a, b) { while (b) { var t = b; b = a % b; a = t; } return a; }

  function newOrder(g) {
    var r = g.rng;
    if (r() < 0.5) {                                    // name the fraction: n of d slices
      var d = r.pick([2, 3, 4, 5, 6, 8, 10, 12]), n = r.int(1, d - 1);
      return { n: n, d: d, slices: d, need: n };
    }
    var slices = r.pick([4, 6, 8, 10, 12]), dens = [];  // an equal fraction: 1/2 of 8 slices is 4 slices
    for (var b = 2; b < slices; b++) if (slices % b === 0) dens.push(b);
    var dd = r.pick(dens), nn;
    do { nn = r.int(1, dd - 1); } while (gcd(nn, dd) !== 1);
    return { n: nn, d: dd, slices: slices, need: nn * slices / dd };
  }

  function drawPizza() {
    var svg = document.getElementById('psPizza'); svg.textContent = '';
    var bg = s('g', { 'aria-hidden': 'true' });
    bg.appendChild(s('rect', { x: 0, y: 0, width: 860, height: 700, fill: '#FFE9BF' }));
    for (var i = 0; i < 860; i += 90) bg.appendChild(s('rect', { x: i, y: 0, width: 45, height: 560, fill: '#FFF3D6' }));
    bg.appendChild(s('rect', { x: 0, y: 600, width: 860, height: 100, fill: '#0E6F78' }));
    bg.appendChild(s('rect', { x: 0, y: 600, width: 860, height: 18, fill: '#0A545B' }));
    bg.appendChild(s('circle', { cx: CX, cy: CY + 10, r: R + 6, fill: 'rgba(38,36,58,.18)' }));
    bg.appendChild(s('circle', { cx: CX, cy: CY, r: R, fill: '#E39A3B' }));
    bg.appendChild(s('circle', { cx: CX, cy: CY, r: R - 20, fill: '#FFD36B' }));
    svg.appendChild(bg);
    var n = order.slices;
    for (var k = 0; k < n; k++) {
      var a0 = -Math.PI / 2 + k * 2 * Math.PI / n, a1 = a0 + 2 * Math.PI / n, rr = R - 8;
      var d = 'M' + CX + ' ' + CY + ' L' + (CX + rr * Math.cos(a0)).toFixed(1) + ' ' + (CY + rr * Math.sin(a0)).toFixed(1) + ' A' + rr + ' ' + rr + ' 0 ' + (n === 1 ? 1 : 0) + ' 1 ' + (CX + rr * Math.cos(a1)).toFixed(1) + ' ' + (CY + rr * Math.sin(a1)).toFixed(1) + ' Z';
      var on = topped.indexOf(k) >= 0;
      var gS = s('g', { class: 'ps-slice', role: 'button', tabindex: '0', 'aria-pressed': String(on), 'aria-label': 'Slice ' + (k + 1) + (on ? ', topped' : ''), 'data-slice': String(k) });
      if (k === 0) gS.setAttribute('data-first', '');
      gS.appendChild(s('path', { d: d, class: 'hit', fill: on ? 'rgba(255,201,74,.25)' : 'rgba(255,255,255,0)', stroke: '#E3A33F', 'stroke-width': 7 }));
      if (on) {
        var mid = (a0 + a1) / 2, big = n <= 4 ? 1 : n >= 10 ? 0.8 : 1;
        [[0.62, 0, 0.17], [0.34, 0.13, 0.12], [0.80, -0.1, 0.10]].forEach(function (p) {
          var a = mid + p[1] * (p[0] !== 0.34 ? 1 : -1) * 0.9 * (8 / n), px = CX + R * p[0] * Math.cos(a), py = CY + R * p[0] * Math.sin(a), pr = R * p[2] * big * Math.min(1, 6 / n + 0.25);
          gS.appendChild(s('circle', { cx: px.toFixed(1), cy: py.toFixed(1), r: pr.toFixed(1), fill: '#D2452E', stroke: '#A52F1C', 'stroke-width': 4, 'pointer-events': 'none' }));
          gS.appendChild(s('circle', { cx: (px - pr * 0.3).toFixed(1), cy: (py - pr * 0.25).toFixed(1), r: (pr * 0.18).toFixed(1), fill: '#F27A63', 'pointer-events': 'none' }));
        });
      }
      svg.appendChild(gS);
    }
    var chef = s('g', { 'aria-hidden': 'true', transform: 'translate(745 570) scale(.68)' });
    chef.innerHTML = window.MAMathArt.rabbit;
    svg.appendChild(chef);
    document.getElementById('psCount').textContent = topped.length + ' of ' + n + ' slices topped';
  }

  function toggle(k) {
    var G = window.MAMathGameNow; if (!G || G.waiting || G.over) return;
    var i = topped.indexOf(k);
    if (i >= 0) topped.splice(i, 1); else topped.push(k);
    drawPizza();
    var f = document.querySelector('.ps-slice[data-slice="' + k + '"]'); if (f) f.focus({ preventScroll: true });
    G.announce(topped.length + ' of ' + order.slices + ' slices topped');
  }

  function paintTicket(g) {
    document.getElementById('psOrderNo').textContent = 'Order ' + orderNo;
    var fr = document.getElementById('psFrac'); fr.textContent = ''; fr.appendChild(MG.fmt('[[' + order.n + '/' + order.d + ']]'));
    document.getElementById('psSlices').textContent = 'This pizza has ' + order.slices + ' equal slices.';
  }

  var game = MG.create({
    slug: 'pizza-shop', topics: ['fractions'], target: TARGET, scoreUnit: 'orders served',
    titleArt: window.MAMathArt.titlePizza,
    newGame: function () { orderNo = 0; },
    newTurn: function (g) {
      orderNo++; order = newOrder(g); topped = [];
      paintTicket(g); drawPizza();
      document.getElementById('psServe').disabled = false; document.getElementById('psClear').disabled = false;
    },
    winText: function (g, res) { return 'They served ' + TARGET + ' orders in ' + res.score + ' turns.'; }
  });

  var svg = document.getElementById('psPizza');
  svg.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('.ps-slice'); if (t) toggle(+t.getAttribute('data-slice')); });
  svg.addEventListener('keydown', function (e) { var t = e.target.closest && e.target.closest('.ps-slice'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(+t.getAttribute('data-slice')); } });
  document.getElementById('psClear').addEventListener('click', function () { if (game.waiting) return; topped = []; drawPizza(); game.announce('Pizza cleared'); });
  document.getElementById('psServe').addEventListener('click', function () {
    if (game.waiting || game.over) return;
    var right = topped.length === order.need;
    document.getElementById('psServe').disabled = true; document.getElementById('psClear').disabled = true;
    var f = order.n + '/' + order.d;
    var msg = right ? 'Yum! ' + f + ' is ' + order.need + ' of ' + order.slices + ' slices. Order served!'
      : 'Not quite. ' + f + ' of this pizza is ' + order.need + ' of ' + order.slices + ' slices.';
    game.finishTurn(right, msg);
  });
  window.MAPizzaShop = { get order() { return order; }, get topped() { return topped.slice(); }, toggle: toggle,
    sample: function (n) { var g = { rng: MG.makeRng(99) }, out = []; for (var i = 0; i < n; i++) out.push(newOrder(g)); return out; } };
})();

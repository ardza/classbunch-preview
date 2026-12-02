/* Draws the two big countdown cards (last day of school + next break). Used by the Countdown page and the dashboard widget. */
(function (root) {
  'use strict';
  var C = root.MACount;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function num(n) { return String(n); }

  function lastDayBlock(r, compact) {
    var L = r.last, b = el('div', 'cd-block cd-last');
    b.setAttribute('data-block', 'last');
    b.appendChild(el('h3', 'cd-title', 'Last day of school'));
    b.appendChild(el('p', 'cd-date', L.label));
    if (L.state === 'over') {
      b.appendChild(el('p', 'cd-big cd-word', 'School’s out!'));
      b.appendChild(el('p', 'cd-unit', 'Have a wonderful summer'));
    } else if (L.state === 'today') {
      b.appendChild(el('p', 'cd-big cd-word', 'Today!'));
      b.appendChild(el('p', 'cd-unit', 'It is the last day of school'));
    } else {
      b.appendChild(el('p', 'cd-big', num(L.cal)));
      b.appendChild(el('p', 'cd-unit', (L.cal === 1 ? 'day' : 'days') + ' to go'));
      b.appendChild(el('p', 'cd-small', C.plural(L.school, 'school day') + (compact ? '' : ' (not counting today)')));
      if (r.beforeYear && !compact) b.appendChild(el('p', 'cd-note', 'School starts in ' + C.plural(r.beforeYear.cal, 'day') + ', ' + C.fmt(r.beforeYear.firstDay, true) + '.'));
    }
    return b;
  }

  function breakBlock(r, compact) {
    var b = el('div', 'cd-block cd-break'); b.setAttribute('data-block', 'break');
    var cur = r.currentBreak, nb = r.nextBreak;
    if (cur) {
      b.appendChild(el('h3', 'cd-title', 'You’re on ' + cur.name + '!'));
      if (cur.firstBack) {
        b.appendChild(el('p', 'cd-date', 'Back at school ' + C.fmt(cur.firstBack, true)));
        b.appendChild(el('p', 'cd-big', num(cur.backIn)));
        b.appendChild(el('p', 'cd-unit', (cur.backIn === 1 ? 'day' : 'days') + ' until school'));
      } else {
        b.appendChild(el('p', 'cd-big cd-word', 'Enjoy!'));
        b.appendChild(el('p', 'cd-unit', 'See you next school year'));
      }
      if (nb && !nb.summer) b.appendChild(el('p', 'cd-small', 'Next: ' + nb.name + ' in ' + C.plural(nb.cal, 'day')));
      return b;
    }
    if (!nb) { b.appendChild(el('h3', 'cd-title', 'Next break')); b.appendChild(el('p', 'cd-big cd-word', '—')); b.appendChild(el('p', 'cd-unit', 'No more breaks on the calendar')); return b; }
    b.appendChild(el('h3', 'cd-title', 'Next break: ' + nb.name));
    b.appendChild(el('p', 'cd-date', nb.label));
    if (nb.state === 'today') {
      b.appendChild(el('p', 'cd-big cd-word', 'Today!'));
      b.appendChild(el('p', 'cd-unit', 'Last school day before ' + nb.name));
    } else {
      b.appendChild(el('p', 'cd-big', num(nb.cal)));
      b.appendChild(el('p', 'cd-unit', (nb.cal === 1 ? 'day' : 'days') + ' to go'));
      b.appendChild(el('p', 'cd-small', C.plural(nb.school, 'school day') + (compact ? '' : ' (not counting today)')));
    }
    if (!compact) {
      var d = [];
      if (r.mode === 'lastDay') d.push('First day off: ' + C.fmt(nb.start));
      else d.push('Last school day: ' + C.fmt(nb.lastSchoolDay));
      if (nb.firstBack) d.push('Back at school: ' + C.fmt(nb.firstBack));
      b.appendChild(el('p', 'cd-note', d.join(' · ')));
    }
    return b;
  }

  /* one specific break */
  function breakItem(r, b, compact, ref) {
    var el0 = el('div', 'cd-block cd-break'); el0.setAttribute('data-block', ref);
    if (b.state === 'over') {
      el0.append(el('h3', 'cd-title', b.name), el('p', 'cd-date', C.fmt(b.start) + ' – ' + C.fmt(b.end)), el('p', 'cd-big cd-word', 'Done ✓'), el('p', 'cd-unit', 'This break has passed'));
    } else if (b.state === 'on' || b.state === 'weekend') {
      el0.appendChild(el('h3', 'cd-title', 'You’re on ' + b.name + '!'));
      if (b.firstBack) el0.append(el('p', 'cd-date', 'Back at school ' + C.fmt(b.firstBack, true)), el('p', 'cd-big', num(b.backIn)), el('p', 'cd-unit', (b.backIn === 1 ? 'day' : 'days') + ' until school'));
      else el0.append(el('p', 'cd-big cd-word', 'Enjoy!'), el('p', 'cd-unit', 'See you next school year'));
    } else {
      el0.append(el('h3', 'cd-title', b.name), el('p', 'cd-date', b.label));
      if (b.state === 'today') el0.append(el('p', 'cd-big cd-word', 'Today!'), el('p', 'cd-unit', 'Last school day before ' + b.name));
      else el0.append(el('p', 'cd-big', num(b.cal)), el('p', 'cd-unit', (b.cal === 1 ? 'day' : 'days') + ' to go'), el('p', 'cd-small', C.plural(b.school, 'school day') + (compact ? '' : ' (not counting today)')));
    }
    return el0;
  }
  /* a single date: a day off or one of her own countdowns */
  function dateItem(x, ref, extra) {
    var b = el('div', 'cd-block cd-date-item'); b.setAttribute('data-block', ref);
    b.append(el('h3', 'cd-title', x.name), el('p', 'cd-date', x.label));
    if (x.cal < 0) b.append(el('p', 'cd-big cd-word', 'Done ✓'), el('p', 'cd-unit', 'This date has passed'));
    else if (x.cal === 0) b.append(el('p', 'cd-big cd-word', 'Today!'));
    else b.append(el('p', 'cd-big', num(x.cal)), el('p', 'cd-unit', (x.cal === 1 ? 'day' : 'days') + ' to go'));
    if (extra) b.appendChild(el('p', 'cd-small', extra));
    return b;
  }
  function itemBlock(r, ref, compact) {
    if (ref === 'last') return lastDayBlock(r, compact);
    if (ref === 'next') return breakBlock(r, compact);
    var p = ref.split(':'), id = p[1], t = p[0], f;
    if (t === 'break') { f = r.breaks.filter(function (b) { return b.id === id; })[0]; return f ? breakItem(r, f, compact, ref) : null; }
    if (t === 'holiday') { f = r.allHolidays.filter(function (h) { return h.id === id; })[0]; return f ? dateItem(f, ref, 'No school') : null; }
    if (t === 'event') { f = r.custom.filter(function (c) { return c.id === id; })[0]; return f ? dateItem(f, ref, f.noSchool ? 'No school that day' : '') : null; }
    return null;
  }
  /* draws the chosen countdowns in the order of the catalog (school year, breaks, days off, mine) */
  function renderRefs(container, r, refs, opts) {
    var compact = !!(opts && opts.compact); container.textContent = '';
    var chosen = C.catalog(r).map(function (c) { return c.ref; }).filter(function (x) { return refs.indexOf(x) >= 0; }), n = 0;
    chosen.forEach(function (ref) { var b = itemBlock(r, ref, compact); if (b) { container.appendChild(b); n++; } });
    return n;
  }

  function render(container, r, opts) {
    var compact = !!(opts && opts.compact);
    container.textContent = '';
    container.appendChild(lastDayBlock(r, compact));
    container.appendChild(breakBlock(r, compact));
  }
  root.MACountView = { render: render, renderRefs: renderRefs, itemBlock: itemBlock, lastDayBlock: lastDayBlock, breakBlock: breakBlock };
})(window);

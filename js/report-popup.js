/* Report a problem pop-up (homepage). Switch: home-report-popup (admin console, catalog Free, Off to start).
   The footer link "Report a Problem" is a normal link to the Contact page (its address ends in #report). When the switch is On (read from the public flags-get call; nothing
   is remembered in this browser) the link opens this small form instead. FAILS CLOSED: Off, Coming soon, a Premium tier this visitor does not have,
   a failed or slow flags-get, a site with no accounts API (the plain preview), or anything odd all leave the link as it is.
   Sending: POST report-send (api/report.php), the same for everybody, signed in or not. No sign-in, no cookie needed.
   Name, email and message are all required; the server checks everything again. A friendly thank-you replaces the form after a send.
   If sending fails the typed text stays, a clear notice shows, and a mailto: link to support@classbunch.com carries the subject and the message.
   Keyboard: Esc or Close or a click on the dimmed backdrop closes; Tab stays inside; focus starts on the first field and goes back to the link.
   Everything else on the page is inert while it is open. Text is put on the page with textContent only. */
(function () {
  if (window.MAReportPopup) return;
  var KEY = 'home-report-popup', SUPPORT = 'support@classbunch.com';
  var MAX_NAME = 100, MAX_EMAIL = 254, MAX_MSG = 2000;
  var ON = !!(window.MA_REPORT_API || window.MA_ACCOUNTS_ON || (typeof location !== 'undefined' && /\/_test-accounts\/site(\/|$)/.test(location.pathname)));
  var API = window.MA_REPORT_API || window.MA_ACCOUNTS_API || '/_test-accounts/api/index.php';
  var SEL = 'a[href$="#report"],[data-report-popup]';   // the footer link, and the same link on the signed-out landing page (no page name here: a held-back Contact page must leave no trace in scripts)
  var enabled = false, built = false, sending = false, lastFocus = null, inerted = [], mouseTarget = null;
  var R = {};   // the elements

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) { if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]); }
    if (text != null) e.textContent = text;
    return e;
  }
  function field(id, label, control, extra) {
    var w = el('div', { 'class': 'rp-field' }), l = el('label', { 'for': id }, label);
    w.appendChild(l); w.appendChild(control);
    (extra || []).forEach(function (x) { w.appendChild(x); });
    return w;
  }

  /* ---------- the switch: read from the server, fail closed ---------- */
  function readSwitch() {
    if (!ON || typeof fetch !== 'function') return Promise.resolve(false);
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : 0;
    return fetch(API + (API.indexOf('?') < 0 ? '?' : '&') + 'a=flags-get', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' }, signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (t) clearTimeout(t);
        if (!j || j.ok !== true || !j.flags || typeof j.flags !== 'object') return false;
        var tier = j.flags[KEY];
        if (tier !== 'free' && tier !== 'premium') return false;                       // the server does not know this switch
        if (j.disabled && Object.prototype.hasOwnProperty.call(j.disabled, KEY)) return false;   // Off
        if (j.soon && Object.prototype.hasOwnProperty.call(j.soon, KEY)) return false;            // Coming soon
        if (tier === 'premium' && !(j.role === 'admin' || j.plan === 'premium')) return false;   // saved tier wins: nothing is hardcoded here
        return true;
      })
      .catch(function () { if (t) clearTimeout(t); return false; });
  }

  /* ---------- build the dialog once ---------- */
  function build() {
    if (built) return; built = true;
    var back = el('div', { 'class': 'rp-backdrop', id: 'rpBackdrop', hidden: '' });
    var dlg = el('div', { 'class': 'rp-dialog', id: 'rpDialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'rpTitle', 'aria-describedby': 'rpIntro', tabindex: '-1' });
    var title = el('h2', { id: 'rpTitle', tabindex: '-1' }, 'Tell us what went wrong');
    var form = el('form', { id: 'rpForm', novalidate: '', autocomplete: 'on' });
    var intro = el('p', { id: 'rpIntro' }, 'Write a few sentences and we will take a look. Please do not type any student names.');
    var name = el('input', { type: 'text', id: 'rpName', name: 'name', maxlength: String(MAX_NAME), autocomplete: 'name', required: '', 'aria-required': 'true', 'aria-describedby': 'rpNameErr' });
    var nameErr = el('p', { 'class': 'rp-err', id: 'rpNameErr', hidden: '' });
    var email = el('input', { type: 'email', id: 'rpEmail', name: 'email', maxlength: String(MAX_EMAIL), autocomplete: 'email', inputmode: 'email', required: '', 'aria-required': 'true', 'aria-describedby': 'rpEmailHelp rpEmailErr' });
    var emailHelp = el('p', { 'class': 'rp-hint', id: 'rpEmailHelp' }, 'We only use it to write back about this report.');
    var emailErr = el('p', { 'class': 'rp-err', id: 'rpEmailErr', hidden: '' });
    var msg = el('textarea', { id: 'rpMsg', name: 'message', rows: '5', maxlength: String(MAX_MSG), required: '', 'aria-required': 'true', 'aria-describedby': 'rpMsgHelp rpCount rpMsgErr' });
    var msgHelp = el('p', { 'class': 'rp-hint', id: 'rpMsgHelp' }, 'What did you do, and what happened instead?');
    var count = el('p', { 'class': 'rp-count', id: 'rpCount' }, '0 of ' + MAX_MSG + ' characters');
    var msgErr = el('p', { 'class': 'rp-err', id: 'rpMsgErr', hidden: '' });
    var hp = el('div', { 'class': 'rp-hp', 'aria-hidden': 'true' });
    var hpL = el('label', { 'for': 'rpWebsite' }, 'Leave this empty');
    var hpI = el('input', { type: 'text', id: 'rpWebsite', name: 'website', tabindex: '-1', autocomplete: 'off' });
    hp.appendChild(hpL); hp.appendChild(hpI);
    var status = el('p', { 'class': 'rp-status', id: 'rpStatus', role: 'status', 'aria-live': 'polite' });
    var err = el('div', { 'class': 'rp-error', id: 'rpError', role: 'alert', hidden: '' });
    var errText = el('p', { id: 'rpErrText' });
    var errMail = el('p', {}); errMail.appendChild(document.createTextNode('You can also email us at '));
    var mailA = el('a', { id: 'rpMailto', href: 'mailto:' + SUPPORT }, SUPPORT); errMail.appendChild(mailA);
    errMail.appendChild(document.createTextNode('. We filled in the subject and your message for you.'));
    err.appendChild(errText); err.appendChild(errMail);
    var actions = el('div', { 'class': 'rp-actions' });
    var send = el('button', { type: 'submit', 'class': 'btn primary', id: 'rpSend' }, 'Send');
    var close = el('button', { type: 'button', 'class': 'btn', id: 'rpClose' }, 'Close');
    actions.appendChild(send); actions.appendChild(close);
    form.appendChild(intro);
    form.appendChild(field('rpName', 'Your name', name, [nameErr]));
    form.appendChild(field('rpEmail', 'Your email, so we can write back', email, [emailHelp, emailErr]));
    form.appendChild(field('rpMsg', 'What went wrong?', msg, [msgHelp, count, msgErr]));
    form.appendChild(hp); form.appendChild(status); form.appendChild(err); form.appendChild(actions);
    var done = el('div', { 'class': 'rp-done', id: 'rpDone', hidden: '' });
    var doneText = el('p', { id: 'rpDoneText', role: 'status' }, 'Your report was sent. We will take a look.');
    var close2 = el('button', { type: 'button', 'class': 'btn primary', id: 'rpClose2' }, 'Close');
    done.appendChild(doneText); done.appendChild(el('div', { 'class': 'rp-actions' })).appendChild(close2);
    dlg.appendChild(title); dlg.appendChild(form); dlg.appendChild(done);
    back.appendChild(dlg); document.body.appendChild(back);
    R = { back: back, dlg: dlg, title: title, form: form, intro: intro, name: name, email: email, msg: msg, hp: hpI, count: count, status: status, err: err, errText: errText, mailA: mailA, send: send, close: close,
      done: done, doneText: doneText, close2: close2, nameErr: nameErr, emailErr: emailErr, msgErr: msgErr };
    form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
    close.addEventListener('click', closeDlg); close2.addEventListener('click', closeDlg);
    msg.addEventListener('input', function () { updateCount(); if (msg.getAttribute('aria-invalid') === 'true') checkMsg(); });
    name.addEventListener('input', function () { if (name.getAttribute('aria-invalid') === 'true') checkName(); });
    email.addEventListener('input', function () { if (email.getAttribute('aria-invalid') === 'true') checkEmail(); });
    name.addEventListener('blur', function () { if (name.value !== '') checkName(); });
    email.addEventListener('blur', function () { if (email.value !== '') checkEmail(); });
    back.addEventListener('mousedown', function (e) { mouseTarget = e.target; });
    back.addEventListener('click', function (e) { if (e.target === back && mouseTarget === back) closeDlg(); mouseTarget = null; });
  }

  /* ---------- checks (the server checks again) ---------- */
  var CTRL = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/;
  var MAIL = /^[^\s@<>",;()\[\]\\]+@[^\s@<>",;()\[\]\\]+\.[^\s@.<>",;()\[\]\\]+$/;
  function setErr(input, p, text) {
    if (text) { p.textContent = text; p.hidden = false; input.setAttribute('aria-invalid', 'true'); }
    else { p.textContent = ''; p.hidden = true; input.removeAttribute('aria-invalid'); }
    return !text;
  }
  function checkName() {
    var v = R.name.value.trim();
    return setErr(R.name, R.nameErr, v === '' ? 'Please tell us your name.' : v.length > MAX_NAME ? 'Please keep your name to ' + MAX_NAME + ' characters or fewer.' : CTRL.test(v) ? 'Your name has a character we cannot use. Please type it again.' : '');
  }
  function checkEmail() {
    var v = R.email.value.trim();
    return setErr(R.email, R.emailErr, v === '' ? 'Please type your email so we can write back.' : v.length > MAX_EMAIL ? 'That email address is too long.' : (CTRL.test(v) || !MAIL.test(v)) ? 'That email does not look right. Please check for a missing @ sign or a missing dot.' : '');
  }
  function checkMsg() {
    var v = R.msg.value.trim();
    return setErr(R.msg, R.msgErr, v === '' ? 'Please tell us what went wrong.' : v.length > MAX_MSG ? 'Please keep your message to ' + MAX_MSG + ' characters or fewer.' : '');
  }
  function updateCount() {
    var n = R.msg.value.length;
    R.count.textContent = n + ' of ' + MAX_MSG + ' characters';
    R.count.className = 'rp-count' + (n >= MAX_MSG * 0.9 ? ' rp-near' : '');
  }

  /* ---------- show / hide ---------- */
  function setStatus(t) { R.status.textContent = t || ''; }
  function showError(text) {
    R.errText.textContent = text;
    var subject = 'ClassBunch\u2122 problem report' + (R.name.value.trim() ? ' from ' + R.name.value.trim().replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, ' ') : '');
    R.mailA.setAttribute('href', 'mailto:' + SUPPORT + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(R.msg.value));
    R.err.hidden = false;
  }
  function focusables() {
    return Array.prototype.filter.call(R.dlg.querySelectorAll('input,textarea,button,a[href],[tabindex]'), function (n) {
      return !n.disabled && n.tabIndex >= 0 && !n.closest('[hidden]') && !n.closest('.rp-hp') && (n.offsetWidth || n.offsetHeight || n.getClientRects().length);
    });
  }
  function onKey(e) {
    if (!R.back || R.back.hidden) return;
    if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopPropagation(); closeDlg(); return; }
    if (e.key !== 'Tab') return;
    var f = focusables(); if (!f.length) { e.preventDefault(); R.dlg.focus(); return; }
    var first = f[0], last = f[f.length - 1], a = document.activeElement;
    if (!R.dlg.contains(a)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && (a === first || a === R.dlg)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  }
  /* Everything outside the dialog is inert: its siblings, then its parent's siblings, up to the page. (The landing page for signed-out visitors is
     a full-screen layer with its own link, so the dialog goes inside it when the link was clicked there; the sign-in lock leaves that layer clickable.) */
  function inertOn() {
    inerted = [];
    var n = R.back;
    while (n && n !== document.documentElement) {
      var p = n.parentNode; if (!p) break;
      Array.prototype.forEach.call(p.children, function (c) {
        if (c === n || c.tagName === 'SCRIPT' || c.tagName === 'STYLE' || c.tagName === 'LINK' || c.hasAttribute('inert')) return;
        c.setAttribute('inert', ''); inerted.push(c);
      });
      n = p;
    }
  }
  function inertOff() { inerted.forEach(function (n) { n.removeAttribute('inert'); }); inerted = []; }

  function open(trigger) {
    if (!enabled) return false;
    build();
    lastFocus = trigger || document.activeElement;
    if (!R.done.hidden) {   // last time ended in a thank-you: start a clean form
      R.form.reset(); updateCount(); R.done.hidden = true; R.form.hidden = false; R.title.textContent = 'Tell us what went wrong';
      [[R.name, R.nameErr], [R.email, R.emailErr], [R.msg, R.msgErr]].forEach(function (p) { setErr(p[0], p[1], ''); });
    }
    R.err.hidden = true; setStatus(''); R.send.disabled = sending;
    var host = (lastFocus && lastFocus.closest && lastFocus.closest('#maLand')) || document.body;
    if (R.back.parentNode !== host) host.appendChild(R.back);
    R.back.hidden = false; inertOn();
    document.addEventListener('keydown', onKey, true);
    try { document.documentElement.style.overflow = 'hidden'; } catch (e) {}
    R.name.focus();
    return true;
  }
  function closeDlg() {
    if (!R.back || R.back.hidden) return;
    R.back.hidden = true; inertOff();
    document.removeEventListener('keydown', onKey, true);
    try { document.documentElement.style.overflow = ''; } catch (e) {}
    var t = lastFocus; lastFocus = null;
    if (t && t.focus && document.contains(t)) { try { t.focus(); } catch (e) {} }
  }

  /* ---------- send ---------- */
  function page() { return String(location.pathname || '/') + (location.hash || ''); }
  function screenSize() { var w = window.screen || {}; return (w.width || 0) + 'x' + (w.height || 0) + ' (window ' + (window.innerWidth || 0) + 'x' + (window.innerHeight || 0) + ')'; }
  function submit() {
    if (sending) return;
    R.err.hidden = true; setStatus('');
    var okN = checkName(), okE = checkEmail(), okM = checkMsg();
    if (!(okN && okE && okM)) {
      var bad = !okN ? R.name : !okE ? R.email : R.msg;
      setStatus('Please fix the notes below the fields marked in red.');
      bad.focus(); return;
    }
    sending = true; R.send.disabled = true; R.send.textContent = 'Sending\u2026'; R.dlg.setAttribute('aria-busy', 'true'); setStatus('Sending\u2026');
    var body = { name: R.name.value.trim(), email: R.email.value.trim(), message: R.msg.value.trim(), website: R.hp.value, page: page(), screen: screenSize() };
    var fin = function () { sending = false; R.send.disabled = false; R.send.textContent = 'Send'; R.dlg.removeAttribute('aria-busy'); };
    var fail = function (text) { fin(); setStatus(''); showError(text); };
    fetch(API + (API.indexOf('?') < 0 ? '?' : '&') + 'a=report-send', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'ma-accounts', Accept: 'application/json' }, body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { status: r.status, j: j }; }); })
      .then(function (x) {
        var j = x.j;
        if (j && j.ok === true && x.status < 300) {
          fin(); setStatus(''); R.form.hidden = true; R.done.hidden = false; R.title.textContent = 'Thank you!';
          R.doneText.textContent = 'Your report was sent. We will take a look.';
          R.form.reset(); updateCount();
          R.title.focus(); return;
        }
        if (j && j.field && x.status === 400) {   // the server did not like one field: show it by that field
          fin(); setStatus('Please fix the note below the field marked in red.');
          var map = { name: [R.name, R.nameErr], email: [R.email, R.emailErr], message: [R.msg, R.msgErr] }, m = map[j.field];
          if (m) { setErr(m[0], m[1], String(j.message || 'Please check this.')); m[0].focus(); return; }
        }
        fail(j && j.message ? String(j.message) : 'Sorry, your report did not send.');
      }, function () { fail('Sorry, your report did not send. Please check your internet connection and try again.'); });
  }

  /* ---------- hook the link(s) ---------- */
  function onClick(e) {
    if (!enabled || e.defaultPrevented || e.button > 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest(SEL) : null;
    if (!a) return;
    e.preventDefault(); open(a);
  }
  document.addEventListener('click', onClick);
  var api = { open: open, close: closeDlg, isOn: function () { return enabled; }, ready: null };
  window.MAReportPopup = api;
  api.ready = readSwitch().then(function (v) {
    enabled = !!v;
    try { document.dispatchEvent(new CustomEvent('ma-report-popup-ready', { detail: { on: enabled } })); } catch (e) {}
    return enabled;
  });
})();

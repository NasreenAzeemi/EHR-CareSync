// char-counter.js – Character limits + live counters for long text fields
// -----------------------------------------------------------------
// Opt in per field with a data attribute:
//
//   <textarea data-char-limit="2000"></textarea>
//
// What it does for every such field:
//   * sets the native maxlength, so typing / pasting stops at the limit
//     (it never deletes or truncates text that is already there)
//   * if a field is loaded with text that is ALREADY over the limit (saved before
//     the limit existed), maxlength is lifted for that field and growth is blocked
//     in code instead: the text is kept untouched, the user can still delete or
//     edit it, but cannot add to it. Browsers would otherwise mark such a field
//     invalid after the first edit and silently block saving. Once the text is
//     back within the limit the native maxlength returns.
//   * shows "145 / 500 characters" while the field is focused or has text,
//     and hides it again when an EMPTY field loses focus
//   * switches to a warning style at 90 % and a "limit reached" style at 100 %
//   * for text that is already over the limit, shows a calm notice instead of
//     an error; the text is kept as-is and can only be shortened by the user
//
// Fields whose value is set from code (edit forms, modals) call
//   CSCharCounter.refresh(field)   or   CSCharCounter.refreshAll()
// because programmatic changes do not fire an "input" event.
(function () {
  'use strict';

  const WARN_RATIO = 0.9;
  let uid = 0;

  function fmt(n) {
    return n.toLocaleString('en-GB');
  }

  function attach(field) {
    if (field._csCounter) return field._csCounter;
    const limit = parseInt(field.getAttribute('data-char-limit'), 10);
    if (!limit || limit < 1) return null;

    uid += 1;
    const counterId = 'csCounter' + uid;
    const statusId = 'csCounterStatus' + uid;
    let prevValue = field.value;

    // Visible counter (not announced on every keystroke)
    const counter = document.createElement('div');
    counter.className = 'cs-counter is-hidden';   // space stays reserved: no layout jump on focus / blur
    counter.id = counterId;

    // Screen-reader status: only updated when the state changes, never per keystroke
    const status = document.createElement('div');
    status.className = 'visually-hidden';
    status.id = statusId;
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    field.insertAdjacentElement('afterend', counter);
    counter.insertAdjacentElement('afterend', status);

    const describedBy = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
    describedBy.push(counterId);
    field.setAttribute('aria-describedby', describedBy.join(' '));

    let lastState = 'ok';

    function update() {
      prevValue = field.value;
      const len = field.value.length;
      if (len > limit) field.removeAttribute('maxlength');
      else field.setAttribute('maxlength', String(limit));
      const focused = document.activeElement === field;
      const visible = focused || len > 0;
      if (!visible) {
        counter.className = 'cs-counter is-hidden';
        counter.textContent = '';
        field.classList.remove('cs-at-limit');
        lastState = 'ok';
        return;
      }

      let state = 'ok';
      let message = '';
      if (len > limit) {
        state = 'over';
        message = 'Saved text is longer than the current ' + fmt(limit) + ' character limit. It is kept as is; you can shorten it, but not add to it.';
      } else if (len === limit) {
        state = 'full';
        message = 'Character limit reached';
      } else if (len >= Math.floor(limit * WARN_RATIO)) {
        state = 'warn';
        message = fmt(limit - len) + ' left';
      }

      counter.className = 'cs-counter is-' + state;
      counter.textContent = '';
      const count = document.createElement('span');
      count.className = 'cs-counter-count';
      count.textContent = fmt(len) + ' / ' + fmt(limit) + ' characters';
      counter.appendChild(count);
      if (message) {
        const note = document.createElement('span');
        note.className = 'cs-counter-note';
        note.textContent = message;
        counter.appendChild(note);
      }

      field.classList.toggle('cs-at-limit', state === 'full' || state === 'over');

      if (state !== lastState) {
        status.textContent = state === 'ok' ? '' : (state === 'warn' ? fmt(limit - len) + ' characters left'
          : state === 'full' ? 'Character limit reached' : 'Text exceeds the character limit; it has been kept');
        lastState = state;
      }
    }

    field.addEventListener('input', () => {
      // Over-limit legacy text: allow deleting / editing down, refuse any growth
      if (field.value.length > limit && field.value.length > prevValue.length) {
        field.value = prevValue;
        field.setSelectionRange(prevValue.length, prevValue.length);
      }
      prevValue = field.value;
      update();
    });
    field.addEventListener('focus', update);
    field.addEventListener('blur', update);
    if (field.form) {
      field.form.addEventListener('reset', () => setTimeout(update, 0));
    }

    const api = { update: update, limit: limit };
    field._csCounter = api;
    update();
    return api;
  }

  function refresh(field) {
    if (field && field._csCounter) field._csCounter.update();
  }

  function refreshAll(root) {
    (root || document).querySelectorAll('[data-char-limit]').forEach((f) => {
      if (f._csCounter) f._csCounter.update(); else attach(f);
    });
  }

  function init() {
    document.querySelectorAll('[data-char-limit]').forEach(attach);
  }

  window.CSCharCounter = { init: init, refresh: refresh, refreshAll: refreshAll };

  if (document.readyState !== 'loading') init();
  else document.addEventListener('DOMContentLoaded', init);
})();

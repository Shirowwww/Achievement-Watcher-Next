'use strict';

/*
  A small dialog that asks for a local date and time: the unlock date of manual unlocks and a
  game's "Last played". Resolves with unix seconds, or null when cancelled. Built on the same
  .aw-prompt card as "Edit playtime..."; the game band comes from ui/artworkPicker.js when a game is given.
*/
(function () {
  const remote = require('@electron/remote');
  const path = require('path');
  const { t } = require(path.join(remote.app.getAppPath(), 'locale/t.js'));
  const localDateTime = require(path.join(remote.app.getAppPath(), 'util/localDateTime.js'));

  function reasonText(reason) {
    if (reason === 'dst-gap') return t('datetime-dst-gap', 'This time does not exist on that day: the clocks went forward.');
    if (reason === 'future') return t('datetime-future', 'Pick a moment that is not in the future.');
    return t('datetime-invalid', 'This is not a valid date and time.');
  }

  function field(labelText, type) {
    const label = document.createElement('label');
    label.className = 'aw-datetime-field';
    const caption = document.createElement('span');
    caption.textContent = labelText;
    const input = document.createElement('input');
    input.type = type;
    input.className = 'aw-datetime-input';
    if (type === 'time') input.step = '1';
    else input.min = '1970-01-01';
    label.append(caption, input);
    return { label, input };
  }

  function heading({ glyph, title, subtitle, game, appid }) {
    if (typeof window.gameDialogBand === 'function') return window.gameDialogBand({ glyph, title, subtitle, game, appid });
    // The same band without its artwork, should artworkPicker.js be missing.
    const band = document.createElement('div');
    band.className = 'aw-band';
    const icon = document.createElement('span');
    icon.className = 'aw-band-icon';
    icon.innerHTML = `<i class="fas ${glyph}" aria-hidden="true"></i>`;
    const text = document.createElement('div');
    text.className = 'aw-band-text';
    const caption = document.createElement('div');
    caption.className = 'aw-band-title';
    caption.textContent = title;
    text.append(caption);
    if (subtitle) {
      const small = document.createElement('div');
      small.className = 'aw-band-subtitle';
      small.textContent = subtitle;
      text.append(small);
    }
    band.append(icon, text);
    return band;
  }

  function open({ glyph = 'fa-calendar-alt', title, subtitle = '', game = null, appid = '', initialMs = Date.now(), hint = '' } = {}) {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'aw-prompt-overlay';
      const box = document.createElement('div');
      box.className = 'aw-prompt has-band aw-datetime-editor';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-label', title);

      const date = field(t('datetime-date', 'Date', 'Date'), 'date');
      const time = field(t('datetime-time', 'Time', 'Heure'), 'time');
      const start = Math.min(Number(initialMs) || Date.now(), Date.now());
      date.input.max = localDateTime.dateValue(Date.now());
      date.input.value = localDateTime.dateValue(start);
      time.input.value = localDateTime.timeValue(start);
      const row = document.createElement('div');
      row.className = 'aw-datetime-fields';
      row.append(date.label, time.label);

      const now = document.createElement('button');
      now.type = 'button';
      now.className = 'aw-chip';
      now.innerHTML = '<i class="fas fa-clock" aria-hidden="true"></i> ';
      now.append(t('datetime-now', 'Now', 'Maintenant'));
      const chips = document.createElement('div');
      chips.className = 'aw-chip-row';
      chips.append(now);

      const note = document.createElement('p');
      note.className = 'aw-datetime-note';
      note.textContent = [t('datetime-local-hint', 'Your local time.', 'Votre heure locale.'), hint].filter(Boolean).join(' ');
      const error = document.createElement('p');
      error.className = 'aw-datetime-error';
      error.setAttribute('role', 'alert');

      const actions = document.createElement('div');
      actions.className = 'aw-prompt-actions';
      const cancel = document.createElement('button');
      cancel.className = 'aw-prompt-button secondary';
      cancel.textContent = t('cancel', 'Cancel', 'Annuler');
      const save = document.createElement('button');
      save.className = 'aw-prompt-button primary';
      save.textContent = t('confirm', 'Confirm', 'Valider');
      actions.append(cancel, save);

      const body = document.createElement('div');
      body.className = 'aw-dialog-body';
      body.append(row, chips, note, error);
      box.append(heading({ glyph, title, subtitle, game, appid }), body, actions);
      overlay.append(box);
      document.body.append(overlay);

      const read = () => localDateTime.parseLocal(date.input.value, time.input.value);
      const refresh = () => {
        const result = read();
        error.textContent = result.ok ? '' : reasonText(result.reason);
        error.hidden = result.ok;
        save.disabled = !result.ok;
        box.classList.toggle('is-invalid', !result.ok);
      };
      for (const input of [date.input, time.input]) input.addEventListener('input', refresh);
      now.onclick = () => {
        const at = Date.now();
        date.input.value = localDateTime.dateValue(at);
        time.input.value = localDateTime.timeValue(at);
        refresh();
      };
      refresh();
      date.input.focus();

      let answered = false;
      const close = (value) => {
        if (answered) return;
        answered = true;
        overlay.classList.add('is-closing');
        setTimeout(() => overlay.remove(), 140);
        resolve(value);
      };
      cancel.onclick = () => close(null);
      save.onclick = () => {
        const result = read();
        if (result.ok) close(Math.floor(result.ms / 1000));
      };
      overlay.onmousedown = (event) => {
        if (event.target === overlay) close(null);
      };
      box.onkeydown = (event) => {
        if (event.key === 'Enter' && event.target.tagName === 'INPUT') save.click();
        else if (event.key === 'Escape') close(null);
      };
    });
  }

  window.DateTimePrompt = { open };
})();

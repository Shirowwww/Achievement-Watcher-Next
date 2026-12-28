'use strict';

/*
  A dialog with a list of rows to tick. Resolves with the ids ticked, or null when the user cancels.
*/

const { t } = require('../locale/t.js');

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}

function pickRow({ id, name, detail, checked = true }, onChange) {
  const row = make('label', 'aw-san-package-row');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = checked;
  box.value = id;
  box.addEventListener('change', onChange);
  const text = make('span', 'aw-san-package-text');
  text.append(make('span', 'aw-san-package-name', name), make('span', 'aw-san-package-detail', detail));
  row.append(box, text);
  return { row, box };
}

function makeBand(icon, title, subtitle) {
  const band = make('div', 'aw-band');
  const iconBox = make('span', 'aw-band-icon');
  const glyph = make('i', `fas ${icon}`);
  glyph.setAttribute('aria-hidden', 'true');
  iconBox.append(glyph);
  const text = make('div', 'aw-band-text');
  text.append(make('div', 'aw-band-title', title));
  if (subtitle) text.append(make('div', 'aw-band-subtitle', subtitle));
  band.append(iconBox, text);
  return band;
}

function makeNote({ icon, text }) {
  const note = make('p', 'aw-prompt-note');
  const glyph = make('i', `fas ${icon}`);
  glyph.setAttribute('aria-hidden', 'true');
  note.append(glyph, ' ', make('span', '', text));
  return note;
}

/*
  `rows`: [{ id, name, detail, checked }]. `intro`: one paragraph per text. `note`: { icon, text }.
  `allowNone`: the action also does something with nothing ticked.
*/
function pickFromList({ title, subtitle = '', icon = 'fa-layer-group', intro = [], rows = [], note = null, okText, allowNone = false } = {}) {
  return new Promise((resolve) => {
    const overlay = make('div', 'aw-prompt-overlay');
    const box = make('div', 'aw-prompt has-band aw-san-package');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', title);

    const body = make('div', 'aw-dialog-body');
    body.append(...intro.map((text) => make('p', 'aw-prompt-description', text)));
    const list = make('div', 'aw-san-package-list');
    const actions = make('div', 'aw-prompt-actions');
    const cancel = make('button', 'aw-prompt-button secondary', t('cancel', 'Cancel', 'Annuler'));
    const ok = make('button', 'aw-prompt-button primary', okText);
    cancel.type = 'button';
    ok.type = 'button';
    const boxes = [];
    const sync = () => {
      ok.disabled = !allowNone && !boxes.some((one) => one.checked);
    };
    for (const entry of rows) {
      const made = pickRow(entry, sync);
      boxes.push(made.box);
      list.append(made.row);
    }
    sync();
    body.append(list);
    if (note) body.append(makeNote(note));
    actions.append(cancel, ok);
    box.append(makeBand(icon, title, subtitle), body, actions);
    overlay.append(box);
    document.body.append(overlay);
    if (boxes[0]) boxes[0].focus();

    let settled = false;
    const close = (picked) => {
      if (settled) return;
      settled = true;
      overlay.classList.add('is-closing');
      setTimeout(() => overlay.remove(), 140);
      resolve(picked);
    };
    cancel.onclick = () => close(null);
    ok.onclick = () => close(boxes.filter((one) => one.checked).map((one) => one.value));
    overlay.onmousedown = (event) => {
      if (event.target === overlay) close(null);
    };
    box.onkeydown = (event) => {
      if (event.key === 'Escape') close(null);
    };
  });
}

module.exports = { pickFromList };

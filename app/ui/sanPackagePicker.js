'use strict';

/*
  The dialog that asks which themes of a SAN theme package to import (util/sanPackage.js lists
  them). Resolves with the ids picked, or null when the user cancels.
*/

const { t } = require('../locale/t.js');

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}

function themeRow(group, onChange) {
  const row = make('label', 'aw-san-package-row');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = true;
  box.value = group.id;
  box.addEventListener('change', onChange);
  const text = make('span', 'aw-san-package-text');
  text.append(make('span', 'aw-san-package-name', group.label));
  const card = (group.cards || [])[0] || '';
  const own = (group.brought || []).includes(card);
  const detail = own
    ? t('import-san-package-own-card', 'Its own card: {card}', 'Sa propre carte : {card}', { card })
    : t('import-san-package-san-card', 'SAN card: {card}', 'Carte de SAN : {card}', { card: card || 'default' });
  text.append(make('span', 'aw-san-package-detail', `${group.module ? group.module + ' · ' : ''}${detail}`));
  row.append(box, text);
  return { row, box };
}

function pickSanThemes({ groups = [], scripts = 0, fileName = '' } = {}) {
  return new Promise((resolve) => {
    const overlay = make('div', 'aw-prompt-overlay');
    const box = make('div', 'aw-prompt has-band aw-san-package');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const title = t('import-san-package-title', 'Pick the themes to import', 'Choisis les thèmes à importer');
    box.setAttribute('aria-label', title);

    const band = make('div', 'aw-band');
    const icon = make('span', 'aw-band-icon');
    icon.innerHTML = '<i class="fas fa-layer-group" aria-hidden="true"></i>';
    const bandText = make('div', 'aw-band-text');
    bandText.append(make('div', 'aw-band-title', title));
    if (fileName) bandText.append(make('div', 'aw-band-subtitle', fileName));
    band.append(icon, bandText);

    const body = make('div', 'aw-dialog-body');
    body.append(
      make(
        'p',
        'aw-prompt-description',
        t('import-san-package-intro', 'This file holds {count} themes. Each one you pick becomes a preset of its own.', 'Ce fichier contient {count} thèmes. Chaque thème choisi devient un preset à part.', {
          count: groups.length,
        })
      )
    );
    const list = make('div', 'aw-san-package-list');
    const actions = make('div', 'aw-prompt-actions');
    const cancel = make('button', 'aw-prompt-button secondary', t('cancel', 'Cancel', 'Annuler'));
    const ok = make('button', 'aw-prompt-button primary', t('import-san-package-import', 'Import', 'Importer'));
    cancel.type = 'button';
    ok.type = 'button';
    const boxes = [];
    const sync = () => {
      ok.disabled = !boxes.some((one) => one.checked);
    };
    for (const group of groups) {
      const made = themeRow(group, sync);
      boxes.push(made.box);
      list.append(made.row);
    }
    body.append(list);
    if (scripts) {
      const note = make('p', 'aw-prompt-note');
      note.innerHTML = '<i class="fas fa-shield-alt" aria-hidden="true"></i> ';
      note.append(
        make(
          'span',
          '',
          t('import-san-package-scripts', '{count} script(s) in this file were not run. AW Next draws the cards itself.', '{count} script(s) de ce fichier n’ont pas été lancés. AW Next dessine les cartes lui-même.', {
            count: scripts,
          })
        )
      );
      body.append(note);
    }
    actions.append(cancel, ok);
    box.append(band, body, actions);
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

module.exports = { pickSanThemes };

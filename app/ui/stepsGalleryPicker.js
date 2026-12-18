'use strict';

/*
  Steps > Browse shared steps: the sets of the steps gallery for the game on screen, one Import
  button each. The caller does the network and the import (app.js); this only draws the states.
  Every text here came from a stranger, so it is set as text, never as markup.
*/

const { t } = require('../locale/t.js');

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}

function button(className, text) {
  const element = make('button', className, text);
  element.type = 'button';
  return element;
}

function detailOf(entry) {
  const parts = [];
  if (entry.by) parts.push(t('steps-gallery-by', 'by {name}', 'par {name}', { name: entry.by }));
  parts.push(
    t('steps-gallery-counts', '{achievements} achievement(s), {steps} step(s)', '{achievements} succès, {steps} étape(s)', {
      achievements: entry.achievements,
      steps: entry.steps,
    })
  );
  return parts.join(' · ');
}

function setRow(entry, onImport) {
  const row = make('div', 'aw-steps-gallery-row');
  const text = make('div', 'aw-steps-gallery-text');
  const name = make('span', 'aw-steps-gallery-name', entry.name);
  name.title = entry.name;
  text.append(name, make('span', 'aw-steps-gallery-detail', detailOf(entry)));
  if (entry.summary) text.append(make('span', 'aw-steps-gallery-summary', entry.summary));
  if (entry.match === 'name') {
    const note = make('span', 'aw-steps-gallery-match', t('steps-gallery-name-match', 'Made under another source of this game, found by its name', 'Fait sous une autre source de ce jeu, trouvé par son nom'));
    if (entry.game && entry.game.name) note.title = entry.game.name;
    text.append(note);
  }
  const status = make('span', 'aw-steps-gallery-status');
  status.setAttribute('role', 'status');
  text.append(status);
  const action = button('aw-prompt-button secondary aw-steps-gallery-import', t('steps-gallery-import', 'Import', 'Importer'));
  action.addEventListener('click', () => onImport(entry, action, status));
  row.append(text, action);
  return row;
}

/**
 * @param {{ gameName: string, list: () => Promise<object>, importSet: (entry: object) => Promise<true | string>, share: () => void, openGallery: () => void }} options
 * @returns {Promise<boolean>} whether a set was imported
 */
function browseSharedSteps({ gameName = '', list, importSet, share, openGallery }) {
  return new Promise((resolve) => {
    const overlay = make('div', 'aw-prompt-overlay');
    const box = make('div', 'aw-prompt has-band aw-steps-gallery');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const title = t('steps-gallery-title', 'Shared steps', 'Étapes partagées');
    box.setAttribute('aria-label', title);

    const band = make('div', 'aw-band');
    const icon = make('span', 'aw-band-icon');
    const glyph = make('i', 'fas fa-list-ol');
    glyph.setAttribute('aria-hidden', 'true');
    icon.append(glyph);
    const bandText = make('div', 'aw-band-text');
    bandText.append(make('div', 'aw-band-title', title));
    if (gameName) bandText.append(make('div', 'aw-band-subtitle', gameName));
    band.append(icon, bandText);

    const body = make('div', 'aw-dialog-body');
    const state = make('div', 'aw-steps-gallery-state');
    state.setAttribute('aria-live', 'polite');
    body.append(state);

    const actions = make('div', 'aw-prompt-actions');
    const gallery = button('aw-prompt-button secondary aw-steps-gallery-open', t('steps-gallery-open', 'Open the gallery', 'Ouvrir la galerie'));
    const close = button('aw-prompt-button primary', t('close', 'Close', 'Fermer'));
    gallery.addEventListener('click', () => openGallery());
    actions.append(gallery, close);
    box.append(band, body, actions);
    overlay.append(box);
    document.body.append(overlay);
    close.focus();

    let settled = false;
    let imported = false;
    let busy = false;
    const finish = () => {
      if (settled || busy) return;
      settled = true;
      overlay.classList.add('is-closing');
      setTimeout(() => overlay.remove(), 140);
      resolve(imported);
    };
    close.onclick = finish;
    overlay.onmousedown = (event) => {
      if (event.target === overlay) finish();
    };
    box.onkeydown = (event) => {
      if (event.key === 'Escape') finish();
    };

    const message = (text, ...extra) => {
      state.replaceChildren(make('p', 'aw-prompt-description', text), ...extra);
    };

    const onImport = async (entry, action, status) => {
      if (busy) return;
      busy = true;
      action.disabled = true;
      status.classList.remove('is-error');
      status.textContent = t('steps-gallery-importing', 'Importing…', 'Import…');
      const result = await importSet(entry).catch(() => t('steps-gallery-fetch-failed', 'These steps could not be downloaded. Try again later.', "Ces étapes n'ont pas pu être téléchargées. Réessaie plus tard."));
      busy = false;
      if (result === true) {
        imported = true;
        finish();
        return;
      }
      action.disabled = false;
      status.classList.add('is-error');
      status.textContent = String(result || '');
    };

    const load = async () => {
      state.setAttribute('aria-busy', 'true');
      message(t('steps-gallery-loading', 'Looking for steps shared for this game…', 'Recherche des étapes partagées pour ce jeu…'));
      state.firstChild.classList.add('is-loading');
      const answer = await list().catch(() => ({ ok: false }));
      state.removeAttribute('aria-busy');
      if (settled) return;
      if (!answer || !answer.ok) {
        const retry = button('aw-prompt-button secondary', t('steps-gallery-retry', 'Try again', 'Réessayer'));
        retry.addEventListener('click', load);
        message(t('steps-gallery-offline', 'The steps gallery could not be reached. Check your connection, then try again.', "La galerie d'étapes est injoignable. Vérifie ta connexion, puis réessaie."), retry);
        retry.focus();
        return;
      }
      if (!answer.sets.length) {
        const own = button('aw-prompt-button secondary', t('steps-gallery-share-own', 'Share yours', 'Partager les tiennes'));
        own.addEventListener('click', () => {
          finish();
          share();
        });
        message(t('steps-gallery-empty', 'Nobody has shared steps for this game yet. Yours can be the first.', "Personne n'a encore partagé d'étapes pour ce jeu. Les tiennes peuvent être les premières."), own);
        return;
      }
      const rows = make('div', 'aw-steps-gallery-list');
      for (const entry of answer.sets) rows.append(setRow(entry, onImport));
      message(t('steps-gallery-intro', 'Importing adds the steps under the matching achievements. Your own steps stay as they are.', "L'import ajoute les étapes sous les succès correspondants. Tes propres étapes restent telles quelles."), rows);
    };
    load();
  });
}

module.exports = { browseSharedSteps };

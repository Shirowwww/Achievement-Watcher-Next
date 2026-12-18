'use strict';

/*
  Steps > Browse shared steps (the gallery's sets for the game on screen, one Import button each)
  and Share these steps (a short form, then what the gallery answered). The caller does the network
  and the import (app.js); this only draws the states. Every text is set as text, never as markup.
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

// The dialog both actions open: band, body, actions, and one way out that the caller can hold shut.
function dialogFrame({ title, gameName, icon, className }) {
  const overlay = make('div', 'aw-prompt-overlay');
  const box = make('div', `aw-prompt has-band aw-steps-gallery ${className || ''}`.trim());
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', title);

  const band = make('div', 'aw-band');
  const badge = make('span', 'aw-band-icon');
  const glyph = make('i', icon);
  glyph.setAttribute('aria-hidden', 'true');
  badge.append(glyph);
  const bandText = make('div', 'aw-band-text');
  bandText.append(make('div', 'aw-band-title', title));
  if (gameName) bandText.append(make('div', 'aw-band-subtitle', gameName));
  band.append(badge, bandText);

  const body = make('div', 'aw-dialog-body');
  const actions = make('div', 'aw-prompt-actions');
  box.append(band, body, actions);
  overlay.append(box);
  document.body.append(overlay);

  const frame = { overlay, box, body, actions, busy: false, settled: false, onClose: () => {} };
  frame.close = () => {
    if (frame.settled || frame.busy) return;
    frame.settled = true;
    overlay.classList.add('is-closing');
    setTimeout(() => overlay.remove(), 140);
    frame.onClose();
  };
  overlay.onmousedown = (event) => {
    if (event.target === overlay) frame.close();
  };
  box.onkeydown = (event) => {
    if (event.key === 'Escape') frame.close();
  };
  return frame;
}

/**
 * @param {{ gameName: string, list: () => Promise<object>, importSet: (entry: object) => Promise<true | string>, share: () => void, openGallery?: () => void }} options
 * @returns {Promise<boolean>} whether a set was imported
 */
function browseSharedSteps({ gameName = '', list, importSet, share, openGallery }) {
  return new Promise((resolve) => {
    const frame = dialogFrame({ title: t('steps-gallery-title', 'Shared steps', 'Étapes partagées'), gameName, icon: 'fas fa-list-ol' });
    const state = make('div', 'aw-steps-gallery-state');
    state.setAttribute('aria-live', 'polite');
    frame.body.append(state);

    // Left out while the website has no steps page yet: a link to a 404 helps nobody.
    if (typeof openGallery === 'function') {
      const gallery = button('aw-prompt-button secondary aw-steps-gallery-open', t('steps-gallery-open', 'Open the gallery', 'Ouvrir la galerie'));
      gallery.addEventListener('click', () => openGallery());
      frame.actions.append(gallery);
    }
    const close = button('aw-prompt-button primary', t('close', 'Close', 'Fermer'));
    frame.actions.append(close);
    close.focus();

    let imported = false;
    frame.onClose = () => resolve(imported);
    const finish = frame.close;
    close.onclick = finish;

    const message = (text, ...extra) => {
      state.replaceChildren(make('p', 'aw-prompt-description', text), ...extra);
    };

    const onImport = async (entry, action, status) => {
      if (frame.busy) return;
      frame.busy = true;
      action.disabled = true;
      status.classList.remove('is-error');
      status.textContent = t('steps-gallery-importing', 'Importing…', 'Import…');
      const result = await importSet(entry).catch(() => t('steps-gallery-fetch-failed', 'These steps could not be downloaded. Try again later.', "Ces étapes n'ont pas pu être téléchargées. Réessaie plus tard."));
      frame.busy = false;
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
      if (frame.settled) return;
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

function textField(labelText, { value = '', max }) {
  const row = make('label', 'aw-steps-share-field');
  const input = make('input', 'aw-prompt-input');
  input.type = 'text';
  input.maxLength = max;
  input.autocomplete = 'off';
  input.value = String(value).slice(0, max);
  row.append(make('span', 'aw-steps-share-label', labelText), input);
  return { row, input };
}

// What one answer of the gallery tells the user: a tone, an icon, a sentence and the gallery's reason.
function outcomeOf(answer) {
  const done = (tone, icon, text) => ({ tone, icon, text });
  if (answer && answer.ok) {
    if (answer.status === 'sent') return done('good', 'fas fa-check-circle', t('steps-share-sent', 'Sent. A maintainer reads them before they appear in the gallery.', 'Envoyées. Un mainteneur les relit avant qu’elles apparaissent dans la galerie.'));
    if (answer.status === 'pending') return done('info', 'fas fa-hourglass-half', t('steps-share-pending', 'These steps were already sent and are waiting for review.', 'Ces étapes ont déjà été envoyées et attendent d’être relues.'));
    if (answer.status === 'published') return done('info', 'fas fa-info-circle', t('steps-share-published', 'These steps are already in the gallery.', 'Ces étapes sont déjà dans la galerie.'));
    return done('info', 'fas fa-info-circle', t('steps-share-rejected', 'These steps were already looked at and were not listed.', 'Ces étapes ont déjà été relues et n’ont pas été retenues.'));
  }
  const error = answer && answer.error;
  if (error === 'busy') return done('bad', 'fas fa-clock', t('steps-share-busy', 'That is enough sending for now. Try again in a while.', 'Assez d’envois pour le moment. Réessaie dans un moment.'));
  if (error === 'refused') {
    const refused = done('bad', 'fas fa-times-circle', t('steps-share-refused', 'These steps cannot be sent to the gallery.', 'Ces étapes ne peuvent pas être envoyées à la galerie.'));
    return { ...refused, reason: typeof answer.message === 'string' ? answer.message : '' };
  }
  return { ...done('bad', 'fas fa-wifi', t('steps-share-offline', 'The gallery could not be reached. You can save the steps as a file and share it later.', 'La galerie est injoignable. Tu peux enregistrer les étapes dans un fichier et le partager plus tard.')), offline: true };
}

/**
 * Steps > Share these steps: name, description and credit, then Publish and the gallery's answer.
 * A set the gallery would refuse (counts null) opens straight on that refusal.
 * @param {{ gameName: string, counts: { achievements: number, steps: number } | null, problem?: string, limits: { name: number, description: number, by: number }, submit: (fields: object) => Promise<object>, saveFile?: () => void }} options
 * @returns {Promise<object | null>} the gallery's answer, null when closed before sending
 */
function shareSteps({ gameName = '', counts = null, problem = '', limits, submit, saveFile }) {
  return new Promise((resolve) => {
    const frame = dialogFrame({ title: t('steps-share-title', 'Share these steps', 'Partager ces étapes'), gameName, icon: 'fas fa-share-alt', className: 'aw-steps-share' });
    let result = null;
    frame.onClose = () => resolve(result);

    const showOutcome = (answer) => {
      result = answer;
      const outcome = outcomeOf(answer);
      const block = make('div', `aw-steps-share-result is-${outcome.tone}`);
      block.setAttribute('role', 'status');
      const glyph = make('i', outcome.icon);
      glyph.setAttribute('aria-hidden', 'true');
      const text = make('div', 'aw-steps-share-result-text');
      text.append(make('p', 'aw-steps-share-message', outcome.text));
      if (outcome.reason) text.append(make('p', 'aw-steps-share-reason', outcome.reason));
      block.append(glyph, text);
      frame.body.replaceChildren(block);
      const close = button(`aw-prompt-button ${outcome.offline ? 'secondary' : 'primary'}`, t('close', 'Close', 'Fermer'));
      close.onclick = frame.close;
      frame.actions.replaceChildren(close);
      if (outcome.offline && typeof saveFile === 'function') {
        const save = button('aw-prompt-button primary', t('steps-share-save', 'Save as a file…', 'Enregistrer dans un fichier…'));
        save.onclick = () => {
          frame.close();
          saveFile();
        };
        frame.actions.append(save);
        save.focus();
        return;
      }
      close.focus();
    };

    if (!counts) {
      showOutcome({ ok: false, error: 'refused', message: problem });
      return;
    }

    const summary = make('div', 'aw-steps-share-summary');
    const summaryGlyph = make('i', 'fas fa-tasks');
    summaryGlyph.setAttribute('aria-hidden', 'true');
    summary.append(summaryGlyph, make('span', null, t('steps-gallery-counts', '{achievements} achievement(s), {steps} step(s)', '{achievements} succès, {steps} étape(s)', counts)));
    const name = textField(t('steps-share-name', 'Name', 'Nom'), { value: gameName, max: limits.name });
    const description = textField(t('steps-share-description', 'Description (optional)', 'Description (facultatif)'), { max: limits.description });
    const by = textField(t('steps-share-by', 'Credit (optional)', 'Crédit (facultatif)'), { max: limits.by });
    const intro = make('p', 'aw-prompt-description', t('steps-share-intro', 'Your steps go to the community gallery. A maintainer reads them before anyone else sees them.', 'Tes étapes partent dans la galerie de la communauté. Un mainteneur les relit avant que quiconque les voie.'));
    frame.body.append(intro, summary, name.row, description.row, by.row);

    const cancel = button('aw-prompt-button secondary', t('cancel', 'Cancel', 'Annuler'));
    cancel.onclick = frame.close;
    const publish = button('aw-prompt-button primary', t('steps-share-publish', 'Publish', 'Publier'));
    const fields = [name.input, description.input, by.input];
    const paint = () => {
      publish.disabled = frame.busy || !name.input.value.trim();
    };
    name.input.addEventListener('input', paint);
    paint();
    frame.actions.append(cancel, publish);

    const send = async () => {
      if (frame.busy || !name.input.value.trim()) return;
      frame.busy = true;
      frame.box.setAttribute('aria-busy', 'true');
      for (const input of fields) input.disabled = true;
      cancel.disabled = true;
      publish.textContent = t('steps-share-sending', 'Sending…', 'Envoi…');
      paint();
      const typed = { name: name.input.value.trim(), description: description.input.value.trim(), by: by.input.value.trim() };
      const answer = await Promise.resolve()
        .then(() => submit(typed))
        .catch(() => ({ ok: false, error: 'offline' }));
      frame.busy = false;
      frame.box.removeAttribute('aria-busy');
      if (!frame.settled) showOutcome(answer);
    };
    publish.onclick = send;
    frame.box.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && fields.includes(event.target)) send();
    });
    name.input.focus();
    name.input.select();
  });
}

module.exports = { browseSharedSteps, shareSteps };

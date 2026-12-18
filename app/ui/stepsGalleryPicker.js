'use strict';

/*
  Steps > Browse shared steps (the gallery's sets for the game on screen, one Import button each)
  and Share these steps (a short form, then what the gallery answered). The caller does the network
  and the import (app.js); this only draws the states. Every text is set as text, never as markup.
*/

const { t } = require('../locale/t.js');
const { make, button, dialogFrame, shareDialog } = require('./galleryShareDialog.js');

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
 * @param {{ gameName: string, list: () => Promise<object>, importSet: (entry: object) => Promise<true | string>, share: () => void, openGallery?: () => void }} options
 * @returns {Promise<boolean>} whether a set was imported
 */
function browseSharedSteps({ gameName = '', list, importSet, share, openGallery }) {
  return new Promise((resolve) => {
    const frame = dialogFrame({ title: t('steps-gallery-title', 'Shared steps', 'Étapes partagées'), subtitle: gameName, icon: 'fas fa-list-ol', className: 'aw-steps-gallery' });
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

/**
 * Steps > Share these steps: name, description and credit, then Publish and the gallery's answer.
 * A set the gallery would refuse (counts null) opens straight on that refusal.
 * @param {{ gameName: string, counts: { achievements: number, steps: number } | null, problem?: string, limits: { name: number, description: number, by: number }, submit: (fields: object) => Promise<object>, saveFile?: () => void }} options
 * @returns {Promise<object | null>} the gallery's answer, null when closed before sending
 */
function shareSteps({ gameName = '', counts = null, problem = '', limits, submit, saveFile }) {
  return shareDialog({
    title: t('steps-share-title', 'Share these steps', 'Partager ces étapes'),
    subtitle: gameName,
    icon: 'fas fa-share-alt',
    intro: t('steps-share-intro', 'Your steps go to the community gallery. A maintainer reads them before anyone else sees them.', 'Tes étapes partent dans la galerie de la communauté. Un mainteneur les relit avant que quiconque les voie.'),
    summary: counts
      ? { icon: 'fas fa-tasks', text: t('steps-gallery-counts', '{achievements} achievement(s), {steps} step(s)', '{achievements} succès, {steps} étape(s)', counts) }
      : null,
    prefill: { name: gameName },
    limits,
    texts: {
      sent: t('steps-share-sent', 'Sent. A maintainer reads them before they appear in the gallery.', 'Envoyées. Un mainteneur les relit avant qu’elles apparaissent dans la galerie.'),
      pending: t('steps-share-pending', 'These steps were already sent and are waiting for review.', 'Ces étapes ont déjà été envoyées et attendent d’être relues.'),
      published: t('steps-share-published', 'These steps are already in the gallery.', 'Ces étapes sont déjà dans la galerie.'),
      rejected: t('steps-share-rejected', 'These steps were already looked at and were not listed.', 'Ces étapes ont déjà été relues et n’ont pas été retenues.'),
      refused: t('steps-share-refused', 'These steps cannot be sent to the gallery.', 'Ces étapes ne peuvent pas être envoyées à la galerie.'),
      offline: t('steps-share-offline', 'The gallery could not be reached. You can save the steps as a file and share it later.', 'La galerie est injoignable. Tu peux enregistrer les étapes dans un fichier et le partager plus tard.'),
    },
    refusal: counts ? null : problem,
    submit,
    saveFile,
  });
}

module.exports = { browseSharedSteps, shareSteps };

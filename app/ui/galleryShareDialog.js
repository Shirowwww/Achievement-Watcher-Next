'use strict';

/*
  The dialogs that talk to the community gallery: one frame (band, body, actions, one way out), and
  the publish form shared by steps, presets and themes (name, description, credit, then what the
  gallery answered). The caller does the network; every text is set as text, never as markup.
  The form's own labels are the `steps-share-*` keys, which say nothing specific to steps.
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

function glyphOf(icon) {
  const glyph = make('i', icon);
  glyph.setAttribute('aria-hidden', 'true');
  return glyph;
}

// Band, body, actions, and one way out that the caller can hold shut while it is busy.
function dialogFrame({ title, subtitle, icon, className }) {
  const overlay = make('div', 'aw-prompt-overlay');
  const box = make('div', `aw-prompt has-band ${className || ''}`.trim());
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', title);

  const band = make('div', 'aw-band');
  const badge = make('span', 'aw-band-icon');
  badge.append(glyphOf(icon));
  const bandText = make('div', 'aw-band-text');
  bandText.append(make('div', 'aw-band-title', title));
  if (subtitle) bandText.append(make('div', 'aw-band-subtitle', subtitle));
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

function textField(labelText, { value = '', max }) {
  const row = make('label', 'aw-gallery-share-field');
  const input = make('input', 'aw-prompt-input');
  input.type = 'text';
  input.maxLength = max;
  input.autocomplete = 'off';
  input.value = String(value || '').slice(0, max);
  row.append(make('span', 'aw-gallery-share-label', labelText), input);
  return { row, input };
}

// What one answer of the gallery tells the user: a tone, an icon, a sentence and the gallery's reason.
function outcomeOf(answer, texts) {
  const done = (tone, icon, text) => ({ tone, icon, text });
  if (answer && answer.ok) {
    if (answer.status === 'sent') return done('good', 'fas fa-check-circle', texts.sent);
    if (answer.status === 'pending') return done('info', 'fas fa-hourglass-half', texts.pending);
    if (answer.status === 'published') return done('info', 'fas fa-info-circle', texts.published);
    return done('info', 'fas fa-info-circle', texts.rejected);
  }
  const error = answer && answer.error;
  if (error === 'busy') return done('bad', 'fas fa-clock', t('steps-share-busy', 'That is enough sending for now. Try again in a while.', 'Assez d’envois pour le moment. Réessaie dans un moment.'));
  if (error === 'refused') return { ...done('bad', 'fas fa-times-circle', texts.refused), reason: typeof answer.message === 'string' ? answer.message : '' };
  return { ...done('bad', 'fas fa-wifi', texts.offline), offline: true };
}

function summaryOf({ icon, text, swatches = [] }) {
  const summary = make('div', 'aw-gallery-share-summary');
  summary.append(glyphOf(icon));
  if (swatches.length) {
    const dots = make('span', 'aw-gallery-share-swatches');
    dots.setAttribute('aria-hidden', 'true');
    for (const color of swatches) {
      const dot = make('span', 'aw-gallery-share-swatch');
      dot.style.backgroundColor = color;
      dots.append(dot);
    }
    summary.append(dots);
  }
  summary.append(make('span', null, text));
  return summary;
}

/**
 * Publish to the gallery: name, description and credit, then Publish and the gallery's answer.
 * A file the gallery would refuse (`refusal` set) opens straight on that refusal.
 * @param {{ title: string, subtitle?: string, icon: string, intro: string, summary?: { icon: string, text: string, swatches?: string[] } | null,
 *   prefill?: { name?: string, description?: string, by?: string }, limits: { name: number, description: number, by: number },
 *   texts: { sent: string, pending: string, published: string, rejected: string, refused: string, offline: string },
 *   refusal?: string | null, submit: (fields: object) => Promise<object>, saveFile?: () => void }} options
 * @returns {Promise<object | null>} the gallery's answer, null when closed before sending
 */
function shareDialog({ title, subtitle = '', icon, intro, summary = null, prefill = {}, limits, texts, refusal = null, submit, saveFile }) {
  return new Promise((resolve) => {
    const frame = dialogFrame({ title, subtitle, icon, className: 'aw-gallery-share' });
    let result = null;
    frame.onClose = () => resolve(result);

    const showOutcome = (answer) => {
      result = answer;
      const outcome = outcomeOf(answer, texts);
      const block = make('div', `aw-gallery-share-result is-${outcome.tone}`);
      block.setAttribute('role', 'status');
      const text = make('div', 'aw-gallery-share-result-text');
      text.append(make('p', 'aw-gallery-share-message', outcome.text));
      if (outcome.reason) text.append(make('p', 'aw-gallery-share-reason', outcome.reason));
      block.append(glyphOf(outcome.icon), text);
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

    if (refusal !== null && refusal !== undefined) {
      showOutcome({ ok: false, error: 'refused', message: refusal });
      return;
    }

    const name = textField(t('steps-share-name', 'Name', 'Nom'), { value: prefill.name, max: limits.name });
    const description = textField(t('steps-share-description', 'Description (optional)', 'Description (facultatif)'), { value: prefill.description, max: limits.description });
    const by = textField(t('steps-share-by', 'Credit (optional)', 'Crédit (facultatif)'), { value: prefill.by, max: limits.by });
    frame.body.append(make('p', 'aw-prompt-description', intro));
    if (summary) frame.body.append(summaryOf(summary));
    frame.body.append(name.row, description.row, by.row);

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

// The intro and the answers a preset or a theme gets; steps keep sentences of their own.
function publishTexts() {
  return {
    intro: t('gallery-publish-intro', 'It goes to the community gallery. A maintainer looks at it before anyone else sees it.', 'Il part dans la galerie de la communauté. Un mainteneur le regarde avant que quiconque le voie.'),
    sent: t('gallery-publish-sent', 'Sent. A maintainer looks at it before it appears in the gallery.', 'Envoyé. Un mainteneur le regarde avant qu’il apparaisse dans la galerie.'),
    pending: t('gallery-publish-pending', 'This was already sent and is waiting for review.', 'Déjà envoyé, en attente de relecture.'),
    published: t('gallery-publish-published', 'This is already in the gallery.', 'Déjà dans la galerie.'),
    rejected: t('gallery-publish-rejected', 'This was already looked at and was not listed.', 'Déjà relu, et pas retenu.'),
    refused: t('gallery-publish-refused', 'The gallery cannot take this file.', 'La galerie ne peut pas prendre ce fichier.'),
    offline: t('gallery-publish-offline', 'The gallery could not be reached. You can save it as a file and share it later.', 'La galerie est injoignable. Tu peux l’enregistrer dans un fichier et le partager plus tard.'),
  };
}

module.exports = { make, button, dialogFrame, shareDialog, publishTexts };

'use strict';

// Asked when Settings is about to close with edits still waiting for Save: a click beside the panel
// or Escape used to throw them away without a word. Answers 'save', 'discard' or null (keep editing).

const { t } = require('../locale/t.js');
const { make, button, dialogFrame } = require('./galleryShareDialog.js');

function askUnsavedSettings() {
  return new Promise((resolve) => {
    const frame = dialogFrame({
      title: t('settings-unsaved-title', 'Save your changes?', 'Enregistrer tes changements ?'),
      icon: 'fas fa-save',
      className: 'aw-unsaved-settings',
    });
    let answer = null;
    frame.onClose = () => resolve(answer);
    const leave = (value) => () => {
      answer = value;
      frame.close();
    };
    frame.body.append(
      make('p', 'aw-prompt-description', t('settings-unsaved-text', 'Some of your changes in Settings are not saved yet.', 'Certains de tes changements dans les Paramètres ne sont pas encore enregistrés.'))
    );
    const discard = button('aw-prompt-button secondary', t('settings-unsaved-discard', "Don't save", 'Ne pas enregistrer'));
    discard.onclick = leave('discard');
    const cancel = button('aw-prompt-button secondary', t('cancel', 'Cancel', 'Annuler'));
    cancel.onclick = leave(null);
    const save = button('aw-prompt-button primary', t('settings-unsaved-save', 'Save', 'Enregistrer'));
    save.onclick = leave('save');
    // Cancel stays right before the main button: that is where the gamepad's B looks for it.
    frame.actions.append(discard, cancel, save);
    save.focus();
  });
}

module.exports = { askUnsavedSettings };

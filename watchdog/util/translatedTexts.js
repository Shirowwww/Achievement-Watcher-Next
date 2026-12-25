'use strict';

/*
  Popups say what the library says: a title or description the app translated itself
  (app/util/machineTranslation.js) replaces the game's own. Read only; nothing is translated here,
  so a popup never waits for it.
*/

const debug = require('./log.js');
const { userDataDir } = require('./userData.js');
const { sharedAppModulePath } = require('./sharedAppModule.js');
const mt = require(sharedAppModulePath('util/machineTranslation.js'));

let current = { on: false, names: false, lang: 'english' };

function configure(options) {
  const { provider, names } = mt.settingsOf(options);
  current = { on: provider !== 'off', names, lang: (options && options.achievement && options.achievement.lang) || 'english' };
}

function applyTranslatedTexts(message, root = userDataDir()) {
  if (!current.on || !message.appid || !message.achievementName) return;
  try {
    const { texts } = mt.readRecord(root, current.lang, message.appid);
    message.achievementDescription = mt.translationOf(texts, message.achievementDescription) || message.achievementDescription;
    if (current.names) message.achievementDisplayName = mt.translationOf(texts, message.achievementDisplayName) || message.achievementDisplayName;
  } catch (err) {
    debug.log(`[translation] ${message.appid}: own texts kept (${err.message || err})`);
  }
}

module.exports = { configure, applyTranslatedTexts };

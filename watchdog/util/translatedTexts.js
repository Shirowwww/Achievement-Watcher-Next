'use strict';

/*
  Popups say what the library says: a title or description the app translated itself, or took from
  the PlayStation release (app/util/machineTranslation.js), replaces the game's own. Read only;
  nothing is translated here, so a popup never waits for it.
*/

const debug = require('./log.js');
const { userDataDir } = require('./userData.js');
const { sharedAppModulePath } = require('./sharedAppModule.js');
const mt = require(sharedAppModulePath('util/machineTranslation.js'));

let current = {};

function configure(options) {
  current = options || {};
}

function applyTranslatedTexts(message, root = userDataDir()) {
  if (!message.appid || !message.achievementName) return;
  try {
    const texts = mt.shownTexts(root, current, message.appid);
    if (!texts) return;
    message.achievementDescription = mt.translationOf(texts, message.achievementDescription) || message.achievementDescription;
    message.achievementDisplayName = mt.titleOf(texts, message.achievementDisplayName, mt.settingsOf(current).names) || message.achievementDisplayName;
  } catch (err) {
    debug.log(`[translation] ${message.appid}: own texts kept (${err.message || err})`);
  }
}

module.exports = { configure, applyTranslatedTexts };

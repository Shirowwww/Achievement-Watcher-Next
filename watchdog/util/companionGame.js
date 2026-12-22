'use strict';

const { userDataDir } = require('./userData.js');
const { sharedAppModulePath } = require('./sharedAppModule.js');
const companionList = require(sharedAppModulePath('parser/companionList.js'));
const rememberedGames = require(sharedAppModulePath('parser/rememberedGames.js'));

/**
 * The game of a save folder that comes with a companion program's own list, or null without one.
 * Read from the file at each save, else from the copy the library remembered: never from Steam.
 * @param {string} saveDir folder of the save file that changed
 * @param {string} lang
 * @returns {object | null}
 */
function companionGame(saveDir, lang) {
  const found = companionList.forSave(saveDir);
  if (!found) return null;
  const game = found.game || rememberedGames.readSchema({ userDataPath: userDataDir(), lang, appid: found.appid });
  if (!game) throw new Error(`${companionList.LIST_FILE} in ${found.dir} is not a valid achievement list`);
  return { ...game, source: companionList.SOURCE };
}

module.exports = { companionGame };

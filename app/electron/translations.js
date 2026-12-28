'use strict';

/*
  Runs the automatic translation (util/machineTranslation.js): the window sends the games it shows,
  this takes them one by one, translates only the texts that are not in the player's language, and
  tells the window which game changed. A list already in that language never reaches a translator.
*/

const { ipcMain } = require('electron');
const { createTranslationQueue } = require('../util/translationQueue.js');
const { checkKey } = require('../util/onlineTranslators.js');

const MAX_GAMES = 5000;
const MAX_ENTRIES = 5000;

const clean = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

function cleanGame(game) {
  if (!game || !Array.isArray(game.list)) return null;
  const appid = clean(String(game.appid || ''), 100);
  if (!appid) return null;
  return {
    appid,
    lang: clean(game.lang, 30),
    steamId: /^\d{1,10}$/.test(String(game.steamId || '')) ? String(game.steamId) : '',
    name: clean(game.name, 200),
    list: game.list
      .slice(0, MAX_ENTRIES)
      .filter(Boolean)
      .map((entry) => ({ name: clean(String(entry.name || ''), 300), displayName: clean(entry.displayName, 2000), description: clean(entry.description, 4000) })),
  };
}

function register({ userData, debug, getConfig, reloadConfig, getMainWindow, officialReady }) {
  const queue = createTranslationQueue({
    userDataPath: userData,
    getConfig,
    officialReady,
    log: (line) => debug.log(`[translation] ${line}`),
    onTranslated: (appid) => {
      const win = getMainWindow();
      if (win && !win.isDestroyed()) win.webContents.send('translation:changed', appid);
    },
  });

  // `first`: the game just opened goes before the rest of the library.
  // `reload`: Settings was just saved, so the options are read again before anything runs.
  ipcMain.handle('translation:games', async (_event, games, options) => {
    if (!Array.isArray(games)) return { ok: false };
    const config = getConfig();
    const newLanguage = games[0] && games[0].lang && config && config.achievement && config.achievement.lang !== games[0].lang;
    if (!config || newLanguage || (options && options.reload === true)) await reloadConfig();
    queue.add(games.slice(0, MAX_GAMES).map(cleanGame).filter(Boolean), { first: !!(options && options.first === true) });
    return { ok: true };
  });

  ipcMain.handle('translation:check-key', (_event, provider, key) => {
    const text = clean(key, 300).trim();
    if (!text || !['deepl', 'gemini'].includes(provider)) return { ok: false, code: 'key' };
    // A header takes plain ASCII only: anything else cannot be a key.
    if (!/^[\x21-\x7e]+$/.test(text)) return { ok: false, code: 'key' };
    return checkKey(provider, text);
  });
}

module.exports = { register, cleanGame };

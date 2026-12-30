'use strict';

/*
  What each achievement of the overlay's list brings to the profile level, by the rules of the game
  page: the PlayStation trophy it is tied to, the game's own platinum, else its unlock rate. And what
  the whole game has brought so far out of all it can, the total of the game page.
*/
const fs = require('fs');
const path = require('path');
const psnTrophyLink = require('../parser/psnTrophyLinkRead.js');
const { platinumNameOf } = require('../util/platinumLike.js');
const { trophyTypeInScope } = require('../util/platinumScope.js');
const { sourceTextsOf } = require('../util/machineTranslation.js');
const { gamePoints, pointsOfRow } = require('../util/trophyStats.js');

const levelShown = (config) => config?.achievement?.showTrophies !== false && config?.achievement?.showLevel === true;

function englishListIn(userData) {
  return (appid) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(userData, 'steam_cache', 'schema', 'english', `${appid}.db`), 'utf8')).achievement.list;
    } catch {
      return null; // no English copy: the list in the player's language is read instead
    }
  };
}

// `soloAside` and the manual unlocks must already be on the rows: the total counts them.
function attachPoints(game, { config, userData }) {
  const list = game?.achievement?.list;
  if (game) delete game.levelTotal;
  if (!Array.isArray(list) || !levelShown(config)) return;
  const consoleGame = game.system === 'playstation';
  const link = consoleGame ? null : psnTrophyLink.readLink(game.appid, path.join(userData, 'steam_cache', 'psn'));
  const trophyMode = String(config.achievement.rarityMode || '').toLowerCase() === 'trophy';
  const ownPlatinum = consoleGame
    ? null
    : platinumNameOf(
        // Without the rates, as the game page reads it: both must name the same platinum.
        { ...game, achievement: { list: list.filter(Boolean).map((achievement) => ({ ...sourceTextsOf(achievement), rarityPercent: null })) } },
        { lang: String(config.achievement.lang || 'english'), englishList: englishListIn(userData) }
      );
  const typeOf = (_game, achievement) => {
    const trophy = link?.trophies[achievement.name];
    const linked = trophy && (trophy.type === 'P' || trophyMode) ? trophy.type : undefined;
    const type = linked || (ownPlatinum === String(achievement.name) ? 'P' : undefined);
    return trophyTypeInScope(type, achievement, list, config.notification?.platinumScope);
  };
  const rows = list.filter(Boolean);
  for (const achievement of rows) achievement.levelPoints = pointsOfRow(game, achievement, achievement.rarityPercent, typeOf);
  const aside = new Set(rows.filter((achievement) => achievement.soloAside).map((achievement) => achievement.name));
  game.levelTotal = gamePoints(game, {
    rarityOf: () => new Map(rows.map((achievement) => [String(achievement.name), achievement.rarityPercent])),
    trophyTypeOf: typeOf,
    categoryOf: (_game, achievement) => achievement.category || psnTrophyLink.linkedGroup(config, link, achievement.name),
    asideOf: () => (aside.size > 0 ? aside : null),
    scope: config.notification?.platinumScope,
  });
}

module.exports = { attachPoints };

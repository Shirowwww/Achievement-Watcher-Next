'use strict';

/*
  "Import in AW Next" on the steps gallery page: an achievement-watcher://steps/<slug>[/<achievement>]
  link. The link names a published set and nothing else; the app fetches that set itself from the
  gallery's fixed address (stepsGallery.fetchSet), so no address ever comes from a web page. The
  plan below is what the confirmation shows, and the import still goes through importStepsText.
*/

const { SLUG_RE } = require('./stepsGallery.js');
const { readStepsPackage, singleAchievement, gameKey } = require('./stepsPackage.js');

const PREFIX = 'achievement-watcher://steps/';
const MAX_LINK_LENGTH = 400;
const MAX_ACHIEVEMENT_LENGTH = 200;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const SHOWN_NAMES = 8;

function parseOne(value) {
  if (typeof value !== 'string' || value.length > MAX_LINK_LENGTH || !value.toLowerCase().startsWith(PREFIX)) return null;
  const parts = value.slice(PREFIX.length).replace(/[?#].*$/, '').replace(/\/+$/, '').split('/');
  if (parts.length > 2 || !SLUG_RE.test(parts[0])) return null;
  let achievement = '';
  if (parts.length === 2) {
    try {
      achievement = decodeURIComponent(parts[1]);
    } catch {
      return null;
    }
    if (!achievement || achievement.length > MAX_ACHIEVEMENT_LENGTH || CONTROL_CHARS.test(achievement)) return null;
  }
  return { slug: parts[0], achievement };
}

/**
 * The steps link in a command line, if there is one: { slug, achievement } or null.
 * @param {string[]} argv
 * @returns {{ slug: string, achievement: string } | null}
 */
function parseStepsLink(argv) {
  for (const value of Array.isArray(argv) ? argv : []) {
    const link = parseOne(value);
    if (link) return link;
  }
  return null;
}

// The library game a set is for: the same id first, then the same title under another source.
function gameFor(set, games) {
  const list = (Array.isArray(games) ? games : []).filter((game) => game && game.appid != null);
  const byId = list.find((game) => String(game.appid) === String(set.game.appid));
  if (byId) return byId;
  const key = gameKey(set.game.name);
  return key ? list.find((game) => [game.name, game.displayName].some((name) => gameKey(name) === key)) || null : null;
}

/**
 * What a link would import, from the set's text as the gallery served it.
 * @param {{ text: string, achievement?: string, games: object[] }} request
 * @returns {{ ok: true, game: object, text: string, achievements: number, steps: number, names: string[], more: number }
 *   | { ok: false, error: 'refused' | 'no-achievement' | 'no-game', gameName?: string }}
 */
function planLinkImport({ text, achievement = '', games }) {
  const read = readStepsPackage(text);
  if (!read.ok) return { ok: false, error: 'refused' };
  const set = achievement ? singleAchievement(read.set, achievement) : read.set;
  if (!set) return { ok: false, error: 'no-achievement', gameName: read.game.name };
  const game = gameFor(set, games);
  if (!game) return { ok: false, error: 'no-game', gameName: read.game.name };
  const covered = set.achievements.filter((entry) => entry.steps.length > 0);
  return {
    ok: true,
    game,
    text: `${JSON.stringify(set, null, 2)}\n`,
    achievements: covered.length,
    steps: covered.reduce((sum, entry) => sum + entry.steps.length, 0),
    names: covered.slice(0, SHOWN_NAMES).map((entry) => entry.displayName || entry.name),
    more: Math.max(0, covered.length - SHOWN_NAMES),
  };
}

module.exports = { parseStepsLink, planLinkImport, PREFIX };

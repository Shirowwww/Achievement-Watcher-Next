'use strict';

/*
  The steps gallery game by game: the published sets grouped under their game, and one game's
  achievements merged across every author. The gallery service answers /api/steps/games with it and
  build-steps.js writes the same shapes into the copy published with the site, so the page reads one
  format whichever answered. Pure functions over listing entries and the sets they point at.

    item   { entry: <listing record with downloads>, set: <the set as stepsPackage.js stores it> }
*/

const path = require('node:path');

const { gameKey } = require(path.join(__dirname, '..', '..', 'app', 'util', 'stepsPackage.js'));

const NUMERIC_ID = /^[0-9]+$/;
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const count = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0);
const textKey = (value) => String(value || '').trim().toLowerCase();

// Most downloaded first, then the newest, then by slug so the order never moves between answers.
function byWeight(a, b) {
  return count(b.entry.downloads) - count(a.entry.downloads) || String(b.entry.added).localeCompare(String(a.entry.added)) || a.entry.slug.localeCompare(b.entry.slug);
}

function usable(item) {
  return isObject(item) && isObject(item.entry) && typeof item.entry.slug === 'string' && isObject(item.entry.game) && isObject(item.set) && Array.isArray(item.set.achievements);
}

/*
  Sets of the same game end up together when they share an id or a title: the same game read from
  Steam and from GOG carries two ids and one name. Union-find over those two keys.
*/
function groupItems(items) {
  const parent = new Map();
  const find = (key) => {
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root);
    parent.set(key, root);
    return root;
  };
  const join = (a, b) => parent.set(find(a), find(b));
  const keysOf = (item) => [`id:${item.entry.game.appid}`, `name:${gameKey(item.entry.game.name)}`].filter((key) => !key.endsWith(':'));
  for (const item of items) {
    const keys = keysOf(item);
    for (const key of keys) if (!parent.has(key)) parent.set(key, key);
    for (const key of keys.slice(1)) join(key, keys[0]);
  }
  const groups = new Map();
  for (const item of items) {
    const root = find(keysOf(item)[0]);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(item);
  }
  return [...groups.values()].map((group) => group.sort(byWeight));
}

// The id a game is addressed by: a Steam id when one of its sets has it, else its main set's.
function addressOf(group) {
  const steam = group.find((item) => NUMERIC_ID.test(item.entry.game.appid));
  return (steam || group[0]).entry.game.appid;
}

function authorKey(entry) {
  const by = textKey(entry.by);
  return by ? `by:${by}` : `set:${entry.slug}`;
}

// Every version of every achievement of one group, merged by achievement id, then by its name.
function mergeAchievements(group) {
  const merged = [];
  const byId = new Map();
  const byTitle = new Map();
  // The set listing the most achievements gives the game's order; the others add what it lacks.
  const ordered = group.slice().sort((a, b) => b.set.achievements.length - a.set.achievements.length || byWeight(a, b));
  for (const item of ordered) {
    for (const entry of item.set.achievements) {
      if (!isObject(entry) || typeof entry.name !== 'string' || !entry.name) continue;
      const title = textKey(entry.displayName);
      let target = byId.get(entry.name) || (title && byTitle.get(title));
      if (!target) {
        target = { name: entry.name, displayName: entry.displayName || entry.name, versions: [] };
        merged.push(target);
        byId.set(entry.name, target);
        if (title) byTitle.set(title, target);
      }
      for (const field of ['description', 'icon', 'rarity']) {
        if (target[field] === undefined && entry[field] !== undefined) target[field] = entry[field];
      }
      if (Array.isArray(entry.steps) && entry.steps.length) {
        target.versions.push({
          slug: item.entry.slug,
          achievement: entry.name,
          by: item.entry.by || '',
          setName: item.entry.name || '',
          downloads: count(item.entry.downloads),
          updated: item.entry.added || '',
          steps: entry.steps.slice(),
          author: authorKey(item.entry),
        });
      }
    }
  }
  // One version per author: their most downloaded set wins. Then the most downloaded first.
  return merged.map((achievement, order) => {
    const seen = new Set();
    const versions = achievement.versions
      .sort((a, b) => b.downloads - a.downloads || String(b.updated).localeCompare(String(a.updated)) || a.slug.localeCompare(b.slug))
      .filter((version) => !seen.has(version.author) && seen.add(version.author))
      .map(({ author: _author, ...version }) => version);
    return { ...achievement, order, versions };
  });
}

function firstOf(group, read) {
  for (const item of group) {
    const value = read(item);
    if (value) return value;
  }
  return '';
}

function summaryOf(group, achievements) {
  const main = group[0].entry;
  const listed = Math.max(0, ...group.map((item) => count(item.set.game && item.set.game.achievementCount)));
  const authors = new Set(group.map((item) => authorKey(item.entry)));
  return {
    appid: addressOf(group),
    name: main.game.name,
    cover: firstOf(group, (item) => item.set.game && item.set.game.cover),
    hero: firstOf(group, (item) => item.set.game && item.set.game.hero),
    achievements: Math.max(listed, achievements.length),
    withSteps: achievements.filter((achievement) => achievement.versions.length).length,
    authors: authors.size,
    sets: group.length,
    steps: group.reduce((sum, item) => sum + count(item.entry.steps), 0),
    downloads: group.reduce((sum, item) => sum + count(item.entry.downloads), 0),
    updated: group.reduce((latest, item) => (String(item.entry.added) > latest ? String(item.entry.added) : latest), ''),
    ids: [...new Set(group.map((item) => item.entry.game.appid))],
  };
}

function fileOf(entry) {
  return {
    slug: entry.slug,
    name: entry.name || '',
    summary: entry.summary || '',
    by: entry.by || '',
    achievements: count(entry.achievements),
    steps: count(entry.steps),
    downloads: count(entry.downloads),
    added: entry.added || '',
    file: isObject(entry.file) ? entry.file.path || '' : '',
  };
}

/**
 * Every game of the gallery, the most downloaded first.
 * @param {object[]} items { entry, set } per published set
 * @returns {object[]}
 */
function listGames(items) {
  const groups = groupItems((Array.isArray(items) ? items : []).filter(usable));
  return groups
    .map((group) => summaryOf(group, mergeAchievements(group)))
    .sort((a, b) => b.downloads - a.downloads || a.name.localeCompare(b.name, 'en'));
}

/**
 * One game: its summary, its achievements in the game's order with each author's version, and its
 * whole files. Found by any id one of its sets carries; null when none does.
 * @param {object[]} items { entry, set } per published set
 * @param {string} appid
 * @returns {object | null}
 */
function gameDetail(items, appid) {
  const wanted = String(appid || '');
  if (!wanted) return null;
  const group = groupItems((Array.isArray(items) ? items : []).filter(usable)).find((candidate) => candidate.some((item) => item.entry.game.appid === wanted));
  if (!group) return null;
  const achievements = mergeAchievements(group);
  return { game: summaryOf(group, achievements), achievements, files: group.map((item) => fileOf(item.entry)) };
}

/*
  What the gallery already holds for one game, for the moderator's announcement of a new set: how
  many authors, and which achievements somebody already covered. null when the game is new.
*/
function coverageOf(items, game) {
  const probe = { entry: { slug: '', game: { name: game && game.name, appid: game && game.appid } }, set: { achievements: [] } };
  const keys = new Set([`id:${probe.entry.game.appid}`, `name:${gameKey(probe.entry.game.name)}`]);
  const group = groupItems((Array.isArray(items) ? items : []).filter(usable)).find((candidate) =>
    candidate.some((item) => keys.has(`id:${item.entry.game.appid}`) || keys.has(`name:${gameKey(item.entry.game.name)}`))
  );
  if (!group) return null;
  const achievements = mergeAchievements(group).filter((achievement) => achievement.versions.length);
  return {
    authors: new Set(group.map((item) => authorKey(item.entry))).size,
    covered: new Set(achievements.flatMap((achievement) => [achievement.name, textKey(achievement.displayName)])),
    achievements: achievements.length,
  };
}

// A file name for a game's page in the site copy: an id may hold ':' or '.', a file name may not.
function gameFileKey(appid) {
  return String(appid || '').replace(/[^A-Za-z0-9_-]/g, '_');
}

module.exports = { listGames, gameDetail, coverageOf, gameFileKey, groupItems };

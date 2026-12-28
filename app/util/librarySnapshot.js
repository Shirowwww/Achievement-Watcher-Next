'use strict';

const fs = require('fs');
const path = require('path');

// 2 added the scan fingerprint and the app version: a library saved by format 1 has neither, so it
// still paints instantly but can never be reused in place of a scan.
const FORMAT = 2;

function snapshotFile(userDataPath) {
  return path.join(userDataPath, 'cache', 'library_snapshot', 'library.json');
}

function configKey(config) {
  const achievement = (config && config.achievement) || {};
  return JSON.stringify({
    lang: achievement.lang || 'english',
    showHidden: achievement.showHidden === true,
    mergeDuplicate: achievement.mergeDuplicate === true,
    hideZero: achievement.hideZero !== false,
    sources: (config && config.achievement_source) || {},
    // The selected Steam account is a discovery filter, not a display option (it is part of the
    // discovery cache key in parser/achievements.js). Since this key also decides whether a scan
    // runs at all, leaving it out served the previous account's library after a switch: the other
    // account's stat files never moved, so the fingerprint still matched.
    steamUser: String((config && config.steam && config.steam.main) || ''),
  });
}

// A source's level is text from the settings window and a number from the file, in either order.
const levelText = (value) => (Array.isArray(value) ? JSON.stringify(value) : String(value));

/*
  Whether a library stored under `storedKey` answers for this configuration. A source the stored key
  never heard of came with an update, whose own scan follows: the library stays on screen meanwhile.
*/
function sameConfig(storedKey, config) {
  let stored;
  try {
    stored = JSON.parse(storedKey);
  } catch {
    return false;
  }
  const { sources: storedSources, steamUser: storedUser, ...storedRest } = stored || {};
  const { sources, steamUser, ...rest } = JSON.parse(configKey(config));
  return (
    JSON.stringify(storedRest) === JSON.stringify(rest) &&
    (storedUser || '0') === (steamUser || '0') &&
    Object.entries(storedSources || {}).every(([name, value]) => levelText(value) === levelText(sources[name]))
  );
}

function usableGame(game) {
  return !!(
    game &&
    game.appid != null &&
    typeof game.name === 'string' &&
    game.name.trim() &&
    game.img &&
    typeof game.img === 'object' &&
    game.achievement &&
    Array.isArray(game.achievement.list)
  );
}

// The stored library plus what it was built from, or null when there is nothing usable on disk.
// isRemoved drops the games removed since it was stored, by a scan that started before the removal.
function readEntry(userDataPath, config, { isRemoved = () => false } = {}) {
  try {
    const data = JSON.parse(fs.readFileSync(snapshotFile(userDataPath), 'utf8'));
    if (!data || data.format !== FORMAT || !sameConfig(data.configKey, config) || !Array.isArray(data.games)) return null;
    const games = data.games.filter((game) => usableGame(game) && !isRemoved(game));
    if (games.length === 0) return null;
    return {
      games,
      fingerprint: data.fingerprint || null,
      appVersion: typeof data.appVersion === 'string' ? data.appVersion : '',
      discoveredAppids: Array.isArray(data.discoveredAppids) ? data.discoveredAppids.map(String) : null,
      savedAt: Number(data.savedAt) || 0,
    };
  } catch {
    return null;
  }
}

function read(userDataPath, config) {
  const entry = readEntry(userDataPath, config);
  return entry ? entry.games : [];
}

function payload(config, list, meta) {
  return JSON.stringify({
    format: FORMAT,
    configKey: configKey(config),
    // A partial reload keeps the time of the scan that built the list: that time caps its reuse.
    savedAt: Number(meta.savedAt) > 0 ? Number(meta.savedAt) : Date.now(),
    // Both describe how the list may be reused, never how it is displayed: a library saved by
    // another version, or from folders that have moved since, is repainted but rescanned.
    appVersion: typeof meta.appVersion === 'string' ? meta.appVersion : '',
    fingerprint: meta.fingerprint || null,
    discoveredAppids: Array.isArray(meta.discoveredAppids) ? meta.discoveredAppids.map(String) : null,
    games: list,
  });
}

const temporaryFile = (file) => path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);

function write(userDataPath, config, games, meta = {}) {
  const list = (Array.isArray(games) ? games : []).filter(usableGame);
  const file = snapshotFile(userDataPath);
  const temporary = temporaryFile(file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(temporary, payload(config, list, meta), 'utf8');
    fs.renameSync(temporary, file);
  } finally {
    try {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    } catch {}
  }
  return list.length;
}

// An app closed or killed while saving leaves its temporary file, up to tens of megabytes, under a
// process id no later save reuses.
async function clearLeftovers(file) {
  const folder = path.dirname(file);
  const left = (await fs.promises.readdir(folder)).filter((name) => name.startsWith(`.${path.basename(file)}.`) && name.endsWith('.tmp'));
  await Promise.all(left.map((name) => fs.promises.rm(path.join(folder, name), { force: true }).catch(() => {})));
}

// One write at a time: they share the temporary file, and the last list asked for must win.
let writing = Promise.resolve();

/*
  The same write without holding the window: a large library is megabytes, and the synchronous
  write cost 0.3 s after every scan. Resolves to the number of games stored, rejects on failure.
*/
function writeAsync(userDataPath, config, games, meta = {}) {
  const list = (Array.isArray(games) ? games : []).filter(usableGame);
  const file = snapshotFile(userDataPath);
  const text = payload(config, list, meta);
  const run = async () => {
    const temporary = temporaryFile(file);
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    await clearLeftovers(file).catch(() => {});
    try {
      await fs.promises.writeFile(temporary, text, 'utf8');
      await fs.promises.rename(temporary, file);
    } finally {
      await fs.promises.rm(temporary, { force: true }).catch(() => {});
    }
    return list.length;
  };
  const done = writing.then(run, run);
  writing = done.catch(() => {});
  return done;
}

/*
  Changes games of the stored library in place, keeping the date of its scan. Read once the writes
  asked for before are done: an older list must not replace the one a scan is saving.
*/
async function updateGames(userDataPath, config, change) {
  // A scan may ask for another write during the wait.
  for (let seen = null; seen !== writing; ) {
    seen = writing;
    await seen;
  }
  const entry = readEntry(userDataPath, config);
  if (!entry) return 0;
  const { games, ...meta } = entry;
  games.forEach(change);
  return writeAsync(userDataPath, config, games, meta);
}

function mergeKnownGame(fresh, known) {
  if (!fresh || !fresh.provisional || !known || known.provisional) return fresh;
  const freshImages = Object.fromEntries(Object.entries(fresh.img || {}).filter(([, value]) => value));
  return {
    ...known,
    ...fresh,
    name: fresh.nameUnresolved ? known.name : fresh.name,
    img: { ...known.img, ...freshImages },
    achievement: known.achievement,
    provisional: true,
  };
}

module.exports = { configKey, mergeKnownGame, read, readEntry, snapshotFile, updateGames, write, writeAsync };

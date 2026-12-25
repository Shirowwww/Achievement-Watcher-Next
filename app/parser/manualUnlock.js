'use strict';

/*
  Manual achievement unlocks: the user can mark an achievement unlocked via a small sidecar
  (cfg/manual-unlocks.json) keyed by appid::source + achievement name - game saves are never touched.
  Renderer-friendly so the pure logic stays unit-testable.
*/

const fs = require('fs');
const os = require('os');
const path = require('path');
const { writeFileAtomicSync, quarantineCorruptFile } = require('../util/replaceFile.js');

let userDataPath = null;

function setUserDataPath(p) {
  userDataPath = p;
}

function sidecarFile() {
  const root = userDataPath || require('../util/userDataPath.js').knownUserDataDir();
  return root ? path.join(root, 'cfg/manual-unlocks.json') : null;
}

function gameKey(appid, source) {
  return `${String(appid == null ? '' : appid)}::${String(source || '')}`;
}

// `strict` is for a read followed by a write: a locked file must not be saved back without its other entries.
function readMap(filePath, { strict = false } = {}) {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    if (err instanceof SyntaxError) quarantineCorruptFile(filePath);
    else if (strict && err.code !== 'ENOENT') throw err;
    return {};
  }
}

function writeMap(filePath, map) {
  if (!filePath) return;
  writeFileAtomicSync(filePath, JSON.stringify(map, null, 2));
}

/*
  A Windows account called Rune or Codex used to give its name to every save under its profile, and
  the unlocks marked then are filed under that label. These are the sources such a save shows now.
*/
const ACCOUNT_LABELS = [
  [/codex/i, 'Codex'],
  [/rune/i, 'Rune'],
  [/goldberg|gse/i, 'Goldberg'],
];
const RELABELLED_SOURCES = new Set(['Goldberg', 'Goldberg (EMPRESS)', 'Goldberg Uplay', 'Razor1911', 'Skidrow', 'SmartSteamEmu', 'CreamAPI', 'anadius (EA)', 'Steam', 'Steam-emulator']);

// The key this game's unlocks were filed under before the label was corrected, or null.
function formerKey(appid, source) {
  if (!RELABELLED_SOURCES.has(String(source || ''))) return null;
  const account = path.basename(os.homedir());
  const label = ACCOUNT_LABELS.find(([pattern]) => pattern.test(account));
  return label && label[1] !== source ? gameKey(appid, label[1]) : null;
}

const isEntries = (entries) => Boolean(entries) && typeof entries === 'object' && !Array.isArray(entries);

// The former label is only read until this source has a record of its own, and never changed: a real
// RUNE or CODEX copy of the game may own it.
function getEntriesForGame(map, appid, source) {
  const entries = map && map[gameKey(appid, source)];
  if (isEntries(entries)) return entries;
  const former = map && map[formerKey(appid, source)];
  return isEntries(former) ? structuredClone(former) : {};
}

// An empty record stays when there is a former one, or the marks just cleared would come back from it.
function storeEntries(map, appid, source, entries) {
  const key = gameKey(appid, source);
  if (Object.keys(entries).length > 0 || isEntries(map[formerKey(appid, source)])) map[key] = entries;
  else delete map[key];
}

// Merge manual entries into a loaded game object (mutates in place for renderer simplicity and
// returns the number of achievements that changed). Achievements that were already unlocked by the
// real save keep their original timestamp; manual ones get `manual: true` so the UI can clear them.
function applyToGame(game, map, appid, source) {
  if (!game || !game.achievement || !Array.isArray(game.achievement.list)) return 0;
  const entries = getEntriesForGame(map, appid, source);
  const names = Object.keys(entries);
  const hasOverrides = names.length > 0;

  let changed = 0;
  for (const achievement of game.achievement.list) {
    if (!achievement || achievement.name == null) continue;
    const key = String(achievement.name);
    const entry = entries[key];
    if (hasOverrides && entry && typeof entry === 'object') {
      if (!achievement.Achieved) {
        achievement.Achieved = true;
        // Remember that the unlock exists only because of this override, so clearing it can take
        // the unlock back. Without it, `manual` alone cannot say whether the real save had it too.
        achievement.manualForced = true;
        changed++;
      }
      // An unlock that exists only through the override shows its date, even after the date changed.
      if ((achievement.manualForced || !achievement.UnlockTime) && Number(entry.earned_time) > 0) {
        achievement.UnlockTime = Number(entry.earned_time);
      } else if (!achievement.UnlockTime) {
        achievement.UnlockTime = Number(entry.earned_time) || Math.floor(Date.now() / 1000);
      }
      if (!achievement.manual) {
        achievement.manual = true;
        changed++;
      }
    } else if (achievement.manual) {
      // Override cleared - drop the marker, and take the unlock back when the override is what
      // created it. The real save's own unlock state is left alone: only a forced one is undone.
      delete achievement.manual;
      if (achievement.manualForced) {
        achievement.Achieved = false;
        delete achievement.manualForced;
      }
      changed++;
    }
  }

  // Keep the header counters consistent with what is displayed.
  if (hasOverrides || changed > 0) {
    game.achievement.unlocked = game.achievement.list.filter((a) => a && a.Achieved).length;
  }
  return changed;
}

// A chosen unlock date: whole unix seconds, after 1970 and not ahead of this clock (a minute of slack).
const CLOCK_SLACK_SECONDS = 60;
function validUnlockTime(at, nowSeconds = Math.floor(Date.now() / 1000)) {
  return Number.isSafeInteger(at) && at > 0 && at <= nowSeconds + CLOCK_SLACK_SECONDS;
}

/*
  Mark (or clear) a single manual unlock. Returns { map, changed } so callers can persist. `at` is
  the date the user picked (unix seconds): it dates a new unlock and re-dates an existing manual one.
  Without it a new unlock is dated now and an existing one keeps its date. An invalid `at` changes nothing.
*/
function update(map, appid, source, name, action, at) {
  const entries = getEntriesForGame(map, appid, source);
  const normalizedName = String(name == null ? '' : name);
  if (!normalizedName) return { map, changed: false };
  const chosen = at !== undefined && at !== null;
  if (chosen && !validUnlockTime(at)) return { map, changed: false };

  let changed = false;
  if (action === 'mark-unlocked') {
    const existing = entries[normalizedName];
    if (!existing) {
      entries[normalizedName] = { earned_time: chosen ? at : Math.floor(Date.now() / 1000), manual: true };
      changed = true;
    } else {
      if (!existing.manual) {
        existing.manual = true;
        changed = true;
      }
      if (chosen && Number(existing.earned_time) !== at) {
        existing.earned_time = at;
        changed = true;
      }
    }
  } else if (action === 'clear-manual') {
    if (entries[normalizedName] && entries[normalizedName].manual) {
      delete entries[normalizedName];
      changed = true;
    }
  }

  storeEntries(map, appid, source, entries);
  return { map, changed };
}

/*
  Drop every override of one game. Used by the achievement reset: the game's save can be put back to
  zero, but an override would keep re-marking the same achievements as unlocked on the next render.
  The removed entries are returned so the reset can restore them with the rest of its backup.
*/
function clearGame(map, appid, source) {
  const entries = getEntriesForGame(map, appid, source);
  const removed = Object.keys(entries).length > 0 ? entries : null;
  if (removed) storeEntries(map, appid, source, {});
  return { map, removed };
}

// Convenience for the renderer: read sidecar, apply to game, return the map (empty on failure).
function loadAndApplyToGame(game, appid, source) {
  const file = sidecarFile();
  const map = file ? readMap(file) : {};
  applyToGame(game, map, appid, source);
  return map;
}

// Convenience for the renderer: mark/clear + persist + return the updated map.
function saveUpdate(appid, source, name, action, at) {
  const file = sidecarFile();
  if (!file) return { map: {}, changed: false };
  const map = readMap(file, { strict: true });
  const result = update(map, appid, source, name, action, at);
  if (result.changed) writeMap(file, result.map);
  return result;
}

module.exports = {
  setUserDataPath,
  sidecarFile,
  gameKey,
  readMap,
  writeMap,
  getEntriesForGame,
  applyToGame,
  update,
  validUnlockTime,
  clearGame,
  loadAndApplyToGame,
  saveUpdate,
};

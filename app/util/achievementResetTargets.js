'use strict';

/*
  What a per-game reset may touch, and how. Pure logic (no fs/Electron) so both "is this
  resettable" and "what does this file need" can be tested without a game install.

  Confusing the three file kinds is how a reset destroys a library: most emulator saves (and
  RPCS3's TROPUSR.DAT) are state-only, so deleting them IS the reset. ShadPS4's TROP*.XML and
  Xenia's .gpd carry state AND schema, so those are edited in place instead. Schema-only files
  (TROPCONF.SFM, achievements.json, etc.) are never a target: they hold no unlock state.
*/

const ACTION = {
  DELETE: 'delete',
  CLEAR_SHADPS4_XML: 'clear-shadps4-xml',
  CLEAR_XENIA_GPD: 'clear-xenia-gpd',
  CLEAR_X360_JSON: 'clear-x360-json',
  // Saves that also hold settings or every user's other games: their unlock fields are zeroed in place.
  CLEAR_RUNE_CFG: 'clear-rune-cfg',
  CLEAR_UNLOCK_FLAG: 'clear-unlock-flag',
  CLEAR_ACL: 'clear-acl',
  CLEAR_CONSOLE_BASELINE: 'clear-console-baseline',
  // Also says it was reset: the Watchdog then takes what the save still proves for known.
  RESTART_BASELINE: 'restart-baseline',
  // RUNE's achievements.ini: some games only record unlocks while it lists them (#246), so a reset
  // relocks every section and keeps the list instead of deleting it.
  RELOCK_INI: 'relock-ini',
};

const path = require('path');
const { SAVE_ROOTS, SAVE_FILE_NAMES, RAZOR1911_FILE } = require(path.join(__dirname, '..', 'parser', 'emuSaveRoots.js'));
const { SOURCE_LABEL, purchasedPlatformOf, isLaunchable, readsEmulatorData } = require(path.join(__dirname, 'sourceIdentity.js'));
const { pathKey } = require(path.join(__dirname, 'winHosts.js'));

const PS3_RECOMP_UNLOCKS = /^npwr\d{5}(?:_\d{2})?\.json$|^npwr\d{5}_\d{2}\.txt$/;

/*
  Emulator save files: the names the Watchdog watches, from the same table. SocialClub's are left
  out (its folders mix in Rockstar's own files) and RAZOR1911's has a rule of its own below. Stats
  count too: a maxed counter would re-fire or block a progressive unlock. Matched case-insensitively.
*/
const SAVE_FILES = new Set(
  [
    ...SAVE_FILE_NAMES,
    ...SAVE_ROOTS.filter((row) => row.watch && !row.watch.socialClub).flatMap((row) => row.watch.file),
    // RPCS3 keeps unlock state apart from the schema, so this one is safe to remove outright.
    'tropusr.dat',
  ]
    .map((name) => name.toLowerCase())
    .filter((name) => name !== RAZOR1911_FILE)
);

// Schema files that live in the same folders and must survive every reset.
const PROTECTED_FILES = new Set(['tropconf.sfm', 'trophy.trp', 'appid.txt', 'steam_appid.txt', 'aw-achievements.json']);

// A copy bought on a store, or an account list (RetroAchievements, PlayStation Network), keeps its
// unlocks on the platform account, not a local file: a reset here would just get overwritten by
// the next sync. Saying so beats offering a button that looks like it works but does not.
function isOfficialPlatformSource(source) {
  return purchasedPlatformOf(source) !== '' || !isLaunchable(source);
}

// Why such a source is never reset from here: its account holds the unlocks, or AW Next only reads
// them off a game save or a console (a Switch emulator, TrophyNX, a copied Xbox 360 profile).
const REASON = Object.freeze({ OFFICIAL: 'official-platform', READ_ONLY: 'read-only-save' });
function heldElsewhereReason(source) {
  return purchasedPlatformOf(source) === '' && readsEmulatorData(source) ? REASON.READ_ONLY : REASON.OFFICIAL;
}

// The app's own manual-unlock overrides are not a save file; they are cleared separately.
function isManualSource(source) {
  return String(source || '').trim().toLowerCase() === 'manual';
}

const RUNE_SAVE_DIR = /[\\/]steam[\\/]rune[\\/]\d+[\\/]?$/i;

/*
  GOW3rehooked's trophy records hold trophy ids only, and the port reads a missing one as nothing
  earned, then writes it again: deleting them is its reset. Its saves and trophies.lock stay.
*/
const REHOOKED_SAVES = /[\\/]_rehooked_[\\/]saves[\\/]?$/i;
const REHOOKED_JOURNAL = /[\\/]_rehooked_[\\/]saves[\\/]trophies\.pending\.d[\\/]?$/i;
function rehookedAction(name, dir) {
  if (REHOOKED_SAVES.test(dir)) return name === 'trophies.txt' || name === 'trophies.pending' ? ACTION.DELETE : null;
  // The entries ps4RecompProgress.js reads (JOURNAL_ENTRY), and nothing else.
  return REHOOKED_JOURNAL.test(dir) && /^(?:0|[1-9]\d?)$/.test(name) ? ACTION.DELETE : null;
}

/*
  UniverseLAN's data folder also holds the game's counters and its cloud and local saves, so only its
  own Achievements.ini is a target, relocked in place: a GOG-only game has no other list, and the
  library lists a repaired game by this file.
*/
const UNIVERSELAN_DATA = /[\\/]UniverseLANData(?:[\\/]|$)/i;
const isUniverseLanData = (dir) => UNIVERSELAN_DATA.test(String(dir || ''));
const isUniverseLanSave = (fileName, dir) => /[\\/]UniverseLANData[\\/]?$/i.test(String(dir || '')) && String(fileName || '').toLowerCase() === 'achievements.ini';

// Returns the action needed to reset this file, or null if it's not part of the reset.
// `fileName` is a base name in `dir`; the caller has already matched the folder to this game.
function resetActionFor(fileName, source = '', dir = '') {
  const name = String(fileName || '').trim().toLowerCase();
  if (!name || PROTECTED_FILES.has(name)) return null;
  if (isUniverseLanData(dir)) return isUniverseLanSave(name, dir) ? ACTION.RELOCK_INI : null;
  const label = String(source || '').trim().toLowerCase();
  if (label === SOURCE_LABEL.X360_RECOMP) {
    // ReXGlue's .toml and the per-profile .tsv hold unlocks only, and a missing one reads as none.
    // The JSON shape also carries the list itself, so only its flags are cleared.
    if (/^[0-9a-f]{8}\.toml$/.test(name) || name.endsWith('.tsv')) return ACTION.DELETE;
    // Lost Odyssey's earned list, the Enhanced Editions' dated one, the Unleashed/Marathon unlock records and XEXRecomp's achievements.bin hold nothing else either.
    if (name === 'achievements.ini' || name === 'achievements.txt' || name === 'ach-data' || name === 'sonicnextachievementdata.bin' || name === 'achievements.bin') return ACTION.DELETE;
    if (name === 'achievements.json') return ACTION.CLEAR_X360_JSON;
    return null;
  }
  // A PS4 port's user folder also holds the game's own saves; its unlock logs are not reset from here.
  // A port on a shadPS4 fork carries the same label and keeps shadPS4's trophy XML, cleared like the emulator's.
  if (label === SOURCE_LABEL.PS4_RECOMP) {
    return rehookedAction(name, String(dir || '')) || (/^trop(_\d+)?\.xml$/.test(name) || /^npwr\d{5}_\d{2}\.xml$/.test(name) ? ACTION.CLEAR_SHADPS4_XML : null);
  }
  // A PS3 port's gamedata/trophies holds its unlock files only, and a missing one reads as none.
  if (label === SOURCE_LABEL.PS3_RECOMP) return PS3_RECOMP_UNLOCKS.test(name) ? ACTION.DELETE : null;
  if (name === 'achievements.ini' && RUNE_SAVE_DIR.test(String(dir || ''))) return ACTION.RELOCK_INI;
  if (SAVE_FILES.has(name)) return ACTION.DELETE;
  // RAZOR1911's `achievement` only in its own root: the name alone is too common to delete elsewhere.
  if (name === RAZOR1911_FILE) return label === 'razor1911' ? ACTION.DELETE : null;
  // KytyPS5 keeps one unlock list per user and trophy set, apart from the list in the game's package.
  if (/^trophies_\d+_\d+\.json$/.test(name)) return ACTION.DELETE;
  // ShadPS4 ships one file per language (TROP.XML, TROP_01.XML, …); all of them carry the state.
  if (/^trop(_\d+)?\.xml$/.test(name)) return ACTION.CLEAR_SHADPS4_XML;
  // Since 0.19 the state is a per-user copy of TROPCONF.XML named after the trophy set.
  if (/^npwr\d{5}_\d{2}\.xml$/.test(name)) return ACTION.CLEAR_SHADPS4_XML;
  if (name.endsWith('.gpd')) return ACTION.CLEAR_XENIA_GPD;
  return null;
}

// True when `inner` is `outer` or lies below it.
function covers(outer, inner) {
  if (!outer || !inner) return false;
  return inner === outer || inner.startsWith(outer.endsWith(path.sep) ? outer : outer + path.sep);
}

/*
  Why a path cannot be one game's reset target, or null. A whole drive, a folder that is or holds an
  emulator's save root, or one that is or holds where another library game reads its unlocks: a
  walk of any of them clears other games. scope = { saveRoots: [path], otherPaths: [path] }.
*/
function foreignScope(target, { saveRoots = [], otherPaths = [] } = {}) {
  if (!String(target || '').trim()) return null;
  const key = pathKey(target);
  if (key === pathKey(path.parse(key).root)) return 'drive-root';
  if (saveRoots.some((root) => root && covers(key, pathKey(root)))) return 'save-root';
  if (otherPaths.some((other) => other && covers(key, pathKey(other)))) return 'shared-save';
  return null;
}

// Splits resolved achievement folders (util/achievementDataPath.js) into resettable vs blocked,
// using where unlocks are actually read from rather than guessing from the source label.
function classifySources(dataPaths = [], scope = null) {
  const resettable = [];
  const blocked = [];
  for (const entry of Array.isArray(dataPaths) ? dataPaths : []) {
    if (!entry || !entry.path) continue;
    const source = String(entry.source || '');
    if (isOfficialPlatformSource(source)) {
      blocked.push({ source, path: entry.path, reason: heldElsewhereReason(source) });
      continue;
    }
    if (isManualSource(source)) continue; // handled by clearing the overrides, not by touching files
    const refused = scope ? foreignScope(entry.path, scope) : null;
    if (refused) {
      blocked.push({ source, path: entry.path, reason: refused });
      continue;
    }
    resettable.push({ source, path: entry.path });
  }
  return { resettable, blocked };
}

module.exports = {
  ACTION,
  SAVE_FILES,
  PROTECTED_FILES,
  isOfficialPlatformSource,
  isManualSource,
  REASON,
  heldElsewhereReason,
  resetActionFor,
  isUniverseLanData,
  isUniverseLanSave,
  classifySources,
  foreignScope,
};

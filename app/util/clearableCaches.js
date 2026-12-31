'use strict';

const path = require('path');
const { TOOL_CACHE_DIRS } = require('./toolCaches.js');
const fs = require('fs');
const coverStore = require('./coverStore.js');
const gameIconStore = require('./gameIconStore.js');
const rememberedGames = require('../parser/rememberedGames.js');
const { writeFileAtomicSync } = require('./replaceFile.js');

// Re-fetchable content only; mirrors the disposable-cache list in migrateUserData.js
// (MIGRATION_PLAN), check there before adding an entry. Never add user-owned content
// (uplayR2, backups, cfg/covers/gameIcons/presets/theme-images/epic_tokens.enc/lockfile).
// cache/gse_fork/custom is a user-imported dll with no download source, kept out below.
/*
  steam_cache/xbox is not a cache of the Xbox library, it IS the Xbox library: xboxPc.listCachedTitles()
  builds the list of imported titles by reading which folders under it hold a schema.json. Wiping it
  did not cost a re-download, it removed the games from the grid until the user signed in to Xbox and
  ran the import again by hand. Same reason as the imported dll above: nothing here can fetch it back.
  steam_cache/retroachievements and steam_cache/psn are the RetroAchievements and PlayStation
  libraries in the same way, and steam_cache/ea keeps the EA games the EA app's log has rotated out.
  steam_cache/switchemu holds the Switch emulator unlocks, which no emulator records, and
  steam_cache/data the unlocks remembered for games whose own files are gone.
*/
const PRESERVED_CACHE_CHILDREN = { [TOOL_CACHE_DIRS.gbeFork]: ['custom'], steam_cache: ['xbox', 'retroachievements', 'psn', 'ea', 'switchemu', 'data'] };

const SAFE_CACHE_DIRS = [
  'steam_cache', // Steam/GOG/Epic/SteamDB/SteamGridDB schema, icon, cover and rarity cache
  'uplay_cache', // Ubisoft Connect schema + icon cache
  TOOL_CACHE_DIRS.gbeFork, // downloaded GBE Fork (Detanup01/gbe_fork) steam_api dlls
  TOOL_CACHE_DIRS.emuConfig, // downloaded generate_emu_config tool (alex47exe/gse_fork_tools)
  TOOL_CACHE_DIRS.steamless, // downloaded Steamless (atom0s/Steamless)
  TOOL_CACHE_DIRS.crackfiles, // downloaded crackfiles.json (KoriaPolis/CrakFiles)
  TOOL_CACHE_DIRS.apiCheckBypass, // downloaded Steam-API-Check-Bypass proxy dlls
  TOOL_CACHE_DIRS.uplayProxy, // downloaded Ubisoft achievement proxy dlls (tools/uplay-proxy)
  'cache/library_snapshot', // derived last-complete library used only for fast first paint
  'cache/discovery', // memoized install-folder walks; rebuilt by the next scan
];

const SCHEMA_DIR = 'schema';
const removeTree = (target) => fs.promises.rm(target, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });

// A kept list is asked for again by the source that can (parser/epic.js), and serves until it answers.
async function askAgain(file) {
  try {
    writeFileAtomicSync(file, JSON.stringify({ ...JSON.parse(await fs.promises.readFile(file, 'utf8')), askAgain: true }));
  } catch {
    /* Unreadable or locked: it stays as it is. */
  }
}

// steam_cache/schema/<lang>/<appid>.db goes, except the lists of remembered games: their unlocks
// (steam_cache/data) cannot be drawn without them, and their own files may be gone.
async function clearSchemas(dir, userDataDir) {
  const ids = rememberedGames.keptIds(userDataDir);
  // Which lists to keep is unknown while the index is locked: they all stay until the next clear.
  if (!ids) return;
  const kept = new Set(ids.map((id) => `${id}.db`));
  for (const entry of await fs.promises.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const files = entry.isDirectory() ? await fs.promises.readdir(full) : [];
    if (!files.some((file) => kept.has(file))) {
      await removeTree(full);
      continue;
    }
    for (const file of files) await (kept.has(file) ? askAgain(path.join(full, file)) : removeTree(path.join(full, file)));
  }
  if ((await fs.promises.readdir(dir)).length === 0) await removeTree(dir);
}

// A missing folder isn't an error - most users have touched only some of these sources.
async function clearSafeCaches(userDataDir) {
  // Promote any custom cover/icon still cached under steam_cache into its durable store before
  // wiping it, so a failed copy aborts before deletion (game icons land there too, via the picker).
  coverStore.preserveCachedOverrides(userDataDir);
  gameIconStore.preserveCachedOverrides(userDataDir);
  const cleared = [];
  for (const rel of SAFE_CACHE_DIRS) {
    const full = path.join(userDataDir, rel);
    let existed = false;
    try {
      await fs.promises.access(full);
      existed = true;
    } catch {
      existed = false;
    }
    if (!existed) continue;
    const preserved = PRESERVED_CACHE_CHILDREN[rel];
    if (preserved) {
      for (const child of await fs.promises.readdir(full)) {
        if (preserved.includes(child.toLowerCase())) continue;
        const target = path.join(full, child);
        if (rel === 'steam_cache' && child === SCHEMA_DIR && (await fs.promises.stat(target)).isDirectory()) await clearSchemas(target, userDataDir);
        else await removeTree(target);
      }
      // Nothing was actually being kept here: leave no empty shell behind, so a folder with nothing
      // to preserve disappears exactly as it did before it gained an exception.
      if ((await fs.promises.readdir(full)).length === 0) {
        await removeTree(full);
      }
    } else {
      await removeTree(full);
    }
    cleared.push(rel);
  }
  return cleared;
}

module.exports = { SAFE_CACHE_DIRS, PRESERVED_CACHE_CHILDREN, clearSafeCaches };

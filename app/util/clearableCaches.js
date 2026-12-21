'use strict';

const path = require('path');
const { TOOL_CACHE_DIRS } = require('./toolCaches.js');
const fs = require('fs');
const coverStore = require('./coverStore.js');
const gameIconStore = require('./gameIconStore.js');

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
*/
const PRESERVED_CACHE_CHILDREN = { [TOOL_CACHE_DIRS.gbeFork]: ['custom'], steam_cache: ['xbox', 'retroachievements', 'psn', 'ea'] };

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
        await fs.promises.rm(path.join(full, child), { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
      }
      // Nothing was actually being kept here: leave no empty shell behind, so a folder with nothing
      // to preserve disappears exactly as it did before it gained an exception.
      if ((await fs.promises.readdir(full)).length === 0) {
        await fs.promises.rm(full, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
      }
    } else {
      await fs.promises.rm(full, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    }
    cleared.push(rel);
  }
  return cleared;
}

module.exports = { SAFE_CACHE_DIRS, PRESERVED_CACHE_CHILDREN, clearSafeCaches };

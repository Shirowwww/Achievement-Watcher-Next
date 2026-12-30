'use strict';

/*
  Watch the Dead Space 2 MarkerPatch install found through the user's Folders and notify on newly
  earned achievements.

  Everything about the format lives in the app's parser (app/parser/markerpatch.js), loaded here
  through sharedAppModule rather than copied - the settings.txt bitflag, the resource layout and the
  AchievementSupport gate all have to agree with what the library shows.

  Unlock state lives outside the install, at a fixed OS path
  (%LOCALAPPDATA%\EA Games\Dead Space 2\settings.txt), so unlike the per-game watchers there is only
  ever one target. If that folder does not exist yet, the watcher waits on the nearest existing
  ancestor and re-attaches once the game creates it - the same idea as xllnWatch's "watch the game
  folder until its profile tree appears", generalised to a two-segment path.
*/

const fs = require('fs');
const path = require('path');
const { iconPathOf } = require('../util/iconPath.js');
const debug = require('../util/log.js');
const { createBaselineCache } = require('../util/baselineCache.js');
const waitForFileStable = require('../util/waitForFileStable.js');
const { userDataDir } = require('../util/userData.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const kit = require('./watcherKit.js');
const { watchedFolders, resolveWatchTarget } = kit;

const markerpatch = require(sharedAppModulePath('parser/markerpatch.js'));

markerpatch.setIconRoot(path.join(userDataDir(), 'icon_cache', 'markerpatch'));

const baseline = createBaselineCache({ prefix: 'markerpatch', tag: 'markerpatch', debug });
const cacheLoad = (key) => baseline.load(key);
const cacheSave = (key, unlocked) => baseline.save(key, unlocked);

// A locked or half-written state file must not be saved as "nothing unlocked".
function stateUnreadable(file) {
  if (!file || !fs.existsSync(file)) return false;
  try {
    const text = markerpatch.decodeTextBuffer(fs.readFileSync(file));
    return /Controls\.AcL/i.test(text) && markerpatch.parseSettingsFlag(text) === null;
  } catch {
    return true;
  }
}

// Seed the baseline up front so nothing already earned is replayed on launch.
function seedBaseline(game, stateFile = markerpatch.stateFilePath()) {
  if (stateUnreadable(stateFile) || (!baseline.firstLook('markerpatch') && cacheLoad('markerpatch'))) return;
  try {
    baseline.takeIn('markerpatch', markerpatch.getAchievements({ root: game.root, ini: game.paths.ini }).map((entry) => entry.id));
  } catch (err) {
    debug.warn(`[markerpatch] baseline seed failed: ${err}`);
  }
}

function announce(fresh, unlocked, ctx) {
  return kit.announceUnlocks(ctx, {
    tag: 'markerpatch',
    debug,
    readSchema: () => markerpatch.getGameData({ root: session.game.root }, ctx.options.achievement.lang),
    fresh: fresh.map((entry) => ({ id: entry.id, time: entry.earned_time })),
    unlocked: unlocked.map((entry) => String(entry.id)),
    event: { source: 'MarkerPatch', appid: markerpatch.APPID, steamappid: markerpatch.STEAM_APPID },
    undescribed: (id) => `unlocked achievement ${id}, which its own resources do not describe`,
  });
}

async function handleChange(ctx) {
  try {
    if (!session.game) return;
    if (!markerpatch.achievementSupportEnabled(session.game.paths.ini)) return;

    const stateFile = markerpatch.stateFilePath();
    if (stateFile) await waitForFileStable(stateFile);

    const unlocked = markerpatch.getAchievements({ root: session.game.root, ini: session.game.paths.ini });
    if (unlocked.length === 0) return;

    const cache = cacheLoad('markerpatch');
    const isFirstObservation = !cache || !Array.isArray(cache.unlocked);

    if (!isFirstObservation) {
      const previous = new Set(cache.unlocked.map(String));
      const fresh = unlocked.filter((entry) => !previous.has(String(entry.id)));
      // Keep the old baseline so these unlocks are announced on the next write instead of lost.
      if (fresh.length > 0 && !(await announce(fresh, unlocked, ctx))) return;
    }

    cacheSave('markerpatch', unlocked.map((entry) => entry.id));
  } catch (err) {
    debug.warn(`[markerpatch] handleChange failed: ${err}`);
  }
}

function watchStateDir(dir) {
  const watcher = watcherOfGame.watchers.open(dir, { recursive: false }, (evt, name) => {
    if (evt !== 'update') return;
    if (String(path.basename(name || '')).toLowerCase() !== 'settings.txt') return;
    watcherOfGame.changes.run('markerpatch', () => handleChange(session.ctx));
  });
  if (watcher) debug.log(`[markerpatch] watching achievements under '${dir}'`);
}

const watcherOfGame = kit.createPatchedGameWatcher({
  tag: 'markerpatch',
  debug,
  parser: markerpatch,
  folders: () => markerpatch.stateFilePaths().filter(Boolean).map((file) => path.dirname(file)),
  seed: (game) => seedBaseline(game),
  follow: watchStateDir,
});
const { session, discoverGame } = watcherOfGame;

module.exports.start = watcherOfGame.start;
module.exports.stop = watcherOfGame.stop;
module.exports._internal = { discoverGame, watchedFolders, iconPathOf, resolveWatchTarget, seedBaseline };

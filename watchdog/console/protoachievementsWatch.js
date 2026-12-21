'use strict';

/*
  Notifies on the unlocks of Prototype's ProtoAchievements mod, read by the app's own parser
  (app/parser/protoachievements.js) so the library and the notifications agree. The mod rewrites
  ProtoAchievementsDisplay.ini in the game folder: what it holds at start is a silent baseline, a
  file that does not exist yet is waited for in the game folder, and a file first seen full was
  copied in.
*/

const fs = require('fs');
const path = require('path');
const moment = require('moment');
const debug = require('../util/log.js');
const { createBaselineCache } = require('../util/baselineCache.js');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const waitForFileStable = require('../util/waitForFileStable.js');
const { userDataDir } = require('../util/userData.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { completionOf } = require('../util/completionPopup.js');
const { iconPathOf } = require('../util/iconPath.js');
const kit = require('./watcherKit.js');

const proto = require(sharedAppModulePath('parser/protoachievements.js'));

proto.setDataRoot(userDataDir());

const TAG = 'protoachievements';
const watchers = kit.createWatcherList(TAG, debug);
const changes = createChangeCoalescer();
const baseline = createBaselineCache({ prefix: TAG, tag: TAG, debug });

/*
  The first watched folder holding the game wins, Steam's own install last; a copy the mod has
  already written its file in comes before one it has not run in yet.
*/
function discoverGame(configFile = kit.userDirFile(), knownRoots = () => proto.knownInstallRoots()) {
  let waiting = null;
  for (const dir of [...kit.watchedFolders(configFile), ...knownRoots()]) {
    try {
      const found = proto.discover(dir, { waiting: true });
      if (found && found.hasState) return found;
      waiting = waiting || found;
    } catch (err) {
      debug.warn(`[${TAG}] discovery failed under "${dir}": ${err}`);
    }
  }
  return waiting;
}

// Ids unlocked in the file, or null when it cannot be read whole.
function unlockedIds(game) {
  const unlocks = proto.readUnlocks(game.ini);
  return unlocks ? [...unlocks].filter(([, state]) => state.achieved).map(([id, state]) => ({ id, time: state.time })) : null;
}

// False when the list could not be built: the baseline then stays, and the unlocks are retried.
async function announce(fresh, unlocked, ctx) {
  let schema = null;
  try {
    schema = await proto.getGameData();
  } catch (err) {
    debug.warn(`[${TAG}] cannot read the achievement list: ${err}`);
    return false;
  }
  const byId = new Map(schema.achievement.list.map((entry) => [entry.name, entry]));
  const completion = completionOf(
    [...byId.values()],
    unlocked.map((entry) => entry.id)
  );
  let delay = 0;
  for (const entry of fresh) {
    const described = byId.get(entry.id);
    if (!described) {
      debug.warn(`[${TAG}] unlocked achievement ${entry.id}, which the bundled list does not describe`);
      continue;
    }
    debug.log(`[${TAG}] Unlocked: ${schema.name} - ${described.displayName}`);
    const icon = iconPathOf(described);
    await ctx.notify(
      {
        source: proto.SOURCE,
        appid: proto.APPID,
        steamappid: proto.STEAM_APPID,
        gameDisplayName: schema.name,
        achievementName: entry.id,
        achievementDisplayName: described.displayName,
        achievementDescription: described.description,
        icon: icon || undefined,
        time: entry.time || moment().unix(),
        delay,
        completion,
      },
      kit.unlockToastOptions(ctx)
    );
    delay += 1;
  }
  return true;
}

async function handleChange(watched, ctx) {
  try {
    // A file that appeared since the start may be spelled in another case (Linux): look again.
    const game = proto.detect(watched.root) || watched;
    await waitForFileStable(game.ini);
    // Locked or half written: keeping that as the baseline would replay everything on the next write.
    const unlocked = unlockedIds(game);
    if (unlocked === null) return;
    const cache = baseline.load(TAG);
    const known = cache && Array.isArray(cache.unlocked);
    const previous = new Set(known ? cache.unlocked.map(String) : []);
    // A file never baselined and not written since the start is an old one, not new play.
    const copiedIn = !known && (unlocked.length > kit.COPIED_IN_UNLOCKS || !kit.writtenThisSession([game.ini]));
    const fresh = copiedIn ? [] : unlocked.filter((entry) => !previous.has(entry.id));
    if (fresh.length > 0 && !(await announce(fresh, unlocked, ctx))) return;
    baseline.save(
      TAG,
      unlocked.map((entry) => entry.id)
    );
  } catch (err) {
    debug.warn(`[${TAG}] handleChange failed: ${err}`);
  }
}

// What the file holds at start, silently; a baseline kept from before loses what the file no longer holds.
function seedBaseline(game) {
  const unlocked = unlockedIds(game);
  if (unlocked === null) return;
  const ids = unlocked.map((entry) => entry.id);
  const cache = baseline.load(TAG);
  if (!cache || !Array.isArray(cache.unlocked)) {
    baseline.save(TAG, ids);
    return;
  }
  const still = new Set(ids);
  const kept = cache.unlocked.filter((id) => still.has(String(id)));
  if (kept.length !== cache.unlocked.length) baseline.save(TAG, kept);
}

function watchGame(game, ctx) {
  const name = path.basename(game.ini).toLowerCase();
  const watcher = watchers.open(game.root, { recursive: false }, (evt, changed) => {
    if (evt !== 'update' || path.basename(String(changed || '')).toLowerCase() !== name) return;
    changes.run(TAG, () => handleChange(game, ctx));
  });
  if (watcher) debug.log(`[${TAG}] watching '${game.ini}'`);
}

// Restarted on every settings reload. Gated by the game-fix switch (MarkerPatch's) and the notify switch.
module.exports.start = async (ctx) => {
  module.exports.stop();
  if (!kit.canStart(ctx, 'markerpatch')) return;
  let game;
  try {
    game = discoverGame();
  } catch (err) {
    debug.warn(`[${TAG}] discovery failed: ${err}`);
    return;
  }
  if (!game) return;
  if (fs.existsSync(game.ini)) seedBaseline(game);
  watchGame(game, ctx);
};

module.exports.stop = () => {
  changes.clear();
  watchers.closeAll();
};

module.exports._internal = { discoverGame, handleChange, seedBaseline };

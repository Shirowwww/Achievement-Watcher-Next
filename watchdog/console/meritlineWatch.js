'use strict';

/*
  Notifies on GTA VI unlocks recorded by the Meritline mod, read by the app's own parser
  (app/parser/meritline.js) so the library and the notifications agree. The mod renames a fresh
  progress.txt into %LOCALAPPDATA%\victory\Achievements, or a runtime's own <exe stem>\Achievements, on
  every change: what it holds at start is a silent baseline, a folder that does not exist yet is
  waited for, and a file first seen full was copied in.
*/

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

const meritline = require(sharedAppModulePath('parser/meritline.js'));

meritline.setDataRoot(userDataDir());

const TAG = 'meritline';
const watchers = kit.createWatcherList(TAG, debug);
const changes = createChangeCoalescer();
const baseline = createBaselineCache({ prefix: TAG, tag: TAG, debug });

// Ids unlocked in `file`, each with the mod's time, or null when it cannot be read whole.
function unlockedIds(file) {
  const progress = meritline.readProgress(file);
  return progress ? [...progress].filter(([, state]) => state.time > 0).map(([id, state]) => ({ id: String(id), time: state.time })) : null;
}

// False when the list could not be built: the baseline then stays, and the unlocks are retried.
async function announce(fresh, unlocked, ctx) {
  let schema = null;
  try {
    schema = await meritline.getGameData(null, ctx.options.achievement && ctx.options.achievement.lang);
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
    if (!described) continue;
    debug.log(`[${TAG}] Unlocked: ${schema.name} - ${described.displayName}`);
    const icon = iconPathOf(described);
    await ctx.notify(
      {
        source: meritline.SOURCE,
        appid: meritline.APPID,
        gameDisplayName: schema.name,
        achievementName: entry.id,
        achievementDisplayName: described.displayName,
        achievementDescription: described.description,
        icon: icon || undefined,
        time: entry.time || moment().unix(),
        delay,
        completion,
      },
      kit.unlockToastOptions(ctx, { attribution: kit.gamerscoreAttribution(ctx, described.gamerscore) })
    );
    delay += 1;
  }
  return true;
}

async function handleChange(file, ctx) {
  try {
    await waitForFileStable(file);
    // Unreadable or not Meritline's: keeping that as the baseline would replay everything on the next write.
    const unlocked = unlockedIds(file);
    if (unlocked === null) return;
    const cache = baseline.load(TAG);
    const known = cache && Array.isArray(cache.unlocked);
    const previous = new Set(known ? cache.unlocked.map(String) : []);
    // A file never baselined and not written since the start is an old one, not new play.
    const copiedIn = !known && (unlocked.length > kit.COPIED_IN_UNLOCKS || !kit.writtenThisSession([file]));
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

// What the newest file holds at start, silently; a kept baseline loses what that file no longer holds.
function seedBaseline(file = meritline.stateFile()) {
  const unlocked = file ? unlockedIds(file) : null;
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

function watchStateDir(dir, ctx) {
  const watcher = watchers.open(dir, { recursive: false }, (evt, changed) => {
    if (evt !== 'update' || path.basename(String(changed || '')).toLowerCase() !== meritline.STATE_FILE) return;
    changes.run(TAG, () => handleChange(path.join(dir, path.basename(String(changed))), ctx));
  });
  if (watcher) debug.log(`[${TAG}] watching '${dir}'`);
}

// The progress folder, or the nearest folder above it until the mod creates it, one level at a time.
function attach(file, ctx) {
  const finalDir = path.dirname(file);
  const target = kit.resolveWatchTarget(finalDir);
  if (target.ready) {
    watchStateDir(target.dir, ctx);
    return;
  }
  if (target.watchDir) kit.awaitSegment(watchers, target, () => attach(file, ctx));
}

// Restarted on every settings reload. Gated by the game-fix switch (MarkerPatch's) and the notify switch.
module.exports.start = async (ctx) => {
  module.exports.stop();
  if (!kit.canStart(ctx, 'markerpatch')) return;
  seedBaseline();
  // The progress files of every host (each Wine or Proton prefix on Linux); the mod writes the one it runs in.
  for (const file of meritline.stateFiles()) attach(file, ctx);
};

module.exports.stop = () => {
  changes.clear();
  watchers.closeAll();
};

module.exports._internal = { handleChange, seedBaseline, attach };

'use strict';

/*
  Alan Wake 2 on a RUNE copy of the Epic release keeps its unlocks in Remedy's own save,
  %LOCALAPPDATA%\Remedy\AlanWake2\<account>\achievements\data.chunk, which no emulator root covers.
  The folder is watched, not polled: nothing runs until Remedy writes, and a PC that never ran the
  game only waits for the folder to appear. Saves already on disk at startup are the baseline.
*/

const path = require('path');
const moment = require('moment');
const debug = require('../util/log.js');
const kit = require('./watcherKit.js');
const { createBaselineCache } = require('../util/baselineCache.js');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const { completionOf } = require('../util/completionPopup.js');
const waitForFileStable = require('../util/waitForFileStable.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { userDataDir } = require('../util/userData.js');

const remedy = require(sharedAppModulePath('util/remedyAchievements.js'));
const epicOfficial = require(sharedAppModulePath('parser/epicOfficial.js'));

epicOfficial.setUserDataPath(userDataDir());

const KEY = remedy.REMEDY_ALAN_WAKE_2_APP_ID;
const CHUNK_NAME = 'data.chunk';

const watchers = kit.createWatcherList('remedy-epic', debug);
const changes = createChangeCoalescer();
const baseline = createBaselineCache({ prefix: 'remedy-epic', tag: 'remedy-epic', debug });
const duplicateGuard = kit.createDuplicateGuard();
let schemaList = null;

function diffUnlocked(cache, snapshot) {
  const unlocked = Object.keys(snapshot).filter((id) => snapshot[id]?.Achieved);
  if (!cache || !Array.isArray(cache.unlocked)) return { firstObservation: true, unlocked, fresh: [] };
  const previous = new Set(cache.unlocked.map(String));
  return {
    firstObservation: false,
    unlocked,
    fresh: unlocked.filter((id) => !previous.has(String(id))),
  };
}

// The Epic list the library shows, fetched once and only when an unlock needs a name.
async function loadSchema(ctx) {
  if (schemaList) return schemaList;
  try {
    const game = await epicOfficial.getGameData(
      {
        appid: KEY,
        data: { type: 'epicOfficial', runeEpic: true, namespace: KEY, epicAppName: 'AlanWake2', title: 'Alan Wake 2' },
      },
      ctx.options.achievement.lang
    );
    schemaList = game?.achievement?.list || null;
  } catch (err) {
    debug.warn(`[remedy-epic] unable to load Alan Wake 2 schema: ${err.message || err}`);
  }
  return schemaList || [];
}

async function notifyUnlocks(ctx, fresh, unlocked) {
  const list = await loadSchema(ctx);
  const byName = new Map(list.map((entry) => [String(entry.name), entry]));
  const completion = completionOf(
    list.map((entry) => ({ name: entry.name, displayName: entry.displayName, description: entry.description })),
    new Set(unlocked.map(String))
  );
  let delay = 0;
  const unnamed = [];
  for (const id of fresh) {
    const achievement = byName.get(String(id));
    if (!achievement) {
      debug.warn(`[remedy-epic] Alan Wake 2 unlocked achievement ${id} is missing from the Epic schema`);
      // Only a schema that did not load is worth waiting for; an id it lacks would be retried forever.
      if (list.length === 0) unnamed.push(String(id));
      continue;
    }
    if (duplicateGuard(KEY, id)) continue;
    debug.log(`[remedy-epic] Unlocked: Alan Wake 2 - ${achievement.displayName || id}`);
    await ctx.notify(
      {
        source: 'epic-official',
        appid: KEY,
        gameDisplayName: 'Alan Wake 2',
        achievementName: String(id),
        achievementDisplayName: achievement.displayName || String(id),
        achievementDescription: achievement.description || '',
        icon: achievement.icon || undefined,
        time: moment().unix(),
        delay,
        completion,
      },
      kit.unlockToastOptions(ctx, { attribution: 'Alan Wake 2' })
    );
    delay += 1;
  }
  return unnamed;
}

// Every account's save is read at once: compared one by one against the same baseline, each file
// undid the other's and their unlocks were announced again at every write.
async function handleChange(ctx, files = remedy.remedyAchievementFiles()) {
  if (files.length === 0) return;
  try {
    for (const file of files) await waitForFileStable(file);
    const known = baseline.load(KEY);
    const diff = diffUnlocked(known, await kit.settledRead(() => remedy.readRemedyAlanWake2Unlocks({ files }), known?.unlocked, Object.keys));
    // An unlock the schema cannot name yet (Epic unreachable) stays out of the baseline, so it is announced later.
    const unnamed = diff.fresh.length > 0 ? new Set(await notifyUnlocks(ctx, diff.fresh, diff.unlocked)) : new Set();
    baseline.save(KEY, diff.unlocked.filter((id) => !unnamed.has(String(id))));
  } catch (err) {
    debug.warn(`[remedy-epic] reading Remedy's save failed: ${err.message || err}`);
  }
}

function watchRoot(root, ctx) {
  const watcher = watchers.open(root, { recursive: true }, (evt, name) => {
    if (evt !== 'update' || path.basename(String(name || '')).toLowerCase() !== CHUNK_NAME) return;
    changes.run(KEY, () => handleChange(ctx));
  });
  if (watcher) debug.log(`[remedy-epic] watching '${root}'`);
}

function attach(root, ctx) {
  const target = kit.resolveWatchTarget(root);
  if (target.ready) {
    watchRoot(target.dir, ctx);
    return;
  }
  if (!target.watchDir) return;
  if (kit.awaitSegment(watchers, target, () => attach(root, ctx))) {
    debug.log(`[remedy-epic] '${root}' does not exist yet - waiting under '${target.watchDir}'`);
  }
}

// The library lists a RUNE Epic install with the Steam emulators (the unconfigured scan in
// achievements.js), so the same switch starts its live unlocks.
module.exports.start = async (ctx, roots = remedy.remedyRoots()) => {
  module.exports.stop();
  if (!kit.canStart(ctx, 'steamEmu')) return;
  if (!baseline.load(KEY)) await handleChange(ctx);
  for (const root of roots) attach(root, ctx);
};

// Whether Remedy's own save already gave this unlock, so the Epic account poll does not repeat it.
module.exports.hasSeen = (appid, name) => String(appid) === KEY && (baseline.load(KEY)?.unlocked || []).map(String).includes(String(name));

module.exports.stop = () => {
  changes.clear();
  watchers.closeAll();
  schemaList = null;
};

module.exports._internal = {
  diffUnlocked,
  handleChange,
  primeSchema: (list) => {
    schemaList = list;
  },
  watchCount: () => watchers.size,
};

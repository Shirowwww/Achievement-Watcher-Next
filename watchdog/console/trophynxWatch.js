'use strict';

/*
  Watches TrophyNX's unlock stores (app/parser/trophynx.js) in the folders of the folder list: a
  Switch SD card, a copy of its switch/TrophyNX folder kept in sync, or an emulator's SD card folder.
  Nothing runs on this PC, so an unlock shows up when the store is written or copied over again:
  what it holds when watching begins is a silent baseline, what appears after is announced once.
*/

const crypto = require('crypto');
const path = require('path');
const moment = require('moment');
const debug = require('../util/log.js');
const waitForFileStable = require('../util/waitForFileStable.js');
const { createBaselineCache } = require('../util/baselineCache.js');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const { completionOf } = require('../util/completionPopup.js');
const { iconPathOf } = require('../util/iconPath.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const kit = require('./watcherKit.js');

const trophynx = require(sharedAppModulePath('parser/trophynx.js'));
const { pathKey } = require(sharedAppModulePath('util/winHosts.js'));

const TAG = 'trophynx';
const watchers = kit.createWatcherList(TAG, debug);
const changes = createChangeCoalescer();
const baseline = createBaselineCache({ prefix: TAG, tag: TAG, debug });

// One baseline per card or copy, hashed so no folder name ends up in the cache's file names.
const baselineKey = (dataDir) => `card_${crypto.createHash('sha1').update(pathKey(path.resolve(dataDir))).digest('hex').slice(0, 16)}`;

// The data folders of the folder list, each once.
function discover(configFile = kit.userDirFile()) {
  const seen = new Map();
  for (const dir of kit.watchedFolders(configFile)) {
    for (const dataDir of trophynx.findDataDirs(dir)) seen.set(pathKey(path.resolve(dataDir)), dataDir);
  }
  return [...seen.values()];
}

// Every user's unlocks, "<TITLEID>/<id>" -> time; null while a store cannot be read whole.
function unlockedKeys(dataDir) {
  const all = new Map();
  for (const file of trophynx.storeFiles(dataDir)) {
    const store = trophynx.readStore(file);
    if (!store) return null;
    for (const [key, time] of store) if (!all.has(key) || time < all.get(key)) all.set(key, time);
  }
  return all;
}

function seed(dataDir) {
  const unlocked = unlockedKeys(dataDir);
  const key = baselineKey(dataDir);
  if (unlocked && !baseline.load(key)) baseline.save(key, [...unlocked.keys()]);
}

// The fresh unlocks of one game; false when its list could not be read (TrophyNX has not scanned it).
async function announceTitle(dataDir, titleId, fresh, ctx) {
  let schema;
  try {
    schema = await trophynx.getGameData({ dataDir, titleId });
  } catch (err) {
    debug.warn(`[${TAG}] no list for ${titleId}: ${err.message || err}`);
    return false;
  }
  const tiers = new Map((trophynx.readSnapshot(trophynx.snapshotFile(dataDir, titleId)) || { list: [] }).list.map((entry) => [entry.id, entry.tier]));
  const earned = [...trophynx.unlocksOfTitle(dataDir, titleId).keys()];
  const completion = completionOf(schema.achievement.list, earned);
  const byId = new Map(schema.achievement.list.map((entry) => [entry.name, entry]));
  let delay = 0;
  for (const { id, time } of fresh) {
    const described = byId.get(id);
    if (!described) continue;
    debug.log(`[${TAG}] Unlocked: ${schema.name} - ${described.displayName}`);
    await ctx.notify(
      {
        source: trophynx.SOURCE,
        appid: trophynx.appidOf(titleId),
        gameDisplayName: schema.name,
        achievementName: id,
        achievementDisplayName: described.displayName,
        achievementDescription: described.description,
        icon: iconPathOf(described) || undefined,
        ...kit.gameArt(schema),
        trophyGrade: tiers.get(id) || undefined,
        time: time || moment().unix(),
        delay,
        completion,
      },
      kit.unlockToastOptions(ctx)
    );
    delay += 1;
  }
  return true;
}

// New keys grouped by game, in the order TrophyNX dated them.
function freshByTitle(unlocked, previous) {
  const byTitle = new Map();
  const fresh = [...unlocked].filter(([key]) => !previous.has(key)).sort((a, b) => a[1] - b[1]);
  for (const [key, time] of fresh) {
    const [titleId, ...rest] = key.split('/');
    if (!byTitle.has(titleId)) byTitle.set(titleId, []);
    byTitle.get(titleId).push({ id: rest.join('/'), time });
  }
  return byTitle;
}

async function handleChange(dataDir, file, ctx) {
  try {
    if (file) await waitForFileStable(file);
    const unlocked = unlockedKeys(dataDir);
    if (unlocked === null) return;
    const key = baselineKey(dataDir);
    const cache = baseline.load(key);
    const known = Boolean(cache) && Array.isArray(cache.unlocked);
    const previous = new Set(known ? cache.unlocked.map(String) : []);
    // A card first seen with many unlocks was copied in, not played: baselined, not announced.
    const copiedIn = !known && unlocked.size > kit.COPIED_IN_UNLOCKS;
    const owed = new Set();
    if (!copiedIn) {
      for (const [titleId, fresh] of freshByTitle(unlocked, previous)) {
        if (!(await announceTitle(dataDir, titleId, fresh, ctx))) for (const entry of fresh) owed.add(`${titleId}/${entry.id}`);
      }
    }
    // A game without its list yet stays owed: announced once TrophyNX has written it.
    baseline.save(
      key,
      [...unlocked.keys()].filter((entry) => !owed.has(entry))
    );
  } catch (err) {
    debug.warn(`[${TAG}] handleChange failed: ${err}`);
  }
}

function watchStores(dataDir, dir, ctx) {
  const watcher = watchers.open(dir, { recursive: false }, (evt, changed) => {
    const name = path.basename(String(changed || ''));
    if (evt !== 'update' || !trophynx.isStoreName(name)) return;
    changes.run(pathKey(path.resolve(dataDir)), () => handleChange(dataDir, path.join(dir, name), ctx));
  });
  if (watcher) debug.log(`[${TAG}] watching '${dir}'`);
}

// The unlocks folder, or the data folder until TrophyNX creates it there.
function attach(dataDir, ctx) {
  const target = kit.resolveWatchTarget(trophynx.unlocksDir(dataDir));
  if (target.ready) watchStores(dataDir, target.dir, ctx);
  else if (target.watchDir) kit.awaitSegment(watchers, target, () => attach(dataDir, ctx));
}

module.exports.start = async (ctx) => {
  module.exports.stop();
  if (!kit.canStart(ctx, 'trophynx')) return;
  let dataDirs;
  try {
    dataDirs = discover();
  } catch (err) {
    debug.warn(`[${TAG}] discovery failed: ${err}`);
    return;
  }
  for (const dataDir of dataDirs) {
    try {
      seed(dataDir);
    } catch (err) {
      debug.warn(`[${TAG}] baseline seed failed: ${err}`);
    }
    attach(dataDir, ctx);
  }
};

module.exports.stop = () => {
  changes.clear();
  watchers.closeAll();
};

module.exports._internal = { discover, seed, handleChange, baselineKey, attach };

'use strict';

/*
  Watches TrophyNX's unlock stores (app/parser/trophynx.js) in the folders of the folder list (a
  Switch SD card, a copy of its switch/TrophyNX folder kept in sync, or an emulator's SD card folder)
  and in the copy the app pulls off the Switch over FTP (trophynx.importedDataDir).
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
const { userDataDir } = require('../util/userData.js');
const kit = require('./watcherKit.js');

const trophynx = require(sharedAppModulePath('parser/trophynx.js'));
const { pathKey } = require(sharedAppModulePath('util/winHosts.js'));

const TAG = 'trophynx';
const watchers = kit.createWatcherList(TAG, debug);
const changes = createChangeCoalescer();
const baseline = createBaselineCache({ prefix: TAG, tag: TAG, debug });

// One baseline per card or copy, hashed so no folder name ends up in the cache's file names.
const baselineKey = (dataDir) => `card_${crypto.createHash('sha1').update(pathKey(path.resolve(dataDir))).digest('hex').slice(0, 16)}`;
const sameDir = (a, b) => pathKey(path.resolve(a)) === pathKey(path.resolve(b));

// The data folders being watched: an unlock one of them already holds is not news in another.
let watched = [];

// The data folders of the folder list, then the FTP copy once it holds one, each once.
function discover(configFile = kit.userDirFile(), importedRoot = trophynx.importedRoot(userDataDir())) {
  const seen = new Map();
  for (const dir of [...kit.watchedFolders(configFile), importedRoot]) {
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

// The unlocks the baselines of the other watched copies hold, so a card and its FTP copy announce once.
function knownElsewhere(dataDir) {
  const known = new Set();
  for (const other of watched) {
    if (sameDir(other, dataDir)) continue;
    const cache = baseline.load(baselineKey(other));
    if (cache && Array.isArray(cache.unlocked)) for (const key of cache.unlocked) known.add(String(key));
  }
  return known;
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
    const previous = new Set([...(known ? cache.unlocked.map(String) : []), ...knownElsewhere(dataDir)]);
    // A card first seen with many unlocks was copied in, not played, and so is the first FTP copy:
    // baselined, not announced.
    const firstImport = !known && sameDir(dataDir, trophynx.importedDataDir(userDataDir()));
    const copiedIn = firstImport || (!known && unlocked.size > kit.COPIED_IN_UNLOCKS);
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
  else if (target.watchDir) kit.awaitSegment(watchers, target, () => appeared(dataDir, ctx));
}

// Stores written with their folder (a first FTP import) landed before it was watched: read them once.
function appeared(dataDir, ctx) {
  attach(dataDir, ctx);
  if (kit.resolveWatchTarget(trophynx.unlocksDir(dataDir)).ready) changes.run(pathKey(path.resolve(dataDir)), () => handleChange(dataDir, '', ctx));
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
  // Before the first FTP import the copy does not exist yet: it is watched for once it appears.
  const imported = trophynx.importedDataDir(userDataDir());
  if (!dataDirs.some((dataDir) => sameDir(dataDir, imported))) {
    dataDirs.push(imported);
    attach(imported, ctx);
  }
  watched = dataDirs;
};

module.exports.stop = () => {
  watched = [];
  changes.clear();
  watchers.closeAll();
};

module.exports._internal = { discover, seed, handleChange, baselineKey, attach };

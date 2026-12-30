'use strict';

/*
  Watches the unlock files of an achievement system of a modded Switch (app/parser/trophynx.js,
  greeny.js) in the folders of the folder list (an SD card, a copy of it kept in sync, or an
  emulator's SD card folder) and in the copy the app pulls off the Switch over FTP.
  Nothing runs on this PC, so an unlock shows up when its file is written or copied over again:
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

const { pathKey } = require(sharedAppModulePath('util/winHosts.js'));

/**
 * @param {object} parser the system's reader in app/parser. Optional: silentIds names
 *   unlocks never announced, KEEPS_KNOWN_UNLOCKS when a file can come back shorter, progressDir
 *   (with progressTitleOf, listedTitles and countersOf) where it writes how far each counter is.
 */
module.exports.createSwitchCardWatch = (parser) => {
  const TAG = parser.TYPE;
  const watchers = kit.createWatcherList(TAG, debug);
  const changes = createChangeCoalescer();
  const baseline = createBaselineCache({ prefix: TAG, tag: TAG, debug });
  const progress = kit.createProgressFollower({ tag: TAG, debug });

  // One baseline per card or copy, hashed so no folder name ends up in the cache's file names.
  const baselineKey = (dataDir) => `card_${crypto.createHash('sha1').update(pathKey(path.resolve(dataDir))).digest('hex').slice(0, 16)}`;
  const sameDir = (a, b) => pathKey(path.resolve(a)) === pathKey(path.resolve(b));

  // The data folders being watched: an unlock one of them already holds is not news in another.
  let watched = [];

  // The data folders of the folder list, then the FTP copy once it holds one, each once.
  function discover(configFile = kit.userDirFile(), importedRoot = parser.importedRoot(userDataDir())) {
    const seen = new Map();
    for (const dir of [...kit.watchedFolders(configFile), importedRoot]) {
      for (const dataDir of parser.findDataDirs(dir)) seen.set(pathKey(path.resolve(dataDir)), dataDir);
    }
    return [...seen.values()];
  }

  // Every unlock, "<TITLEID>/<id>" -> time; null while a file cannot be read whole.
  function unlockedKeys(dataDir) {
    const all = new Map();
    for (const file of parser.storeFiles(dataDir)) {
      const store = parser.readStore(file);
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

  // The fresh unlocks of one game; false when its list could not be read (not written yet).
  async function announceTitle(dataDir, titleId, fresh, ctx) {
    let schema;
    try {
      schema = await parser.getGameData({ dataDir, titleId }, ctx.options.achievement && ctx.options.achievement.lang);
    } catch (err) {
      debug.warn(`[${TAG}] no list for ${titleId}: ${err.message || err}`);
      return false;
    }
    const tiers = parser.tiersOf({ dataDir, titleId });
    const silent = parser.silentIds ? parser.silentIds({ dataDir, titleId }) : new Set();
    const earned = [...parser.unlocksOfTitle(dataDir, titleId).keys()];
    const completion = completionOf(schema.achievement.list, earned);
    const byId = new Map(schema.achievement.list.map((entry) => [entry.name, entry]));
    let delay = 0;
    for (const { id, time } of fresh) {
      const described = byId.get(id);
      if (!described || silent.has(id)) continue;
      debug.log(`[${TAG}] Unlocked: ${schema.name} - ${described.displayName}`);
      await ctx.notify(
        {
          source: parser.SOURCE,
          appid: parser.appidOf(titleId),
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

  // New keys grouped by game, in the order they were dated.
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
      const firstImport = !known && sameDir(dataDir, parser.importedDataDir(userDataDir()));
      const copiedIn = firstImport || (!known && unlocked.size > kit.COPIED_IN_UNLOCKS);
      const owed = new Set();
      if (!copiedIn) {
        for (const [titleId, fresh] of freshByTitle(unlocked, previous)) {
          if (!(await announceTitle(dataDir, titleId, fresh, ctx))) for (const entry of fresh) owed.add(`${titleId}/${entry.id}`);
        }
      }
      // A game without its list yet stays owed: announced once it is written.
      const kept = parser.KEEPS_KNOWN_UNLOCKS && known ? cache.unlocked.map(String) : [];
      baseline.save(
        key,
        [...new Set([...kept, ...unlocked.keys()])].filter((entry) => !owed.has(entry))
      );
    } catch (err) {
      debug.warn(`[${TAG}] handleChange failed: ${err}`);
    }
  }

  // How far a game is over every copy watched, the furthest of each counter: a card and its FTP copy move once.
  function countersOf(titleId, dataDirs) {
    const furthest = new Map();
    for (const counter of dataDirs.flatMap((dataDir) => parser.countersOf({ dataDir, titleId }))) {
      const known = furthest.get(counter.id);
      if (!known || counter.current > known.current) furthest.set(counter.id, counter);
    }
    return [...furthest.values()];
  }

  function seedProgress(dataDirs) {
    if (!parser.progressDir) return;
    for (const titleId of new Set(dataDirs.flatMap((dataDir) => parser.listedTitles(dataDir)))) progress.seed(titleId, () => countersOf(titleId, dataDirs));
  }

  async function handleProgress(dataDir, file, ctx) {
    try {
      await waitForFileStable(file);
      const titleId = parser.progressTitleOf(path.basename(file));
      const dataDirs = [...new Set([...watched, dataDir])];
      const earned = new Set(dataDirs.flatMap((dir) => [...parser.unlocksOfTitle(dir, titleId).keys()]));
      await progress.follow(ctx, {
        key: titleId,
        counters: countersOf(titleId, dataDirs).filter((counter) => !earned.has(counter.id)),
        event: { source: parser.SOURCE, appid: parser.appidOf(titleId) },
        readSchema: () => parser.getGameData({ dataDir, titleId }, ctx.options.achievement && ctx.options.achievement.lang),
      });
    } catch (err) {
      debug.warn(`[${TAG}] progress not read: ${err}`);
    }
  }

  function watchProgress(dataDir, ctx) {
    if (!parser.progressDir) return;
    const target = kit.resolveWatchTarget(parser.progressDir(dataDir));
    if (target.ready) {
      watchers.open(target.dir, { recursive: false }, (evt, changed) => {
        const name = path.basename(String(changed || ''));
        const titleId = parser.progressTitleOf(name);
        if (evt === 'update' && titleId) changes.run(`${pathKey(path.resolve(dataDir))}/${titleId}`, () => handleProgress(dataDir, path.join(target.dir, name), ctx));
      });
    } else if (target.watchDir) kit.awaitSegment(watchers, target, () => watchProgress(dataDir, ctx));
  }

  function watchStores(dataDir, dir, ctx) {
    const watcher = watchers.open(dir, { recursive: false }, (evt, changed) => {
      const name = path.basename(String(changed || ''));
      if (evt !== 'update' || !parser.isStoreName(name)) return;
      changes.run(pathKey(path.resolve(dataDir)), () => handleChange(dataDir, path.join(dir, name), ctx));
    });
    if (watcher) debug.log(`[${TAG}] watching '${dir}'`);
  }

  // The unlocks folder, or the data folder until it is created there.
  function attach(dataDir, ctx) {
    const target = kit.resolveWatchTarget(parser.unlocksDir(dataDir));
    if (target.ready) watchStores(dataDir, target.dir, ctx);
    else if (target.watchDir) kit.awaitSegment(watchers, target, () => appeared(dataDir, ctx));
  }

  // Stores written with their folder (a first FTP import) landed before it was watched: read them once.
  function appeared(dataDir, ctx) {
    attach(dataDir, ctx);
    if (kit.resolveWatchTarget(parser.unlocksDir(dataDir)).ready) changes.run(pathKey(path.resolve(dataDir)), () => handleChange(dataDir, '', ctx));
  }

  const start = async (ctx) => {
    stop();
    if (!kit.canStart(ctx, 'trophynx')) return;
    let dataDirs;
    try {
      dataDirs = await kit.findGames(`${TAG}Watch`, 'discover', () => discover());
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
      watchProgress(dataDir, ctx);
    }
    seedProgress(dataDirs);
    // Before the first FTP import the copy does not exist yet: it is watched for once it appears.
    const imported = parser.importedDataDir(userDataDir());
    if (!dataDirs.some((dataDir) => sameDir(dataDir, imported))) {
      dataDirs.push(imported);
      attach(imported, ctx);
      watchProgress(imported, ctx);
    }
    watched = dataDirs;
  };

  const stop = () => {
    watched = [];
    changes.clear();
    watchers.closeAll();
  };

  return { start, stop, _internal: { discover, seed, seedProgress, handleChange, handleProgress, baselineKey, attach } };
};

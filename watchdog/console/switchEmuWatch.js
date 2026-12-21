'use strict';

/*
  Watches the save folders of Switch emulators (app/parser/switchEmu.js) and scores a game again
  with its TrophyNX list when its save, or the play time an emulator keeps, is written. What a game
  holds when watching begins is a silent baseline; what it earns after is announced once. The lists
  come from the copy the app downloaded: the Watchdog never goes online for them. An unlock shows
  when the game saves, not at the moment it is earned in play.
*/

const fs = require('fs');
const path = require('path');
const moment = require('moment');
const debug = require('../util/log.js');
const { createBaselineCache } = require('../util/baselineCache.js');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const { completionOf } = require('../util/completionPopup.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const kit = require('./watcherKit.js');

const switchEmu = require(sharedAppModulePath('parser/switchEmu.js'));
const saves = require(sharedAppModulePath('parser/switchEmuSaves.js'));
const rules = require(sharedAppModulePath('parser/switchEmuRules.js'));
const { pathKey } = require(sharedAppModulePath('util/winHosts.js'));

const TAG = 'switchemu';
// A save is several files, and Ryujinx commits it by copying its working folder: one read once the burst ends.
const SETTLE_MS = 1500;
const SECONDS_PER_HOUR = 3600;

const watchers = kit.createWatcherList(TAG, debug);
const changes = createChangeCoalescer();
const baseline = createBaselineCache({ prefix: TAG, tag: TAG, debug });
const pendingPaths = new Set();
let playtimePending = false;
// Seconds of play last read per game, to tell which game a rewritten play time file is about.
const lastPlaytime = new Map();
let settleTimer = null;

const baselineKey = (titleId) => `title_${String(titleId).toUpperCase()}`;
const playtimeTargets = (def) => def.achievements.filter((a) => a.rule && a.rule.type === 'playtime_hours').map((a) => Number(a.rule.target) * SECONDS_PER_HOUR);

// The emulators' games with a list, from the app's copy of the lists.
function discover(configFile = kit.userDirFile()) {
  return switchEmu.scan({ extraDirs: kit.watchedFolders(configFile) });
}

function rememberPlaytime(record) {
  const def = switchEmu.listOf(record.data.titleId);
  if (def && playtimeTargets(def).length > 0) lastPlaytime.set(record.data.titleId, saves.playtimeSeconds(record.data.titleId, record.data.emulators));
}

function seed(record) {
  const key = baselineKey(record.data.titleId);
  if (!baseline.load(key)) {
    const state = switchEmu.currentState(record.data);
    if (state) baseline.save(key, [...state.kept.keys()]);
  }
  rememberPlaytime(record);
}

async function announce(state, fresh, ctx) {
  const byId = new Map(state.def.achievements.map((achievement) => [achievement.id, achievement]));
  const completion = completionOf(
    state.def.achievements.map((achievement) => ({ name: achievement.id })),
    [...state.kept.keys()]
  );
  let delay = 0;
  for (const [id, time] of fresh) {
    const described = byId.get(id);
    if (!described) continue;
    debug.log(`[${TAG}] Unlocked: ${state.def.name} - ${described.name}`);
    await ctx.notify(
      {
        source: switchEmu.SOURCE,
        appid: switchEmu.appidOf(state.def.title_id),
        gameDisplayName: state.def.name,
        achievementName: id,
        achievementDisplayName: described.name,
        achievementDescription: described.desc || '',
        trophyGrade: rules.tierOf(described),
        time: time || moment().unix(),
        delay,
        completion,
      },
      kit.unlockToastOptions(ctx)
    );
    delay += 1;
  }
}

// Scores one game again and announces what it earned since its baseline.
async function handleRecord(record, ctx) {
  try {
    const state = switchEmu.currentState(record.data);
    if (!state) return;
    const key = baselineKey(record.data.titleId);
    const cache = baseline.load(key);
    const known = Boolean(cache) && Array.isArray(cache.unlocked);
    const previous = new Set(known ? cache.unlocked.map(String) : []);
    const fresh = [...state.kept].filter(([id]) => !previous.has(id)).sort((a, b) => a[1] - b[1]);
    // A game first seen with many unlocks is a save copied in, not played: baselined, not announced.
    if (known || state.kept.size <= kit.COPIED_IN_UNLOCKS) await announce(state, fresh, ctx);
    baseline.save(key, [...state.kept.keys()]);
  } catch (err) {
    debug.warn(`[${TAG}] ${record.data.titleId} could not be scored: ${err}`);
  }
}

const within = (key, dir) => key === dir || key.startsWith(dir + path.sep);

// Watches report real paths (longPath resolves links), so a save is matched under both spellings.
function dirKeys(dir) {
  try {
    return [pathKey(dir), pathKey(fs.realpathSync.native(dir))];
  } catch {
    return [pathKey(dir)];
  }
}

// Eden rewrites its play time every 30 s: a game is scored again only when it crosses one of its hour marks.
function crossedHourMark(record) {
  const titleId = record.data.titleId;
  if (!lastPlaytime.has(titleId)) return false;
  const before = lastPlaytime.get(titleId);
  const now = saves.playtimeSeconds(titleId, record.data.emulators);
  lastPlaytime.set(titleId, now);
  const def = switchEmu.listOf(titleId);
  return Boolean(def) && playtimeTargets(def).some((target) => before < target && now >= target);
}

// Whether a change is this game's: one of its saves written, or its play time past an hour mark.
function touches(record, keys, playtimeChanged) {
  const dirs = record.data.saveDirs.flatMap(dirKeys);
  if (keys.some((key) => dirs.some((dir) => within(key, dir)))) return true;
  return playtimeChanged && crossedHourMark(record);
}

async function flush(paths, playtimeChanged, ctx) {
  const keys = paths.map((changed) => pathKey(changed));
  let records = [];
  try {
    records = discover();
  } catch (err) {
    debug.warn(`[${TAG}] discovery failed: ${err}`);
  }
  for (const record of records) {
    if (!lastPlaytime.has(record.data.titleId)) rememberPlaytime(record);
    if (touches(record, keys, playtimeChanged)) await handleRecord(record, ctx);
  }
}

function queue(changed, playtime, ctx) {
  if (playtime) playtimePending = true;
  else pendingPaths.add(String(changed));
  if (settleTimer) return;
  settleTimer = setTimeout(() => {
    settleTimer = null;
    const paths = [...pendingPaths];
    const playtimeChanged = playtimePending;
    pendingPaths.clear();
    playtimePending = false;
    changes.run(TAG, () => flush(paths, playtimeChanged, ctx));
  }, SETTLE_MS);
  settleTimer.unref();
}

const anyFile = () => true;
// Ryujinx's games folder also holds shader and code caches written all through play: only metadata.json counts.
const metadataFile = (name) => name.toLowerCase() === 'metadata.json';
const playtimeFile = (name) => /\.bin$/i.test(name);

// The folders that change when a game saves or an emulator writes its play time, and the files that count there.
function watchTargets(emulator) {
  if (emulator.family === 'ryujinx') {
    return [
      { dir: path.join(emulator.dir, 'bis', 'user', 'save'), accept: anyFile, playtime: false },
      { dir: path.join(emulator.dir, 'games'), accept: metadataFile, playtime: true },
    ];
  }
  return [
    { dir: saves.yuzuSaveBase(emulator.dir), accept: anyFile, playtime: false },
    { dir: path.join(emulator.dir, 'play_time'), accept: playtimeFile, playtime: true },
  ];
}

function watchEmulator(emulator, ctx) {
  for (const target of watchTargets(emulator)) {
    if (!kit.resolveWatchTarget(target.dir).ready) continue;
    const watcher = watchers.open(target.dir, { recursive: true }, (evt, changed) => {
      if (changed && target.accept(path.basename(String(changed)))) queue(changed, target.playtime, ctx);
    });
    if (watcher) debug.log(`[${TAG}] watching '${target.dir}'`);
  }
}

module.exports.start = async (ctx) => {
  module.exports.stop();
  if (!kit.canStart(ctx, 'switchEmu')) return;
  let emulators;
  let records;
  try {
    emulators = saves.findEmulators(kit.watchedFolders());
    records = discover();
  } catch (err) {
    debug.warn(`[${TAG}] discovery failed: ${err}`);
    return;
  }
  for (const record of records) {
    try {
      seed(record);
    } catch (err) {
      debug.warn(`[${TAG}] baseline seed failed: ${err}`);
    }
  }
  for (const emulator of emulators) watchEmulator(emulator, ctx);
};

module.exports.stop = () => {
  if (settleTimer) clearTimeout(settleTimer);
  settleTimer = null;
  pendingPaths.clear();
  playtimePending = false;
  lastPlaytime.clear();
  changes.clear();
  watchers.closeAll();
};

module.exports._internal = { discover, seed, handleRecord, flush, baselineKey };

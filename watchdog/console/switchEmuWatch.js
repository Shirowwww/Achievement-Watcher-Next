'use strict';

/*
  Watches the save folders of Switch emulators (app/parser/switchEmu.js) and scores a game again
  with its TrophyNX list when its save, or the play time an emulator keeps, is written. What a game
  holds when watching begins is a silent baseline; what it earns after is announced once. The lists
  come from the copy the app downloaded: the Watchdog never goes online for them. An unlock shows
  when the game saves, not at the moment it is earned in play, and so does a counter that moved.
  An emulator installed later is awaited in the folder above its own, one level at a time
  (watcherKit.awaitSegment).
*/

const crypto = require('crypto');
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
const playlog = require(sharedAppModulePath('parser/switchEmuPlaylog.js'));
const { pathKey } = require(sharedAppModulePath('util/winHosts.js'));

const TAG = 'switchemu';
// A save is several files, and Ryujinx commits it by copying its working folder: one read once the burst ends.
const SETTLE_MS = 1500;
const SECONDS_PER_HOUR = 3600;

const watchers = kit.createWatcherList(TAG, debug);
const changes = createChangeCoalescer();
const baseline = createBaselineCache({ prefix: TAG, tag: TAG, debug });
const progress = kit.createProgressFollower({ tag: TAG, debug });
const pendingPaths = new Set();
let playtimePending = false;
// Seconds of play last read per game, to tell which game a rewritten play time file is about.
const lastPlaytime = new Map();
let settleTimer = null;
// The baseline each game was last diffed against: another one means the emulator's player changed.
const followedBaseline = new Map();
// Folders awaited for an emulator not installed yet, each watched once for every target waiting on it.
const awaiting = new Map();

// One baseline per set of profiles followed, so another player's unlocks are never announced as new.
function baselineKey(titleId, keys = []) {
  const title = `title_${String(titleId).toUpperCase()}`;
  return keys.length > 0 ? `${title}_${crypto.createHash('sha1').update(keys.join('|')).digest('hex').slice(0, 10)}` : title;
}

const playtimeTargets = (def) => def.achievements.filter((a) => a.rule && a.rule.type === 'playtime_hours').map((a) => Number(a.rule.target) * SECONDS_PER_HOUR);
const hasPlaylogRules = (def) => def.achievements.some((a) => a.rule && Object.hasOwn(rules.PLAYLOG_VALUES, a.rule.type));

// The emulators' games with a list, from the app's copy of the lists.
function discover(configFile = kit.userDirFile()) {
  return switchEmu.scan({ extraDirs: kit.watchedFolders(configFile) });
}

function rememberPlaytime(record) {
  const def = switchEmu.listOf(record.data.titleId);
  if (def && playtimeTargets(def).length > 0) lastPlaytime.set(record.data.titleId, saves.playtimeSeconds(record.data.titleId, record.data.emulators));
}

function seed(record) {
  const followed = switchEmu.followedOf(record.data);
  const key = baselineKey(record.data.titleId, followed.keys);
  if (!baseline.load(key)) {
    const state = switchEmu.currentState(record.data, followed);
    if (state) baseline.save(key, [...state.kept.keys()]);
  } else playlog.observe(record.data.titleId, record.data.emulators);
  progress.seed(key, () => {
    const state = switchEmu.currentState(record.data, followed, { keep: false });
    return state && switchEmu.countersOf(state);
  });
  followedBaseline.set(record.data.titleId, key);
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

const schemaOf = (def) => ({
  name: def.name,
  achievement: { list: def.achievements.map(({ id, name, desc }) => ({ name: id, displayName: name, description: desc || '' })) },
});

// Scores one game again and announces what it earned since its baseline.
async function handleRecord(record, ctx) {
  try {
    const titleId = record.data.titleId;
    const followed = switchEmu.followedOf(record.data);
    const key = baselineKey(titleId, followed.keys);
    const cache = baseline.load(key);
    const known = Boolean(cache) && Array.isArray(cache.unlocked);
    // Another profile took over the game, or it was reset from the library: what was kept before this save is its baseline.
    const switched = !known && followedBaseline.has(titleId) && followedBaseline.get(titleId) !== key;
    const reset = known && cache.reset === true;
    const before = switched || reset ? [...rules.keptUnlocks(titleId, followed.keys).keys()] : [];
    const state = switchEmu.currentState(record.data, followed);
    if (!state) return;
    const previous = new Set(known && !reset ? cache.unlocked.map(String) : before);
    const fresh = [...state.kept].filter(([id]) => !previous.has(id)).sort((a, b) => a[1] - b[1]);
    // A game first seen with many unlocks is a save copied in, not played: baselined, not announced.
    // A profile with nothing kept yet is the same case: an old save of its own, not new play.
    // So is a game first seen after its list arrived whose save was not written since the start.
    const told = known || (switched && before.length > 0);
    const played = state.kept.size <= kit.COPIED_IN_UNLOCKS && kit.writtenThisSession(record.data.saveDirs);
    if (told || played) await announce(state, fresh, ctx);
    baseline.save(key, [...state.kept.keys()]);
    followedBaseline.set(titleId, key);
    await progress.follow(ctx, {
      key,
      counters: switchEmu.countersOf(state),
      event: { source: switchEmu.SOURCE, appid: switchEmu.appidOf(state.def.title_id) },
      readSchema: async () => schemaOf(state.def),
      quiet: !(told || played),
    });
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

// A launch or a new day the emulator's play record shows, for a game with launch or day rules.
function playlogMoved(record) {
  const def = switchEmu.listOf(record.data.titleId);
  return Boolean(def) && hasPlaylogRules(def) && playlog.observe(record.data.titleId, record.data.emulators);
}

/*
  Whether a change is this game's: one of its saves written (or a folder above them that just
  appeared), its play time past an hour mark, or a launch or a day played.
*/
function touches(record, keys, playtimeChanged) {
  const dirs = record.data.saveDirs.flatMap(dirKeys);
  if (keys.some((key) => dirs.some((dir) => within(key, dir) || within(dir, key)))) return true;
  if (!playtimeChanged) return false;
  const crossed = crossedHourMark(record);
  return playlogMoved(record) || crossed;
}

async function flush(paths, playtimeChanged, ctx) {
  const keys = paths.map((changed) => pathKey(changed));
  let records = [];
  try {
    records = await kit.findGames('switchEmuWatch', 'discover', () => discover());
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

// `late`: the folder appeared after watching began, so what it already holds is read at once.
function watchTarget(target, ctx, late) {
  const watcher = watchers.open(target.dir, { recursive: true }, (evt, changed) => {
    if (changed && target.accept(path.basename(String(changed)))) queue(changed, target.playtime, ctx);
  });
  if (!watcher) return;
  debug.log(`[${TAG}] watching '${target.dir}'${late ? ' (appeared)' : ''}`);
  if (late) queue(target.dir, target.playtime, ctx);
}

function attachTarget(target, ctx, late = false) {
  const resolved = kit.resolveWatchTarget(target.dir);
  if (resolved.ready) return watchTarget(target, ctx, late);
  if (!resolved.watchDir) return;
  const key = pathKey(path.join(resolved.watchDir, resolved.nextExpected));
  const retry = () => attachTarget(target, ctx, true);
  if (awaiting.has(key)) return awaiting.get(key).push(retry);
  awaiting.set(key, [retry]);
  kit.awaitSegment(watchers, resolved, () => {
    const waiting = awaiting.get(key) || [];
    awaiting.delete(key);
    for (const next of waiting) next();
  });
}

// The emulators found, and every usual place one is not installed yet, each folder once.
function emulatorsToWatch(found) {
  const seen = new Set();
  const out = [];
  for (const emulator of [...found, ...saves.standardRoots({ nativeOnly: true })]) {
    const key = `${emulator.family}\n${pathKey(emulator.dir)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(emulator);
  }
  return out;
}

const findEmulators = () => saves.findEmulators(kit.watchedFolders());

module.exports.start = async (ctx) => {
  module.exports.stop();
  if (!kit.canStart(ctx, 'switchEmu')) return;
  let emulators;
  let records;
  try {
    emulators = await kit.findGames('switchEmuWatch', 'emulators', findEmulators);
    records = await kit.findGames('switchEmuWatch', 'discover', () => discover());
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
  for (const emulator of emulatorsToWatch(emulators)) for (const target of watchTargets(emulator)) attachTarget(target, ctx);
};

module.exports.stop = () => {
  if (settleTimer) clearTimeout(settleTimer);
  settleTimer = null;
  pendingPaths.clear();
  playtimePending = false;
  lastPlaytime.clear();
  followedBaseline.clear();
  awaiting.clear();
  changes.clear();
  watchers.closeAll();
};

module.exports._internal = { discover, emulators: findEmulators, seed, handleRecord, flush, baselineKey };

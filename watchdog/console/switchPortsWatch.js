'use strict';

/*
  Notifies on TrophyNX's achievements for Switch games recompiled for PC (app/parser/switchPorts.js):
  a port's save folder is watched and the game scored again once a save is written. What a game
  holds when watching begins is a silent baseline. A port showing its own achievements is left to
  recompPortsWatch.js or recompLauncherWatch.js, which stay silent while TrophyNX's list is shown:
  the choice is read again at each save. Launches and hours count at the next save, as AW keeps them.
*/

const fs = require('fs');
const path = require('path');
const debug = require('../util/log.js');
const playedOf = require('../playtime/played.js');
const { createBaselineCache } = require('../util/baselineCache.js');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const { longPath } = require('../util/longPath.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const kit = require('./watcherKit.js');

const switchPorts = require(sharedAppModulePath('parser/switchPorts.js'));
const switchEmu = require(sharedAppModulePath('parser/switchEmu.js'));
const rules = require(sharedAppModulePath('parser/switchEmuRules.js'));
const recompPorts = require(sharedAppModulePath('parser/recompPorts.js'));
const recompAchievements = require(sharedAppModulePath('parser/recompAchievements.js'));
const { canBeSave } = require(sharedAppModulePath('parser/switchPortSaves.js'));
const { pathKey } = require(sharedAppModulePath('util/winHosts.js'));

const TAG = 'switchports';
// A port writes a save as several files, some through a folder it then renames: read once that is over.
const SETTLE_MS = 1500;

const watchers = kit.createWatcherList(TAG, debug);
const changes = createChangeCoalescer();
const baseline = createBaselineCache({ prefix: TAG, tag: TAG, debug });
const progress = kit.createProgressFollower({ tag: TAG, debug });
const settling = new Map();
// appid -> the keys of the folders already followed or awaited for it.
const followed = new Map();
let session = null;

// Every Switch port with a TrophyNX list, as the library shows it.
function discover() {
  const found = new Map();
  const add = (entries) => entries.forEach((entry) => found.has(entry.appid) || found.set(entry.appid, entry));
  for (const dir of kit.portWatchFolders()) {
    try {
      add(recompPorts.scan(dir));
    } catch (err) {
      debug.warn(`[${TAG}] discovery failed under "${dir}": ${err}`);
    }
  }
  add(recompPorts.knownEntries());
  const launched = recompAchievements.scan();
  const ports = switchPorts.withoutLaunchedPorts([...found.values()], launched);
  const cards = [...ports, ...recompAchievements.withoutNativeDuplicates(launched, ports)];
  return switchPorts.attach(cards, { log: (line) => debug.warn(line) }).filter((record) => record.data.trophynx);
}

const findRecords = () => kit.findGames('switchPortsWatch', 'discover', () => discover());

function nameOf(record) {
  const port = recompPorts.portById(record.data.port);
  return port ? port.title : record.data.name || record.appid;
}

const eventOf = (record) => ({ source: record.source, appid: record.appid });

function schemaOf(record, state) {
  const list = state.def.achievements.map((entry) => ({ ...switchEmu.listEntry(entry), grade: rules.tierOf(entry) }));
  return { name: nameOf(record), achievement: { list } };
}

const announce = (record, state, fresh, ctx) =>
  kit.announceUnlocks(ctx, {
    tag: TAG,
    debug,
    readSchema: async () => schemaOf(record, state),
    event: eventOf(record),
    details: (described) => ({ trophyGrade: described.grade }),
    unlocked: [...state.kept.keys()],
    fresh,
  });

// While a port shows its own list, TrophyNX's only moves the baseline: picked later, it replays nothing.
function advanceSilently(record, played) {
  const state = switchPorts.currentState(record, played, { keep: false });
  if (!state) return;
  const met = [...state.scores].filter(([, result]) => result.met).map(([id]) => id);
  baseline.save(record.appid, [...new Set([...state.kept.keys(), ...met])]);
}

async function seed(record) {
  const played = await playedOf(record.appid);
  if (!switchPorts.isActive(record)) advanceSilently(record, played);
  else if (!baseline.load(record.appid)) {
    const state = switchPorts.currentState(record, played);
    if (state) baseline.save(record.appid, [...state.kept.keys()]);
  }
  progress.seed(record.appid, () => {
    const state = switchPorts.currentState(record, played, { keep: false });
    return state && switchEmu.countersOf(state);
  });
}

// Scores one port again and announces what it earned since its baseline.
async function handleRecord(record, ctx) {
  try {
    const counted = await playedOf(record.appid);
    if (!switchPorts.isActive(record)) {
      advanceSilently(record, counted);
      return;
    }
    const known = baseline.load(record.appid);
    // Reset from the library: what the save still proved was kept again, silently, by the scan after it.
    const before = known && known.reset ? [...switchPorts.keptUnlocks(record.appid).keys()] : (known && known.unlocked) || [];
    const state = switchPorts.currentState(record, counted);
    if (!state) return;
    const previous = new Set(before.map(String));
    const fresh = [...state.kept].filter(([id]) => !previous.has(id)).sort((a, b) => a[1] - b[1]);
    // First seen with many unlocks, or with a save older than this session: copied in, not played.
    const played = state.kept.size <= kit.COPIED_IN_UNLOCKS && kit.writtenThisSession(record.data.trophynx.roots);
    const told = Boolean(known) || played;
    if (told && fresh.length > 0) await announce(record, state, fresh.map(([id, time]) => ({ id, time })), ctx);
    baseline.save(record.appid, [...state.kept.keys()]);
    await progress.follow(ctx, {
      key: record.appid,
      counters: switchEmu.countersOf(state),
      event: eventOf(record),
      readSchema: async () => schemaOf(record, state),
      quiet: !told,
    });
  } catch (err) {
    debug.warn(`[${TAG}] ${record.appid} could not be scored: ${err}`);
  }
}

function queue(record, ctx) {
  if (settling.has(record.appid) || !followed.has(record.appid)) return;
  const timer = setTimeout(() => {
    settling.delete(record.appid);
    changes.run(record.appid, () => handleRecord(record, ctx));
  }, SETTLE_MS);
  timer.unref();
  settling.set(record.appid, timer);
}

// One of the list's save files, or a folder that may hold them (renamed into place whole). A shader
// cache filling up beside the save is neither.
function isSave(record, dir, changed) {
  if (!canBeSave(dir, changed)) return false;
  const def = switchEmu.listOf(record.data.trophynx.titleId);
  return Boolean(def) && (rules.wanted(def, changed.replace(/\\/g, '/')) || kit.isDirectory(changed));
}

function watchFolder(record, dir, ctx, late) {
  // Changes are reported under the folder's real path, which a link or a short name spells otherwise.
  const real = longPath(dir);
  const watcher = watchers.open(dir, { recursive: true }, (evt, changed) => {
    if (changed && isSave(record, real, String(changed))) queue(record, ctx);
  });
  if (!watcher) return;
  debug.log(`[${TAG}] watching '${dir}'${late ? ' (appeared)' : ''} for ${record.appid}`);
  if (late) queue(record, ctx);
}

// A save folder that does not exist yet is awaited in the nearest one above it, a level at a time.
function attach(record, dir, ctx, late = false) {
  const target = kit.resolveWatchTarget(dir);
  if (target.ready) watchFolder(record, dir, ctx, late);
  else if (target.watchDir) kit.awaitSegment(watchers, target, () => attach(record, dir, ctx, true));
}

// The folders to follow: those that exist, the outer one of two nested, and those the port says it
// will create. With neither, every usual one is awaited.
function foldersToWatch({ roots, named }) {
  const known = [...roots.filter((dir) => fs.existsSync(dir)), ...named];
  const wanted = [...new Map((known.length > 0 ? known : roots).map((dir) => [pathKey(dir), dir]))];
  return wanted.filter(([key]) => !wanted.some(([other]) => other !== key && key.startsWith(other + path.sep))).map(([, dir]) => dir);
}

// A card gone since, whose save another card now reads (a port that gained its own list): only the new one speaks.
function dropReplaced(records) {
  const found = new Set(records.map((record) => record.appid));
  const read = new Set(records.flatMap((record) => record.data.trophynx.roots.map((dir) => pathKey(dir))));
  for (const [appid, folders] of followed) if (!found.has(appid) && [...folders].some((key) => read.has(key))) followed.delete(appid);
}

async function follow(records, ctx) {
  dropReplaced(records);
  for (const record of records) {
    const late = followed.has(record.appid);
    if (!late) {
      followed.set(record.appid, new Set());
      try {
        await seed(record);
      } catch (err) {
        debug.warn(`[${TAG}] baseline seed failed: ${err}`);
      }
      if (session !== ctx) return;
    }
    const watched = followed.get(record.appid);
    for (const dir of foldersToWatch(record.data.trophynx)) {
      const key = pathKey(dir);
      if ([...watched].some((other) => key === other || key.startsWith(other + path.sep))) continue;
      watched.add(key);
      attach(record, dir, ctx, late);
    }
  }
}

async function findAndFollow(ctx) {
  try {
    const records = await findRecords();
    if (session === ctx) await follow(records, ctx);
  } catch (err) {
    debug.warn(`[${TAG}] discovery failed: ${err}`);
  }
}

// Needs both switches: the ports' cards and TrophyNX's lists.
const switchedOn = (sources) => kit.sourceSwitchOn(sources, 'pcports') && kit.sourceSwitchOn(sources, 'switchEmu');

module.exports.start = async (ctx) => {
  module.exports.stop();
  if (!kit.canStart(ctx, switchedOn)) return;
  session = ctx;
  await findAndFollow(ctx);
};

// After a library scan: a port installed since is followed without a restart.
module.exports.rescan = async () => {
  if (session) await findAndFollow(session);
};

module.exports.stop = () => {
  session = null;
  for (const timer of settling.values()) clearTimeout(timer);
  settling.clear();
  followed.clear();
  changes.clear();
  watchers.closeAll();
};

module.exports._internal = { discover, seed, handleRecord, foldersToWatch, isSave };

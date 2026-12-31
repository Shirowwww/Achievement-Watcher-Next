'use strict';

/*
  Notifies on RecompLauncher's own achievements (Recomp Achievements): the launcher saves every
  unlock to achievements/store.json in its data folder first, writing a temporary file and renaming
  it over the old one. That folder is watched, one level, and read by the app's own parser so the
  library and the notifications agree. It appears with the launcher's first unlock or status
  answer: its nearest existing parent is watched until then. File events, no polling.
*/

const path = require('path');
const moment = require('moment');
const debug = require('../util/log.js');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const { userDataDir } = require('../util/userData.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const kit = require('./watcherKit.js');
const { isDirectory } = kit;
const { pathKey } = require(sharedAppModulePath('util/winHosts.js'));

const recomp = require(sharedAppModulePath('parser/recompAchievements.js'));
const recompLauncher = require(sharedAppModulePath('util/recompLauncher.js'));
const x360 = require(sharedAppModulePath('parser/x360Recomp.js'));
const ps3 = require(sharedAppModulePath('parser/ps3Recomp.js'));
const ps4 = require(sharedAppModulePath('parser/ps4Recomp.js'));
const ps5 = require(sharedAppModulePath('parser/ps5Recomp.js'));
const recompPorts = require(sharedAppModulePath('parser/recompPorts.js'));
const switchPorts = require(sharedAppModulePath('parser/switchPorts.js'));
const { trophyGradeOf } = require(sharedAppModulePath('parser/trophyGrade.js'));

// The pictures the app cached; the Watchdog only reads them, it never fetches.
recomp.setDataRoot(userDataDir());

// The data folder itself, then the folder it is created in.
const MAX_PARENT_LEVELS = 2;
const SOURCE_SWITCH = 'pcports';

const watchers = kit.createWatcherList('recomplauncher', debug);
let lifecycle = 0;
// appid -> Set of achievement ids already unlocked.
const baselines = new Map();
// install root -> the records the console readers make of it.
const nativeRoots = new Map();
const changes = createChangeCoalescer();

// The library's defaults: the PS4 reader runs only once switched on, the others until switched off.
const switchOn = (sources, key, fallback) => (sources[key] === undefined ? fallback : sources[key] !== false && String(sources[key]) !== '0');

// A port without achievements of its own leaves RecompLauncher's card in place.
const portsWithList = { scan: (root) => recompPorts.scan(root).filter((entry) => recompPorts.hasOwnList(entry.data)) };

// The records the console readers would make of one install, under the switches the user has on.
function nativeRecordsAt(root, sources) {
  const on = (key, fallback) => switchOn(sources, key, fallback);
  const readers = [
    [x360.isEnabled(sources), x360],
    [on('ps3recomp', true), ps3],
    [on('ps4recomp', false), ps4],
    [on('ps5recomp', true), ps5],
    [on('pcports', true), portsWithList],
  ];
  const records = [];
  for (const [enabled, reader] of readers) {
    if (!enabled) continue;
    try {
      records.push(...reader.scan(root));
    } catch (err) {
      debug.warn(`[recomplauncher] '${root}' could not be checked for its console reader: ${err}`);
    }
  }
  return records;
}

// The library's rule: a recomp a console reader already reads keeps that source (recompAchievements.js).
function keptRecords(records, sources) {
  const known = [];
  for (const record of records) {
    const root = record.data.installRoot;
    if (!root) continue;
    if (!nativeRoots.has(pathKey(root))) nativeRoots.set(pathKey(root), nativeRecordsAt(root, sources));
    known.push(...nativeRoots.get(pathKey(root)));
  }
  return recomp.withoutNativeDuplicates(records, known);
}

function discover(dataDir, sources) {
  try {
    return switchPorts.attach(keptRecords(recomp.gamesIn(dataDir), sources), { enabled: switchOn(sources, 'switchEmu', true) });
  } catch (err) {
    debug.warn(`[recomplauncher] '${dataDir}' could not be read: ${err}`);
    return [];
  }
}

function payloadFor(record, schema, described, time, delay) {
  return {
    source: recomp.SOURCE,
    appid: record.appid,
    gameDisplayName: schema.name || record.appid,
    achievementName: String(described.name),
    achievementDisplayName: described.displayName,
    achievementDescription: described.description,
    trophyGrade: trophyGradeOf(described.type),
    icon: kit.existingIcon(described),
    ...kit.gameArt(schema),
    time: time || moment().unix(),
    delay,
  };
}

// False when the list could not be read: the unlocks stay unannounced for the next change.
async function announce(record, fresh, ctx) {
  let schema;
  try {
    schema = await recomp.getGameData(record.data);
  } catch (err) {
    debug.warn(`[recomplauncher] cannot read the achievement list of ${record.appid}: ${err}`);
    return false;
  }
  // An installed port with no list yet: its unlocks wait for the list to be named.
  if (schema.achievement.list.length === 0) return false;
  const byId = new Map(schema.achievement.list.map((entry) => [String(entry.name), entry]));
  let delay = 0;
  for (const [id, time] of fresh) {
    const described = byId.get(String(id));
    if (!described) continue;
    debug.log(`[recomplauncher] Unlocked: ${schema.name} - ${described.displayName}`);
    await ctx.notify(payloadFor(record, schema, described, time, delay), kit.unlockToastOptions(ctx));
    delay += 1;
  }
  return true;
}

/*
  Announces what store.json holds now and was not seen. An unlock the game had before the launcher
  connected ("earlier") joins the baseline silently, as the launcher shows no popup for it either.
*/
async function handleRecord(record, dataDir, ctx) {
  const unlocked = recomp.readUnlocks(record.data);
  const live = recomp.readUnlocks(record.data, { live: true });
  const previous = baselines.get(record.appid) || new Set();
  const fresh = [...live].filter(([id]) => !previous.has(id));
  // A game discovered after the start whose store was not written since holds old unlocks only.
  const unseededOld = !baselines.has(record.appid) && !kit.writtenThisSession([recomp.storeFile(dataDir)]);
  const copiedIn = (previous.size === 0 && fresh.length > kit.COPIED_IN_UNLOCKS) || unseededOld;
  // A Switch port showing TrophyNX's list is announced by switchPortsWatch.js.
  const silent = copiedIn || switchPorts.isActive(record);
  if (fresh.length > 0 && !silent && !(await announce(record, fresh, ctx))) return;
  baselines.set(record.appid, new Set(unlocked.keys()));
}

async function handleChange(dataDir, ctx) {
  for (const record of discover(dataDir, ctx.options.achievement_source || {})) {
    try {
      await handleRecord(record, dataDir, ctx);
    } catch (err) {
      debug.warn(`[recomplauncher] handleChange failed for ${record.appid}: ${err}`);
    }
  }
}

// What is already unlocked at start is recorded silently, so nothing is replayed on launch.
function seedBaselines(dataDir, sources) {
  for (const record of discover(dataDir, sources)) baselines.set(record.appid, new Set(recomp.readUnlocks(record.data).keys()));
}

/*
  The achievements folder when it exists; else its nearest parent, re-attached one level closer each
  time a level appears. The store is read as soon as the folder itself does.
*/
function attach(dataDir, ctx) {
  const dir = path.join(dataDir, recomp.ACH_DIR);
  const check = () => changes.run(pathKey(dataDir), () => handleChange(dataDir, ctx));
  if (isDirectory(dir)) {
    const watcher = watchers.open(dir, { recursive: false }, (evt, name) => {
      if (!name || recomp.isStoreName(name)) check();
    });
    if (watcher) debug.log(`[recomplauncher] watching '${dir}'`);
    return;
  }
  const parent = kit.nearestExistingParent(dir, MAX_PARENT_LEVELS);
  if (!parent) return;
  const generation = lifecycle;
  const pending = watchers.open(parent, { recursive: false }, () => {
    if (generation !== lifecycle || (!isDirectory(dir) && kit.nearestExistingParent(dir, MAX_PARENT_LEVELS) === parent)) return;
    watchers.close(pending);
    attach(dataDir, ctx);
    if (isDirectory(dir)) check();
  });
  if (pending) debug.log(`[recomplauncher] waiting for '${dir}' from '${parent}'`);
}

// Tear down and restart from the current options. Gated by the PC ports source and the master notify switch.
module.exports.start = async (ctx) => {
  module.exports.stop();
  if (!kit.canStart(ctx, SOURCE_SWITCH)) return;
  const sources = ctx.options.achievement_source || {};
  const waited = new Set(recompLauncher.waitedDataFolders());
  for (const dataDir of recompLauncher.dataFolders()) {
    if (!waited.has(dataDir) && !isDirectory(dataDir)) continue;
    try {
      seedBaselines(dataDir, sources);
      attach(dataDir, ctx);
    } catch (err) {
      debug.warn(`[recomplauncher] failed to watch ${dataDir}: ${err}`);
    }
  }
};

module.exports.stop = () => {
  lifecycle += 1;
  changes.clear();
  watchers.closeAll();
  baselines.clear();
  nativeRoots.clear();
};

module.exports._internal = { discover, handleChange, seedBaselines, attach, baselines, watcherCount: () => watchers.size };

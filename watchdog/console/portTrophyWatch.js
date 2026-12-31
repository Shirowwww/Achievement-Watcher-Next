'use strict';

/*
  The watcher the recompiled PS3, PS4 and PS5 ports share: trophies read by the app's own parser, so
  the library and the notifications agree. An unlock folder that does not exist yet is waited for
  from its nearest existing parent. File events, no polling. Each console's file says what differs:
    tag, parser          its log tag and achievement_source key, and its parser
    file                 its own file in this folder, for util/discoveryHost.js
    groupsOf(records)    [{ records, folders: [{ dir, recursive }] }], the folders to watch
    onePerGame(records)  the record kept for each game, the first one found by default
    read(data)           { unlocked: Map(id -> time), unstable, silent }, the parser's readUnlocks by default
    settle(file)         waits until the file that changed is whole
    isProgress(name)     whether a change in a folder can be an unlock
    undescribed(record, id)  the log line for a trophy the list lacks, passed over silently without it
    recordsName, waitingFor(folders)  the wording of its log lines
*/

const path = require('path');
const debug = require('../util/log.js');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const kit = require('./watcherKit.js');
const { isDirectory } = kit;
const { trophyGradeOf, platinumFields } = require(sharedAppModulePath('parser/trophyGrade.js'));
const { pathKey } = require(sharedAppModulePath('util/winHosts.js'));

// A file caught mid-rewrite is read again a little later, a few times at most.
const UNSTABLE_RETRIES = 5;
// How far up a missing unlock folder is followed: its parent, then the folder the port runs in.
const MAX_PARENT_LEVELS = 3;

const nearestExisting = (dir) => kit.nearestExistingParent(dir, MAX_PARENT_LEVELS);

function firstPerGame(records) {
  const found = new Map();
  for (const record of records) if (!found.has(record.appid)) found.set(record.appid, record);
  return [...found.values()];
}

// One group per folder `dirsOf(data)` names, with the records whose unlocks are in it.
function groupByFolder(records, dirsOf) {
  const found = new Map();
  for (const record of records) {
    for (const dir of dirsOf(record.data)) {
      const key = pathKey(dir);
      if (!found.has(key)) found.set(key, { records: [], folders: [{ dir: path.resolve(dir), recursive: false }] });
      if (!found.get(key).records.includes(record)) found.get(key).records.push(record);
    }
  }
  return [...found.values()];
}

// False when the trophy list could not be read. `fresh`: [id, time] pairs.
function announceTrophies({ tag, parser, undescribed }, record, fresh, ctx) {
  return kit.announceUnlocks(ctx, {
    tag,
    debug,
    readSchema: () => parser.getGameData(record.data, ctx.options.achievement.lang),
    listName: `the trophy list of ${record.appid}`,
    nameless: record.appid,
    fresh: fresh.map(([id, time]) => ({ id, time })),
    event: { source: parser.SOURCE, appid: record.appid },
    details: (described, schema) => ({
      icon: kit.existingIcon(described),
      ...kit.gameArt(schema),
      trophyGrade: trophyGradeOf(described.type),
      ...platinumFields(described.type, ctx.options),
    }),
    attribution: () => kit.localized(ctx, 'trophy'),
    undescribed: undescribed && ((id) => undescribed(record, id)),
  });
}

// What each game had when last read, and the comparison that finds its new trophies.
function createTrophyReader(source) {
  const { tag, parser, read = parser.readUnlocks, settle = async () => {} } = source;
  const baselines = new Map();
  const changes = createChangeCoalescer();
  const retries = kit.createRetrier({ delayMs: 400, attempts: UNSTABLE_RETRIES });

  // Announces what the files hold now and was not seen; one being rewritten is read again shortly.
  async function handleChange(record, ctx, file = '', attempt = 0) {
    try {
      if (await kit.wentWithFolder(record.appid, file)) return;
      await settle(file);
      const { unlocked, unstable, silent } = read(record.data);
      if (unstable) {
        retries.later(attempt, (next) => changes.run(record.appid, () => handleChange(record, ctx, file, next)));
        return;
      }
      if (kit.startedOver(record.appid, file, baselines.get(record.appid), unlocked.keys())) baselines.set(record.appid, new Set());
      const previous = baselines.get(record.appid) || new Set();
      const fresh = [...unlocked].filter(([id]) => !previous.has(id) && !(silent instanceof Set && silent.has(id)));
      const copiedIn = previous.size === 0 && fresh.length > kit.COPIED_IN_UNLOCKS;
      // A list that could not be read leaves the unlocks unannounced for the next change.
      if (fresh.length > 0 && !copiedIn && !(await announceTrophies(source, record, fresh, ctx))) return;
      // A relock read from the file is kept: the runtime only rewrites what it holds in memory.
      baselines.set(record.appid, new Set(unlocked.keys()));
    } catch (err) {
      debug.warn(`[${tag}] handleChange failed for ${record.appid}: ${err}`);
    }
  }

  // What is already unlocked at start is recorded silently, so nothing is replayed on launch.
  function seedBaseline(record) {
    try {
      let seen = read(record.data);
      for (let attempt = 0; seen.unstable && attempt < UNSTABLE_RETRIES; attempt++) seen = read(record.data);
      baselines.set(record.appid, new Set(seen.unlocked.keys()));
    } catch (err) {
      debug.warn(`[${tag}] baseline seed failed for ${record.appid}: ${err}`);
      baselines.set(record.appid, new Set());
    }
  }

  return {
    handleChange,
    seedBaseline,
    seedOnce: (record) => baselines.has(record.appid) || seedBaseline(record),
    check(group, ctx, file) {
      for (const record of group.records) changes.run(record.appid, () => handleChange(record, ctx, file));
    },
    reset() {
      changes.clear();
      retries.cancel();
      baselines.clear();
    },
  };
}

// Watches a group's folders; those missing are followed one level closer each time a level appears.
function createFolderFollower({ tag, isProgress, recordsName = 'unlock files', waitingFor = ([folder]) => `'${folder.dir}'` }, check) {
  const watchers = kit.createWatcherList(tag, debug);
  let lifecycle = 0;

  function watchFolder(folder, group, ctx) {
    const watcher = watchers.open(folder.dir, { recursive: folder.recursive }, (evt, name) => {
      if (isProgress(name)) check(group, ctx, name || '');
    });
    if (watcher) debug.log(`[${tag}] watching the ${recordsName} in '${folder.dir}'`);
  }

  // One watcher per parent. The records are read as soon as a folder itself appears.
  function awaitFolders(parent, folders, group, ctx) {
    const generation = lifecycle;
    let waiting = folders;
    const pending = watchers.open(parent, { recursive: false }, () => {
      if (generation !== lifecycle) return;
      const moved = waiting.filter((folder) => isDirectory(folder.dir) || nearestExisting(folder.dir) !== parent);
      if (moved.length === 0) return;
      waiting = waiting.filter((folder) => !moved.includes(folder));
      if (waiting.length === 0) watchers.close(pending);
      attach(moved, group, ctx);
      if (moved.some((folder) => isDirectory(folder.dir))) check(group, ctx);
    });
    if (pending) debug.log(`[${tag}] waiting for ${waitingFor(folders)} from '${parent}'`);
  }

  function attach(folders, group, ctx) {
    const waiting = new Map();
    for (const folder of folders) {
      if (isDirectory(folder.dir)) {
        watchFolder(folder, group, ctx);
        continue;
      }
      const parent = nearestExisting(folder.dir);
      if (parent) waiting.set(parent, [...(waiting.get(parent) || []), folder]);
      else debug.log(`[${tag}] '${folder.dir}' and its parents are missing, not watched`);
    }
    for (const [parent, list] of waiting) awaitFolders(parent, list, group, ctx);
  }

  return {
    attach,
    count: () => watchers.size,
    stop() {
      lifecycle += 1;
      watchers.closeAll();
    },
  };
}

function createPortTrophyWatch(source) {
  const { tag, file, parser, groupsOf, onePerGame = firstPerGame } = source;
  const reader = createTrophyReader(source);
  const follower = createFolderFollower(source, reader.check);

  // One record per game across the user's folders and the ports in game libraries.
  function discover(configFile = kit.userDirFile()) {
    const scanned = [];
    for (const dir of kit.portWatchFolders(configFile)) {
      try {
        scanned.push(...parser.scan(dir));
      } catch (err) {
        debug.warn(`[${tag}] discovery failed under "${dir}": ${err}`);
      }
    }
    return onePerGame(scanned);
  }

  function stop() {
    follower.stop();
    reader.reset();
  }

  // Tear down and restart from the current options. Gated by the source's own switch and the master notify switch.
  async function start(ctx) {
    stop();
    if (!kit.canStart(ctx, tag)) return;
    for (const group of groupsOf(await kit.findGames(file, 'discover', () => discover()))) {
      try {
        group.records.forEach(reader.seedOnce);
        follower.attach(group.folders, group, ctx);
      } catch (err) {
        debug.warn(`[${tag}] failed to watch ${group.folders.map((folder) => folder.dir).join(', ')}: ${err}`);
      }
    }
  }

  const { handleChange, seedBaseline } = reader;
  return { start, stop, _internal: { discover, groupsOf, handleChange, seedBaseline, watchedFolders: kit.watchedFolders, watcherCount: follower.count } };
}

module.exports = { createPortTrophyWatch, groupByFolder, announceTrophies };

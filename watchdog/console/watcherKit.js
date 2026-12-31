'use strict';

/*
  What every live watcher in this folder does the same way: the start gate, the notification
  options, the user's folders, the list of open watches and the waits for a folder that does not
  exist yet. Each watcher keeps its own file and says only what is specific to its source; a fix
  made here reaches all of them instead of the one it was written in.
*/

const fs = require('fs');
const path = require('path');
const moment = require('moment');
const watch = require('../util/nodeWatch.js');
const { longPath } = require('../util/longPath.js');
const { guardWatcher } = require('../util/watchGuard.js');
const waitForFileStable = require('../util/waitForFileStable.js');
const { catchUpFiles } = require('../util/rootCatchUp.js');
const { answering } = require('../util/folderReach.js');
const { find: findGames } = require('../util/discoveryHost.js');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const { iconPathOf } = require('../util/iconPath.js');
const { completionOf } = require('../util/completionPopup.js');
const { createProgressTracker } = require('../util/watcherProgress.js');
const { notifyOptions } = require('../notification/notifyOptions.js');
const notifyStrings = require('../util/notifyStrings.js');
const { userDataDir } = require('../util/userData.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { isDirectory } = require(sharedAppModulePath('util/fsProbe.js'));
const userDirEntries = require(sharedAppModulePath('parser/userDirEntries.js'));
const portFinder = require(sharedAppModulePath('parser/portFinder.js'));
const portLaunchers = require(sharedAppModulePath('util/portLaunchers.js'));

// A save, profile or unlock file first seen with more unlocks than this was copied in, not played.
const COPIED_IN_UNLOCKS = 10;
// How long a removed unlock file must stay gone to count as a reset, not a delete-then-create.
const RESET_CONFIRM_MS = 1000;
const DUPLICATE_UNLOCK_MS = 15000;
const WHOLE_FILE_ATTEMPTS = 3;
// How often a watched folder that disappeared is looked for again.
const LOST_FOLDER_POLL_MS = 3000;
// How often the games of a source are listed again: a game's files are created the first time it is
// played. Slower on Linux, where every Wine prefix is listed.
const NEW_GAME_POLL_MS = process.platform === 'win32' ? 15 * 1000 : 60 * 1000;
// When this Watchdog began watching, less what a coarse file system may round a write time down by.
const SESSION_SLACK_MS = 2000;
const SESSION_START_MS = Date.now() - SESSION_SLACK_MS;
// How deep and how wide a save folder is looked through for a file written this session.
const SESSION_SCAN_DEPTH = 6;
const SESSION_SCAN_ENTRIES = 2000;

const userDirFile = () => userDirEntries.userDirFile(userDataDir());

// A switch is a boolean and a level is 0, 1 or 2 (a string when read back from options.ini): off is false or 0.
function sourceSwitchOn(sources, key) {
  const value = sources ? sources[key] : undefined;
  return value !== false && String(value) !== '0';
}

// `sourceSwitch` is the achievement_source key, or a function of achievement_source for a source with its own rule.
function canStart(ctx, sourceSwitch) {
  if (!ctx || !ctx.options) return false;
  const sources = ctx.options.achievement_source || {};
  const on = typeof sourceSwitch === 'function' ? sourceSwitch(sources) : sourceSwitchOn(sources, sourceSwitch);
  if (!on) return false;
  if (ctx.options.notification && ctx.options.notification.notify === false) return false;
  return typeof ctx.notify === 'function';
}

// A string from the Watchdog's locale mirror: 'achievement', 'trophy', 'eaAchievement'.
function localized(ctx, key) {
  return notifyStrings.forLang(ctx.options.achievement.lang)[key];
}

// Xbox titles show what an achievement is worth, the generic word when it is worth nothing.
function gamerscoreAttribution(ctx, gamerscore) {
  return gamerscore > 0 ? `${gamerscore} G` : localized(ctx, 'achievement');
}

function iconPrefetch(ctx) {
  return ctx.options.notification_advanced ? ctx.options.notification_advanced.iconPrefetch : true;
}

// The second argument of ctx.notify. `prefetch` stays false for icons that are already local files.
function unlockToastOptions(ctx, { attribution = localized(ctx, 'achievement'), prefetch = false, imageIntegration = '0' } = {}) {
  const toastId = typeof ctx.getToastID === 'function' ? ctx.getToastID() : undefined;
  return notifyOptions(ctx.options, { toastId, attribution, prefetch, imageIntegration });
}

// An unlock's own icon when the parser extracted it to a file that is there.
function existingIcon(described) {
  const icon = iconPathOf(described);
  return icon && fs.existsSync(icon) ? icon : undefined;
}

// The game's own square icon and key art, for presets that paint the game beside the unlock.
function gameArt(schema) {
  const img = schema && schema.img;
  return { gameIcon: iconPathOf(img) || undefined, image: iconPathOf({ icon: img && img.header }) || undefined };
}

/*
  Announces `fresh` ({ id, time }) one after the other, described by the list `readSchema` gives.
  False when that list could not be read: the caller keeps its baseline, so the next change retries.
  `event`: what every unlock of the source carries. `details(described, schema)`: what an entry adds.
  `unlocked`: every id the game holds, for the 100% popup. `undescribed(id)`: the log line for an id
  the list lacks, passed over silently without it.
*/
async function announceUnlocks(ctx, source) {
  const { tag, debug, readSchema, listName = 'the achievement list', nameless = '', where = '' } = source;
  let schema;
  try {
    schema = await readSchema();
  } catch (err) {
    debug.warn(`[${tag}] cannot read ${listName}: ${err}`);
    return false;
  }
  const byId = new Map(schema.achievement.list.map((entry) => [String(entry.name), entry]));
  const gameName = schema.name || nameless;
  const event = { ...source.event, gameDisplayName: gameName };
  if (source.unlocked) event.completion = completionOf([...byId.values()], source.unlocked);
  let delay = 0;
  for (const { id, time } of source.fresh) {
    const described = byId.get(String(id));
    if (!described) {
      if (source.undescribed) debug.warn(`[${tag}] ${source.undescribed(id)}`);
      continue;
    }
    debug.log(`[${tag}] Unlocked${where}: ${gameName} - ${described.displayName}`);
    await ctx.notify(
      {
        ...event,
        achievementName: String(id),
        achievementDisplayName: described.displayName,
        achievementDescription: described.description,
        icon: iconPathOf(described) || undefined,
        time: time || moment().unix(),
        delay,
        ...(source.details ? source.details(described, schema) : {}),
      },
      unlockToastOptions(ctx, source.attribution ? { attribution: source.attribution(described) } : {})
    );
    delay += 1;
  }
  return true;
}

/*
  The counters of a watcher's games, `{ id, current, max }` for what is still locked. `seed` reads what a
  game holds when watching begins, once: a settings reload keeps what is known. `follow` announces what
  went up since, but for a save copied in (`quiet`). Counters that could not be read are null.
*/
function createProgressFollower({ tag, debug }) {
  const tracker = createProgressTracker();
  return {
    seed(key, read) {
      const counters = tracker.knows(key) ? null : read();
      if (counters) tracker.moved(key, counters);
    },
    async follow(ctx, { key, counters, event, readSchema, quiet = false }) {
      const moved = counters ? tracker.moved(key, counters) : [];
      if (quiet || moved.length === 0 || typeof ctx.notifyProgress !== 'function') return;
      try {
        await ctx.notifyProgress(event, moved, readSchema);
      } catch (err) {
        debug.warn(`[${tag}] progress not announced: ${err}`);
      }
    },
  };
}

// The folders of Settings > Folders that are on, read as the library and the monitor read them.
function watchedFolders(configFile = userDirFile()) {
  return userDirEntries
    .readUserDirEntries(configFile)
    .filter((entry) => entry.enabled)
    .map((entry) => entry.path);
}

// The game libraries of Settings that are on: cfg/librarydirs.db beside the folder list, as the app writes it.
function libraryFolders(configFile = userDirFile()) {
  try {
    const entries = JSON.parse(fs.readFileSync(path.join(path.dirname(configFile), 'librarydirs.db'), 'utf8'));
    if (!Array.isArray(entries)) return [];
    return entries
      .map((entry) => (typeof entry === 'string' ? { path: entry, enabled: true } : entry || {}))
      .filter((entry) => entry.enabled !== false && typeof entry.path === 'string' && entry.path.trim())
      .map((entry) => entry.path.trim());
  } catch {
    return [];
  }
}

const listing = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
};

const everyFolder = () => true;

// Which of the user's folders answer now, as a filter: one on a NAS that is off would hold the Watchdog.
async function reachableFolders(configFile = userDirFile()) {
  const up = await answering([...watchedFolders(configFile), ...libraryFolders(configFile)]);
  // The list itself too, for a discovery run in its own process (util/discoveryHost.js).
  return Object.assign((dir) => up.has(dir), { folders: [...up] });
}

/*
  Where the recompiled-port watchers look: the Folders, then the ports set straight in a game
  library, which the library reads at every scan too (portFinder.js), each game folder listed once.
*/
function portWatchFolders(configFile = userDirFile(), reachable = everyFolder) {
  const watched = watchedFolders(configFile).filter(reachable);
  const launcherInstalls = portLaunchers.installFolders({ near: watched }).filter((dir) => !portFinder.isUnder(dir, watched));
  return [...watched, ...portFinder.libraryPorts(libraryFolders(configFile).filter(reachable), listing, (dir) => portFinder.isUnder(dir, watched)), ...launcherInstalls];
}

// A runtime can rewrite one file several times per unlock; the baseline diff blocks true re-toasts,
// this covers the burst while the baseline write races the next event.
function createDuplicateGuard(windowMs = DUPLICATE_UNLOCK_MS) {
  const recent = new Map();
  return (scope, id) => {
    const key = `${scope}:${id}`;
    const now = Date.now();
    for (const [seen, at] of recent) if (now - at > windowMs) recent.delete(seen);
    const last = recent.get(key);
    recent.set(key, now);
    return last != null && now - last < windowMs;
  };
}

function closeQuietly(watcher) {
  try {
    watcher.close();
  } catch {
    /* already closed */
  }
}

/*
  The watches one watcher holds. `open` guards the watch (an 'error' event would otherwise kill the
  Watchdog) and logs a watch that cannot start under the watcher's tag; it returns null then. A
  folder that disappears is followed again once back, under the watch the caller already holds.
*/
function createWatcherList(tag, debug) {
  let list = [];
  // The caller's watch -> the one that replaced it, or the wait for its folder.
  const reopened = new Map();
  const closeAny = (watcher) => {
    closeQuietly(watcher);
    const later = reopened.get(watcher);
    if (later) later.close();
    reopened.delete(watcher);
  };
  const guarded = (dir, options, onEvent) => guardWatcher(watch(longPath(dir), options, onEvent), `'${dir}'`, debug);

  function followAgain(owner, dir, options, onEvent) {
    if (!list.includes(owner)) return;
    debug.warn(`[${tag}] '${dir}' disappeared, waiting for it to come back`);
    const lostAt = Date.now();
    let closed = false;
    const timer = setInterval(async () => {
      if (!(await answering([dir])).has(dir) || closed || !isDirectory(dir)) return;
      closed = true;
      clearInterval(timer);
      try {
        const watcher = guarded(dir, options, onEvent);
        reopened.set(owner, watcher);
        watcher.on('lost', () => followAgain(owner, dir, options, onEvent));
        for (const file of catchUpFiles(dir, options, lostAt)) onEvent('update', file);
      } catch (err) {
        debug.warn(`[${tag}] failed to watch '${dir}' again: ${err}`);
      }
    }, LOST_FOLDER_POLL_MS);
    timer.unref();
    const close = () => {
      closed = true;
      clearInterval(timer);
    };
    reopened.set(owner, { close });
  }

  return {
    open(dir, options, onEvent) {
      try {
        const watcher = guarded(dir, options, onEvent);
        watcher.on('lost', () => followAgain(watcher, dir, options, onEvent));
        list.push(watcher);
        return watcher;
      } catch (err) {
        debug.warn(`[${tag}] failed to watch '${dir}': ${err}`);
        return null;
      }
    },
    includes: (watcher) => list.includes(watcher),
    close(watcher) {
      closeAny(watcher);
      list = list.filter((entry) => entry !== watcher);
    },
    closeAll() {
      for (const watcher of list) closeAny(watcher);
      list = [];
    },
    get size() {
      return list.length;
    },
  };
}

// Pure: the folder is there, or the nearest folder above it that is and the segment it must grow next.
function resolveWatchTarget(dir) {
  if (isDirectory(dir)) return { ready: true, dir };
  let probe = dir;
  const missing = [];
  while (probe && !isDirectory(probe)) {
    missing.unshift(path.basename(probe));
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  return isDirectory(probe) ? { ready: false, watchDir: probe, nextExpected: missing[0] } : { ready: false, watchDir: '', nextExpected: '' };
}

// The nearest existing parent of `dir`, at most `levels` up; '' when none is.
function nearestExistingParent(dir, levels) {
  let current = path.dirname(dir);
  for (let level = 0; level < levels; level++, current = path.dirname(current)) {
    if (isDirectory(current)) return current;
  }
  return '';
}

/*
  Watches target.watchDir, one level only, until target.nextExpected appears there, then closes and
  calls `onAppear` (which resolves again from the top). node-watch listens from 'ready' on, a tick
  later on Linux, so a segment created before that is caught there.
*/
function awaitSegment(watchers, target, onAppear) {
  const expected = String(target.nextExpected || '').toLowerCase();
  const advance = () => {
    if (!watchers.includes(watcher) || !fs.existsSync(path.join(target.watchDir, target.nextExpected))) return;
    watchers.close(watcher);
    onAppear();
  };
  const watcher = watchers.open(target.watchDir, { recursive: false }, (evt, name) => {
    if (path.basename(String(name || '')).toLowerCase() === expected) advance();
  });
  if (watcher) watcher.on('ready', advance);
  return watcher;
}

/*
  The watcher of the one game a mod patches (MarkerPatch, MadnessPatch): its install found in the Folders,
  else where Steam put it, its own ini switch, and the folder its unlocks are written in, waited for until
  the game creates it. The reader says how: `folders()` lists those folders, one per host (each Wine
  prefix on Linux), `seed(game)` takes what is already earned, `follow(dir)` opens the watch.
*/
function createPatchedGameWatcher({ tag, debug, parser, folders, seed, follow }) {
  const watchers = createWatcherList(tag, debug);
  const changes = createChangeCoalescer();
  // What is being watched, null when stopped: read by the changes that end after a stop.
  const session = { game: null, ctx: null };

  // There is only one title, so the first watched folder that carries it wins; Steam's own install is
  // looked at last, so nobody has to add the folder.
  function discoverGame(configFile = userDirFile(), knownRoots = () => parser.knownInstallRoots()) {
    for (const dir of [...watchedFolders(configFile), ...knownRoots()]) {
      try {
        const found = parser.discover(dir);
        if (found) return found;
      } catch (err) {
        debug.warn(`[${tag}] discovery failed under "${dir}": ${err}`);
      }
    }
    return null;
  }

  // Only the nearest folder that exists, one level: never a deep watch over a system folder.
  function attach(dir) {
    const target = resolveWatchTarget(dir);
    if (target.ready) {
      follow(target.dir);
      return;
    }
    if (target.watchDir && awaitSegment(watchers, target, () => attach(dir))) {
      debug.log(`[${tag}] '${dir}' does not exist yet - waiting under '${target.watchDir}'`);
    }
  }

  function stop() {
    changes.clear();
    session.game = null;
    session.ctx = null;
    watchers.closeAll();
  }

  // Safe to call on every settings reload: it starts again from the current options.
  async function start(ctx) {
    stop();
    if (!canStart(ctx, tag)) return;
    let game;
    try {
      game = await findGames(`${tag}Watch`, 'discoverGame', () => discoverGame());
    } catch (err) {
      debug.warn(`[${tag}] discovery failed: ${err}`);
      return;
    }
    if (!game) return;
    if (!parser.achievementSupportEnabled(game.paths.ini)) {
      debug.log(`[${tag}] AchievementSupport is off in '${game.paths.ini}' - not watching`);
      return;
    }
    session.game = game;
    session.ctx = ctx;
    seed(game);
    for (const dir of folders()) if (dir) attach(dir);
  }

  return { watchers, changes, session, discoverGame, attach, start, stop };
}

/*
  Whether a file or folder in `paths` was written since the Watchdog started, folders read a few
  levels down. A save with no baseline that was not is an old one first seen now, not new play:
  Windows reports a mere read of a file as a change, so the app scanning it is enough to get here.
*/
function writtenThisSession(paths, sinceMs = SESSION_START_MS) {
  let budget = SESSION_SCAN_ENTRIES;
  const newer = (target, depth) => {
    if (budget-- <= 0) return false;
    let stat;
    try {
      stat = fs.statSync(target);
    } catch {
      return false;
    }
    if (stat.mtimeMs >= sinceMs) return true;
    if (!stat.isDirectory() || depth >= SESSION_SCAN_DEPTH) return false;
    const entries = listing(target) || [];
    return entries.some((entry) => newer(path.join(target, entry.name), depth + 1));
  };
  return paths.filter(Boolean).some((target) => newer(String(target), 0));
}

/*
  Waits for the writer of a JSON unlock file, then throws when what is there is not whole: the
  parsers read such a file as "nothing unlocked", and that baseline would announce it all again.
  A file that is gone is a reset, for the caller to handle.
*/
async function wholeJson(file) {
  for (let attempt = 1; ; attempt += 1) {
    await waitForFileStable(file);
    try {
      JSON.parse(await fs.promises.readFile(file, 'utf8'));
      return;
    } catch (err) {
      if (err.code === 'ENOENT') return;
      if (attempt === WHOLE_FILE_ATTEMPTS) throw err;
    }
  }
}

// True when none of `files` exists any more `ms` after a remove event: a reset, not a rewrite.
async function stillGone(files, ms = RESET_CONFIRM_MS) {
  await new Promise((resolve) => setTimeout(resolve, ms));
  return !files.some((file) => fs.existsSync(file));
}

// When each game's save folder went, by game and folder, until a save is back in it.
const goneFolders = new Map();
const goneKey = (game, file) => `${game}|${path.resolve(path.dirname(file)).toLowerCase()}`;

// True when a removed file went with its whole folder: a port moved or updated by hand, or a restart.
// The baseline stays as it is; startedOver tells which one it was once the folder is back.
async function wentWithFolder(game, file) {
  if (!file || fs.existsSync(file)) return false;
  const goneAt = Date.now();
  if (!(await stillGone([file])) || isDirectory(path.dirname(file))) return false;
  goneFolders.set(goneKey(game, file), goneAt);
  return true;
}

/*
  True once when `file` is back in a folder that had gone, written since: the game made a new save,
  so what the baseline knows is earned again. A save put back keeps its older date, or holds
  all that was known at once (a lone unlock could be either: it is announced).
*/
function startedOver(game, file, known, held) {
  if (!file) return false;
  const key = goneKey(game, file);
  const goneAt = goneFolders.get(key);
  const writtenAt = fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs;
  if (goneAt === undefined || writtenAt === undefined) return false;
  goneFolders.delete(key);
  const holds = new Set([...held].map(String));
  const ids = [...(known || [])].map(String);
  return writtenAt >= goneAt && !(holds.size > 1 && ids.every((id) => holds.has(id)));
}

/*
  What `read` gives, read again a moment later when an unlock of `known` is missing from it: a save
  caught half-written gives fewer, and that baseline would announce them all again. Still missing
  the second time, it was a reset.
*/
async function settledRead(read, known, idsOf) {
  const first = read();
  const ids = new Set(idsOf(first).map(String));
  if (!Array.isArray(known) || known.every((id) => ids.has(String(id)))) return first;
  await new Promise((resolve) => setTimeout(resolve, RESET_CONFIRM_MS));
  return read();
}

/*
  Finds the games that appear once a watcher has started. `discover` lists the targets again, given
  the keys already followed and the filter of reachableFolders; each new one goes to `follow` once,
  marked with when the watcher started. A listing that fails is tried again at the next turn.
*/
function createNewGamePoll({ tag, debug, discover, keyOf }) {
  let timer = null;
  let lastFailure = '';
  const list = (known, reachable) => {
    try {
      return discover(known, reachable).filter((target) => !known.has(keyOf(target)));
    } catch (err) {
      if (String(err) !== lastFailure) debug.warn(`[${tag}] looking for new games failed: ${err}`);
      lastFailure = String(err);
      return [];
    }
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
  };
  return {
    start(targets, follow) {
      stop();
      const startedAt = Math.floor(Date.now() / 1000);
      const known = new Set(targets.map(keyOf));
      const own = setInterval(async () => {
        const reachable = await reachableFolders();
        if (timer !== own) return;
        for (const target of list(known, reachable)) {
          known.add(keyOf(target));
          debug.log(`[${tag}] a game appeared: ${keyOf(target)}`);
          follow({ ...target, firstSeenAfter: startedAt });
        }
      }, NEW_GAME_POLL_MS);
      timer = own;
      timer.unref();
    },
    stop,
  };
}

/*
  The ids already announced for a target: its stored baseline, and what a game that appeared since the
  watcher started says it earned before, or does not date when there is too much of it to be play.
  Null for a game with neither, whose unlocks are a back-catalogue never to be replayed.
  `earned` is [{ id, time }], in seconds.
*/
function knownUnlocks(target, cache, earned) {
  const stored = cache && Array.isArray(cache.unlocked) ? cache.unlocked : null;
  if (!target.firstSeenAfter) return stored;
  const copiedIn = !stored && earned.filter((entry) => !entry.time).length > COPIED_IN_UNLOCKS;
  const older = earned.filter((entry) => (entry.time ? entry.time < target.firstSeenAfter : copiedIn)).map((entry) => entry.id);
  return [...(stored || []), ...older];
}

// Re-reads of a file caught mid-rewrite, a few at most, all dropped by cancel() on stop.
function createRetrier({ delayMs, attempts }) {
  const timers = new Set();
  let generation = 0;
  return {
    later(attempt, run) {
      if (attempt >= attempts) return;
      const scheduled = generation;
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (scheduled === generation) run(attempt + 1);
      }, delayMs);
      timer.unref();
      timers.add(timer);
    },
    cancel() {
      generation += 1;
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    },
  };
}

module.exports = {
  COPIED_IN_UNLOCKS,
  userDirFile,
  canStart,
  localized,
  gamerscoreAttribution,
  iconPrefetch,
  unlockToastOptions,
  existingIcon,
  gameArt,
  sourceSwitchOn,
  announceUnlocks,
  createProgressFollower,
  watchedFolders,
  portWatchFolders,
  reachableFolders,
  everyFolder,
  findGames,
  createDuplicateGuard,
  createWatcherList,
  createPatchedGameWatcher,
  isDirectory,
  resolveWatchTarget,
  nearestExistingParent,
  awaitSegment,
  stillGone,
  wentWithFolder,
  startedOver,
  settledRead,
  wholeJson,
  writtenThisSession,
  createRetrier,
  createNewGamePoll,
  knownUnlocks,
};

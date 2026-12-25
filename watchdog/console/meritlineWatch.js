'use strict';

/*
  Notifies on GTA VI unlocks recorded by Meritline, another mod or the runtime itself, in any of the
  files the app's own parser reads (app/parser/meritline.js) so the library and the notifications
  agree. What they hold at start is a silent baseline shared by all of them, so an unlock two of them
  record is announced once; a folder that does not exist yet is waited for, and a file first seen full
  was copied in.
*/

const fs = require('fs');
const path = require('path');
const moment = require('moment');
const debug = require('../util/log.js');
const { createBaselineCache } = require('../util/baselineCache.js');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const waitForFileStable = require('../util/waitForFileStable.js');
const { userDataDir } = require('../util/userData.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { completionOf } = require('../util/completionPopup.js');
const { iconPathOf } = require('../util/iconPath.js');
const kit = require('./watcherKit.js');

const meritline = require(sharedAppModulePath('parser/meritline.js'));

meritline.setDataRoot(userDataDir());

const TAG = 'meritline';
const watchers = kit.createWatcherList(TAG, debug);
const changes = createChangeCoalescer();
const baseline = createBaselineCache({ prefix: TAG, tag: TAG, debug });
// The baseline entry listing the files whose unlocks it already covers.
const FILES_KEY = 'files';
let queue = Promise.resolve();
// Set while the watcher runs: its context, and the files it watches or waits for.
let running = null;
const tracked = new Set();
// The GTA VI program started last, kept across a settings reload.
let playing = '';

// Ids unlocked in `file`, each with the mod's time, or null when it cannot be read whole.
function unlockedIds(file) {
  const progress = meritline.readProgress(file);
  return progress ? [...progress].filter(([, state]) => meritline.isUnlocked(state)).map(([id, state]) => ({ id: String(id), time: state.time, imported: state.imported === true })) : null;
}

const knownFiles = () => new Set((baseline.load(FILES_KEY) || {}).unlocked || []);

/*
  `ids` less those no progress file holds any more, so a reset announces them again; all of them
  while a file cannot be read whole.
*/
function stillHeld(ids, files) {
  const held = new Set();
  for (const file of files.filter((entry) => fs.existsSync(entry))) {
    const unlocked = unlockedIds(file);
    if (unlocked === null) return [...ids];
    for (const entry of unlocked) held.add(entry.id);
  }
  return [...ids].filter((id) => held.has(id));
}

// The baseline without the files now gone: their unlocks left it, so one that comes back is read silently again.
function saveBaseline(ids, seen, files) {
  baseline.save(TAG, stillHeld(ids, files));
  baseline.save(FILES_KEY, [...new Set(seen)].filter((file) => files.includes(file) && fs.existsSync(file)));
}

// False when the list could not be built: the baseline then stays, and the unlocks are retried.
async function announce(fresh, unlocked, ctx) {
  let schema = null;
  try {
    schema = await meritline.getGameData(null, ctx.options.achievement && ctx.options.achievement.lang);
  } catch (err) {
    debug.warn(`[${TAG}] cannot read the achievement list: ${err}`);
    return false;
  }
  const byId = new Map(schema.achievement.list.map((entry) => [entry.name, entry]));
  const completion = completionOf(
    [...byId.values()],
    unlocked.map((entry) => entry.id)
  );
  let delay = 0;
  for (const entry of fresh) {
    const described = byId.get(entry.id);
    if (!described) continue;
    debug.log(`[${TAG}] Unlocked: ${schema.name} - ${described.displayName}`);
    const icon = iconPathOf(described);
    await ctx.notify(
      {
        source: meritline.SOURCE,
        appid: meritline.APPID,
        gameDisplayName: schema.name,
        achievementName: entry.id,
        achievementDisplayName: described.displayName,
        achievementDescription: described.description,
        icon: icon || undefined,
        time: entry.time || moment().unix(),
        delay,
        completion,
      },
      kit.unlockToastOptions(ctx, { attribution: kit.gamerscoreAttribution(ctx, described.gamerscore) })
    );
    delay += 1;
  }
  return true;
}

async function handleChange(file, ctx) {
  try {
    await waitForFileStable(file);
    // Unreadable or not Meritline's: keeping that as the baseline would replay everything on the next write.
    const unlocked = unlockedIds(file);
    if (unlocked === null) return;
    const cache = baseline.load(TAG);
    const known = cache && Array.isArray(cache.unlocked);
    const previous = new Set(known ? cache.unlocked.map(String) : []);
    // A file never seen and not written since the start is an old one, not new play.
    const files = knownFiles();
    const copiedIn = !(known && files.has(file)) && (unlocked.length > kit.COPIED_IN_UNLOCKS || !kit.writtenThisSession([file]));
    const fresh = copiedIn ? [] : unlocked.filter((entry) => !previous.has(entry.id) && !entry.imported);
    if (fresh.length > 0 && !(await announce(fresh, unlocked, ctx))) return;
    saveBaseline(new Set([...previous, ...unlocked.map((entry) => entry.id)]), [...files, file], [...new Set([file, ...tracked, ...meritline.stateFiles()])]);
  } catch (err) {
    debug.warn(`[${TAG}] handleChange failed: ${err}`);
  }
}

// What the files hold at start, silently; a kept baseline gains a file never seen, and loses what none holds.
function seedBaseline(files = meritline.stateFiles()) {
  const read = [files]
    .flat()
    .filter((file) => file && fs.existsSync(file))
    .map((file) => ({ file, unlocked: unlockedIds(file) }))
    .filter((entry) => entry.unlocked !== null);
  if (read.length === 0) return;
  const cache = baseline.load(TAG);
  const seen = knownFiles();
  const kept = cache && Array.isArray(cache.unlocked) ? cache.unlocked.map(String) : null;
  const added = read.filter((entry) => kept === null || !seen.has(entry.file)).flatMap((entry) => entry.unlocked.map((unlock) => unlock.id));
  saveBaseline(new Set([...(kept || []), ...added]), [...seen, ...read.map((entry) => entry.file)], [files].flat());
}

// One change at a time, whichever file it is in: the files share a baseline.
function handleInTurn(file, ctx) {
  queue = queue.then(() => handleChange(file, ctx));
  return queue;
}

function watchStateDir(dir, files, ctx) {
  const byName = new Map(files.map((file) => [path.basename(file).toLowerCase(), file]));
  const watcher = watchers.open(dir, { recursive: false }, (evt, changed) => {
    const file = byName.get(path.basename(String(changed || '')).toLowerCase());
    if (evt !== 'update' || !file) return;
    changes.run(file, () => handleInTurn(file, ctx));
  });
  if (watcher) debug.log(`[${TAG}] watching '${dir}'`);
}

/*
  Each progress folder, or the nearest folder above it until its recorder creates it, one level at a
  time; files that wait for the same folder share one watcher. `appeared`: the folder was waited for, and a
  recorder may create it with its first unlock already in the file.
*/
function attach(files, ctx, { appeared = false } = {}) {
  const ready = new Map();
  const waiting = new Map();
  const group = (map, key, value, file) => map.set(key, { ...value, files: [...((map.get(key) || {}).files || []), file] });
  for (const file of files) {
    const target = kit.resolveWatchTarget(path.dirname(file));
    if (target.ready) group(ready, target.dir, {}, file);
    else if (target.watchDir) group(waiting, `${target.watchDir}|${target.nextExpected}`, { target }, file);
  }
  for (const [dir, entry] of ready) {
    watchStateDir(dir, entry.files, ctx);
    if (appeared) for (const file of entry.files.filter((held) => fs.existsSync(held))) changes.run(file, () => handleInTurn(file, ctx));
  }
  for (const entry of waiting.values()) kit.awaitSegment(watchers, entry.target, () => attach(entry.files, ctx, { appeared: true }));
}

// Watches the files not watched yet.
function track(files, ctx) {
  const added = files.filter((file) => !tracked.has(file));
  for (const file of added) tracked.add(file);
  attach(added, ctx);
}

// Restarted on every settings reload. Gated by the game-fix switch (MarkerPatch's) and the notify switch.
module.exports.start = async (ctx) => {
  module.exports.stop();
  if (!kit.canStart(ctx, 'markerpatch')) return;
  // The progress files of every host (each Wine or Proton prefix on Linux); the game runs in one of them.
  const files = meritline.stateFiles({ playing });
  running = ctx;
  seedBaseline(files);
  track(files, ctx);
};

/*
  The game has just started from `exePath`: a runtime or a mod installed since the Watchdog's own start
  is watched from here, and the folders its recorders have yet to create are waited for.
*/
module.exports.gameStarted = (exePath) => {
  playing = String(exePath || '');
  queue = queue.then(() => {
    if (!running) return;
    const files = [...new Set([...tracked, ...meritline.stateFiles({ playing })])];
    seedBaseline(files);
    track(files, running);
  }).catch((err) => debug.warn(`[${TAG}] the started game's folders are not watched: ${err}`));
  return queue;
};

module.exports.stop = () => {
  running = null;
  tracked.clear();
  changes.clear();
  watchers.closeAll();
};

module.exports.APPID = meritline.APPID;

module.exports._internal = { handleChange, seedBaseline, attach };

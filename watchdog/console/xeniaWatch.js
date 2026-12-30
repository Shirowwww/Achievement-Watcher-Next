'use strict';

// Watch Xenia's per-title GPD files and notify on newly earned achievements.
// The schema, icons and unlock state are read from the same binary file.

const fs = require('fs');
const path = require('path');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const { createBaselineCache } = require('../util/baselineCache.js');
const moment = require('moment');
const debug = require('../util/log.js');
const waitForFileStable = require('../util/waitForFileStable.js');
const kit = require('./watcherKit.js');

const { userDataDir } = require('../util/userData.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { completionOf } = require('../util/completionPopup.js');
// Same icon cache the app parser extracts into - icons written by either side are shared.
const iconCacheRoot = path.join(userDataDir(), 'icon_cache/xenia');

const xenia = require(sharedAppModulePath('parser/xenia.js'));

const watchers = kit.createWatcherList('xenia', debug);
const changes = createChangeCoalescer();
const newGames = kit.createNewGamePoll({ tag: 'xenia', debug, discover: (known, reachable) => discover(undefined, reachable), keyOf: (target) => target.gpdPath });

// One GPD read the way the library reads it: { title, list, imagesById }.
function read(gpdPath) {
  return xenia.readGpd(fs.readFileSync(gpdPath), gpdPath);
}

// Best-effort: make sure the achievement's embedded PNG exists in the shared icon cache and return
// its path ('' when unavailable). The app parser writes the same <titleId>/<imageId>.png layout.
function ensureIcon(titleId, imageId, imagesById) {
  try {
    const iconDir = path.join(iconCacheRoot, titleId);
    const iconPath = path.join(iconDir, `${imageId}.png`);
    if (fs.existsSync(iconPath)) return iconPath;
    const buf = imagesById && imagesById.get(String(imageId));
    if (!buf || buf.length === 0) return '';
    fs.mkdirSync(iconDir, { recursive: true });
    fs.writeFileSync(iconPath, buf);
    return iconPath;
  } catch {
    return '';
  }
}

// Discover per-title achievement GPDs under the user's saved folders (cfg/userdir.db - the same list
// the app scans), in both layouts app/parser/xenia.js reads.
function discover(configFile = kit.userDirFile(), reachable = kit.everyFolder) {
  const targets = [];
  const seen = new Set();
  const userDirs = kit.watchedFolders(configFile).filter(reachable);

  const subdirs = (dir) => {
    try {
      return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    } catch {
      return [];
    }
  };
  // Every profile's copy of a title is watched: only the first one found was, so an unlock on any
  // other profile never notified.
  const add = (titleId, dataDir, gpdPath) => {
    if (seen.has(gpdPath.toLowerCase())) return;
    targets.push({ titleId, dataDir, gpdPath, key: xenia.baselineKeyForGpd(gpdPath) });
    seen.add(gpdPath.toLowerCase());
  };
  // Older builds: <titleID>/00000001/<titleID>.gpd. Only the title's own GPD carries its achievements.
  const legacyTitle = (titleDir) => {
    const titleId = path.basename(titleDir);
    const dataDir = path.join(titleDir, '00000001');
    for (const name of [`${titleId}.gpd`, `${titleId}.GPD`]) {
      if (fs.existsSync(path.join(dataDir, name))) return add(titleId, dataDir, path.join(dataDir, name));
    }
  };
  // Canary profile package: <XUID>/FFFE07D1/00010000/<XUID>/<titleID>.gpd beside the dashboard's FFFE07D1.gpd.
  const profileFolder = (profileDir) => {
    if (!/^[0-9a-f]{16}$/i.test(path.basename(profileDir))) return;
    let names;
    try {
      names = fs.readdirSync(profileDir);
    } catch {
      return;
    }
    for (const name of names) {
      const match = /^([0-9a-f]{8})\.gpd$/i.exec(name);
      if (match && match[1].toLowerCase() !== 'fffe07d1') add(match[1], profileDir, path.join(profileDir, name));
    }
  };
  const xuidFolder = (xuidDir) => {
    const packages = path.join(xuidDir, 'FFFE07D1', '00010000');
    for (const profile of subdirs(packages)) profileFolder(path.join(packages, profile));
    for (const titleId of subdirs(xuidDir)) legacyTitle(path.join(xuidDir, titleId));
  };

  for (const dir of userDirs) {
    const content = path.basename(dir).toLowerCase() === 'content' ? dir : path.join(dir, 'content');
    for (const xuid of subdirs(content)) xuidFolder(path.join(content, xuid));
    // A folder picked inside the tree: the profile folder, a XUID folder or a legacy title folder.
    profileFolder(dir);
    if (/^[0-9a-f]{16}$/i.test(path.basename(dir))) xuidFolder(dir);
    if (/^[0-9a-f]{8}$/i.test(path.basename(dir))) legacyTitle(dir);
  }
  return targets;
}

const baseline = createBaselineCache({ prefix: 'xenia', tag: 'xenia', debug });
const cacheLoad = (key) => baseline.load(key);
const cacheSave = (key, unlocked) => baseline.save(key, unlocked);
const seedBaseline = (key, list) => baseline.takeIn(key, list.filter((a) => a.achieved).map((a) => a.id));

// Xenia can rewrite the same GPD several times per unlock.
const isDuplicateUnlock = kit.createDuplicateGuard();

async function handleChange(target, ctx) {
  try {
    await waitForFileStable(target.gpdPath);
    const data = read(target.gpdPath);
    if (data && data.list.length > 0) await announceUnlocks({ key: target.key, titleId: target.titleId, data, ctx, firstSeenAfter: target.firstSeenAfter });
  } catch (err) {
    debug.warn(`[xenia] handleChange failed for ${target.key}: ${err}`);
  }
}

/*
  Notifies what one title GPD earned since its baseline, then moves the baseline. A title seen for
  the first time is recorded silently, so a profile full of old unlocks does not toast on startup,
  unless `announceNew` says the title itself is new since watching began (a re-copied console profile)
  or `firstSeenAfter` when watching began, for a game first played since.
*/
async function announceUnlocks({ key, titleId, data, ctx, source = 'Xenia Emulator', announceNew = false, firstSeenAfter = 0 }) {
  const gameName = data.title || titleId;
  const achievedNow = data.list.filter((a) => a.achieved);
  const known = kit.knownUnlocks({ firstSeenAfter }, cacheLoad(key), achievedNow) || (announceNew ? [] : null);
  if (known) {
    const prev = new Set(known.map(String));
    let delay = 0;
    for (const a of achievedNow) {
      if (prev.has(String(a.id))) continue;
      if (isDuplicateUnlock(key, a.id)) continue;
      debug.log(`[xenia] Unlocked: ${gameName} - ${a.displayName}`);
      const iconPath = ensureIcon(titleId, a.imageId, data.imagesById);
      await ctx.notify(
        {
          source,
          appid: titleId,
          gameDisplayName: gameName,
          achievementName: String(a.id),
          achievementDisplayName: a.displayName,
          achievementDescription: a.description,
          icon: iconPath || undefined,
          time: a.time || moment().unix(),
          delay,
          completion: completionOf(
            data.list.map((entry) => ({ name: String(entry.id), displayName: entry.displayName, description: entry.description })),
            achievedNow.map((entry) => String(entry.id))
          ),
        },
        kit.unlockToastOptions(ctx, { attribution: kit.gamerscoreAttribution(ctx, a.gamerscore) })
      );
      delay += 1;
    }
  }
  cacheSave(key, achievedNow.map((a) => a.id));
}

// Tear down any existing watchers and (re)start from the current options. Safe to call on every
// settings reload. Gated by the Xenia source flag + the master notify switch.
module.exports.start = async (ctx) => {
  module.exports.stop();

  if (!kit.canStart(ctx, 'xenia')) return;

  let targets = [];
  try {
    targets = await kit.findGames('xeniaWatch', 'discover', () => discover());
  } catch (err) {
    debug.warn(`[xenia] discovery failed: ${err}`);
  }
  if (targets.length === 0) debug.log('[xenia] no achievement file found in the saved folders yet');

  for (const target of targets) {
    // Seed the baseline up front so we never replay a back-catalogue of unlocks on launch.
    if (baseline.firstLook(target.key) || !cacheLoad(target.key)) {
      try {
        const data = read(target.gpdPath);
        if (data) seedBaseline(target.key, data.list);
      } catch (err) {
        debug.warn(`[xenia] baseline seed failed for ${target.key}: ${err}`);
      }
    }
    follow(target, ctx);
  }
  newGames.start(targets, (target) => {
    follow(target, ctx);
    changes.run(target.key, () => handleChange(target, ctx));
  });
};

function follow(target, ctx) {
  const wantedFile = path.basename(target.gpdPath).toLowerCase();
  const w = watchers.open(target.dataDir, { recursive: false }, (evt, name) => {
    if (evt !== 'update') return;
    // Only the title's own GPD matters - Xenia touching sibling files must not re-trigger.
    if (String(path.basename(name || '')).toLowerCase() !== wantedFile) return;
    changes.run(target.key, () => handleChange(target, ctx));
  });
  if (w) debug.log(`[xenia] watching achievements for ${target.key}`);
}

module.exports.stop = () => {
  newGames.stop();
  changes.clear();
  watchers.closeAll();
};

// A console profile's titles are the same GPDs, announced and baselined the same way.
module.exports.announceUnlocks = announceUnlocks;
module.exports.hasBaseline = (key) => !!cacheLoad(key);
module.exports.seedBaseline = seedBaseline;

// Exposed for unit testing the pure reader.
module.exports._internal = { read, discover };

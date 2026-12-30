'use strict';

/*
  Watch the XLiveLessNess profiles of the Games for Windows LIVE games in the user's folders and
  notify on newly earned achievements.

  Everything about the format lives in the app's parser (app/parser/xlln.js), loaded here through
  sharedAppModule rather than copied: the SPAFILE reader, the state-file records and the discovery
  rules all have to agree with what the library shows, and two copies of a binary parser drift.
*/

const fs = require('fs');
const path = require('path');
const { iconPathOf } = require('../util/iconPath.js');
const moment = require('moment');
const debug = require('../util/log.js');
const { createBaselineCache } = require('../util/baselineCache.js');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const waitForFileStable = require('../util/waitForFileStable.js');
const { userDataDir } = require('../util/userData.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { completionOf } = require('../util/completionPopup.js');
const kit = require('./watcherKit.js');
const { watchedFolders, isDirectory } = kit;

const xlln = require(sharedAppModulePath('parser/xlln.js'));

// The same icon cache the app parser extracts into, so an icon written by either side serves both.
xlln.setIconRoot(path.join(userDataDir(), 'icon_cache', 'xlln'));

const watchers = kit.createWatcherList('xlln', debug);
const changes = createChangeCoalescer();

// Every XLiveLessNess game below the user's folders, deduplicated by title.
function discover(configFile = kit.userDirFile()) {
  const targets = [];
  const seen = new Set();
  for (const dir of watchedFolders(configFile)) {
    let found = [];
    try {
      found = xlln.discover(dir);
    } catch (err) {
      debug.warn(`[xlln] discovery failed under "${dir}": ${err}`);
      continue;
    }
    for (const game of found) {
      if (seen.has(game.titleId)) continue;
      seen.add(game.titleId);
      targets.push(game);
    }
  }
  return targets;
}

/*
  The folder to watch. The profile tree only appears once the game has written something, so this
  falls back up the chain: an install that has never unlocked anything is still watched, at the
  storage root, and the first unlock arrives as a change there.
*/
function watchRootFor(game) {
  if (game.bridge) return isDirectory(game.storageDir) ? game.storageDir : '';
  for (const root of xlln.storageRoots(game.gameDir)) {
    const candidates = [path.join(root, 'profile', 'title', game.titleId), path.join(root, 'profile', 'title'), path.join(root, 'profile'), root];
    for (const candidate of candidates) {
      try {
        if (fs.statSync(candidate).isDirectory()) return candidate;
      } catch {
        /* try the next one up */
      }
    }
  }
  return '';
}

const baseline = createBaselineCache({ prefix: 'xlln', tag: 'xlln', debug });
const cacheLoad = (key) => baseline.load(key);
const cacheSave = (key, unlocked) => baseline.save(key, unlocked);

// The runtime can touch the same state file several times per unlock.
const isDuplicateUnlock = kit.createDuplicateGuard();

async function handleChange(game, stateFile, ctx) {
  try {
    if (stateFile) await waitForFileStable(stateFile);

    const cache = cacheLoad(game.titleId);
    const unlocked = await kit.settledRead(() => xlln.getAchievements(game), cache?.unlocked, (entries) => entries.map((entry) => entry.id));
    if (unlocked.length === 0) return;

    const isFirstObservation = !cache || !Array.isArray(cache.unlocked);

    // First observation: record the baseline silently, so a profile that already holds a whole
    // back-catalogue of unlocks does not toast every one of them on launch.
    if (!isFirstObservation) {
      const previous = new Set(cache.unlocked.map(String));
      const fresh = unlocked.filter((entry) => !previous.has(String(entry.id)));
      if (fresh.length > 0) {
        let schema = null;
        try {
          schema = await xlln.getGameData(game, ctx.options.achievement.lang);
        } catch (err) {
          debug.warn(`[xlln] cannot read the achievement list of ${game.titleId}: ${err}`);
        }
        const byId = new Map((schema && schema.achievement && schema.achievement.list ? schema.achievement.list : []).map((entry) => [String(entry.name), entry]));
        const gameName = (schema && schema.name) || game.name || game.titleId;
        const completion = completionOf(
          [...byId.values()],
          unlocked.map((entry) => String(entry.id))
        );

        let delay = 0;
        for (const entry of fresh) {
          if (isDuplicateUnlock(game.titleId, entry.id)) continue;
          const described = byId.get(String(entry.id));
          if (!described) {
            debug.warn(`[xlln] ${gameName} unlocked achievement ${entry.id}, which its own executable does not describe`);
            continue;
          }
          debug.log(`[xlln] Unlocked: ${gameName} - ${described.displayName}`);
          const icon = iconPathOf(described);
          await ctx.notify(
            {
              source: xlln.sourceOf(game),
              appid: xlln.toAppid(game.titleId),
              gameDisplayName: gameName,
              achievementName: String(entry.id),
              achievementDisplayName: described.displayName,
              achievementDescription: described.description,
              icon: icon || undefined,
              time: entry.earned_time || moment().unix(),
              delay,
              completion,
            },
            kit.unlockToastOptions(ctx, { attribution: kit.gamerscoreAttribution(ctx, described.gamerscore) })
          );
          delay += 1;
        }
      }
    }

    cacheSave(game.titleId, unlocked.map((entry) => entry.id));
  } catch (err) {
    debug.warn(`[xlln] handleChange failed for ${game.titleId}: ${err}`);
  }
}

// Tear down any existing watchers and (re)start from the current options. Safe to call on every
// settings reload. Gated by the XLiveLessNess source flag and the master notify switch.
module.exports.start = async (ctx) => {
  module.exports.stop();

  if (!kit.canStart(ctx, 'xlln')) return;

  let targets;
  try {
    targets = await kit.findGames('xllnWatch', 'discover', () => discover());
  } catch (err) {
    debug.warn(`[xlln] discovery failed: ${err}`);
    return;
  }
  if (targets.length === 0) return;

  for (const game of targets) {
    // Seed the baseline up front so nothing already earned is replayed on launch.
    if (baseline.firstLook(game.titleId) || !cacheLoad(game.titleId)) {
      try {
        baseline.takeIn(game.titleId, xlln.getAchievements(game).map((entry) => entry.id));
      } catch (err) {
        debug.warn(`[xlln] baseline seed failed for ${game.titleId}: ${err}`);
      }
    }

    attach(game, ctx);
  }
};

/*
  Start watching one game. A title that has never unlocked anything has no profile tree yet, and the
  runtime creates the whole chain at the moment of the first unlock - so the game folder itself is
  watched until it appears, then the real watcher takes over. Without that step the very first
  achievement of a freshly installed game would only show up on the next library refresh.
*/
function attach(game, ctx) {
  const root = watchRootFor(game);
  if (root) {
    const watcher = watchers.open(root, { recursive: true }, (evt, name) => {
      if (evt !== 'update') return;
      if (String(path.basename(name || '')).toLowerCase() !== xlln.stateFileName(game)) return;
      // The storage root can hold several titles; only this one's own tree is ours. The bridge's is the game's own.
      if (!game.bridge && !String(name || '').toUpperCase().includes(`${path.sep}${game.titleId}${path.sep}`)) return;
      changes.run(game.titleId, () => handleChange(game, name, ctx));
    });
    if (watcher) debug.log(`[xlln] watching achievements for ${game.titleId} under '${root}'`);
    return;
  }

  // A bridge storage folder set outside the game appears in its own parent.
  const parent = game.bridge && isDirectory(path.dirname(game.storageDir)) ? path.dirname(game.storageDir) : game.gameDir;
  const pending = watchers.open(parent, { recursive: false }, () => {
    if (!watchRootFor(game)) return; // still nothing: some other file in the game folder moved
    watchers.close(pending);
    attach(game, ctx);
    changes.run(game.titleId, () => handleChange(game, '', ctx));
  });
  if (pending) debug.log(`[xlln] ${game.titleId} has no profile folder yet - waiting for one in '${parent}'`);
}

module.exports.stop = () => {
  changes.clear();
  watchers.closeAll();
};

module.exports._internal = { discover, handleChange, watchRootFor, watchedFolders, iconPathOf, attach };

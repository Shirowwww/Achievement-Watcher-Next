'use strict';

/*
  Watch the Alice: Madness Returns MadnessPatch install found through the user's Folders and notify
  on newly earned achievements.

  Everything about the format lives in the app's parser (app/parser/madnesspatch.js), loaded here
  through sharedAppModule rather than copied - the Achievements.txt bitflag, the resource layout and
  the AchievementSupport gate all have to agree with what the library shows.

  Unlock state is per save profile, under Documents\My Games\...\CheckPoint\<profile>\. Profiles
  already on disk at startup are seeded silently (their back-catalogue is not a burst of fresh
  unlocks); a profile created during the session notifies its first unlocks, unless it arrives
  with so many that it was clearly copied in. If the CheckPoint
  folder does not exist yet, the watcher waits on the nearest existing ancestor and re-attaches once
  it appears - the same idea markerpatchWatch uses for settings.txt.
*/

const fs = require('fs');
const path = require('path');
const { iconPathOf } = require('../util/iconPath.js');
const debug = require('../util/log.js');
const { createBaselineCache } = require('../util/baselineCache.js');
const waitForFileStable = require('../util/waitForFileStable.js');
const { userDataDir } = require('../util/userData.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const kit = require('./watcherKit.js');
const { watchedFolders, resolveWatchTarget } = kit;

const madnesspatch = require(sharedAppModulePath('parser/madnesspatch.js'));

madnesspatch.setIconRoot(path.join(userDataDir(), 'icon_cache', 'madnesspatch'));

// Profiles on disk at start whose state could not be read: their first readable state is old.
const unseeded = new Set();
const baseline = createBaselineCache({ prefix: 'madnesspatch', tag: 'madnesspatch', debug });
// A profile created mid-session whose first write carries more unlocks than this was copied in.
const NEW_PROFILE_NOTIFY_MAX = kit.COPIED_IN_UNLOCKS;
const cacheLoad = (key) => baseline.load(key);
const cacheSave = (key, unlocked) => baseline.save(key, unlocked);

function bitsOf(flag) {
  const ids = [];
  if (flag === null) return ids;
  for (let index = 0; index < madnesspatch.TOTAL; index += 1) {
    if ((flag & (1n << BigInt(index))) !== 0n) ids.push(`MADNESSPATCH_${index}`);
  }
  return ids;
}

// A locked or half-written state file must not be saved as "nothing unlocked".
function stateUnreadable(file) {
  if (!fs.existsSync(file)) return false;
  try {
    const text = madnesspatch.decodeTextBuffer(fs.readFileSync(file));
    return /UnlockFlag/i.test(text) && madnesspatch.parseUnlockFlag(text) === null;
  } catch {
    return true;
  }
}

function seedProfiles(entries) {
  unseeded.clear();
  for (const entry of entries) {
    const known = !!cacheLoad(entry.profile);
    if (stateUnreadable(entry.file)) {
      if (!known) unseeded.add(entry.profile);
      continue;
    }
    if (!baseline.firstLook(entry.profile) && known) continue;
    try {
      baseline.takeIn(entry.profile, bitsOf(madnesspatch.readProfileState(entry.file)));
    } catch (err) {
      debug.warn(`[madnesspatch] baseline seed failed for profile '${entry.profile}': ${err}`);
    }
  }
}

function announce(profile, fresh, unlocked, ctx) {
  return kit.announceUnlocks(ctx, {
    tag: 'madnesspatch',
    debug,
    readSchema: () => madnesspatch.getGameData({ root: session.game.root }, ctx.options.achievement.lang),
    fresh: fresh.map((id) => ({ id })),
    unlocked,
    event: { source: 'MadnessPatch', appid: madnesspatch.APPID, steamappid: madnesspatch.STEAM_APPID },
    where: ` (${profile})`,
    undescribed: (id) => `unlocked achievement ${id}, which its own resources do not describe`,
  });
}

async function handleChange(profile, file, ctx) {
  try {
    if (!session.game) return;
    if (!madnesspatch.achievementSupportEnabled(session.game.paths.ini)) return;
    if (file) await waitForFileStable(file);

    // Locked or half-written: saving that as the baseline would replay every unlock on the next write.
    const state = madnesspatch.readProfileState(file);
    if (state === null) return;
    const unlocked = bitsOf(state);

    const cache = cacheLoad(profile);
    const isNewProfile = !cache || !Array.isArray(cache.unlocked);
    // Profiles already on disk were seeded by start(), so one first seen here was created during this
    // session and its first unlocks are live. Past a handful it is a copied-in profile: baseline only.
    // A profile not written since the start was there all along, unseeded: an old one, baselined too.
    if (isNewProfile && (unseeded.has(profile) || unlocked.length > NEW_PROFILE_NOTIFY_MAX || !kit.writtenThisSession([file]))) {
      cacheSave(profile, unlocked);
      return;
    }

    const previous = new Set(isNewProfile ? [] : cache.unlocked.map(String));
    const fresh = unlocked.filter((id) => !previous.has(id));
    // Keep the old baseline so these unlocks are announced on the next write instead of lost.
    if (fresh.length > 0 && !(await announce(profile, fresh, unlocked, ctx))) return;

    cacheSave(profile, unlocked);
  } catch (err) {
    debug.warn(`[madnesspatch] handleChange failed for profile '${profile}': ${err}`);
  }
}

function watchCheckpointRoot(root) {
  const watcher = watcherOfGame.watchers.open(root, { recursive: true }, (evt, name) => {
    if (evt !== 'update') return;
    const filePath = String(name || '');
    if (path.basename(filePath).toLowerCase() !== madnesspatch.STATE_FILE.toLowerCase()) return;
    const profile = path.basename(path.dirname(filePath));
    watcherOfGame.changes.run(profile, () => handleChange(profile, filePath, session.ctx));
  });
  if (watcher) debug.log(`[madnesspatch] watching achievements under '${root}'`);
}

const watcherOfGame = kit.createPatchedGameWatcher({
  tag: 'madnesspatch',
  debug,
  parser: madnesspatch,
  folders: () => madnesspatch.checkpointRoots(),
  // A profile already on disk is not a "later change", it is the baseline.
  seed: () => seedProfiles(madnesspatch.listProfiles()),
  follow: watchCheckpointRoot,
});
const { session, discoverGame } = watcherOfGame;

module.exports.start = watcherOfGame.start;
module.exports.stop = watcherOfGame.stop;
module.exports._internal = { discoverGame, watchedFolders, iconPathOf, bitsOf, resolveWatchTarget, seedProfiles, handleChange, use: (game) => (session.game = game) };

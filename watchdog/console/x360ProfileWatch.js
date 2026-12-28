'use strict';

/*
  Watches Xbox 360 profiles copied off a modded console (app/parser/x360Profile.js) under the saved
  folders. Nothing runs on this PC, so an unlock shows up when the profile is copied over again: each
  title is then compared with its baseline and announced like a Xenia unlock. Follows the Xenia switch.
*/

const crypto = require('crypto');
const path = require('path');
const debug = require('../util/log.js');
const waitForFileStable = require('../util/waitForFileStable.js');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { userDataDir } = require('../util/userData.js');
const kit = require('./watcherKit.js');
const xeniaWatch = require('./xeniaWatch.js');

const x360Profile = require(sharedAppModulePath('parser/x360Profile.js'));

const watchers = kit.createWatcherList('x360profile', debug);
const changes = createChangeCoalescer();

// One baseline per copy of a profile: two folders may hold the same one. Hashed, so the profile id
// (the file name) stays out of the cache's file names.
const baselineKey = (file, titleId) => `profile_${titleId}_${crypto.createHash('sha1').update(path.resolve(file).toLowerCase()).digest('hex').slice(0, 16)}`;

const newProfiles = kit.createNewGamePoll({ tag: 'x360profile', debug, discover: (known, reachable) => discover(undefined, undefined, reachable).map((file) => ({ file })), keyOf: ({ file }) => baselineKey(file, 'new') });

// What each profile lacked when last read, '' for nothing (kept from then on).
const lacking = new Map();

// Whether a title seen for the first time was played since the last read. It was not when a title that
// was missing has arrived meanwhile: the copy goes on. One damaged for good stays missing every time.
function isKnown(file, missing) {
  const last = lacking.get(file.toLowerCase());
  return last === '' || (last !== undefined && missing !== null && last === missing.join());
}

function remember(file, missing) {
  if (missing && lacking.get(file.toLowerCase()) !== '') lacking.set(file.toLowerCase(), missing.join());
}

// The Folders list, then the profiles the app imported over FTP (x360Profile.importedRoot).
function discover(configFile = kit.userDirFile(), importedRoot = x360Profile.importedRoot(userDataDir()), reachable = kit.everyFolder) {
  const seen = new Map();
  for (const dir of [...kit.watchedFolders(configFile).filter(reachable), importedRoot]) {
    for (const file of x360Profile.findProfiles(dir)) seen.set(file.toLowerCase(), file);
  }
  return [...seen.values()];
}

function seed(file) {
  const { titles, missing } = x360Profile.readArrived(file);
  for (const { titleId, list } of titles) {
    const key = baselineKey(file, titleId);
    if (!xeniaWatch.hasBaseline(key)) xeniaWatch.seedBaseline(key, list);
  }
  remember(file, missing);
}

async function handleChange(file, ctx) {
  try {
    await waitForFileStable(file);
    const { titles, missing } = x360Profile.readArrived(file);
    // A title new to a profile already read whole was played on the console since: announce it.
    // A profile first seen half-copied is only baselined, up to its first whole read.
    const announceNew = isKnown(file, missing);
    for (const data of titles) {
      await xeniaWatch.announceUnlocks({ key: baselineKey(file, data.titleId), titleId: data.titleId, data, ctx, source: x360Profile.SOURCE, announceNew });
    }
    remember(file, missing);
  } catch (err) {
    debug.warn(`[x360profile] reading a re-copied profile failed: ${err}`);
  }
}

// What the profile holds when it is first seen is recorded silently; its next copy is announced.
function follow(file, ctx) {
  try {
    seed(file);
  } catch (err) {
    debug.warn(`[x360profile] baseline seed failed: ${err}`);
  }
  const wanted = path.basename(file).toLowerCase();
  // The folder, not the file: an FTP copy often replaces the file instead of writing into it.
  watchers.open(path.dirname(file), { recursive: false }, (evt, name) => {
    if (evt !== 'update' || path.basename(String(name || '')).toLowerCase() !== wanted) return;
    changes.run(file.toLowerCase(), () => handleChange(file, ctx));
  });
}

module.exports.start = async (ctx) => {
  module.exports.stop();
  if (!kit.canStart(ctx, 'xenia')) return;

  let files = [];
  try {
    files = await kit.findGames('x360ProfileWatch', 'discover', () => discover());
  } catch (err) {
    debug.warn(`[x360profile] discovery failed: ${err}`);
  }
  for (const file of files) follow(file, ctx);
  newProfiles.start(files.map((file) => ({ file })), ({ file }) => follow(file, ctx));
  if (files.length) debug.log(`[x360profile] watching ${files.length} console profile(s)`);
};

module.exports.stop = () => {
  newProfiles.stop();
  changes.clear();
  watchers.closeAll();
  lacking.clear();
};

module.exports._internal = { discover, seed, handleChange, baselineKey };

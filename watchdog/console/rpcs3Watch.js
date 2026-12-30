'use strict';

// Watch RPCS3 trophy sets for live toasts. Schema comes from TROPCONF.SFM (same trophy XML family
// as ShadPS4, read with a small dependency-free parser) and unlock state from the binary
// TROPUSR.DAT the emulator rewrites on every unlock.

const fs = require('fs');
const path = require('path');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const { createBaselineCache } = require('../util/baselineCache.js');
const moment = require('moment');
const debug = require('../util/log.js');
const waitForFileStable = require('../util/waitForFileStable.js');
const { longPath } = require('../util/longPath.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const kit = require('./watcherKit.js');
const { trophyGradeOf, platinumFields } = require(sharedAppModulePath('parser/trophyGrade.js'));
const { xdgAppDirs } = require(sharedAppModulePath('util/xdgAppDirs.js'));
const { decodeXmlEntities: decodeXml } = require(sharedAppModulePath('util/xmlText.js'));
const layout = require(sharedAppModulePath('parser/rpcs3Layout.js'));
const { pathKey } = require(sharedAppModulePath('util/winHosts.js'));
const { readUserData } = require(sharedAppModulePath('parser/rpcs3.js'));

const USER_FILE = 'TROPUSR.DAT';
const SCHEMA_FILE = 'TROPCONF.SFM';

const watchers = kit.createWatcherList('rpcs3', debug);
const changes = createChangeCoalescer();

// Parse TROPCONF.SFM into { title, trophies:[{id, ttype, hidden, displayName, description}] }.
function parseSchema(xml) {
  const title = decodeXml((xml.match(/<title-name>([\s\S]*?)<\/title-name>/i) || [])[1] || '').trim();
  const trophies = [];
  const re = /<trophy\b([^>]*)>([\s\S]*?)<\/trophy>/gi;
  let m;
  while ((m = re.exec(xml))) {
    const attrs = m[1];
    const body = m[2];
    const attr = (n) => {
      const a = attrs.match(new RegExp(`${n}\\s*=\\s*"([^"]*)"`, 'i'));
      return a ? a[1] : '';
    };
    const id = parseInt(attr('id'), 10);
    if (!Number.isFinite(id)) continue;
    trophies.push({
      id,
      ttype: String(attr('ttype') || 'B').trim().toUpperCase(),
      hidden: /yes/i.test(attr('hidden')) ? 1 : 0,
      displayName: decodeXml((body.match(/<name>([\s\S]*?)<\/name>/i) || [])[1] || '').trim(),
      description: decodeXml((body.match(/<detail>([\s\S]*?)<\/detail>/i) || [])[1] || '').trim(),
    });
  }
  return { title, trophies };
}

// Read one trophy set: schema names merged with the binary unlock state, by trophy id.
function read(trophyDir) {
  const schema = parseSchema(fs.readFileSync(path.join(trophyDir, SCHEMA_FILE), 'utf8'));
  const stateById = new Map();
  for (const t of readUserData(fs.readFileSync(path.join(trophyDir, USER_FILE)))) {
    stateById.set(t.id, { achieved: t.achieved, time: t.earned_time });
  }
  const list = schema.trophies.map((t) => {
    const st = stateById.get(t.id) || { achieved: false, time: 0 };
    const icon = path.join(trophyDir, `TROP${String(t.id).padStart(3, '0')}.PNG`);
    return { id: t.id, type: t.ttype, hidden: t.hidden, displayName: t.displayName, description: t.description, icon, achieved: st.achieved, time: st.time };
  });
  return { name: schema.title, list };
}

// The trophy folders (<dev_hdd0>/home/<user>/trophy) under the user's saved folders (cfg/userdir.db,
// the list the app scans) and the Linux build's configuration folder, each listed once. The app's
// own layout reader finds them, so the Watchdog sees every install the library reads.
function discoverRoots(configFile = kit.userDirFile(), nativeRoots = xdgAppDirs('rpcs3')) {
  const roots = [];
  const seen = new Set();
  for (const dir of [...kit.watchedFolders(configFile), ...nativeRoots]) {
    for (const root of layout.trophyRoots(dir)) {
      if (seen.has(pathKey(root.path))) continue;
      seen.add(pathKey(root.path));
      roots.push(root.path);
    }
  }
  return roots;
}

// The trophy sets of one trophy folder that can be read now: TROPUSR.DAT is missing until RPCS3
// first registers the game, and again after a reset until the game runs.
function setsIn(root) {
  let games;
  try {
    games = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return [];
  }
  return games
    .map((game) => ({ appid: game, trophyDir: path.join(root, game) }))
    .filter((t) => fs.existsSync(path.join(t.trophyDir, USER_FILE)) && fs.existsSync(path.join(t.trophyDir, SCHEMA_FILE)));
}

// Every readable set, every copy of a game included: a second install must not hide the one played.
function discover(configFile = kit.userDirFile(), nativeRoots = xdgAppDirs('rpcs3')) {
  return discoverRoots(configFile, nativeRoots).flatMap(setsIn);
}

const baseline = createBaselineCache({ prefix: 'rpcs3', tag: 'rpcs3', debug });
const copyOf = (target) => pathKey(target.trophyDir);

// Seed the baselines up front so we never replay a back-catalogue of unlocks on launch.
function seed(targets) {
  for (const target of targets) {
    const shared = targets.filter((t) => t.appid === target.appid).length > 1;
    const needed = baseline.needsSeed(target.appid, copyOf(target), shared);
    if (!baseline.firstLook(target.appid, copyOf(target)) && !needed) continue;
    try {
      baseline.takeIn(target.appid, read(target.trophyDir).list.filter((t) => t.achieved).map((t) => t.id), copyOf(target));
    } catch (err) {
      debug.warn(`[rpcs3] baseline seed failed for ${target.appid}: ${err}`);
    }
  }
}

/*
  A set known at start with no baseline is recorded silently, so an old profile does not toast. A set
  RPCS3 created while the Watchdog ran is new from its first unlock, unless a whole save was copied in.
*/
async function handleChange(target, ctx, knownAtStart = new Set()) {
  try {
    await waitForFileStable(path.join(target.trophyDir, USER_FILE));

    const data = read(target.trophyDir);
    if (data.list.length === 0) return;
    const gameName = data.name || target.appid;

    const achievedNow = data.list.filter((t) => t.achieved);
    const appeared = !knownAtStart.has(copyOf(target));
    const cache = baseline.loadCopy(target.appid, copyOf(target), appeared);
    const hasBaseline = !!(cache && Array.isArray(cache.unlocked));
    const prev = new Set(hasBaseline ? cache.unlocked.map(String) : []);
    const fresh = achievedNow.filter((t) => !prev.has(String(t.id)));
    const copiedIn = !hasBaseline && fresh.length > kit.COPIED_IN_UNLOCKS;

    if ((hasBaseline || appeared) && !copiedIn) {
      let delay = 0;
      for (const t of fresh) {
        debug.log(`[rpcs3] Unlocked: ${gameName} - ${t.displayName}`);
        await ctx.notify(
          {
            source: 'RPCS3 Emulator',
            appid: target.appid,
            gameDisplayName: gameName,
            achievementName: String(t.id),
            achievementDisplayName: t.displayName,
            achievementDescription: t.description,
            icon: fs.existsSync(t.icon) ? t.icon : undefined,
            trophyGrade: trophyGradeOf(t.type),
            ...platinumFields(t.type, ctx.options),
            time: t.time || moment().unix(),
            delay,
          },
          kit.unlockToastOptions(ctx, { attribution: kit.localized(ctx, 'trophy') })
        );
        delay += 1;
      }
    }

    baseline.saveCopy(target.appid, copyOf(target), achievedNow.map((t) => t.id));
  } catch (err) {
    debug.warn(`[rpcs3] handleChange failed for ${target.appid}: ${err}`);
  }
}

// Tear down any existing watchers and (re)start from the current options. Safe to call on every
// settings reload. Gated by the RPCS3 source flag + the master notify switch.
module.exports.start = async (ctx) => {
  module.exports.stop();

  if (!kit.canStart(ctx, 'rpcs3')) return;

  let roots;
  try {
    roots = discoverRoots();
  } catch (err) {
    debug.warn(`[rpcs3] discovery failed: ${err}`);
    return;
  }
  if (roots.length === 0) {
    debug.log(`[rpcs3] no trophy folder found in ${kit.watchedFolders().length} saved folder(s) - nothing to watch`);
    return;
  }

  const targets = roots.flatMap(setsIn);
  const knownAtStart = new Set(targets.map(copyOf));
  seed(targets);

  // The whole trophy folder, so a set created or rewritten after start is seen too.
  for (const root of roots) {
    // Events carry the real path (links and short names resolved); sets are known under the saved one.
    const realRoot = longPath(root);
    const w = watchers.open(root, { recursive: true }, (evt, name) => {
      if (evt !== 'update') return;
      if (String(path.basename(name || '')).toUpperCase() !== USER_FILE) return;
      const trophyDir = path.join(root, path.relative(realRoot, path.dirname(name)));
      if (!fs.existsSync(path.join(trophyDir, SCHEMA_FILE))) return;
      const target = { appid: path.basename(trophyDir), trophyDir };
      changes.run(pathKey(trophyDir), () => handleChange(target, ctx, knownAtStart));
    });
    if (w) debug.log(`[rpcs3] watching trophies under '${root}' (${setsIn(root).length} set(s))`);
  }
};

module.exports.stop = () => {
  changes.clear();
  watchers.closeAll();
};

// Exposed for unit testing the pure readers.
module.exports._internal = { read, discover, discoverRoots, handleChange, seed };

'use strict';

// Watch ShadPS4 trophy XML files. Each file contains both schema and unlock state,
// so the watchdog only needs a small dependency-free reader.

const fs = require('fs');
const path = require('path');
const { createChangeCoalescer } = require('../util/changeCoalescer.js');
const { createBaselineCache } = require('../util/baselineCache.js');
const moment = require('moment');
const debug = require('../util/log.js');
const waitForFileStable = require('../util/waitForFileStable.js');
const kit = require('./watcherKit.js');

const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { trophyGradeOf, platinumFields } = require(sharedAppModulePath('parser/trophyGrade.js'));
const { hostPaths } = require(sharedAppModulePath('util/winHosts.js'));
const { xdgAppDirs } = require(sharedAppModulePath('util/xdgAppDirs.js'));
const { decodeXmlEntities: decodeXml } = require(sharedAppModulePath('util/xmlText.js'));
const { LANG_FILE, toUnixSeconds, trophyType: ttype } = require(sharedAppModulePath('parser/shadps4.js'));
const shadps4Ports = require(sharedAppModulePath('parser/shadps4Ports.js'));
const { newestStateFile } = shadps4Ports;

const watchers = kit.createWatcherList('shadps4', debug);
const changes = createChangeCoalescer();
// The ports are left out: finding them reads every library folder, too much to do again this often.
const newGames = kit.createNewGamePoll({ tag: 'shadps4', debug, discover: (known, reachable) => discover([], kit.watchedFolders().filter(reachable)), keyOf: (target) => target.appid });

// Parse one TROP*.XML string into { title, trophies:[{id, ttype, hidden, displayName, description, unlockstate, timestamp}] }.
function parseXml(xml) {
  const title = decodeXml((xml.match(/<title-name>([\s\S]*?)<\/title-name>/i) || [])[1] || '').trim();
  const trophies = [];
  // shadPS4 0.19 saves its per-user copy with pugixml, which writes a trophy without children as <trophy ... />.
  const re = /<trophy\b([^>]*?)\s*(?:\/>|>([\s\S]*?)<\/trophy>)/gi;
  let m;
  while ((m = re.exec(xml))) {
    const attrs = m[1];
    const body = m[2] || '';
    const attr = (n) => {
      const a = attrs.match(new RegExp(`${n}\\s*=\\s*"([^"]*)"`, 'i'));
      return a ? a[1] : '';
    };
    const id = parseInt(attr('id'), 10);
    if (!Number.isFinite(id)) continue;
    trophies.push({
      id,
      ttype: ttype(attr('ttype')),
      hidden: /yes/i.test(attr('hidden')) ? 1 : 0,
      displayName: decodeXml((body.match(/<name>([\s\S]*?)<\/name>/i) || [])[1] || '').trim(),
      description: decodeXml((body.match(/<detail>([\s\S]*?)<\/detail>/i) || [])[1] || '').trim(),
      unlockstate: attr('unlockstate'),
      timestamp: attr('timestamp'),
    });
  }
  return { title, trophies };
}

function listXml(xmlDir) {
  try {
    return fs.readdirSync(xmlDir).filter((f) => /^trop(_\d{2})?\.xml$/i.test(f)).sort();
  } catch {
    return [];
  }
}

// Read a trophy set: schema from the language/base file, unlock state unioned across all TROP*.XML.
function read(target, lang) {
  const files = listXml(target.xmlDir);
  if (files.length === 0) return null;

  const suffix = LANG_FILE[String(lang || '').toLowerCase()];
  const wanted = suffix ? `trop_${suffix}.xml` : 'trop.xml';
  const baseFile = files.find((f) => f.toLowerCase() === wanted) || files.find((f) => f.toLowerCase() === 'trop.xml') || files[0];

  const base = parseXml(fs.readFileSync(path.join(target.xmlDir, baseFile), 'utf8'));

  // Before 0.19, union unlock state across every language file (state can be written to just one of
  // them). Since 0.19 it lives only in the per-user copy of TROPCONF.XML.
  const stateFiles = target.statePath ? [target.statePath] : files.map((file) => path.join(target.xmlDir, file));
  const stateById = new Map();
  let wholeFiles = 0;
  for (const file of stateFiles) {
    let xml;
    try {
      xml = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    // Saved in place: a cut file would read as trophies locked again, then announce them all twice.
    if (!/<\/trophyconf>/i.test(xml)) continue;
    wholeFiles += 1;
    const parsed = parseXml(xml);
    for (const t of parsed.trophies) {
      const unlocked = String(t.unlockstate).toLowerCase() === 'true' || String(t.unlockstate).toLowerCase() === 'yes';
      const prev = stateById.get(t.id);
      if (!prev || (unlocked && !prev.achieved)) stateById.set(t.id, { achieved: unlocked, time: toUnixSeconds(t.timestamp) });
    }
  }

  if (wholeFiles === 0) return null;

  const list = base.trophies.map((t) => {
    const st = stateById.get(t.id) || { achieved: false, time: 0 };
    const icon = path.join(target.iconsDir, `TROP${String(t.id).padStart(3, '0')}.PNG`);
    return { id: t.id, type: t.ttype, hidden: t.hidden, displayName: t.displayName, description: t.description, icon, achieved: st.achieved, time: st.time };
  });

  return { name: base.title || target.appid, list };
}

function subdirs(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return [];
  }
}

// The lists of the ports on a shadPS4 fork in the folders the port watchers follow, RecompLauncher's installs included.
function portTargets(folders) {
  const targets = [];
  for (const folder of folders) {
    for (const port of shadps4Ports.findPorts(folder)) {
      for (const set of port.sets) {
        if (set.statePath) targets.push({ appid: set.id, source: shadps4Ports.SOURCE, xmlDir: path.join(set.trophyDir, 'Xml'), iconsDir: path.join(set.trophyDir, 'Icons'), statePath: set.statePath });
      }
    }
  }
  return targets;
}

// Discover ShadPS4 trophy sets under %APPDATA%/shadPS4 (trophy, game_data and their user/ forms) of every host:
// the Windows build in a Wine prefix, or the Linux build's own data folder, native or Flatpak; then a
// portable install in the saved folders, which the library reads too; then the ports' own.
function discover(portFolders = kit.portWatchFolders(), savedFolders = kit.watchedFolders()) {
  const targets = [];
  const seen = new Set();
  const dataDirs = [...new Set([...hostPaths('APPDATA', 'shadPS4'), ...xdgAppDirs('shadps4'), ...savedFolders])];
  const userRoots = [...dataDirs, ...dataDirs.map((dir) => path.join(dir, 'user'))];
  const roots = userRoots.map((dir) => path.join(dir, 'game_data'));

  // 0.19 and later: schema in trophy/<NPWR…>, unlocks in home/<user id>/trophy/<NPWR…>.xml.
  for (const userRoot of userRoots) {
    for (const id of subdirs(path.join(userRoot, 'trophy')).filter((name) => /^NPWR/i.test(name))) {
      const trophyDir = path.join(userRoot, 'trophy', id);
      const statePath = newestStateFile(userRoot, id);
      if (seen.has(id) || !statePath || listXml(path.join(trophyDir, 'Xml')).length === 0) continue;
      targets.push({ appid: id, xmlDir: path.join(trophyDir, 'Xml'), iconsDir: path.join(trophyDir, 'Icons'), statePath });
      seen.add(id);
    }
  }

  for (const gameData of roots) {
    let cusas;
    try {
      cusas = fs.readdirSync(gameData, { withFileTypes: true }).filter((e) => e.isDirectory() && /^CUSA/i.test(e.name)).map((e) => e.name);
    } catch {
      continue;
    }
    for (const cusa of cusas) {
      if (seen.has(cusa)) continue;
      const trophyFiles = path.join(gameData, cusa, 'TrophyFiles');
      let sets;
      try {
        sets = fs.readdirSync(trophyFiles, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
      } catch {
        continue;
      }
      for (const set of sets) {
        const xmlDir = path.join(trophyFiles, set, 'Xml');
        if (listXml(xmlDir).length === 0) continue;
        targets.push({ appid: cusa, xmlDir, iconsDir: path.join(trophyFiles, set, 'Icons') });
        seen.add(cusa);
        break;
      }
    }
  }

  for (const target of portTargets(portFolders)) {
    if (seen.has(target.appid)) continue;
    targets.push(target);
    seen.add(target.appid);
  }
  return targets;
}

const baseline = createBaselineCache({ prefix: '', tag: 'shadps4', debug });
const cacheLoad = (key) => baseline.load(key);
const cacheSave = (key, unlocked) => baseline.save(key, unlocked);

async function handleChange(target, changedFile, ctx) {
  try {
    if (changedFile) await waitForFileStable(changedFile);

    const data = read(target, ctx.options.achievement.lang);
    if (!data) return;

    const achievedNow = data.list.filter((t) => t.achieved);
    // First time we ever see this game: record the baseline silently so a pre-existing save full of
    // already-earned trophies doesn't toast on startup. Only real unlocks afterwards notify.
    const known = kit.knownUnlocks(target, cacheLoad(target.appid), achievedNow);
    if (known) {
      const prev = new Set(known);
      let delay = 0;
      for (const t of achievedNow) {
        if (prev.has(t.id)) continue;
        debug.log(`[shadps4] Unlocked: ${data.name} - ${t.displayName}`);
        await ctx.notify(
          {
            source: target.source || 'ShadPS4 Emulator',
            appid: target.appid,
            gameDisplayName: data.name,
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

    cacheSave(target.appid, achievedNow.map((t) => t.id));
  } catch (err) {
    debug.warn(`[shadps4] handleChange failed for ${target.appid}: ${err}`);
  }
}

// Tear down any existing watchers and (re)start from the current options. Safe to call on every
// settings reload. Gated by the ShadPS4 source flag + the master notify switch.
module.exports.start = async (ctx) => {
  module.exports.stop();

  if (!kit.canStart(ctx, 'shadps4')) return;

  let targets = [];
  try {
    targets = await kit.findGames('shadps4Watch', 'discover', () => discover());
  } catch (err) {
    debug.warn(`[shadps4] discovery failed: ${err}`);
  }
  if (targets.length === 0) debug.log('[shadps4] no trophy set found yet');

  for (const target of targets) {
    try {
      // Seed the baseline up front so we never replay a back-catalogue of unlocks on launch.
      if (baseline.firstLook(target.appid) || !cacheLoad(target.appid)) {
        const data = read(target, ctx.options.achievement.lang);
        if (data) baseline.takeIn(target.appid, data.list.filter((t) => t.achieved).map((t) => t.id));
      }
      follow(target, ctx);
    } catch (err) {
      debug.warn(`[shadps4] cannot watch ${target.appid}: ${err}`);
    }
  }
  newGames.start(targets, (target) => {
    follow(target, ctx);
    changes.run(target.appid, () => handleChange(target, target.statePath || '', ctx));
  });
};

function follow(target, ctx) {
  const watched = target.statePath ? path.dirname(target.statePath) : target.xmlDir;
  const filter = target.statePath ? (name) => path.basename(name) === path.basename(target.statePath) : /trop(_\d{2})?\.xml$/i;
  const w = watchers.open(watched, { recursive: false, filter }, (evt, name) => {
    if (evt !== 'update') return;
    changes.run(target.appid, () => handleChange(target, name, ctx));
  });
  if (w) debug.log(`[shadps4] watching trophies for ${target.appid}`);
}

module.exports.stop = () => {
  newGames.stop();
  changes.clear();
  watchers.closeAll();
};

// Exposed for unit testing the pure reader.
module.exports._internal = { parseXml, read, discover, handleChange, cacheLoad, cacheSave };

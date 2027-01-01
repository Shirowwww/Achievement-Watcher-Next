'use strict';

/*
  PS3 ports installed by RecompLauncher (elripalda/RecompLauncher; Vajra, Redgrave961/Vajra, first).
  The port folder holds recomplauncher.json, whose inputs[].check.ids name the PS3 discs it takes;
  the port writes everything to {data}, <port>/recompdata under the launcher (RECOMPLAUNCHER_DATA),
  the port's own folder when run on its own. The game path it was given stays in a <data>/*.ini as
  game=<PS3_GAME folder or decrypted .iso>, or under a key of the port's own (Puppeteer: Recompiled,
  #328: SPELMAP=), and a port may unpack its disc into <data>/disc. Its runtime (Redgrave961/ps3recomp, PS3_GAMEDATA_ROOT =
  <data>/user) opens <data>/user/dev_hdd0/game/<title>/TROPDIR first, then the disc's, and saves
  <data>/user/trophies/<NPWRnnnnn_NN>.json. A port on upstream's runtime drops the _NN, and may keep
  its gamedata folder beside the saves its manifest names. Only data is read: nothing is run.
*/

const path = require('path');
const formats = require(path.join(__dirname, 'ps4RecompTrophies.js'));
const { isRegularFile, isRealDirectory } = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));
const recompLauncher = require(path.join(__dirname, '..', 'util', 'recompLauncher.js'));
const iso = require(path.join(__dirname, '..', 'util', 'iso9660.js'));
const { allowedFromConfig } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));

const MANIFEST = 'recomplauncher.json';
const DATA_DIR = 'recompdata';
const MAX_MANIFEST_BYTES = 256 * 1024;
const MAX_INI_BYTES = 64 * 1024;
const MAX_INI_FILES = 16;
const MAX_SETS = 16;
// PS3 discs (BLES, BCUS, BLJM...) and PSN titles (NPEB, NPUA...); a PSP title (NPUH, ULUS) is not one.
const PS3_TITLE_ID = /^(?:B[CL][AEHJKU][A-Z]|NP[AEHJKU][AB])\d{5}$/;
const SET_ID = /^NPWR\d{5}_\d{2}$/;
const DISC_GAME = 'PS3_GAME';
// Where a ps3recomp runtime keeps <set>.json under {data}: Vajra's PS3_GAMEDATA_ROOT, else the runtime's default.
const GAMEDATA_ROOTS = ['user', 'gamedata'];
const ANY_KEY = ['[\\w.-]+'];
const LOOKS_LIKE_PATH = /[\\/]|\.iso$/i;

const textOf = (buffer) => (buffer ? buffer.toString('utf8').replace(/^\uFEFF/, '') : '');
// A launcher may write its .ini in the Windows code page: an accent there is not valid UTF-8.
const iniText = (buffer) => (textOf(buffer).includes('\uFFFD') ? buffer.toString('latin1') : textOf(buffer));

// { name, titleIds, saves } of a manifest that takes a PS3 disc, else null.
function manifestOf(root) {
  let parsed;
  try {
    parsed = JSON.parse(textOf(formats.readBounded(path.join(root, MANIFEST), MAX_MANIFEST_BYTES)));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.inputs)) return null;
  const ids = parsed.inputs.flatMap((input) => (input && input.check && Array.isArray(input.check.ids) ? input.check.ids : []));
  const titleIds = new Set(ids.filter((id) => typeof id === 'string' && PS3_TITLE_ID.test(id)));
  if (titleIds.size === 0) return null;
  const saves = (Array.isArray(parsed.saves) ? parsed.saves : []).filter((entry) => typeof entry === 'string');
  return { name: typeof parsed.name === 'string' ? parsed.name : '', titleIds, saves };
}

const isPort = (root) => manifestOf(root) !== null;
const dataDirOf = (root) => (isRealDirectory(path.join(root, DATA_DIR)) ? path.join(root, DATA_DIR) : root);

// The game= (or `keys`=) paths of the port's own .ini files in {data}, as the port would open them. ANY_KEY takes what reads as a path.
function gamePaths(data, ctx, keys = ['game']) {
  const line = new RegExp(`^\\s*(?:${keys.join('|')})\\s*=\\s*(.+?)\\s*$`, 'i');
  const found = new Map();
  const files = ctx
    .readDirectory(data)
    .filter((entry) => entry.isFile() && /\.ini$/i.test(entry.name))
    .slice(0, MAX_INI_FILES);
  for (const entry of files) {
    for (const text of iniText(formats.readBounded(path.join(data, entry.name), MAX_INI_BYTES)).split(/\r?\n/)) {
      const match = line.exec(text);
      if (!match || (keys === ANY_KEY && !LOOKS_LIKE_PATH.test(match[1]))) continue;
      // A share on another server is never opened: that sends the Windows login there.
      if (allowedFromConfig(match[1], data)) found.set(match[1], ctx.localPath(data, match[1]));
    }
  }
  return [...found.values()];
}

const isGameRoot = (dir) => isRegularFile(path.join(dir, 'PARAM.SFO')) && isRealDirectory(path.join(dir, 'TROPDIR'));

/*
  The disc at a game path: a decrypted .iso, a PS3_GAME folder or the folder holding it. Each
  answers its PARAM.SFO, its TROPDIR set names, and where one set's TROPHY.TRP is.
*/
function discAt(gamePath, ctx) {
  if (/\.iso$/i.test(gamePath) && isRegularFile(gamePath)) {
    return {
      gameRoot: '',
      sfo: () => iso.readFile(gamePath, `${DISC_GAME}/PARAM.SFO`, formats.MAX_SMALL_BYTES),
      sets: () => (iso.listDirectory(gamePath, `${DISC_GAME}/TROPDIR`) || []).filter((entry) => entry.isDirectory).map((entry) => entry.name),
      trophy: (set) => ({ trophyFile: gamePath, trophyEntry: `${DISC_GAME}/TROPDIR/${set}/TROPHY.TRP` }),
    };
  }
  const gameRoot = [gamePath, path.join(gamePath, DISC_GAME)].find(isGameRoot);
  if (!gameRoot) return null;
  return {
    gameRoot,
    sfo: () => formats.readBounded(path.join(gameRoot, 'PARAM.SFO'), formats.MAX_SMALL_BYTES),
    sets: () => ctx.readDirectory(path.join(gameRoot, 'TROPDIR')).filter((entry) => entry.isDirectory()).map((entry) => entry.name),
    trophy: (set) => (isRegularFile(path.join(gameRoot, 'TROPDIR', set, 'TROPHY.TRP')) ? { trophyFile: path.join(gameRoot, 'TROPDIR', set, 'TROPHY.TRP'), trophyEntry: '' } : null),
  };
}

// The gamedata folders beside the saves a manifest names under {data}: {data}/opslag/savedata gives opslag/gamedata.
function savedGamedata(saves) {
  return saves
    .map((entry) => /^\{data\}[\\/](.+)$/.exec(entry))
    .filter(Boolean)
    .map((match) => match[1].split(/[\\/]+/).slice(0, -1))
    .filter((folders) => folders.length > 0 && !folders.includes('..') && !GAMEDATA_ROOTS.includes(folders[0]))
    .map((folders) => path.join(...folders, 'gamedata'));
}

function trophiesDirOf(data, saves) {
  const declared = savedGamedata(saves);
  const root = [...GAMEDATA_ROOTS, ...declared].find((sub) => isRealDirectory(path.join(data, sub, 'trophies'))) || declared[0] || GAMEDATA_ROOTS[0];
  return path.join(data, root, 'trophies');
}

/*
  The discs of the port the manifest accepts, one per title id: copies hold the same trophies. The
  path its .ini gives as game= first, else one under any other key, else the copy unpacked beside it.
*/
function acceptedDiscs(root, data, titleIds, ctx) {
  const sources = [
    () => gamePaths(data, ctx),
    () => gamePaths(data, ctx, ANY_KEY),
    () => [data, path.join(data, 'disc'), path.join(root, 'disc')],
  ];
  for (const paths of sources) {
    const discs = new Map();
    for (const gamePath of new Set(paths())) {
      const disc = discAt(gamePath, ctx);
      const sfo = disc && (formats.readSfo(disc.sfo()) || {});
      if (disc && titleIds.has(sfo.TITLE_ID) && !discs.has(sfo.TITLE_ID)) discs.set(sfo.TITLE_ID, { disc, sfo });
    }
    if (discs.size > 0) return [...discs.values()];
  }
  return [];
}

// What the runtime may name a set's unlock file: upstream drops the _NN, so only for a prefix one set has.
function progressNames(set, sets) {
  const prefix = set.slice(0, 9);
  return sets.filter((other) => other.startsWith(prefix)).length === 1 ? [`${set}.json`, `${prefix}.json`] : [`${set}.json`];
}

// One game per trophy set of the one disc the port was given and accepts; [] when it is not a launcher port.
function games(root, ctx) {
  const manifest = manifestOf(root);
  if (!manifest) return [];
  const data = dataDirOf(root);
  const accepted = acceptedDiscs(root, data, manifest.titleIds, ctx);
  if (accepted.length !== 1) {
    ctx.debug.log(`[ps3recomp] '${root}': RecompLauncher port without one accepted disc (${accepted.length} found)`);
    return [];
  }
  const [{ disc, sfo }] = accepted;
  const titleId = sfo.TITLE_ID;
  const update = path.join(data, 'user', 'dev_hdd0', 'game', titleId, 'TROPDIR');
  const trophies = trophiesDirOf(data, manifest.saves);
  const exe = recompLauncher.gameProgram(root);
  const sets = disc
    .sets()
    .filter((set) => SET_ID.test(set))
    .slice(0, MAX_SETS);
  return sets
    .map((set) => {
      const patched = path.join(update, set, 'TROPHY.TRP');
      const list = isRegularFile(patched) ? { trophyFile: patched, trophyEntry: '' } : disc.trophy(set);
      return list && { set, list };
    })
    .filter(Boolean)
    .map(({ set, list }) => ({ set, list, names: progressNames(set, sets) }))
    .map(({ set, list, names }) => ({
      appid: `ps3recomp-${set}`,
      installRoot: root,
      gameRoot: disc.gameRoot,
      titleId,
      title: sfo.TITLE || manifest.name || titleId,
      npcommid: set,
      ...list,
      exe,
      trophiesDir: trophies,
      progressFile: path.join(trophies, names.find((name) => isRegularFile(path.join(trophies, name))) || names[0]),
      progressNames: names,
    }));
}

module.exports = { games, isPort, gamePaths, discAt, MANIFEST };

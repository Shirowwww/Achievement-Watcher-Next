'use strict';

/*
  Grand Theft Auto VI with the Meritline mod (github.com/iamdopamine/Meritline), a DLL an unofficial
  PC runtime loads from its mods folder. The mod keeps its progress in
  %LOCALAPPDATA%\victory\Achievements\progress.txt (src/state.rs): a "# id percent unlocked_unix"
  header, then one "<id> <percent> <unix seconds>" line per achievement it has seen, ids 1 to 54, a
  time of 0 while locked. It writes progress.tmp then renames it over progress.txt. The list is the
  mod's own (src/catalog_*.tsv, src/data.rs) bundled in assets/meritline.json, its pictures the
  repository's icons/<id>.png at the same commit, fetched once into the cache.
  Synchronous and dependency-free: the Watchdog loads this file through sharedAppModule.
*/

const fs = require('fs');
const path = require('path');
const fsProbe = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));
const { hostPath, listHosts, hostsFor } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));
const art = require(path.join(__dirname, 'recompPortArt.js'));

const SOURCE = 'Meritline';
const TYPE = 'meritline';
const APPID = `${TYPE}-gta6`;
const STATE_FILE = 'progress.txt';
const STATE_DIR = ['victory', 'Achievements'];
const SCHEMA = require(path.join(__dirname, '..', 'assets', 'meritline.json'));
const COUNT = SCHEMA.achievements.length;
const PICTURES = { id: TYPE, icons: { from: 'files', url: SCHEMA.icons } };
// Meritline's 14 catalogs; Latin American Spanish reads the Spanish one.
const LANGUAGE_ALIASES = { latam: 'spanish' };
const MAX_STATE_BYTES = 64 * 1024;
// The LARP runtime's own program: src/input_lock.rs hooks only a host of this name.
const RUNTIME_EXE = 'larp.exe';
const ROW = /^(\d+)\s+(\d+)\s+(\d+)$/;

let _dataRoot = '';
let debug = { log() {}, warn() {}, error() {} };

function dataRoot() {
  if (!_dataRoot) _dataRoot = require(path.join(__dirname, '..', 'util', 'userDataPath.js')).userDataDir();
  return _dataRoot;
}

function setDataRoot(dir) {
  _dataRoot = dir ? path.resolve(String(dir)) : '';
}

function initDebug({ isDev, userDataPath }) {
  if (!_dataRoot && userDataPath) setDataRoot(userDataPath);
  debug = new (require(path.join(__dirname, '..', 'util', 'logger.js')))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
}

// AmericasLauncher's runner ids: the config field naming the runner's folder, and its default under LOCALAPPDATA.
const RUNNERS = {
  'cnf:community': ['CnfCommunityFolder', 'CNF-Larp-Community'],
  cnf: ['CnfFolder', 'CNF-Larp'],
  'cnf:official': ['CnfFolder', 'CNF-Larp'],
  'cnf:amd': ['CnfAmdFolder', 'CNF-Larp-AMD'],
  revictory: ['ReVIctoryFolder', 'victory'],
};
const LAUNCHER_DIR = 'AmericasLauncher';
const ENV_NAME = 'VICTORY_ACH_DIR';
const PS1_LITERAL = /^\s*\$env:VICTORY_ACH_DIR\s*=\s*(['"])([^'"$`]+)\1\s*$/i;
const PS1_JOINED = /^\s*\$env:VICTORY_ACH_DIR\s*=\s*Join-Path\s+\$here\s+(['"])([^'"$`]+)\1\s*$/i;

function readJson(file) {
  const text = fsProbe.readStrictText(file, MAX_STATE_BYTES);
  try {
    const value = text === null ? null : JSON.parse(text.replace(/^﻿/, ''));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

const localOn = (host, value) => {
  const text = String(value || '').trim();
  if (!text) return '';
  return /^[a-zA-Z]:[\\/]/.test(text) && process.platform !== 'win32' ? host.localPath(text) || '' : text;
};

/*
  The progress folder AmericasLauncher's runner gives Meritline through VICTORY_ACH_DIR: its
  launch-options.json Env, overridden by the last literal assignment in the runner's bin/launch.ps1.
  '' when the launcher is not set up on this host or names none.
*/
function launcherStateDir(host) {
  const home = hostPath(host, 'LOCALAPPDATA', LAUNCHER_DIR);
  const config = home && readJson(path.join(home, 'config.json'));
  if (!config) return '';
  const id = String(config.OneClickRunnerId || config.SelectedRunnerId || '').toLowerCase();
  if (!Object.hasOwn(RUNNERS, id)) return '';
  const [field, folder] = RUNNERS[id];
  const runnerRoot = localOn(host, config[field]) || hostPath(host, 'LOCALAPPDATA', folder);
  const options = readJson(path.join(home, 'launch-options.json'));
  const env = options && options[id] && typeof options[id].Env === 'object' ? options[id].Env || {} : {};
  const key = Object.keys(env).find((name) => name.toUpperCase() === ENV_NAME);
  let value = key ? localOn(host, env[key]) : '';
  const script = fsProbe.readStrictText(path.join(runnerRoot, 'bin', 'launch.ps1'), MAX_STATE_BYTES);
  const assignment = (script || '').split(/\r?\n/).findLast((line) => /^\s*\$env:VICTORY_ACH_DIR\s*=/i.test(line));
  if (assignment) {
    const literal = PS1_LITERAL.exec(assignment);
    const joined = PS1_JOINED.exec(assignment);
    // $here is the folder of launch.ps1 itself.
    if (literal) value = localOn(host, literal[2]);
    else if (joined) value = path.join(runnerRoot, 'bin', joined[2]);
    else debug.warn(`[meritline] '${runnerRoot}' sets ${ENV_NAME} with an expression that cannot be read`);
  }
  return value ? path.resolve(runnerRoot, value) : '';
}

// progress.txt on every host (each Wine or Proton prefix on Linux), a missing one included; a folder the launcher names first.
function stateFiles() {
  const files = [];
  for (const host of listHosts()) {
    let moved = '';
    try {
      moved = launcherStateDir(host);
    } catch (err) {
      debug.warn(`[meritline] AmericasLauncher settings not read: ${err.message || err}`);
    }
    if (moved) files.push(path.join(moved, STATE_FILE));
    const own = hostPath(host, 'LOCALAPPDATA', ...STATE_DIR, STATE_FILE);
    if (own) files.push(own);
  }
  return [...new Set(files)];
}

// The progress file written last, or '' when no host has one: the runtime runs in one host at a time.
function stateFile(candidates = stateFiles()) {
  let newest = '';
  let newestTime = -1;
  for (const file of candidates) {
    try {
      const stat = fs.statSync(file);
      if (stat.isFile() && stat.mtimeMs > newestTime) {
        newest = file;
        newestTime = stat.mtimeMs;
      }
    } catch {
      /* not on this host */
    }
  }
  return newest;
}

/*
  Map(id -> { percent, time }) read the way Meritline's Progress::from_text reads it: a line that is
  not three whole numbers is skipped, an id outside 1..54 is dropped, a repeated id keeps the highest
  percent and the earliest unlock. Throws on text with neither the header nor a row, so a file that
  is not Meritline's never reads as everything locked.
*/
function parseProgress(text) {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
  const progress = new Map();
  let header = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('#')) {
      header = true;
      continue;
    }
    const row = ROW.exec(line);
    if (!row) continue;
    const [id, percent, time] = row.slice(1).map(Number);
    if (id < 1 || id > COUNT) continue;
    const known = progress.get(id) || { percent: 0, time: 0 };
    progress.set(id, {
      percent: Math.max(known.percent, Math.min(percent, 100)),
      time: time === 0 ? known.time : known.time === 0 ? time : Math.min(known.time, time),
    });
  }
  if (!header && progress.size === 0) throw new Error('no Meritline header and no progress row');
  return progress;
}

// The progress file read whole, or null when it is missing, too large or not Meritline's.
function readProgress(file) {
  const text = file ? fsProbe.readStrictText(String(file), MAX_STATE_BYTES) : null;
  if (text === null) return null;
  try {
    return parseProgress(text);
  } catch (err) {
    debug.warn(`[meritline] '${file}' not read: ${err.message || err}`);
    return null;
  }
}

/*
  Whether a process is GTA VI with Meritline: named larp.exe, on a host where Meritline's folder
  exists. The mod creates it with achievements.log as soon as it loads, wherever it was installed
  from; the host is the prefix `exePath` sits in when that can be told, else any.
*/
function runsMeritline(processName, exePath, hosts) {
  if (String(processName || '').toLowerCase() !== RUNTIME_EXE) return false;
  // Resolved only for larp.exe: every process start on the machine goes through the name check above.
  return (hosts || hostsFor(exePath)).some((host) => fsProbe.isDirectory(hostPath(host, 'LOCALAPPDATA', ...STATE_DIR) || '') || fsProbe.isDirectory(launcherStateDir(host)));
}

function scan() {
  const file = stateFile();
  if (!file || readProgress(file) === null) return [];
  debug.log(`[meritline] progress found in '${file}'`);
  return [{ appid: APPID, source: 'Meritline', data: { type: TYPE, stateFile: file, dataDir: path.dirname(file) } }];
}

const fileOf = (data) => (data && typeof data === 'object' && data.stateFile && fs.existsSync(data.stateFile) ? data.stateFile : stateFile());

/*
  Every achievement the file names: unlocked when it has a time, as Meritline counts it, and its
  percent as progress out of 100 (the counters, such as 250 stunts, are only known as a percent).
*/
function getAchievements(data) {
  const progress = readProgress(fileOf(data));
  if (!progress) return [];
  return [...progress]
    .filter(([, state]) => state.time > 0 || state.percent > 0)
    .map(([id, state]) => ({
      id: String(id),
      achieved: state.time > 0,
      earned_time: state.time,
      CurProgress: state.percent,
      MaxProgress: 100,
    }));
}

// The mod's text in `lang`, English for a language Meritline has no catalog for.
function textFor(lang) {
  const wanted = LANGUAGE_ALIASES[lang] || lang;
  return SCHEMA.text[wanted] || SCHEMA.text.english;
}

// The bundled list in the app's language, its pictures brought into the cache first.
async function getGameData(data, lang = 'english') {
  let picturesOwed = 0;
  try {
    picturesOwed = await art.ensurePictures(PICTURES, {}, SCHEMA, dataRoot());
  } catch (err) {
    picturesOwed = 1;
    debug.warn(`[meritline] achievement pictures not fetched: ${err.message || err}`);
  }
  const text = textFor(lang);
  const english = SCHEMA.text.english;
  const list = SCHEMA.achievements.map((entry, index) => {
    const icon = art.pictureOf(PICTURES, entry, dataRoot());
    return {
      name: entry.name,
      displayName: text[index][0],
      description: text[index][1],
      hidden: 0,
      gamerscore: entry.gamerscore,
      icon,
      icongray: icon,
      rarityName: english[index][0],
      rarityDescription: english[index][1],
    };
  });
  return {
    name: SCHEMA.title,
    appid: APPID,
    img: {},
    ...(picturesOwed > 0 ? { artPending: true } : {}),
    achievement: { total: list.length, list },
  };
}

module.exports = {
  SOURCE,
  TYPE,
  APPID,
  STATE_FILE,
  TITLE: SCHEMA.title,
  RUNTIME_EXE,
  runsMeritline,
  setDataRoot,
  initDebug,
  stateFiles,
  stateFile,
  parseProgress,
  readProgress,
  scan,
  getAchievements,
  getGameData,
};

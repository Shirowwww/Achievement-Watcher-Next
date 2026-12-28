'use strict';

// Dead Space 2 MarkerPatch (github.com/Wemino/MarkerPatch) adds achievement tracking to the PC
// port. The mod ships its own resources beside the game - <root>\achievements\txt\<lang>.txt (one
// "Name|Description" line per achievement) and <root>\achievements\img\<n>.png, one per line -
// so the schema is built entirely from the install the user points at, no network involved. Unlock
// state lives outside the install, in %LOCALAPPDATA%\EA Games\Dead Space 2\settings.txt, as two
// 32-bit values (Controls.AcL.X low, Controls.AcL.Y high) that together form one 64-bit bitflag.
// Only unlock state, no progress and no per-achievement timestamp.

const fs = require('fs');
const path = require('path');
const fsProbe = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));
const { isFile, isDirectory } = fsProbe;
const { findInstall, steamInstallRoots, decodeTextBuffer, achievementSupportEnabled, iconStore, gameFromResources } = require(path.join(__dirname, 'patchedGame.js'));
const { hostPaths, firstExisting } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));

// The Steam edition the mod patches: its art stands in for the art the mod does not ship.
const STEAM_APPID = '47780';
const APPID = `markerpatch-${STEAM_APPID}`;
const EXECUTABLE = 'deadspace2.exe';
const INI_FILE = 'MarkerPatch.ini';
const ACHIEVEMENTS_DIR = 'achievements';
// The base game's count. MarkerPatch 3.1.0 added the 8 Severed achievements (51-58, #171), so the
// real length is read from the mod's English file, up to the 64 bits the unlock flag holds.
const TOTAL = 51;
const FLAG_BITS = 64;
const STATE_RELATIVE_PATH = path.join('EA Games', 'Dead Space 2', 'settings.txt');

const icons = iconStore('markerpatch', STEAM_APPID);
module.exports.setIconRoot = icons.setRoot;

let debug = { log() {}, warn() {}, error() {} };
// The app hands its scan-wide listing memo here (util/dirCache.js); the Watchdog, which loads this
// file on its own, keeps reading the folders directly.
let readDirectory = fsProbe.readDirectory;

module.exports.initDebug = ({ isDev, userDataPath, listDirectory: reader }) => {
  debug = new (require(path.join(__dirname, '..', 'util', 'logger.js')))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
  readDirectory = fsProbe.directoryLister(reader);
};

// A folder is a MarkerPatch install only when every piece is there: the executable, the ini and
// both resource folders. Anything less is left alone (same discipline as ff7.detect).
function detect(dir) {
  const root = dir ? path.resolve(String(dir)) : '';
  const empty = { detected: false, root };
  if (!root) return empty;

  const paths = {
    root,
    exe: path.join(root, EXECUTABLE),
    ini: path.join(root, INI_FILE),
    textDir: path.join(root, ACHIEVEMENTS_DIR, 'txt'),
    imagesDir: path.join(root, ACHIEVEMENTS_DIR, 'img'),
  };
  if (!isFile(paths.exe) || !isFile(paths.ini) || !isDirectory(paths.textDir) || !isDirectory(paths.imagesDir)) return empty;
  return { detected: true, root, paths };
}

function parseUint32(raw) {
  const value = String(raw || '').trim();
  if (!value || !/^(0x[0-9a-f]+|\d+)$/i.test(value)) return null;
  let parsed;
  try {
    parsed = BigInt(value);
  } catch {
    return null;
  }
  return parsed >= 0n && parsed <= 0xffffffffn ? parsed : null;
}

// Both halves have to read as a valid 32-bit value, or the flag is refused outright rather than
// read as half of itself.
function parseSettingsFlag(text) {
  let low = null;
  let high = null;
  for (const line of String(text || '').split(/\r?\n/)) {
    const match = /^\s*Controls\.AcL\.([XY])\s*=\s*([^;#\s]+)/i.exec(line);
    if (!match) continue;
    const value = parseUint32(match[2]);
    if (match[1].toUpperCase() === 'X') low = value;
    else high = value;
  }
  if (low === null || high === null) return null;
  return low | (high << 32n);
}

// settings.txt on every host: the game writes it in %LOCALAPPDATA% of the host it runs in.
function stateFilePaths() {
  return hostPaths('LOCALAPPDATA', STATE_RELATIVE_PATH);
}

// The state file in use: the first one that exists, else where the game would write it first.
function stateFilePath() {
  return firstExisting(stateFilePaths());
}

// The unlock state sits outside the install, so the library's reuse check has to look at it too:
// every host's settings.txt, a missing one included, since the game may create it later.
function stateFiles() {
  return stateFilePaths();
}

function readState(stateFile) {
  const target = String(stateFile || '');
  if (!target || !isFile(target)) return null;
  try {
    return parseSettingsFlag(decodeTextBuffer(fs.readFileSync(target)));
  } catch {
    return null;
  }
}

function detectedIn(folder) {
  const found = detect(folder);
  return found.detected ? found : null;
}

// There is only one title here, so the first match wins.
const discover = (dir) => findInstall(dir, { detect: detectedIn, readDirectory });

function scan(dir) {
  const found = discover(dir);
  if (!found) return [];
  if (!achievementSupportEnabled(found.paths.ini)) {
    debug.log(`[markerpatch] AchievementSupport is off in '${found.paths.ini}' - skipped`);
    return [];
  }
  debug.log(`[markerpatch] Dead Space 2 found in '${found.root}'`);
  return [
    {
      appid: APPID,
      source: 'MarkerPatch',
      data: { type: 'markerpatch', root: found.root, exe: found.paths.exe, ini: found.paths.ini, path: found.root },
    },
  ];
}

const knownInstallRoots = (options) => steamInstallRoots(STEAM_APPID, options);

async function getGameData(data, lang = 'english') {
  const info = data && typeof data === 'object' ? data : {};
  const found = detect(info.root);
  if (!found.detected) throw new Error(`MarkerPatch: '${info.root}' no longer carries the achievements resources`);
  return gameFromResources(found.paths, { mod: 'MarkerPatch', title: 'Dead Space 2', appid: APPID, idPrefix: 'MARKERPATCH_', fits: (count) => count > 0 && count <= FLAG_BITS, iconDir: icons.dir() }, lang);
}

// Unlock state only, decoded from the one 64-bit flag. Locked entries are simply absent, and a bit
// the installed resources do not describe is dropped by the caller's schema lookup.
function getAchievements(data) {
  const info = data && typeof data === 'object' ? data : {};
  const iniPath = info.ini || (info.root ? path.join(info.root, INI_FILE) : '');
  if (iniPath && !achievementSupportEnabled(iniPath)) return [];

  const flag = readState(stateFilePath());
  if (flag === null) return [];

  const list = [];
  for (let index = 0; index < FLAG_BITS; index += 1) {
    if ((flag & (1n << BigInt(index))) !== 0n) list.push({ id: `MARKERPATCH_${index}`, achieved: true, earned_time: 0 });
  }
  return list;
}

module.exports.APPID = APPID;
module.exports.STEAM_APPID = STEAM_APPID;
module.exports.TOTAL = TOTAL;
module.exports.EXECUTABLE = EXECUTABLE;
module.exports.INI_FILE = INI_FILE;
module.exports.detect = detect;
module.exports.discover = discover;
module.exports.scan = scan;
module.exports.knownInstallRoots = knownInstallRoots;
module.exports.getGameData = getGameData;
module.exports.getAchievements = getAchievements;
module.exports.parseSettingsFlag = parseSettingsFlag;
module.exports.achievementSupportEnabled = achievementSupportEnabled;
module.exports.stateFilePath = stateFilePath;
module.exports.stateFilePaths = stateFilePaths;
module.exports.stateFiles = stateFiles;
module.exports.readState = readState;
module.exports.iconDirFor = icons.dir;
module.exports.decodeTextBuffer = decodeTextBuffer;

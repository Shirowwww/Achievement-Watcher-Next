'use strict';

// Alice: Madness Returns MadnessPatch (github.com/Wemino/MadnessPatch) adds achievement tracking
// to the PC port, installed as <root>\Binaries\Win32\dinput8.dll. The mod ships its own resources
// beside it - <root>\Binaries\Win32\Achievements\txt\<lang>.txt (one "Name|Description" line per
// achievement, 45 lines) and \Achievements\img\<n>.png (0..44) - so the schema is built entirely
// from the install the user points at, no network involved. Unlock state lives per save profile, in
// Documents\My Games\Alice Madness Returns\AliceGame\CheckPoint\<profile>\Achievements.txt, one
// "UnlockFlag = <decimal>" line holding a single 64-bit bitflag. Only unlock state, no progress and
// no per-achievement timestamp. Documents is resolved from the shell folder, never guessed from
// %USERPROFILE% alone - a redirected Documents folder is common enough to matter.

const fs = require('fs');
const path = require('path');
const fsProbe = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));
const { isFile, isDirectory } = fsProbe;
const { findInstall, steamInstallRoots, decodeTextBuffer, achievementSupportEnabled, iconStore, gameFromResources } = require(path.join(__dirname, 'patchedGame.js'));

// The Steam edition the mod patches: its art stands in for the art the mod does not ship.
const STEAM_APPID = '19680';
const APPID = `madnesspatch-${STEAM_APPID}`;
const EXECUTABLE = 'AliceMadnessReturns.exe';
const INI_FILE = 'MadnessPatch.ini';
const PROXY_DLL = 'dinput8.dll';
const ACHIEVEMENTS_DIR = 'Achievements';
const TOTAL = 45;
const CHECKPOINT_RELATIVE_PATH = path.join('My Games', 'Alice Madness Returns', 'AliceGame', 'CheckPoint');
const STATE_FILE = 'Achievements.txt';

// Candidate install roots below whatever folder the user added - the game root itself, or the
// Binaries\Win32 folder directly.
const CANDIDATE_SUBPATHS = ['', 'Binaries/Win32', 'Alice2/Binaries/Win32', 'Game/Alice2/Binaries/Win32'];

const icons = iconStore('madnesspatch', STEAM_APPID);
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

function inspectCandidate(candidateRoot) {
  const paths = {
    root: path.resolve(candidateRoot),
    exe: path.join(candidateRoot, EXECUTABLE),
    ini: path.join(candidateRoot, INI_FILE),
    proxy: path.join(candidateRoot, PROXY_DLL),
    textDir: path.join(candidateRoot, ACHIEVEMENTS_DIR, 'txt'),
    imagesDir: path.join(candidateRoot, ACHIEVEMENTS_DIR, 'img'),
  };
  const detected = isFile(paths.exe) && isFile(paths.ini) && isFile(paths.proxy) && isDirectory(paths.textDir) && isDirectory(paths.imagesDir);
  return { detected, paths };
}

// A folder is a MadnessPatch install only when every piece is there: the executable, the ini, the
// proxy dll and both resource folders. `dir` may be the game root or already Binaries\Win32.
function detect(dir) {
  const root = dir ? path.resolve(String(dir)) : '';
  const empty = { detected: false, root };
  if (!root) return empty;

  for (const sub of CANDIDATE_SUBPATHS) {
    const candidateRoot = sub ? path.join(root, sub) : root;
    const found = inspectCandidate(candidateRoot);
    if (found.detected) return { detected: true, root: found.paths.root, paths: found.paths };
  }
  return empty;
}

// The mod writes one decimal, up to 64 bits - unlike Dead Space 2's split X/Y pair.
function parseUnlockFlag(text) {
  let raw = '';
  for (const line of String(text || '').split(/\r?\n/)) {
    const match = /^\s*UnlockFlag\s*=\s*([^;#\s]+)/i.exec(line);
    if (match) raw = match[1];
  }
  if (!/^\d+$/.test(raw)) return null;
  let flag;
  try {
    flag = BigInt(raw);
  } catch {
    return null;
  }
  return flag >= 0n && flag <= 0xffffffffffffffffn ? flag : null;
}

function readProfileState(stateFile) {
  const target = String(stateFile || '');
  if (!target || !isFile(target)) return null;
  try {
    return parseUnlockFlag(decodeTextBuffer(fs.readFileSync(target)));
  } catch {
    return null;
  }
}

// Where the mod keeps every save profile's unlock state: under Documents of the host the game runs
// in, so one root per host (each Wine prefix on Linux).
function checkpointRoots() {
  const { documentsFolders } = require(path.join(__dirname, '..', 'util', 'appHosts.js'));
  return documentsFolders().map((docs) => path.join(docs, CHECKPOINT_RELATIVE_PATH));
}

// Every profile that has a state file, newest first, under one checkpoint root or several.
function listProfiles(roots = checkpointRoots()) {
  const profiles = [];
  for (const root of [].concat(roots)) {
    if (!root || !isDirectory(root)) continue;
    for (const entry of readDirectory(root)) {
      if (!entry.isDirectory()) continue;
      const file = path.join(root, entry.name, STATE_FILE);
      if (!isFile(file)) continue;
      let mtimeMs = 0;
      try {
        mtimeMs = fs.statSync(file).mtimeMs;
      } catch {
        /* keep it at 0, still a valid profile */
      }
      profiles.push({ profile: entry.name, file, mtimeMs });
    }
  }
  return profiles.sort((left, right) => right.mtimeMs - left.mtimeMs || left.profile.localeCompare(right.profile));
}

// What the unlock state is read from, for the library's reuse check: each profile's file, and the
// checkpoint folders themselves, whose time moves when a new profile folder appears.
function stateFiles(roots = checkpointRoots()) {
  return [...[].concat(roots), ...listProfiles(roots).map((entry) => entry.file)];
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
    debug.log(`[madnesspatch] AchievementSupport is off in '${found.paths.ini}' - skipped`);
    return [];
  }
  debug.log(`[madnesspatch] Alice: Madness Returns found in '${found.root}'`);
  return [
    {
      appid: APPID,
      source: 'MadnessPatch',
      data: { type: 'madnesspatch', root: found.root, exe: found.paths.exe, ini: found.paths.ini, path: found.root },
    },
  ];
}

const knownInstallRoots = (options) => steamInstallRoots(STEAM_APPID, options);

async function getGameData(data, lang = 'english') {
  const info = data && typeof data === 'object' ? data : {};
  const found = detect(info.root);
  if (!found.detected) throw new Error(`MadnessPatch: '${info.root}' no longer carries the achievements resources`);
  return gameFromResources(found.paths, { mod: 'MadnessPatch', title: 'Alice: Madness Returns', appid: APPID, idPrefix: 'MADNESSPATCH_', fits: (count) => count === TOTAL, iconDir: icons.dir() }, lang);
}

// Unlock state for the library view, merged across every profile: a game played under more than
// one profile is still one library entry. Live notifications diff per profile instead - see
// watchdog/console/madnesspatchWatch.js.
function getAchievements(data) {
  const info = data && typeof data === 'object' ? data : {};
  const iniPath = info.ini || (info.root ? path.join(info.root, INI_FILE) : '');
  if (iniPath && !achievementSupportEnabled(iniPath)) return [];

  let merged = 0n;
  for (const entry of listProfiles()) {
    const flag = readProfileState(entry.file);
    if (flag !== null) merged |= flag;
  }

  const list = [];
  for (let index = 0; index < TOTAL; index += 1) {
    if ((merged & (1n << BigInt(index))) !== 0n) list.push({ id: `MADNESSPATCH_${index}`, achieved: true, earned_time: 0 });
  }
  return list;
}

module.exports.APPID = APPID;
module.exports.STEAM_APPID = STEAM_APPID;
module.exports.TOTAL = TOTAL;
module.exports.EXECUTABLE = EXECUTABLE;
module.exports.INI_FILE = INI_FILE;
module.exports.STATE_FILE = STATE_FILE;
module.exports.detect = detect;
module.exports.discover = discover;
module.exports.scan = scan;
module.exports.knownInstallRoots = knownInstallRoots;
module.exports.getGameData = getGameData;
module.exports.getAchievements = getAchievements;
module.exports.parseUnlockFlag = parseUnlockFlag;
module.exports.achievementSupportEnabled = achievementSupportEnabled;
module.exports.checkpointRoots = checkpointRoots;
module.exports.listProfiles = listProfiles;
module.exports.stateFiles = stateFiles;
module.exports.readProfileState = readProfileState;
module.exports.iconDirFor = icons.dir;
module.exports.decodeTextBuffer = decodeTextBuffer;

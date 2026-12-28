'use strict';

/*
  Where Steam installed a game, read from Steam's own files: libraryfolders.vdf names every library,
  appmanifest_<appid>.acf names the install folder. Nothing here but util/reg.js and, on Linux,
  util/steamLinux.js (both unpacked), so the Watchdog loads this through sharedAppModulePath too.
*/

const fs = require('fs');
const path = require('path');

function unescapeSteamVdf(value) {
  return String(value || '').replace(/\\(["\\])/g, '$1');
}

/*
  A library moved to another folder keeps its contentid, and Steam leaves the old path in the file:
  of the entries sharing one, keep those that exist, or the last verified when none does (unplugged).
*/
function parseSteamLibraryFoldersVdf(text, exists = fs.existsSync) {
  const entries = [];
  const re = /^\s*"(path|contentid|time_last_update_verified)"\s+"((?:\\.|[^"\\])*)"/gm;
  let m = null;
  while ((m = re.exec(String(text || '')))) {
    if (m[1] === 'path') entries.push({ dir: unescapeSteamVdf(m[2]), id: '', verified: 0 });
    else if (entries.length && m[1] === 'contentid') entries[entries.length - 1].id = m[2];
    else if (entries.length) entries[entries.length - 1].verified = Number(m[2]) || 0;
  }
  return entries
    .filter((entry) => {
      const twins = entries.filter((other) => entry.id && other.id === entry.id);
      if (twins.length < 2) return true;
      const present = twins.filter((other) => exists(other.dir));
      if (present.length) return present.includes(entry);
      return twins.reduce((best, other) => (other.verified >= best.verified ? other : best)) === entry;
    })
    .map((entry) => entry.dir);
}

function parseSteamAppManifestAcf(text) {
  const out = { appid: '', name: '', installDir: '' };
  const re = /^\s*"(appid|name|installdir)"\s+"((?:\\.|[^"\\])*)"/gm;
  let m = null;
  while ((m = re.exec(String(text || '')))) {
    if (m[1] === 'appid') out.appid = unescapeSteamVdf(m[2]);
    else if (m[1] === 'name') out.name = unescapeSteamVdf(m[2]);
    else if (m[1] === 'installdir') out.installDir = unescapeSteamVdf(m[2]);
  }
  return out;
}

const linuxSteam = () => require(path.join(__dirname, '..', 'util', 'steamLinux.js'));

function isSteamClientDir(dir, platform = process.platform) {
  if (platform !== 'win32') return linuxSteam().isSteamClientDir(dir);
  return Boolean(dir) && fs.existsSync(path.join(dir, 'steam.exe'));
}

// Some emulators point HKCU SteamPath at a game folder, so a value counts only where steam.exe is.
function steamClientDir(readString = require(path.join(__dirname, '..', 'util', 'reg.js')).readRegistryString, platform = process.platform) {
  if (platform !== 'win32') return linuxSteam().steamClientRoot();
  for (const [hive, key, name] of [
    ['HKCU', 'Software/Valve/Steam', 'SteamPath'],
    ['HKLM', 'Software/WOW6432Node/Valve/Steam', 'InstallPath'],
  ]) {
    try {
      const dir = readString(hive, key, name);
      if (dir && fs.existsSync(path.join(dir, 'steam.exe'))) return path.resolve(dir);
    } catch {
      /* the next key may still answer */
    }
  }
  return '';
}

// Every steamapps folder, the client's own first.
function libraryAppsDirs(clientDir) {
  if (!clientDir) return [];
  const main = path.join(clientDir, 'steamapps');
  const dirs = [main];
  try {
    for (const root of parseSteamLibraryFoldersVdf(fs.readFileSync(path.join(main, 'libraryfolders.vdf'), 'utf8'))) {
      const apps = path.join(root, 'steamapps');
      if (!dirs.some((dir) => dir.toLowerCase() === apps.toLowerCase())) dirs.push(apps);
    }
  } catch {
    /* no library list: the main folder still answers */
  }
  return dirs;
}

// Every library root Steam knows (the folder holding steamapps), the client's own first.
function libraryRoots(clientDir) {
  return libraryAppsDirs(clientDir).map((apps) => path.dirname(apps));
}

/*
  The rows of Settings > Steam Libraries: exactly the roots libraryfolders.vdf lists, a folder Steam
  still lists staying even when its drive is unplugged. Only when that file cannot be read (Steam
  mid-write, no client) do the saved hidden folders stand in, so a glitch never forgets them.
*/
function steamLibraryList(clientDir, hidden = []) {
  let listed = false;
  try {
    const text = fs.readFileSync(path.join(clientDir, 'steamapps', 'libraryfolders.vdf'), 'utf8');
    listed = parseSteamLibraryFoldersVdf(text).length > 0;
  } catch {
    /* unreadable: the saved hidden folders stand in */
  }
  const roots = libraryRoots(clientDir);
  if (!listed) {
    const same = (a, b) => isInsideAnyFolder(a, [b]) && isInsideAnyFolder(b, [a]);
    for (const dir of hidden) if (!roots.some((root) => same(root, dir))) roots.push(dir);
  }
  return roots.map((dir) => ({ dir, shown: !isInsideAnyFolder(dir, hidden) }));
}

// Is `dir` one of `folders` or inside one? A sibling that only shares the prefix (E:\Steam2 for
// E:\Steam) is not; Windows compares without case.
function isInsideAnyFolder(dir, folders, platform = process.platform) {
  if (!dir) return false;
  const p = platform === 'win32' ? path.win32 : path;
  const key = (value) => {
    const resolved = p.resolve(String(value || ''));
    return platform === 'win32' ? resolved.toLowerCase() : resolved;
  };
  const target = key(dir);
  return (folders || []).some((folder) => {
    if (!String(folder || '').trim()) return false;
    const root = key(folder);
    return target === root || target.startsWith(root.endsWith(p.sep) ? root : root + p.sep);
  });
}

// The folder Steam installed `appid` in, or '' when it is not installed here.
function installDirOf(appid, { clientDir = steamClientDir() } = {}) {
  for (const apps of libraryAppsDirs(clientDir)) {
    try {
      const manifest = parseSteamAppManifestAcf(fs.readFileSync(path.join(apps, `appmanifest_${appid}.acf`), 'utf8'));
      const dir = manifest.installDir ? path.join(apps, 'common', manifest.installDir) : '';
      if (dir && fs.statSync(dir).isDirectory()) return dir;
    } catch {
      /* not in this library */
    }
  }
  return '';
}

/*
  HKCU\Software\Valve\Steam, `sub` being a slash path under it ('' or 'Apps/730'). The Linux client
  keeps the same tree in registry.vdf, so callers do not care which one answers.
*/
function steamRegistry(platform = process.platform, reg = require(path.join(__dirname, '..', 'util', 'reg.js'))) {
  if (platform !== 'win32') return linuxSteam().steamRegistry();
  const key = (sub) => ['Software/Valve/Steam', sub].filter(Boolean).join('/');
  return {
    exists: (sub) => reg.regKeyExists('HKCU', key(sub)),
    subkeys: (sub) => reg.listRegistryAllSubkeys('HKCU', key(sub)) || [],
    integer: (sub, name) => reg.readRegistryInteger('HKCU', key(sub), name),
    string: (sub, name) => reg.readRegistryString('HKCU', key(sub), name),
  };
}

// The running client's pid as Steam recorded it, 0 when it is not running. The pid may be stale.
function steamClientPid(platform = process.platform) {
  if (platform !== 'win32') return linuxSteam().steamClientPid();
  return Number(steamRegistry(platform).integer('ActiveProcess', 'pid')) || 0;
}

// Steam's binary KeyValues (shortcuts.vdf): 0x00 opens a map, 0x01 a string, 0x02 an int32,
// 0x07 a uint64, 0x08 closes the map.
function parseBinaryVdf(buffer) {
  let at = 0;
  const readString = () => {
    const end = buffer.indexOf(0, at);
    if (end < 0) throw new Error('unterminated string');
    const text = buffer.toString('utf8', at, end);
    at = end + 1;
    return text;
  };
  const readMap = () => {
    const map = {};
    while (at < buffer.length) {
      const type = buffer[at++];
      if (type === 0x08) return map;
      const key = readString();
      if (type === 0x00) map[key] = readMap();
      else if (type === 0x01) map[key] = readString();
      else if (type === 0x02) {
        map[key] = buffer.readInt32LE(at);
        at += 4;
      } else if (type === 0x07) at += 8;
      else throw new Error(`unknown value type ${type}`);
    }
    return map;
  };
  return readMap();
}

const field = (map, name) => {
  const key = Object.keys(map || {}).find((candidate) => candidate.toLowerCase() === name);
  return key ? map[key] : undefined;
};

const unquote = (value) => String(value || '').trim().replace(/^"|"$/g, '').replace(/[\\/]+$/, '');

/*
  Every non-Steam shortcut, for every Steam account on this PC: the exe it starts and the folder it
  starts in. Steam reads steam_appid.txt from that start folder only (checked against Steam's
  client, 2026-10-04), so an empty StartDir falls back to the exe's folder as Steam itself does.
*/
function shortcutEntries({ clientDir = steamClientDir() } = {}) {
  const entries = [];
  let accounts = [];
  try {
    accounts = fs.readdirSync(path.join(clientDir, 'userdata'), { withFileTypes: true }).filter((entry) => entry.isDirectory());
  } catch {
    return entries;
  }
  for (const account of accounts) {
    try {
      const parsed = parseBinaryVdf(fs.readFileSync(path.join(clientDir, 'userdata', account.name, 'config', 'shortcuts.vdf')));
      for (const shortcut of Object.values(field(parsed, 'shortcuts') || {})) {
        const exe = unquote(field(shortcut, 'exe'));
        if (!exe) continue;
        const startDir = unquote(field(shortcut, 'startdir')) || path.dirname(exe);
        // Stored as a signed int32; the emulator names its save folder with the unsigned number.
        const rawId = field(shortcut, 'appid');
        entries.push({ id: Number.isInteger(rawId) ? String(rawId >>> 0) : '', exe, startDir });
      }
    } catch {
      /* no shortcuts for this account, or a file Steam is rewriting */
    }
  }
  return entries;
}

function shortcutLaunches(options) {
  const launches = [];
  for (const { exe, startDir } of shortcutEntries(options)) {
    const same = (known) => known.exe.toLowerCase() === exe.toLowerCase() && known.startDir.toLowerCase() === startDir.toLowerCase();
    if (!launches.some(same)) launches.push({ exe, startDir });
  }
  return launches;
}

function shortcutExecutables(options) {
  const exes = [];
  for (const { exe } of shortcutLaunches(options)) if (!exes.some((known) => known.toLowerCase() === exe.toLowerCase())) exes.push(exe);
  return exes;
}

module.exports = {
  unescapeSteamVdf,
  parseSteamLibraryFoldersVdf,
  parseSteamAppManifestAcf,
  isSteamClientDir,
  steamClientDir,
  steamRegistry,
  steamClientPid,
  libraryAppsDirs,
  libraryRoots,
  steamLibraryList,
  isInsideAnyFolder,
  installDirOf,
  parseBinaryVdf,
  shortcutEntries,
  shortcutLaunches,
  shortcutExecutables,
};

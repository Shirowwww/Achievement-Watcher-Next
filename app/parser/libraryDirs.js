'use strict';

const path = require('path');
const saveRoots = require(path.join(__dirname, 'saveRoots.js'));
const launcherLibraries = require(path.join(__dirname, 'launcherLibraries.js'));
const { writeFileAtomicSync, readFileRetrySync, existsSettledSync, readJsonStoreSync, quarantineCorruptFile } = require(path.join(__dirname, '..', 'util', 'replaceFile.js'));
const listDrive = require(path.join(__dirname, '..', 'util', 'listDrive.js'));
const downloadsGames = require(path.join(__dirname, 'downloadsGames.js'));
// Same key the scan scope uses, so a trailing separator or drive-letter case never splits one folder into two entries.
const { directoryKey } = require(path.join(__dirname, 'scanScope.js'));
const { withUnshownFolders } = require(path.join(__dirname, 'userDirEntries.js'));

// Library roots (e.g. C:\Jeux, D:\Games): folders holding many game installs, used by achievements.js
// as scan roots. Unlike userDir.js, no marker file validates them - any folder full of subfolders qualifies.
let file;
// Set by the screens that edit the list (getEntries), not by the scans (get): a list shown empty is not one to save.
let lastReadFailed = false;
// The stored folders that screen could not show: every save keeps them until the list is shown again.
let unshown = null;
const DOWNLOADS_DETECTOR = 'Downloads folder';

function normalizeEntries(data, fallbackOrigin = 'manual') {
  const out = [];
  for (const raw of Array.isArray(data) ? data : []) {
    const entry = typeof raw === 'string' ? { path: raw, origin: fallbackOrigin, enabled: true } : { ...raw };
    entry.path = String(entry.path || '').trim();
    if (!entry.path) continue;
    if (!['manual', 'auto'].includes(entry.origin)) entry.origin = fallbackOrigin;
    if (typeof entry.enabled !== 'boolean') entry.enabled = true;
    if (out.some((item) => directoryKey(item.path) === directoryKey(entry.path))) continue;
    out.push(entry);
  }
  return out;
}

module.exports.setUserDataPath = async (p) => {
  const next = path.join(p, 'cfg/librarydirs.db');
  if (next !== file) {
    lastReadFailed = false;
    unshown = null;
  }
  file = next;
};

// Moves a corrupted config aside so its raw bytes stay recoverable. False when it could not be moved: it is then left alone.
function quarantineCorruptConfig(f, err) {
  const backup = quarantineCorruptFile(f);
  console.warn(`[libraryDirs] corrupt config ${f} (${err.message}); ${backup ? `quarantined to ${backup}, reseeding defaults` : 'could not quarantine, left as it is'}`);
  return !!backup;
}

module.exports.get = async () => {
  return (await readEntries()).entries.filter((entry) => entry.enabled).map((entry) => entry.path);
};

// For a scan: it shows the list to nobody, so it says nothing of what a screen could show.
module.exports.scanEntries = async () => (await readEntries()).entries;

module.exports.getEntries = async () => {
  const { entries, failed } = await readEntries();
  lastReadFailed = failed;
  unshown = null;
  return entries;
};

async function readEntries() {
  try {
    // Smart Find owns automatic additions so every detected root is presented to the user first.
    // Nothing is written here: a reader that takes a list for missing must not be able to empty it.
    if (!existsSettledSync(file)) return { entries: [], failed: false };
    const raw = readFileRetrySync(file, 'utf8');
    try {
      return { entries: normalizeEntries(JSON.parse(raw)), failed: false };
    } catch (parseErr) {
      // Only genuine corruption reaches here; a transient I/O lock throws before JSON.parse and hits the outer catch instead.
      if (!quarantineCorruptConfig(file, parseErr)) return { entries: [], failed: false };
      try { await module.exports.save([]); } catch {}
      return { entries: [], failed: false };
    }
  } catch (err) {
    // I/O error (file locked, permission issue, …) - degrade without destroying the file.
    console.warn(`[libraryDirs] could not read ${file}: ${err.message}`);
    return { entries: [], failed: true };
  }
}

module.exports.find = async () => {
  return (await module.exports.findEntries()).map((entry) => entry.path);
};

// Combines two detection routes: saveRoots matches folders by name, launcherLibraries reads what a
// launcher (Epic/GOG/Ubisoft) already recorded. The name route wins on a tie. Smart Find reviews every hit.
module.exports.findEntries = async () => {
  const entries = [];
  const seen = new Set();
  const add = (dir, detector) => {
    if (!dir) return;
    const key = directoryKey(dir);
    if (!key || seen.has(key)) return;
    seen.add(key);
    entries.push({ path: dir, origin: 'auto', enabled: true, detector });
  };

  for (const dir of await saveRoots.discoverLibraryRoots()) add(dir, 'Known games folder');
  // Offered only when it holds a game, and then scanned for its games alone (downloadsGames.js).
  for (const dir of downloadsGames.downloadsFolders()) {
    if (downloadsGames.gameFoldersIn(dir).length > 0) add(dir, DOWNLOADS_DETECTOR);
  }

  let drives = [];
  try {
    drives = await listDrive({ ignoreSystemDrive: false });
  } catch {
    drives = [];
  }
  try {
    for (const entry of launcherLibraries.discoverLauncherLibraryRoots({ drives })) add(entry.path, entry.detector);
  } catch (err) {
    // A launcher whose configuration cannot be read must not take the name-based route down with it.
    console.warn(`[libraryDirs] launcher-derived roots unavailable: ${err.message || err}`);
  }

  return entries;
};

module.exports.save = async (data) => {
  const entries = normalizeEntries(data);
  if (lastReadFailed) unshown = normalizeEntries(readJsonStoreSync(file));
  lastReadFailed = false;
  writeFileAtomicSync(file, JSON.stringify(unshown ? withUnshownFolders(entries, unshown, directoryKey) : entries, null, 2));
};

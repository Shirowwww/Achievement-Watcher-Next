'use strict';

/*
  TrophyNX's folder read off a modded Switch over FTP (sys-ftpd or ftpd serve the SD card root), the
  twin of the Xbox 360 import in x360ConsoleFtp.js. /switch/TrophyNX is copied to
  <userData>/consoles/switch/TrophyNX, which trophynx.js and the Watchdog read like a copied card.
  Greeny's text files in /config/greeny come along the same way, into Greeny beside it.
  Nothing is ever written to the console.

  Everything the console sends is untrusted: only TrophyNX's and Greeny's own folders are listed, a remote name
  is matched against a strict pattern before it is used, every download has a size cap, and nothing
  is written here until the whole copy has arrived.
*/

const fs = require('node:fs');
const path = require('node:path');
const { FtpError, openSession } = require('../util/ftpClient.js');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const trophynx = require('./trophynx.js');
const greeny = require('./greeny.js');

// sys-ftpd and ftpd both listen on 5000 unless their config says otherwise.
const DEFAULT_PORT = 5000;
// Where each system keeps its folder on the card, and the names it goes by.
const TROPHYNX = { parent: 'switch', names: trophynx.DATA_DIR_NAMES };
const GREENY = { parent: 'config', names: greeny.DATA_DIR_NAMES };
const TITLE_ID = /^[0-9A-F]{16}$/i;
const LIST_NAME = /^([0-9A-F]{16})(\.live)?\.json$/i;
// TrophyNX names an achievement's art after its id; the name must stay one plain file name here.
const ART_NAME = /^[^\\/:*?"<>|\u0000-\u001f]{1,200}\.rgba$/;
const MAX_STORES = 32;
const MAX_LISTS = 4000;
// Pictures never change once drawn: only missing ones are fetched, at most this many per import.
const MAX_NEW_PICTURES = 600;
const MAX_LOGIN_CHARS = 128;

// The login typed in Settings, else anonymous (ftpd takes any; sys-ftpd only with anonymous on).
function loginsOf(options) {
  const user = String(options.user || '').slice(0, MAX_LOGIN_CHARS);
  return user ? [{ user, password: String(options.password || '').slice(0, MAX_LOGIN_CHARS) }] : [{}];
}

const lower = (name) => name.toLowerCase();
const childNamed = (names, wanted) => names.find((name) => lower(name) === wanted) || '';

function parsesAsObject(bytes) {
  try {
    const value = JSON.parse(bytes.toString('utf8'));
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  } catch {
    return false;
  }
}

// What a server calls the SD card when its root is a list of storages rather than the card itself.
const SD_STORAGE = /^(?:\d+\s*:\s*)?(?:sd\s*card|sdmc:?|sd)$/i;

const nothingFound = (session) => new FtpError('ftp-nothing-found', session.traceText());

const dataFolderIn = (base, names, wantedNames) => {
  for (const wanted of wantedNames) {
    const found = childNamed(names, wanted);
    if (found) return `${base}/${found}`;
  }
  return '';
};

// A listing of `dir` that holds the folder, else the same listing made through CWD, which a server
// that ignores the path given to NLST answers rightly: from then on every listing goes that way.
async function searchIn(session, dir, wanted) {
  const plain = dataFolderIn(dir, await session.list(dir), wanted);
  if (plain) return plain;
  const viaCwd = dataFolderIn(dir, await session.list(dir, { viaCwd: true }), wanted);
  if (viaCwd) session.useCwdListing();
  return viaCwd;
}

/*
  A system's data folder on the card, '' when it has none. Its parent folder is tried at the SD card
  root (ftpd, sys-ftpd), then under a root that lists storages ("1: SD Card", "sdmc:") and in
  another case.
*/
async function findDataFolder(session, { parent, names }) {
  const direct = await searchIn(session, `/${parent}`, names);
  if (direct) return direct;
  const top = await session.list('/');
  const roots = ['', ...top.filter((name) => SD_STORAGE.test(name)).map((name) => `/${name}`)];
  for (const base of roots) {
    const parentName = childNamed(base ? await session.list(base) : top, parent);
    if (!parentName || `${base}/${parentName}` === `/${parent}`) continue;
    const found = await searchIn(session, `${base}/${parentName}`, names);
    if (found) return found;
  }
  return searchIn(session, `sdmc:/${parent}`, names);
}

// One remote file into `files` (relative path -> bytes) when it reads as a JSON object; a store
// caught half-written is left out, so the copy keeps its previous version.
async function fetchJson(session, remote, relative, maxBytes, files) {
  const bytes = await session.fetch(remote, maxBytes);
  if (parsesAsObject(bytes)) files.set(relative, bytes);
}

const exists = (root, relative) => fs.existsSync(path.join(root, ...relative.split('/')));

async function fetchPictures(session, remoteData, cacheName, titles, local, files) {
  if (!cacheName) return;
  const remoteCache = `${remoteData}/${cacheName}`;
  const cacheNames = await session.list(remoteCache);
  const wanted = [];
  const iconsName = childNamed(cacheNames, 'icons');
  if (iconsName) {
    const icons = new Set((await session.list(`${remoteCache}/${iconsName}`)).map(lower));
    for (const titleId of titles) {
      const name = `${titleId}.rgba`;
      if (icons.has(lower(name))) wanted.push({ remote: `${remoteCache}/${iconsName}/${name}`, relative: `cache/icons/${name}` });
    }
  }
  const artName = childNamed(cacheNames, 'art');
  if (artName) {
    const artTitles = new Set((await session.list(`${remoteCache}/${artName}`)).filter((name) => TITLE_ID.test(name)));
    for (const titleId of titles) {
      if (!artTitles.has(titleId)) continue;
      for (const name of await session.list(`${remoteCache}/${artName}/${titleId}`)) {
        if (ART_NAME.test(name) && !name.startsWith('.')) wanted.push({ remote: `${remoteCache}/${artName}/${titleId}/${name}`, relative: `cache/art/${titleId}/${name}` });
      }
    }
  }
  const missing = wanted.filter(({ relative }) => !exists(local, relative)).slice(0, MAX_NEW_PICTURES);
  for (const { remote, relative } of missing) {
    const bytes = await session.fetch(remote, trophynx.MAX_ICON_BYTES);
    if (trophynx.rgbaToPng(bytes)) files.set(relative, bytes);
  }
}

// TrophyNX's files to copy, relative path -> bytes, read whole before anything is written.
async function readTrophynx(session, local) {
  const files = new Map();
  const remoteData = await findDataFolder(session, TROPHYNX);
  if (!remoteData) return files;
  const names = await session.list(remoteData);
  const unlocksName = childNamed(names, 'unlocks');
  const stores = unlocksName ? (await session.list(`${remoteData}/${unlocksName}`)).filter(trophynx.isStoreName).slice(0, MAX_STORES) : [];
  const overlayName = childNamed(names, 'overlay');
  const lists = overlayName ? (await session.list(`${remoteData}/${overlayName}`)).filter((name) => LIST_NAME.test(name)).slice(0, MAX_LISTS) : [];
  for (const name of lists) await fetchJson(session, `${remoteData}/${overlayName}/${name}`, `overlay/${name}`, trophynx.MAX_SNAPSHOT_BYTES, files);
  const titles = [...new Set(lists.map((name) => LIST_NAME.exec(name)[1].toUpperCase()))];
  await fetchPictures(session, remoteData, childNamed(names, 'cache'), titles, local, files);
  for (const name of stores) await fetchJson(session, `${remoteData}/${unlocksName}/${name}`, `unlocks/${name}`, trophynx.MAX_STORE_BYTES, files);
  return files;
}

// One of Greeny's text files, null when it is too big to be one: the rest of the card still comes.
async function fetchText(session, remote) {
  try {
    return (await session.fetch(remote, greeny.MAX_FILE_BYTES)).toString('utf8');
  } catch (err) {
    if (err.code === 'ftp-too-large') return null;
    throw err;
  }
}

function localText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return '';
    throw err;
  }
}

// Greeny's text files, only the four folders it documents. An empty one leaves the previous copy.
async function readGreeny(session, local) {
  const files = new Map();
  const remoteData = await findDataFolder(session, GREENY);
  if (!remoteData) return files;
  const names = await session.list(remoteData);
  for (const folder of greeny.FOLDERS) {
    const remoteFolder = childNamed(names, folder);
    if (!remoteFolder) continue;
    for (const name of (await session.list(`${remoteData}/${remoteFolder}`)).filter(greeny.isStoreName).slice(0, MAX_LISTS)) {
      const text = await fetchText(session, `${remoteData}/${remoteFolder}/${name}`);
      if (!text) continue;
      const kept = folder === 'unlocked' ? greeny.mergeUnlockText(text, localText(path.join(local, folder, name))) : text;
      files.set(`${folder}/${name}`, Buffer.from(kept));
    }
  }
  return files;
}

/*
  Lists and pictures first, the unlock stores last: when the Watchdog sees a store change, the list
  that words its unlocks is already there. A file holding the same bytes is left alone.
*/
function writeCard(local, files) {
  const order = (relative) => (/^unlock(?:s|ed)\//.test(relative) ? 1 : 0);
  let written = 0;
  for (const relative of [...files.keys()].sort((a, b) => order(a) - order(b))) {
    const file = path.join(local, ...relative.split('/'));
    const bytes = files.get(relative);
    if (fs.existsSync(file) && fs.readFileSync(file).equals(bytes)) continue;
    writeFileAtomicSync(file, bytes);
    written += 1;
  }
  return written;
}

function importRootOf(options) {
  if (!options.root || !path.isAbsolute(String(options.root))) throw new Error('trophynxConsoleFtp needs an absolute root folder');
  return String(options.root);
}

/*
  Copies the console's TrophyNX and Greeny folders into `root`; one of them is enough. `port` empty means 5000; `user` empty
  means anonymous. Resolves to { port, games, unchanged }; rejects with an FtpError code the
  Settings card can word, leaving the previous copy as it was.
*/
async function importFromConsole(options = {}) {
  const root = importRootOf(options);
  const local = { trophynx: path.join(root, 'TrophyNX'), greeny: path.join(root, 'Greeny') };
  const { session, port } = await openSession(options, { defaultPort: DEFAULT_PORT, logins: loginsOf(options) });
  let trophynxFiles;
  let greenyFiles;
  try {
    trophynxFiles = await readTrophynx(session, local.trophynx);
    greenyFiles = await readGreeny(session, local.greeny);
    if (trophynxFiles.size + greenyFiles.size === 0) throw nothingFound(session);
  } finally {
    await session.close();
  }
  const written = writeCard(local.trophynx, trophynxFiles) + writeCard(local.greeny, greenyFiles);
  return { port, games: trophynx.scan(root).length + greeny.scan(root).length, unchanged: written === 0 };
}

module.exports = { importFromConsole, DEFAULT_PORT };

'use strict';

/*
  PC ports with no achievements AW can read are still known by their own program and a file only
  they ship: a game library holding one lists it under the game's title and console, never under a
  folder name ("Ocarina of Times - Longshot" was listed as is, platform PC).
*/
const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { peBytes } = require('../helpers/fakePe.js');

const library = makeTempDir('aw-known-ports-');
const userData = makeTempDir('aw-known-ports-data-');
// Before any require: the index the Watchdog reads resolves the data folder once.
process.env.AW_USER_DATA = userData;
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
const { knownPortIn, KNOWN_PORTS } = require('../../app/parser/knownPorts.js');
const { platformChoiceOf } = require('../../app/util/platformGroups.js');
const { crc32 } = require('../../app/util/crc32.js');
achievements.initDebug({ isDev: false, userDataPath: userData });
test.after(() => {
  Module._load = originalLoad;
});

// A program is a small real PE: the scan's executable search reads the header.
function write(file, text = null) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text === null ? peBytes(4096) : text);
  return file;
}

const listing = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
};

// The layout Longshot's launcher leaves: itself on top, the built game in bin, its data beside.
function longshot(root) {
  write(path.join(root, 'longshot.exe'));
  write(path.join(root, 'bin', 'longshot.exe'));
  write(path.join(root, 'longshot_version.txt'), 'version=nightly-1\n');
  write(path.join(root, 'romfs', 'Actor', 'Link.bin'), 'data');
  return root;
}

test('a Longshot folder is the Switch 2 Ocarina of Time, its game program in bin', () => {
  const root = longshot(path.join(makeTempDir('aw-known-ports-one-'), 'Some Folder'));
  const port = knownPortIn(root, listing);
  assert.equal(port.key, 'longshot');
  assert.equal(port.title, 'The Legend of Zelda: Ocarina of Time');
  assert.equal(port.console, 'Nintendo Switch 2');
  assert.equal(port.platform, 'nintendo');
  assert.equal(port.exe, path.join(root, 'bin', 'longshot.exe'));
});

test('a program named like a port is not one without the file its release ships', () => {
  const base = makeTempDir('aw-known-ports-bare-');
  assert.equal(knownPortIn(path.dirname(write(path.join(base, 'a', 'longshot.exe'))), listing), null, 'longshot.exe alone');
  assert.equal(knownPortIn(path.dirname(write(path.join(base, 'b', 'Starship.exe'))), listing), null, 'Starship.exe alone');
  assert.equal(knownPortIn(path.dirname(write(path.join(base, 'c', 'soh.exe'))), listing), null, 'soh.exe alone');
  assert.equal(knownPortIn(path.dirname(write(path.join(base, 'd', 'starship.o2r'), 'o2r')), listing), null, 'the archive alone');
});

test('the Nintendo 64 ports are known by their program and archive', () => {
  const base = makeTempDir('aw-known-ports-n64-');
  const cases = [
    ['soh', ['soh.exe', 'soh.o2r'], 'The Legend of Zelda: Ocarina of Time'],
    ['soh-old', ['soh.exe', 'soh.otr'], 'The Legend of Zelda: Ocarina of Time'],
    ['2ship', ['2ship.exe', '2ship.o2r'], "The Legend of Zelda: Majora's Mask"],
    ['starship', ['Starship.exe', 'starship.o2r'], 'Star Fox 64'],
    ['kart', ['Spaghettify.exe', 'spaghetti.o2r'], 'Mario Kart 64'],
    ['recomp', ['Zelda64Recompiled.exe'], "The Legend of Zelda: Majora's Mask"],
  ];
  for (const [folder, files, title] of cases) {
    const dir = path.join(base, folder);
    for (const file of files) write(path.join(dir, file));
    const port = knownPortIn(dir, listing);
    assert.equal(port && port.title, title, folder);
    assert.equal(port.console, 'Nintendo 64', folder);
    assert.equal(port.platform, 'nintendo', folder);
  }
  assert.ok(KNOWN_PORTS.every((port) => port.title && port.console && port.exe instanceof RegExp));
});

test('a known port in a game library is listed under its game and console, keeping its folder id', async () => {
  const root = longshot(path.join(library, 'Ocarina of Times - Longshot'));
  write(path.join(library, 'Plain Game', 'PlainGame.exe'));

  const found = await achievements._internal.scanUnconfiguredInstalls([], { libraryDirs: [library], userDirs: [] });
  const port = found.find((record) => record.data.gameDir === root);
  assert.ok(port, 'the port folder is listed');
  assert.equal(port.name, 'The Legend of Zelda: Ocarina of Time');
  assert.equal(port.data.knownPort, 'longshot');
  assert.equal(port.data.platform, 'Nintendo Switch 2');
  // The id stays the folder's, so a rename or a playtime already kept under it still applies.
  assert.equal(port.appid, 'local-' + (crc32(path.resolve(root).toLowerCase()) >>> 0).toString(16));
  assert.equal(port.data.exe, path.join(root, 'bin', 'longshot.exe'), 'the Watchdog follows the game, not its launcher');

  const plain = found.find((record) => record.data.gameDir === path.join(library, 'Plain Game'));
  assert.ok(plain && !plain.data.knownPort && !plain.data.platform, 'any other game is left as it was');
});

test('a known port is in the index the Watchdog times, on its game program', () => {
  const gameIndex = require('../../app/parser/gameIndex.js');
  const root = longshot(path.join(makeTempDir('aw-known-ports-index-'), 'Longshot'));
  const exe = path.join(root, 'bin', 'longshot.exe');
  achievements._internal.seedKnownPortPlaytime({ appid: 'local-abc123', source: 'Unconfigured', data: { knownPort: 'longshot', exe } }, 'The Legend of Zelda: Ocarina of Time');
  const row = gameIndex.get('local-abc123');
  assert.equal(row.binary, 'longshot.exe');
  assert.equal(row.exePath, exe);
  assert.equal(row.name, 'The Legend of Zelda: Ocarina of Time');
});

test('a known port is grouped and badged under its console', () => {
  assert.equal(platformChoiceOf({ knownPort: 'longshot', platform: 'Nintendo Switch 2' }, null), 'nintendo');
  assert.equal(platformChoiceOf({ knownPort: 'longshot', platform: 'Nintendo Switch 2' }, 'pc'), 'pc', 'a platform picked by hand still wins');
  assert.equal(platformChoiceOf({ unconfigured: true, platform: 'Nintendo Switch 2' }, null), '', 'only a known port names its console');
});

test('art is searched under the name the user gave a game first, then its own', () => {
  const game = { appid: 'local-1234abcd', source: 'Unconfigured' };
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'cfg', 'gameTitles.json'), JSON.stringify({ 'steam:local-1234abcd': 'Ocarina of Time' }));
  assert.deepEqual(achievements._internal.artSearchNames({ appid: 'local-99', source: 'Unconfigured' }, 'Other Game'), ['Other Game'], 'no rename, one name');
  assert.deepEqual(achievements._internal.artSearchNames(game, 'Ocarina of Times - Longshot'), ['Ocarina of Time', 'Ocarina of Times - Longshot']);
  assert.deepEqual(achievements._internal.artSearchNames(game, 'ocarina of time'), ['ocarina of time'], 'a rename that only changes the case asks once');
  assert.deepEqual(achievements._internal.artSearchNames({ appid: 'local-1234abcd', source: 'Unconfigured', system: 'nintendo' }, 'X'), ['X'], 'a rename is keyed on its family');
});

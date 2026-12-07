'use strict';

/*
  A port the player moves to another folder or drive keeps its record, its unlocks and its playtime:
  the game folder its launcher saved is found again beside the port, a port grouped one level down in
  a game library is still read, and a port AW only knows through a picked executable is read too.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { peBytes } = require('../helpers/fakePe.js');
const fixture = require('../helpers/ps4Recomp.js');
const ps5Fixture = require('../helpers/ps5Recomp.js');

const temp = makeTempDir('aw-moved-ports-');
const saved = { AW_USER_DATA: process.env.AW_USER_DATA, APPDATA: process.env.APPDATA };
const userData = path.join(temp, 'userData');
process.env.AW_USER_DATA = userData;
process.env.APPDATA = path.join(temp, 'AppData');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
const gameIndex = require('../../app/parser/gameIndex.js');
const ps4Recomp = require('../../app/parser/ps4Recomp.js');
const ps5Recomp = require('../../app/parser/ps5Recomp.js');
const portFinder = require('../../app/parser/portFinder.js');
const portLaunchers = require('../../app/util/portLaunchers.js');
const { relocated } = require('../../app/util/movedPath.js');
const { buildSeededSessions } = require('../../watchdog/playtime/seed.js');
achievements.initDebug({ isDev: false, userDataPath: makeTempDir('aw-moved-ports-logs-') });
ps4Recomp.setDataRoot(userData);
test.after(() => {
  Module._load = originalLoad;
  ps4Recomp.setDataRoot('');
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

const OPTION = { achievement: { lang: 'english', showHidden: true }, achievement_source: {}, steam: {}, fastStart: true };
const SOURCE = { ps4recomp: true, ps3recomp: false, ps5recomp: false, x360recomp: false };

const readdir = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
};

/*
  The reported layout: <drive>/Jogos/Bloodborne holding the port in bloodborne-pc and the dump in
  DATA/Bloodborne, the launcher's settings naming the dump by its full path, one trophy logged.
*/
function installBloodborne(base) {
  const group = path.join(base, 'Bloodborne');
  const root = fixture.makePort(path.join(group, 'bloodborne-pc'), 'bloodborne');
  fs.writeFileSync(path.join(root, 'Bloodborne.exe'), peBytes(2 * 1024 * 1024));
  const dump = fixture.makeGameDump(path.join(group, 'DATA', 'Bloodborne'));
  fixture.settingsFile(process.env.APPDATA, 'bbport-launcher', { game_dir: dump });
  fixture.write(path.join(root, 'user', 'trophies.log'), '1 1700000000\n');
  return { group, root, dump };
}

function move(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(from, to);
}

test('a saved path is kept while it exists, found again around a moved port, else left as it was', () => {
  const base = path.join(temp, 'relocated');
  const port = path.join(base, 'New', 'Game', 'port');
  fs.mkdirSync(path.join(base, 'New', 'Game', 'DATA', 'Dump'), { recursive: true });
  fs.mkdirSync(port, { recursive: true });
  const stale = path.join(base, 'Old', 'Game', 'DATA', 'Dump');
  assert.equal(relocated(stale, port), path.join(base, 'New', 'Game', 'DATA', 'Dump'));
  assert.equal(relocated(port, base), port, 'an existing path is never moved');
  assert.equal(relocated('DATA', port), 'DATA', 'a relative path follows the port by itself');
  assert.equal(relocated(path.join(base, 'Old', 'Nothing', 'Here'), port), path.join(base, 'Old', 'Nothing', 'Here'));
  assert.equal(relocated('', port), '');
  if (process.platform === 'win32') {
    const share = '\\\\attacker.invalid\\share\\Game\\DATA\\Dump';
    assert.equal(relocated(share, port), share, 'a share on another server is neither probed nor replaced');
  }
});

test('Bloodborne moved to another drive keeps its record, its unlock and its timed launcher', async () => {
  const before = installBloodborne(path.join(temp, 'C', 'Games'));
  const [first] = ps4Recomp.scan(before.root);
  assert.equal(first.data.dumpDir, before.dump);
  assert.deepEqual(ps4Recomp.getAchievements(first.data).map((entry) => entry.id), ['1']);

  const group = path.join(temp, 'E', 'Jogos', 'Bloodborne');
  move(before.group, group);
  const root = path.join(group, 'bloodborne-pc');
  const [record] = ps4Recomp.scan(root);
  assert.ok(record, 'the launcher settings still name the old drive, the port is found anyway');
  assert.equal(record.appid, first.appid);
  assert.equal(record.data.dumpDir, path.join(group, 'DATA', 'Bloodborne'));
  assert.equal(record.data.userDir, path.join(root, 'user'));
  assert.equal(record.data.exe, path.join(root, 'Bloodborne.exe'));
  assert.deepEqual(ps4Recomp.getAchievements(record.data).map((entry) => entry.id), ['1']);

  const game = await achievements.getSavedAchievementsForAppid(OPTION, record, [record]);
  assert.equal(game.installed, true);
  const row = gameIndex.get(record.appid);
  assert.equal(row.exePath, record.data.exe, 'the Watchdog times the launcher at its new place');
  const sessions = buildSeededSessions({ gameIndex: [row], processes: [{ pid: 9, process: 'Bloodborne.exe', filepath: record.data.exe }], exePathFor: () => record.data.exe });
  assert.deepEqual(sessions.map((session) => session.appid), [record.appid]);
});

test('a port grouped one level down in a game library is read, a game with its own program is not entered', () => {
  const library = path.join(temp, 'library', 'Jogos');
  const { root } = installBloodborne(library);
  fixture.write(path.join(library, 'Other', 'Other.exe'), 'MZ');
  fixture.makePort(path.join(library, 'Other', 'inner-port'), 'bloodborne');
  assert.deepEqual(portFinder.libraryPorts([library], readdir), [root]);
  assert.deepEqual(portFinder.libraryPorts([library], readdir, (dir) => dir === root), [], 'a watched port is read as a folder');
});

test('a port AW only knows through the executable picked for a local or manual entry is read and watched', () => {
  const { root } = installBloodborne(path.join(temp, 'picked', 'Somewhere'));
  const plain = path.join(temp, 'picked', 'Plain');
  fixture.write(path.join(plain, 'Plain.exe'), 'MZ');
  fixture.write(path.join(userData, 'cfg', 'exeList.db'), JSON.stringify([
    { appid: 'local-df0d10c3', exe: path.join(root, 'Bloodborne.exe'), args: '' },
    { appid: '220', exe: path.join(plain, 'Plain.exe'), args: '' },
  ]));
  fixture.write(path.join(userData, 'cfg', 'manualGames.json'), JSON.stringify([{ id: 'manual-1', title: 'Plain', exe: path.join(plain, 'Plain.exe') }]));
  try {
    assert.deepEqual(portLaunchers.chosenPortFolders(userData), [root]);
    assert.ok(portLaunchers.installFolders().includes(path.resolve(root)), 'the Watchdog and the library search it');
    const found = achievements._internal.launcherGames(SOURCE, []).filter((g) => g.data && g.data.installRoot === root);
    assert.equal(found.length, 1);
    assert.equal(found[0].data.type, 'ps4recomp');
    const owner = achievements._internal.portRecordOwning(found, path.join(root, 'Bloodborne.exe'));
    assert.equal(owner, found[0], 'the local or manual entry gives way to the port record');
    assert.equal(achievements._internal.portRecordOwning(found, path.join(plain, 'Plain.exe')), null);
  } finally {
    fs.rmSync(path.join(userData, 'cfg'), { recursive: true, force: true });
  }
});

test('a PS5 port moved with its dump finds the dump its settings named at the old place', () => {
  const base = path.join(temp, 'ps5', 'D', 'Ports');
  const install = path.join(base, 'Demon', 'DemonsSouls');
  ps5Fixture.makeKytyPort(install, path.join(base, 'Demon', 'Dumps'));
  assert.equal(ps5Recomp.discover(install).length, 1);
  const moved = path.join(temp, 'ps5', 'F', 'Games', 'Demon');
  move(path.join(base, 'Demon'), moved);
  const [record] = ps5Recomp.discover(path.join(moved, 'DemonsSouls'));
  assert.ok(record, 'found after the move');
  assert.equal(record.listDir.startsWith(moved), true, 'its list is read at the new place');
});

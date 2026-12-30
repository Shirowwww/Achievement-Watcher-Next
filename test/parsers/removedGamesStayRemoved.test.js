'use strict';

// A game removed from the library ("Remove from AW Next") must stay out whatever id it comes back
// under: a later scan that names the same install differently, a merged tile's other sources, or a
// library stored before the removal.
require('../helpers/offline.js');
const assert = require('assert');
const fs = require('fs');
const Module = require('module');
const os = require('os');
const path = require('path');
const test = require('node:test');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const achievements = require('../../app/parser/achievements.js');
const blacklist = require('../../app/parser/blacklist.js');
const libraryDirs = require('../../app/parser/libraryDirs.js');
const steam = require('../../app/parser/steam.js');
const librarySnapshot = require('../../app/util/librarySnapshot.js');
const { crc32 } = require('../../app/util/crc32.js');
const { peBytes } = require('../helpers/fakePe.js');

const localIdOf = (dir) => 'local-' + (crc32(String(dir).toLowerCase()) >>> 0).toString(16);

function freshUserData(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  fs.mkdirSync(path.join(dir, 'cfg'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'logs'), { recursive: true });
  return dir;
}

test('an install removed as a local entry stays out once a later scan resolves its Steam appid', async (t) => {
  const userData = freshUserData('aw-removed-user-');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-removed-root-'));
  const envRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-removed-env-'));
  const gameDir = path.join(root, 'Real Game');
  const oldEnv = {};
  for (const key of ['APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA', 'USERPROFILE']) oldEnv[key] = process.env[key];
  process.env.APPDATA = path.join(envRoot, 'AppData');
  process.env.LOCALAPPDATA = path.join(envRoot, 'LocalAppData');
  process.env.PUBLIC = path.join(envRoot, 'Public');
  process.env.PROGRAMDATA = path.join(envRoot, 'ProgramData');
  process.env.USERPROFILE = envRoot;

  fs.mkdirSync(path.join(gameDir, 'steam_settings'), { recursive: true });
  fs.writeFileSync(path.join(gameDir, 'RealGame.exe'), peBytes(1024));

  achievements.initDebug({ isDev: false, userDataPath: userData });
  await libraryDirs.save([{ path: root, origin: 'manual', enabled: true }]);

  const originalFindAppidByName = steam.findAppidByName;
  let steamKnowsTheName = false;
  steam.findAppidByName = async (name) => (steamKnowsTheName && String(name).toLowerCase() === 'real game' ? '999999' : null);
  t.after(() => {
    steam.findAppidByName = originalFindAppidByName;
    Module._load = originalLoad;
    for (const [key, value] of Object.entries(oldEnv)) {
      if (value == null) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(userData, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(envRoot, { recursive: true, force: true });
  });

  const option = { achievement_source: { steamEmu: true }, steam: { main: null } };
  const before = await achievements.detectInstalledAppids(option);
  const localId = before.find((id) => id.startsWith('local-'));
  assert.ok(localId, `the install is first listed as a local entry (got: ${before.join(', ')})`);

  await blacklist.add(localId, 'Real Game');
  steamKnowsTheName = true;
  achievements.forgetInstallScanCache();

  const after = await achievements.detectInstalledAppids(option);
  assert.ok(!after.includes('999999'), 'the removed install came back under its resolved Steam appid');
  assert.ok(!after.includes(localId), 'the removed install came back under its local id');
});

test('every id a removed tile was built from stays out, and restoring it brings them all back', async () => {
  const userData = freshUserData('aw-removed-aliases-');
  blacklist.initDebug({ isDev: false, userDataPath: userData });
  try {
    await blacklist.add('1245620', 'Merged Game', ['9NBLGGH4R315', 'local-1a2b3c4d']);

    const excluded = await blacklist.get();
    const isRemoved = blacklist.excludes(excluded);
    assert.ok(isRemoved({ appid: '9NBLGGH4R315', data: { type: 'xboxPc' } }), 'the Xbox listing merged into the tile came back on its own');
    assert.ok(isRemoved({ appid: 'local-1a2b3c4d', data: { type: 'unconfigured' } }), 'the install came back as a local entry');
    assert.ok(isRemoved({ appid: 1245620 }), 'a numeric id must match the stored string');
    assert.deepStrictEqual(await blacklist.getUserDetailed(), [{ appid: '1245620', name: 'Merged Game' }], 'the Settings manager shows one row per removed tile');

    await blacklist.remove('1245620');
    const restored = blacklist.excludes(await blacklist.get());
    assert.ok(!restored({ appid: '9NBLGGH4R315' }), 'restoring the tile must bring its other ids back too');
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test('a record whose install folder was removed as a local entry stays out under any id', async () => {
  const gameDir = path.join(os.tmpdir(), 'Some Library', 'Real Game');
  const isRemoved = blacklist.excludes([localIdOf(gameDir)]);
  assert.ok(isRemoved({ appid: '999999', source: 'GBE Fork', data: { type: 'file', gameDir } }));
  assert.ok(!isRemoved({ appid: '999999', source: 'GBE Fork', data: { type: 'file', gameDir: path.join(os.tmpdir(), 'Other Game') } }));
});

test('removing the bare entry of a folder, or one game of a bundle, leaves the ports in it listed', async (t) => {
  const userData = freshUserData('aw-removed-port-');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-removed-port-root-'));
  const bundle = path.join(root, 'Ultimate Alliance');
  fs.mkdirSync(bundle, { recursive: true });
  for (const exe of ['marvel_ultimate_alliance_mua1.exe', 'marvel_ultimate_alliance_mua2.exe']) fs.writeFileSync(path.join(bundle, exe), peBytes(1024));
  t.after(async () => {
    await blacklist.reset();
    for (const dir of [userData, root]) fs.rmSync(dir, { recursive: true, force: true });
  });
  achievements.initDebug({ isDev: false, userDataPath: userData });
  await libraryDirs.save([{ path: root, origin: 'manual', enabled: true }]);
  const option = { achievement: { lang: 'english' }, achievement_source: { steamEmu: true, x360recomp: true }, steam: { main: null } };
  const listed = async () => {
    achievements.forgetInstallScanCache();
    return achievements.detectInstalledAppids(option);
  };

  await blacklist.add(localIdOf(bundle), 'Ultimate Alliance');
  const beside = await listed();
  assert.ok(beside.includes('x360-415607DA') && beside.includes('x360-4156082F'), `both ports show (got: ${beside.join(', ')})`);
  assert.ok(!beside.includes(localIdOf(bundle)), 'the bare entry stays removed');

  await blacklist.reset();
  const games = await achievements.makeList(option, () => {}, () => {});
  const first = games.find((game) => game.appid === 'x360-415607DA');
  await blacklist.add(first.appid, first.name, first.otherIds || []);
  const after = await listed();
  assert.ok(after.includes('x360-4156082F'), `the other game of the bundle stays (got: ${after.join(', ')})`);
  assert.ok(!after.includes('x360-415607DA') && !after.includes(localIdOf(bundle)), 'the removed one stays out, under its folder too');
});

test('a removed tile is described by the ids of every record it was built from', () => {
  const gameDir = path.join(os.tmpdir(), 'Library', 'Merged Game');
  const ids = blacklist.otherIdsOf('1245620', [
    { appid: '1245620', data: { type: 'file', gameDir } },
    { appid: '9NBLGGH4R315', data: { type: 'xboxPc' } },
    { appid: '1245620', data: { type: 'steamAPI' } },
  ]);
  assert.ok(ids.includes('9NBLGGH4R315'));
  assert.ok(ids.includes(localIdOf(gameDir)));
  assert.ok(!ids.includes('1245620'), 'the tile id itself is not an alias');
  assert.strictEqual(new Set(ids).size, ids.length);
});

test('a library stored before a removal does not bring the removed game back', () => {
  const userData = freshUserData('aw-removed-snapshot-');
  try {
    const config = { achievement: { lang: 'english' }, achievement_source: {}, steam: { main: '' } };
    const game = (appid, extra = {}) => ({ appid, name: `Game ${appid}`, img: {}, achievement: { list: [] }, ...extra });
    librarySnapshot.write(userData, config, [game('100'), game('200'), game('300', { otherIds: ['local-abc'] })], { fingerprint: { dirs: [] } });

    const entry = librarySnapshot.readEntry(userData, config, { isRemoved: blacklist.excludes(['200', 'local-abc']) });
    assert.deepStrictEqual(
      entry.games.map((g) => g.appid),
      ['100']
    );
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test('a game added by hand in the folder of a removed one appears, and the removed listing stays out', async (t) => {
  const userData = freshUserData('aw-lift-user-');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-lift-root-'));
  const envRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-lift-env-'));
  const gameDir = path.join(root, 'Real Game');
  const oldEnv = {};
  for (const key of ['APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA', 'USERPROFILE']) oldEnv[key] = process.env[key];
  process.env.APPDATA = path.join(envRoot, 'AppData');
  process.env.LOCALAPPDATA = path.join(envRoot, 'LocalAppData');
  process.env.PUBLIC = path.join(envRoot, 'Public');
  process.env.PROGRAMDATA = path.join(envRoot, 'ProgramData');
  process.env.USERPROFILE = envRoot;
  fs.mkdirSync(path.join(gameDir, 'steam_settings'), { recursive: true });
  fs.writeFileSync(path.join(gameDir, 'RealGame.exe'), peBytes(1024));
  t.after(() => {
    for (const [key, value] of Object.entries(oldEnv)) {
      if (value == null) delete process.env[key];
      else process.env[key] = value;
    }
    for (const dir of [userData, root, envRoot]) fs.rmSync(dir, { recursive: true, force: true });
  });

  achievements.initDebug({ isDev: false, userDataPath: userData });
  await libraryDirs.save([{ path: root, origin: 'manual', enabled: true }]);
  const option = { achievement_source: { steamEmu: true }, steam: { main: null } };
  const folderId = localIdOf(gameDir);

  // The GOG listing was removed together with the local id of its install folder.
  await blacklist.add('gog-1207', 'Real Game', [folderId]);
  achievements.forgetInstallScanCache();
  const hidden = await achievements.detectInstalledAppids(option);
  assert.ok(!hidden.includes(folderId), 'the removed install is out before the manual add');

  const manualGames = require('../../app/parser/manualGames.js');
  const entry = manualGames.upsert({ title: 'Real Game', exe: path.join(gameDir, 'RealGame.exe'), storeAppId: '999999' });
  const lifted = await blacklist.lift(['999999', ...blacklist.idsOf({ appid: '', data: { gameDir } })]);
  assert.deepStrictEqual(lifted, [folderId]);
  achievements.forgetInstallScanCache();

  const shown = await achievements.detectInstalledAppids(option);
  assert.ok(shown.includes(entry.id), `the manual game shows (got: ${shown.join(', ')})`);
  const excluded = await blacklist.get();
  assert.ok(excluded.includes('gog-1207'), 'the removed listing stays removed');
  assert.ok(!excluded.includes(folderId), 'the folder id no longer hides the new game');
  assert.deepStrictEqual(await blacklist.getUserDetailed(), [{ appid: 'gog-1207', name: 'Real Game' }]);

  const config = { achievement: { lang: 'english' }, achievement_source: {}, steam: { main: '' } };
  const stored = { appid: entry.id, name: 'Real Game', img: {}, achievement: { list: [] }, otherIds: [folderId] };
  librarySnapshot.write(userData, config, [stored], { fingerprint: { dirs: [] } });
  const snap = librarySnapshot.readEntry(userData, config, { isRemoved: blacklist.excludes(blacklist.getSync()) });
  assert.deepStrictEqual(snap.games.map((g) => g.appid), [entry.id]);

  await blacklist.remove('gog-1207');
  assert.deepStrictEqual(await blacklist.getUserDetailed(), [], 'restoring leaves no row behind');
});

test('lifting a removed row own id hands its other ids to the next row', async () => {
  const userData = freshUserData('aw-lift-heir-');
  blacklist.initDebug({ isDev: false, userDataPath: userData });
  try {
    await blacklist.add('local-aa', 'Game', ['9NBLGGH4R315']);
    assert.deepStrictEqual(await blacklist.lift(['local-aa']), ['local-aa']);
    assert.deepStrictEqual(await blacklist.getUserDetailed(), [{ appid: '9NBLGGH4R315', name: 'Game' }]);
    assert.deepStrictEqual(await blacklist.lift(['unknown']), []);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test('a scan records the removed ids it left out, and a restore is then seen by the reuse check', async () => {
  const libraryReuse = require('../../app/util/libraryReuse.js');
  const userData = freshUserData('aw-removed-fingerprint-');
  const previousUserData = process.env.AW_USER_DATA;
  process.env.AW_USER_DATA = userData;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-removed-fp-root-'));
  const gameDir = path.join(root, 'Real Game');
  fs.mkdirSync(path.join(gameDir, 'steam_settings'), { recursive: true });
  fs.writeFileSync(path.join(gameDir, 'RealGame.exe'), peBytes(1024));
  try {
    achievements.initDebug({ isDev: false, userDataPath: userData });
    await libraryDirs.save([{ path: root, origin: 'manual', enabled: true }]);
    const option = { achievement_source: { steamEmu: true }, steam: { main: null }, achievement: { lang: 'english' } };
    await blacklist.add('777777', 'Hidden Game');
    await achievements.detectInstalledAppids(option);
    await achievements.makeList(option, () => {}, () => {});
    const fingerprint = achievements.getScanFingerprint();
    assert.ok(fingerprint.removed.includes('777777'), 'the scan did not record what it left out');

    const stored = { games: [{ appid: '1' }], fingerprint, appVersion: '1', savedAt: Date.now() };
    const context = { now: Date.now(), appVersion: '1', inputsUnchanged: () => true };
    assert.strictEqual(await libraryReuse.refuseReason(stored, {}, { ...context, removedNow: await blacklist.get() }), '');
    await blacklist.remove('777777');
    assert.strictEqual(await libraryReuse.refuseReason(stored, {}, { ...context, removedNow: await blacklist.get() }), 'a removed game was restored');
  } finally {
    if (previousUserData == null) delete process.env.AW_USER_DATA;
    else process.env.AW_USER_DATA = previousUserData;
    fs.rmSync(userData, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  }
});

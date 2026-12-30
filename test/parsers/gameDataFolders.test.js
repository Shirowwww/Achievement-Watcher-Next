'use strict';

/*
  The right-click menu's Folders > Achievement data lists dataPaths plus extraDataFolders. A
  RetroAchievements game and a RecompLauncher game get their folder through extraDataFolders only:
  the RA cache is an account's, RecompLauncher's store is shared by all its games, and neither may
  become a reset or crack-replace target. The other recompiled ports already carry dataPaths.
*/
require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { makeLauncher, unlock, memoryList } = require('../helpers/recompLauncher.js');
const ps3Fixture = require('../helpers/ps3Recomp.js');

const realUserData = process.env.AW_USER_DATA;
const userData = makeTempDir('aw-datafolders-userdata-');
process.env.AW_USER_DATA = userData;

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
const ra = require('../../app/parser/retroAchievements.js');
const recomp = require('../../app/parser/recompAchievements.js');
const ps3Recomp = require('../../app/parser/ps3Recomp.js');
const x360Recomp = require('../../app/parser/x360Recomp.js');
const targets = require('../../app/util/achievementResetTargets.js');
const { achievementDataPaths } = require('../../app/util/achievementDataPath.js');
achievements.initDebug({ isDev: false, userDataPath: makeTempDir('aw-datafolders-logs-') });
test.after(() => {
  Module._load = originalLoad;
  if (realUserData === undefined) delete process.env.AW_USER_DATA;
  else process.env.AW_USER_DATA = realUserData;
});

const { menuOnlyDataFolders } = achievements._internal;
const OPTION = { achievement: { lang: 'english', showHidden: true }, achievement_source: { pcports: true }, steam: {}, fastStart: true };

test('a RetroAchievements game offers its own cache folder, never the cache root', () => {
  ra.setUserDataPath(userData);
  const folders = menuOnlyDataFolders({ appid: 'ra-1234', source: 'RetroAchievements', data: { type: 'retroAchievements', title: 'Sonic' } });
  assert.deepEqual(folders, [{ source: 'RetroAchievements', path: path.join(ra.cacheRoot(), '1234') }]);
  assert.notEqual(folders[0].path, ra.cacheRoot());
  assert.deepEqual(menuOnlyDataFolders({ appid: 'ra-x', source: 'RetroAchievements', data: { type: 'retroAchievements' } }), []);
});

test('a RetroAchievements folder would be blocked from any reset even if it reached dataPaths', () => {
  ra.setUserDataPath(userData);
  const entries = menuOnlyDataFolders({ appid: 'ra-77', source: 'RetroAchievements', data: { type: 'retroAchievements' } });
  const plan = targets.classifySources(entries);
  assert.deepEqual(plan.resettable, []);
  assert.deepEqual(plan.blocked.map((entry) => entry.reason), ['official-platform']);
});

test('a RecompLauncher game offers the shared achievements store, outside dataPaths', async () => {
  const launcher = makeLauncher(makeTempDir('aw-datafolders-launcher-'));
  launcher.install('zelda64recomp', 'Zelda 64: Recompiled');
  launcher.list('zelda64recomp', memoryList('zelda64recomp', 'n64', [{ id: 1, title: 'Deku Nut', description: 'Pick up a nut', points: 5 }]));
  launcher.store.unlocks.push(unlock('zelda64recomp', 1, 1764300000));
  launcher.saveStore();

  const [record] = recomp.scan(launcher.where);
  const game = await achievements.getSavedAchievementsForAppid(OPTION, record, [record]);
  const store = path.dirname(recomp.storeFile(record.data.dataDir));
  assert.deepEqual(game.extraDataFolders, [{ source: 'RecompLauncher', path: store }]);
  assert.ok(fs.existsSync(store));
  assert.equal(game.dataPaths, undefined, 'the shared store must never be a reset target');
  assert.deepEqual(menuOnlyDataFolders({ appid: 'x', data: { type: 'recomplauncher' } }), [], 'no data folder, no entry');
});

test('a PS3 Recomp port keeps its trophies folder in dataPaths, inside its install', () => {
  ps3Recomp.setDataRoot(makeTempDir('aw-datafolders-ps3data-'));
  const root = makeTempDir('aw-datafolders-ps3-');
  ps3Fixture.makePort(root);
  const [record] = ps3Recomp.scan(root);
  const paths = achievementDataPaths(record.data);
  assert.equal(paths.length, 1);
  assert.ok(paths[0].startsWith(root), `${paths[0]} lies in the install`);
  assert.deepEqual(menuOnlyDataFolders(record), []);
});

test('an Xbox 360 Recomp game keeps its unlock file in dataPaths, inside its install', () => {
  const library = makeTempDir('aw-datafolders-x360-');
  const file = path.join(library, 'LEGO Dimensions', 'content', 'achievements', '5752084B.toml');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(path.join(library, 'LEGO Dimensions', 'lego.exe'), '');
  fs.writeFileSync(file, '[unlocked.1]\nfiletime = 134329715212621157\n');
  const [record] = x360Recomp.scan(library);
  assert.deepEqual(achievementDataPaths(record.data), [file]);
  assert.deepEqual(menuOnlyDataFolders(record), []);
});

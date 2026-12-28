'use strict';

// #245: a full discovery is kept on disk, and the overlay reads its game through it instead of
// walking every library folder again on each open.

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

// The parser files what it keeps under the data folder: a throwaway one, never the real profile.
process.env.AW_USER_DATA = makeTempDir('aw-overlay-userdata-');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') {
    return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  }
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const achievements = require('../../app/parser/achievements.js');
const libraryDirs = require('../../app/parser/libraryDirs.js');
const lastDiscovery = require('../../app/util/lastDiscovery.js');
const { peBytes } = require('../helpers/fakePe.js');

achievements.initDebug({ isDev: false, userDataPath: process.env.AW_USER_DATA });

test('a full discovery is kept under the key of the settings it ran with', async (t) => {
  // The same sandbox as test/parsers/detectionScenarios.test.js: no real profile folder is read.
  const envRoot = makeTempDir('aw-overlay-env-');
  const root = makeTempDir('aw-overlay-root-');
  const names = ['USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA', 'HOME', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX'];
  const oldEnv = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  for (const name of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[name];
  process.env.USERPROFILE = envRoot;
  process.env.HOME = envRoot;
  process.env.APPDATA = path.join(envRoot, 'AppData', 'Roaming');
  process.env.LOCALAPPDATA = path.join(envRoot, 'AppData', 'Local');
  process.env.PUBLIC = path.join(envRoot, 'Public');
  process.env.PROGRAMDATA = path.join(envRoot, 'ProgramData');
  t.after(() => {
    for (const [name, value] of Object.entries(oldEnv)) {
      if (value == null) delete process.env[name];
      else process.env[name] = value;
    }
  });
  const gameDir = path.join(root, 'Real Game');
  fs.mkdirSync(path.join(gameDir, 'steam_settings'), { recursive: true });
  fs.writeFileSync(path.join(gameDir, 'steam_settings', 'steam_appid.txt'), '12345');
  fs.writeFileSync(path.join(gameDir, 'steam_api64.dll'), Buffer.alloc(4096, 1));
  fs.writeFileSync(path.join(gameDir, 'RealGame.exe'), peBytes(4096));
  await libraryDirs.save([root]);
  const option = { achievement_source: { steamEmu: true }, steam: { main: null } };

  const found = await achievements.detectInstalledAppids(option);

  assert.ok(found.includes('12345'), `the sandboxed install is discovered (got: ${found.join(', ')})`);
  const kept = await lastDiscovery.read(lastDiscovery.fileIn(process.env.AW_USER_DATA), await achievements.discoveryKey(option));
  assert.ok(kept, 'the discovery is kept on disk');
  assert.deepEqual(
    kept.map((record) => String(record.appid)),
    found,
    'with every game it found'
  );

  // With nothing kept, the overlay runs the full discovery itself, and keeps it for its next open.
  const keptFile = lastDiscovery.fileIn(process.env.AW_USER_DATA);
  fs.rmSync(keptFile);
  const realLoad = achievements.getSavedAchievementsForAppid;
  const loadedFrom = [];
  achievements.getSavedAchievementsForAppid = async (opt, requested, list) => {
    loadedFrom.push(list.map((record) => String(record.appid)));
    return { appid: requested.appid };
  };
  try {
    assert.deepEqual(await achievements.getSavedAchievementsForOverlay(option, { appid: '12345' }), { appid: '12345' });
  } finally {
    achievements.getSavedAchievementsForAppid = realLoad;
  }
  assert.deepEqual(loadedFrom, [found]);
  assert.ok(fs.existsSync(keptFile), 'the overlay keeps the discovery it had to run');
});

test('the overlay reads its game through the discovery the last scan kept', async (t) => {
  const option = { achievement: { lang: 'english' }, achievement_source: { steamEmu: true }, steam: { main: '0' } };
  const key = await achievements.discoveryKey(option);
  assert.equal(typeof key, 'string', 'the settings give a key to file the discovery under');
  const kept = [
    { appid: '700', source: 'Goldberg', data: { type: 'file', path: 'C:/saves/700' } },
    { appid: '701', source: 'Goldberg', data: { type: 'file', path: 'C:/saves/701' } },
  ];
  lastDiscovery.write(lastDiscovery.fileIn(process.env.AW_USER_DATA), key, kept);
  const asked = [];
  const realLoad = achievements.getSavedAchievementsForAppid;
  achievements.getSavedAchievementsForAppid = async (opt, requested, list, lookup) => {
    asked.push({ appid: requested.appid, list, record: lookup.firstByAppid.get('701') });
    return { appid: '701', name: 'Kept' };
  };
  t.after(() => {
    achievements.getSavedAchievementsForAppid = realLoad;
  });

  const game = await achievements.getSavedAchievementsForOverlay(option, { appid: '701' });

  assert.deepEqual(game, { appid: '701', name: 'Kept' });
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0].list, kept);
  assert.deepEqual(asked[0].record, kept[1]);
});

test('the first read of an opening never walks the library, and the walk behind it runs where it is told', async (t) => {
  const option = { achievement: { lang: 'german' }, achievement_source: { steamEmu: true }, steam: { main: '0' } };
  const key = await achievements.discoveryKey(option);
  const file = lastDiscovery.fileIn(process.env.AW_USER_DATA);
  lastDiscovery.write(file, key, [{ appid: '700', source: 'Goldberg', data: { type: 'file', path: 'C:/saves/700' } }]);
  const realLoad = achievements.getSavedAchievementsForAppid;
  const loads = [];
  achievements.getSavedAchievementsForAppid = async (opt, requested, list) => {
    loads.push({ appid: requested.appid, offline: opt.fastStart === true });
    return list.some((record) => record.appid === requested.appid) ? { appid: requested.appid } : undefined;
  };
  t.after(() => {
    achievements.getSavedAchievementsForAppid = realLoad;
  });
  let walks = 0;
  const walk = async () => {
    walks += 1;
    lastDiscovery.write(file, key, [{ appid: '999', source: 'Goldberg', data: { type: 'file', path: 'C:/saves/999' } }]);
  };

  assert.equal((await achievements.getSavedAchievementsForOverlay(option, { appid: '700' }, { savedOnly: true })).appid, '700');
  assert.ok(!(await achievements.getSavedAchievementsForOverlay(option, { appid: '999' }, { savedOnly: true, walk })));
  assert.equal(walks, 0);
  assert.ok(loads.every((load) => load.offline), 'expired copies are served, nothing is asked of the network');

  assert.equal((await achievements.getSavedAchievementsForOverlay(option, { appid: '999' }, { walk })).appid, '999');
  assert.equal(walks, 1);
});

test('the overlay gets trophy 0 of a console emulator by a name it can show and pin', async () => {
  const set = path.join(makeTempDir('aw-overlay-shadps4-'), 'game_data', 'CUSA00001', 'TrophyFiles', 'trophy00');
  fs.mkdirSync(path.join(set, 'Xml'), { recursive: true });
  fs.writeFileSync(
    path.join(set, 'Xml', 'TROP.XML'),
    '<?xml version="1.0"?><trophyconf><title-name>Made-up Game</title-name><trophy id="000" ttype="P" hidden="no"><name>Platinum</name><detail>All</detail></trophy><trophy id="001" ttype="B" hidden="no"><name>First</name><detail>One</detail></trophy></trophyconf>'
  );
  const option = { achievement: { lang: 'english' }, achievement_source: {}, steam: { main: '0' } };
  lastDiscovery.write(lastDiscovery.fileIn(process.env.AW_USER_DATA), await achievements.discoveryKey(option), [{ appid: 'CUSA00001', source: 'ShadPS4 Emulator', data: { type: 'shadps4', path: set } }]);

  const game = await achievements.getSavedAchievementsForOverlay(option, { appid: 'CUSA00001' });

  assert.deepEqual(game.achievement.list.map((trophy) => [trophy.name, trophy.displayName]), [['0', 'Platinum'], ['1', 'First']]);
});

'use strict';

/*
  One game saved in two places (same appid, two discovery sources). The "Merge Duplicates" setting
  decides only whether different stores fold into one tile by title: the saves of one game are
  always read into the same tile, so no unlock is ever dropped.
*/

require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

process.env.AW_USER_DATA = makeTempDir('aw-mergedup-userdata-');
const envRoot = makeTempDir('aw-mergedup-env-');
for (const name of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[name];
process.env.USERPROFILE = envRoot;
process.env.HOME = envRoot;
process.env.APPDATA = path.join(envRoot, 'AppData', 'Roaming');
process.env.LOCALAPPDATA = path.join(envRoot, 'AppData', 'Local');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, send: () => {}, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => process.env.AW_USER_DATA } };
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
Module._load = originalLoad;
const proto = require('../../app/parser/protoachievements.js');

achievements.initDebug({ isDev: false, userDataPath: process.env.AW_USER_DATA });
proto.setDataRoot(process.env.AW_USER_DATA);

const FIXTURE = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'protoachievements', 'ProtoAchievementsDisplay.ini'), 'utf8');
const TRACKING = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'protoachievements', 'ProtoAchievementTracking.ini'), 'utf8');
const LOCKED_BLOCK = '[THE_FIRST_THREAD]\nunlocked=1\nunlocked_at=2026-12-10 13:47:45 (slot-A.bin)\n';
// The first copy holds THE_FIRST_THREAD (the fixture); the second holds HOPE only.
const FIRST_COPY = FIXTURE;
const SECOND_COPY = FIXTURE.replace(LOCKED_BLOCK, '[THE_FIRST_THREAD]\nunlocked=0\nunlocked_at=\n').replace(
  '[HOPE]\nunlocked=0\nunlocked_at=\n',
  '[HOPE]\nunlocked=1\nunlocked_at=2026-12-11 20:00:00 (slot-B.bin)\n'
);

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function installCopy(content) {
  const root = path.join(makeTempDir('aw-mergedup-copy-'), 'Prototype');
  write(path.join(root, 'prototypef.exe'), 'MZ');
  write(path.join(root, proto.STATE_FILE), content);
  write(path.join(root, 'ProtoAchievementTracking.ini'), TRACKING);
  return root;
}

function unlockedIds(game) {
  return game.achievement.list.filter((entry) => entry.Achieved).map((entry) => entry.name).sort();
}

async function readTile(mergeDuplicate) {
  const first = proto.scan(installCopy(FIRST_COPY))[0];
  const second = proto.scan(installCopy(SECOND_COPY))[0];
  assert.ok(first.data.path !== second.data.path, 'two distinct save locations');
  const [record] = achievements._internal.consolidateDiscoveryList([first, second]);
  assert.equal(record._sources.length, 2, 'one tile, two sources');
  const option = { achievement: { lang: 'english', mergeDuplicate }, achievement_source: {}, steam: { main: null }, fastStart: true };
  return achievements.getSavedAchievementsForAppid(option, record, [record]);
}

test('Merge Duplicates off still shows the unlocks saved in every source of the same game', async () => {
  const game = await readTile(false);
  assert.deepEqual(unlockedIds(game), ['HOPE', 'THE_FIRST_THREAD']);
});

test('Merge Duplicates on shows the unlocks saved in every source of the same game', async () => {
  const game = await readTile(true);
  assert.deepEqual(unlockedIds(game), ['HOPE', 'THE_FIRST_THREAD']);
});

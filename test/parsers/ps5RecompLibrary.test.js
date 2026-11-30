'use strict';

/*
  A PS5 port reaches the library through the scan's watched-folder pass, can be switched off, is
  accepted by Settings > Folders, and is filed as a PS5 title for its notification preset.
*/
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const fixture = require('../helpers/ps5Recomp.js');

const realUserData = process.env.AW_USER_DATA;
process.env.AW_USER_DATA = makeTempDir('aw-ps5recomp-userdata-');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
achievements.initDebug({ isDev: false, userDataPath: makeTempDir('aw-ps5recomp-logs-') });
test.after(() => {
  Module._load = originalLoad;
  if (realUserData === undefined) delete process.env.AW_USER_DATA;
  else process.env.AW_USER_DATA = realUserData;
});

test('a watched folder holding a PS5 port previews it under its own source', async () => {
  const library = makeTempDir('aw-ps5recomp-preview-');
  fixture.makePlayroom(path.join(library, 'PlayroomNative'), { unlocks: { 1: 1793000000 } });
  const games = await achievements.previewWatchedFolder(library, { ps5recomp: true });
  assert.deepEqual(games.map((g) => [g.appid, g.source, g.data.type]), [[fixture.APPID, 'PS5 Recomp', 'ps5recomp']]);
  assert.deepEqual(await achievements.previewWatchedFolder(library, { ps5recomp: false }), [], 'the source switched off reads nothing');
});

test('Settings > Folders accepts a PS5 port folder', async () => {
  const userDir = require('../../app/parser/userDir.js');
  const root = path.join(makeTempDir('aw-ps5recomp-folders-'), 'PlayroomNative');
  fixture.makePlayroom(root);
  const accepted = await userDir.diagnose(root);
  assert.equal(accepted.accepted, true);
  assert.equal(accepted.code, 'recompilation');
});

test('PS5 Recomp is a PS5 title: the KytyPS5 notification preset, the PS5 console group, trophy2', () => {
  const { sourcePlatform } = require('../../app/util/notificationPreset.js');
  const identity = require('../../app/util/sourceIdentity.js');
  assert.equal(sourcePlatform('PS5 Recomp'), 'kytyps5');
  assert.equal(identity.consoleGroupOf('PS5 Recomp'), 'playstation-5');
  assert.equal(identity.trophyServiceOf('PS5 Recomp'), 'trophy2');
  assert.equal(identity.libraryBadgeOf('PS5 Recomp'), 'playstation');
  assert.equal(identity.readsEmulatorData('PS5 Recomp'), true);
});
